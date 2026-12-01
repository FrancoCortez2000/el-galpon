-- =============================================================================
-- EL GALPÓN — EXTRAS, SEGUIMIENTO DEL PEDIDO Y FOTOS
-- -----------------------------------------------------------------------------
-- 1. Extras: lista general (panceta, cheddar, cambio de papas…) con su
--    precio. Cada producto elige cuáles se le pueden agregar.
-- 2. Seguimiento: el cliente consulta el estado de SU pedido con el número
--    y su teléfono (sin el teléfono no se puede ver un pedido ajeno).
-- 3. Fotos: además de links https, se aceptan fotos guardadas en el propio
--    sitio (assets/img/…). Se asignan las fotos de ejemplo a la carta.
-- =============================================================================


-- =============================================================================
-- 1. TABLAS
-- =============================================================================
create table if not exists public.extras (
  id       text primary key,
  name     text not null,
  price    int not null default 0 check (price >= 0),
  sold_out boolean not null default false,
  position int not null default 0
);

-- Qué extras se pueden agregar a cada producto
create table if not exists public.product_extras (
  product_id text not null references public.products (id) on delete cascade on update cascade,
  extra_id   text not null references public.extras (id) on delete cascade on update cascade,
  primary key (product_id, extra_id)
);

-- Los extras de cada línea del pedido, como texto ("Panceta extra, Cheddar extra")
alter table public.order_items add column if not exists extras text not null default '';

alter table public.extras         enable row level security;
alter table public.product_extras enable row level security;
revoke all on public.extras, public.product_extras from anon, authenticated;


-- =============================================================================
-- 2. FORMATO JSON (ahora con extras)
-- =============================================================================
create or replace function public.product_json(p public.products) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'category', p.category_id,
    'name', p.name,
    'description', p.description,
    'price', p.price,
    'tag', p.tag,
    'soldOut', p.sold_out,
    'visible', p.visible,
    'image', p.image_url,
    'variantLabel', p.variant_label,
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.slug, 'name', v.name, 'delta', v.delta,
        'patties', v.patties, 'soldOut', v.sold_out) order by v.position, v.id)
      from public.variants v where v.product_id = p.id), '[]'::jsonb),
    'extras', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'price', e.price, 'soldOut', e.sold_out) order by e.position, e.name)
      from public.product_extras pe join public.extras e on e.id = pe.extra_id
      where pe.product_id = p.id), '[]'::jsonb)
  )
$$;

create or replace function public.extra_json(e public.extras) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'price', e.price, 'soldOut', e.sold_out)
$$;

-- Las líneas del pedido muestran los extras: "1 x La Galpón (Doble) + Panceta extra"
create or replace function public.order_json(o public.orders) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'number', o.number,
    'date', o.created_at,
    'status', o.status,
    'name', o.customer_name,
    'phone', o.phone,
    'mode', o.mode,
    'zone', o.zone_name,
    'address', o.address,
    'reference', o.reference,
    'payment', o.payment,
    'cashAmount', o.cash_amount,
    'notes', o.notes,
    'subtotal', o.subtotal,
    'deliveryFee', o.delivery_fee,
    'total', o.total,
    'systemNotes', o.system_notes,
    'items', coalesce((
      select jsonb_agg(i.qty || ' x ' || i.product_name ||
        case when i.variant_name <> '' then ' (' || i.variant_name || ')' else '' end ||
        case when i.extras <> '' then ' + ' || replace(i.extras, ', ', ' + ') else '' end
        order by i.id)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
$$;


-- =============================================================================
-- 3. PEDIDOS (ahora con extras)
-- =============================================================================
create or replace function public.create_order(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  s            public.settings%rowtype;
  v_name       text := public.clean(p ->> 'name', 60);
  v_phone      text := left(regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9+]', '', 'g'), 20);
  v_mode       text := case when p ->> 'mode' = 'pickup' then 'pickup' else 'delivery' end;
  v_address    text := public.clean(p ->> 'address', 120);
  v_zone       public.zones%rowtype;
  v_errors     text[] := '{}';
  v_line       jsonb;
  v_prod       public.products%rowtype;
  v_var        public.variants%rowtype;
  v_var_count  int;
  v_qty        int;
  v_unit       int;
  v_extra_id   text;
  v_extra      public.extras%rowtype;
  v_extra_ids  text[];
  v_extra_txt  text[];
  v_line_ok    boolean;
  v_items      jsonb := '[]'::jsonb;
  v_subtotal   int := 0;
  v_fee        int := 0;
  v_total      int;
  v_client     int := public.to_int(p ->> 'clientTotal');
  v_notes      text := '';
  v_number     text := upper(coalesce(p ->> 'number', ''));
  v_order_id   bigint;
begin
  select * into s from public.settings where id = 1;
  if found and not s.orders_open then
    raise exception 'En este momento no estamos tomando pedidos.' using hint = 'paused';
  end if;

  -- Datos del cliente
  if length(v_name) < 2 then v_errors := v_errors || 'Falta el nombre.'; end if;
  if length(regexp_replace(v_phone, '\D', '', 'g')) < 8 then
    v_errors := v_errors || 'Falta un teléfono válido.';
  end if;

  -- Freno simple contra pedidos repetidos o automáticos
  if (select count(*) from public.orders o
      where o.phone = v_phone and o.created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'Recibimos varios pedidos seguidos de este teléfono. Escribinos por WhatsApp.'
      using hint = 'throttled';
  end if;

  if v_mode = 'delivery' then
    select * into v_zone from public.zones z where z.id = p ->> 'zone' and z.active;
    if not found then v_errors := v_errors || 'El barrio elegido no está en la zona de delivery.'; end if;
    if length(v_address) < 4 then v_errors := v_errors || 'Falta la dirección.'; end if;
  end if;

  -- Líneas: precio y disponibilidad según la base
  if jsonb_typeof(p -> 'lines') = 'array' then
    for v_line in select value from jsonb_array_elements(p -> 'lines') limit 40 loop
      v_qty := least(coalesce(public.to_int(v_line ->> 'qty'), 0), 30);
      continue when v_qty < 1;

      select * into v_prod from public.products pr where pr.id = v_line ->> 'productId' and pr.visible;
      if not found then
        v_errors := v_errors || 'Un producto del pedido ya no está en la carta.';
        continue;
      end if;
      if v_prod.sold_out then
        v_errors := v_errors || (v_prod.name || ' está agotado.');
        continue;
      end if;

      select count(*) into v_var_count from public.variants v where v.product_id = v_prod.id;
      v_var := null;
      if v_var_count > 0 then
        select * into v_var from public.variants v
        where v.product_id = v_prod.id and v.slug = v_line ->> 'variantId';
        if not found then
          v_errors := v_errors || ('Falta elegir la opción de ' || v_prod.name || '.');
          continue;
        end if;
        if v_var.sold_out then
          v_errors := v_errors || (v_prod.name || ' (' || v_var.name || ') está agotado.');
          continue;
        end if;
      end if;

      v_unit := v_prod.price + coalesce(v_var.delta, 0);

      -- Extras: tienen que estar habilitados para ese producto y disponibles
      v_extra_ids := '{}';
      v_extra_txt := '{}';
      v_line_ok := true;
      if jsonb_typeof(v_line -> 'extras') = 'array' then
        for v_extra_id in select value from jsonb_array_elements_text(v_line -> 'extras') limit 10 loop
          continue when v_extra_id = any (v_extra_ids);
          select e.* into v_extra from public.extras e
          join public.product_extras pe on pe.extra_id = e.id and pe.product_id = v_prod.id
          where e.id = v_extra_id;
          if not found then
            v_errors := v_errors || ('Un extra de ' || v_prod.name || ' ya no está disponible.');
            v_line_ok := false;
            exit;
          end if;
          if v_extra.sold_out then
            v_errors := v_errors || (v_extra.name || ' está agotado.');
            v_line_ok := false;
            exit;
          end if;
          v_extra_ids := v_extra_ids || v_extra.id;
          v_extra_txt := v_extra_txt || v_extra.name;
          v_unit := v_unit + v_extra.price;
        end loop;
      end if;
      continue when not v_line_ok;

      v_subtotal := v_subtotal + v_unit * v_qty;
      v_items := v_items || jsonb_build_object(
        'product_id', v_prod.id,
        'product_name', v_prod.name,
        'variant_name', case when v_var_count > 1 then v_var.name else '' end,
        'extras', array_to_string(v_extra_txt, ', '),
        'qty', v_qty,
        'unit_price', v_unit);
    end loop;
  end if;

  if jsonb_array_length(v_items) = 0 and cardinality(v_errors) = 0 then
    v_errors := v_errors || 'El pedido está vacío.';
  end if;
  if cardinality(v_errors) > 0 then
    raise exception '%', array_to_string(v_errors, ' ') using hint = 'invalid';
  end if;

  -- Totales
  if v_mode = 'delivery' and not (s.free_from is not null and v_subtotal >= s.free_from) then
    v_fee := v_zone.fee;
  end if;
  v_total := v_subtotal + v_fee;
  if v_client is not null and v_client <> v_total then
    v_notes := format('El cliente vio un total de $%s; los precios cambiaron mientras pedía.', v_client);
  end if;

  -- Número: el que generó la página (aparece en su WhatsApp); si ya existe, se le agrega una letra
  if v_number !~ '^[A-Z0-9]{3,8}$' then v_number := public.random_order_number(); end if;
  while exists (select 1 from public.orders o where o.number = v_number) loop
    v_number := left(v_number, 7) || substr('ABCDEFGHJKMNPQRSTUVWXYZ', 1 + floor(random() * 23)::int, 1);
  end loop;

  insert into public.orders (
    number, customer_name, phone, mode, zone_id, zone_name, address, reference,
    payment, cash_amount, notes, subtotal, delivery_fee, total, client_total, system_notes)
  values (
    v_number, v_name, v_phone, v_mode,
    case when v_mode = 'delivery' then v_zone.id end,
    case when v_mode = 'delivery' then v_zone.name else '' end,
    case when v_mode = 'delivery' then v_address else '' end,
    case when v_mode = 'delivery' then public.clean(p ->> 'reference', 80) else '' end,
    public.clean(p ->> 'payment', 30),
    public.clean(p ->> 'cashAmount', 30),
    public.clean(p ->> 'notes', 300),
    v_subtotal, v_fee, v_total, v_client, v_notes)
  returning id into v_order_id;

  insert into public.order_items (order_id, product_id, product_name, variant_name, extras, qty, unit_price, subtotal)
  select v_order_id, x ->> 'product_id', x ->> 'product_name', x ->> 'variant_name', x ->> 'extras',
         (x ->> 'qty')::int, (x ->> 'unit_price')::int, (x ->> 'qty')::int * (x ->> 'unit_price')::int
  from jsonb_array_elements(v_items) x;

  return jsonb_build_object('number', v_number, 'subtotal', v_subtotal, 'deliveryFee', v_fee, 'total', v_total);
end $$;

-- Seguimiento: estado de un pedido de las últimas 48 h.
-- Pide número Y teléfono: con uno solo no se puede espiar pedidos ajenos.
create or replace function public.order_status(p_number text, p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  o public.orders%rowtype;
begin
  select * into o from public.orders
  where number = upper(btrim(coalesce(p_number, '')))
    and regexp_replace(phone, '\D', '', 'g') = regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
    and created_at > now() - interval '48 hours';
  if not found then
    raise exception 'No encontramos ese pedido.' using hint = 'not_found';
  end if;
  return jsonb_build_object(
    'number', o.number, 'status', o.status, 'mode', o.mode,
    'createdAt', o.created_at, 'updatedAt', o.updated_at);
end $$;


-- =============================================================================
-- 4. ADMINISTRACIÓN DE EXTRAS
-- =============================================================================
-- La carta del panel trae también la lista completa de extras
create or replace function public.admin_menu() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'note', c.note, 'layout', c.layout)
        order by c.position, c.name)
      from public.categories c), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(public.product_json(p) order by p.position, p.name)
      from public.products p), '[]'::jsonb),
    'extras', coalesce((
      select jsonb_agg(public.extra_json(e) order by e.position, e.name)
      from public.extras e), '[]'::jsonb));
end $$;

create or replace function public.admin_save_extra(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id    text := p ->> 'id';
  v_name  text := public.clean(p ->> 'name', 40);
  v_price int := public.to_int(p ->> 'price');
  v_row   public.extras%rowtype;
  v_base  text;
  n       int := 1;
begin
  perform public.require_admin();
  if length(v_name) < 2 then raise exception 'Escribí el nombre del extra.' using hint = 'invalid'; end if;
  if v_price is null or v_price < 0 then
    raise exception 'El precio del extra tiene que ser un número, por ejemplo 1500.' using hint = 'invalid';
  end if;

  if v_id is not null and exists (select 1 from public.extras where id = v_id) then
    update public.extras set name = v_name, price = v_price,
      sold_out = coalesce((p ->> 'soldOut')::boolean, false)
    where id = v_id returning * into v_row;
  else
    v_base := coalesce(nullif(public.slugify(v_name), ''), 'extra');
    v_id := v_base;
    while exists (select 1 from public.extras where id = v_id) loop
      n := n + 1;
      v_id := v_base || '-' || n;
    end loop;
    insert into public.extras (id, name, price, sold_out, position)
    values (v_id, v_name, v_price, coalesce((p ->> 'soldOut')::boolean, false),
            coalesce((select max(position) + 1 from public.extras), 0))
    returning * into v_row;
  end if;
  return public.extra_json(v_row);
end $$;

create or replace function public.admin_delete_extra(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.extras where id = p_id;
  return jsonb_build_object('id', p_id);
end $$;

-- Ficha de producto: ahora también guarda qué extras admite y acepta fotos del sitio
create or replace function public.admin_save_product(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id      text := p ->> 'id';
  v_name    text := public.clean(p ->> 'name', 60);
  v_cat     text := p ->> 'category';
  v_price   int := public.to_int(p ->> 'price');
  v_image   text := public.clean(p ->> 'image', 500);
  v_row     public.products%rowtype;
  v_var     jsonb;
  v_vname   text;
  v_slug    text;
  v_delta   int;
  v_patties int;
  v_keep    text[] := '{}';
  v_pos     int := 0;
  v_base    text;
  n         int := 1;
begin
  perform public.require_admin();
  if length(v_name) < 2 then raise exception 'Escribí el nombre del producto.' using hint = 'invalid'; end if;
  if v_price is null or v_price < 0 then
    raise exception 'El precio tiene que ser un número sin puntos ni comas, por ejemplo 12900.' using hint = 'invalid';
  end if;
  if not exists (select 1 from public.categories where id = v_cat) then
    raise exception 'Elegí una categoría.' using hint = 'invalid';
  end if;
  -- Foto: link https o foto guardada en el sitio (assets/img/…)
  if v_image <> '' and v_image !~ '^(https://|assets/img/)[^\s"''<>]+$' then
    raise exception 'La foto tiene que ser un link que empiece con https://' using hint = 'invalid';
  end if;

  if v_id is not null and exists (select 1 from public.products where id = v_id) then
    update public.products set
      category_id = v_cat, name = v_name,
      description = public.clean(p ->> 'description', 240),
      price = v_price,
      tag = public.clean(p ->> 'tag', 30),
      sold_out = coalesce((p ->> 'soldOut')::boolean, false),
      visible = coalesce((p ->> 'visible')::boolean, true),
      image_url = v_image,
      variant_label = public.clean(p ->> 'variantLabel', 20),
      position = case when category_id = v_cat then position
                      else coalesce((select max(position) + 1 from public.products where category_id = v_cat), 0) end,
      updated_at = now()
    where id = v_id;
  else
    v_base := coalesce(nullif(public.slugify(v_name), ''), 'producto');
    v_id := v_base;
    while exists (select 1 from public.products where id = v_id) loop
      n := n + 1;
      v_id := v_base || '-' || n;
    end loop;
    insert into public.products (id, category_id, name, description, price, tag, sold_out, visible,
                                 image_url, variant_label, position)
    values (v_id, v_cat, v_name, public.clean(p ->> 'description', 240), v_price,
            public.clean(p ->> 'tag', 30),
            coalesce((p ->> 'soldOut')::boolean, false),
            coalesce((p ->> 'visible')::boolean, true),
            v_image, public.clean(p ->> 'variantLabel', 20),
            coalesce((select max(position) + 1 from public.products where category_id = v_cat), 0));
  end if;

  -- Opciones: se guardan las que llegan y se borran las que ya no están
  if jsonb_typeof(p -> 'variants') = 'array' then
    for v_var in select value from jsonb_array_elements(p -> 'variants') limit 20 loop
      v_vname := public.clean(v_var ->> 'name', 40);
      continue when v_vname = '';
      v_slug := public.slugify(v_vname);
      if v_slug = '' or v_slug = any (v_keep) then
        raise exception 'Hay dos opciones con el mismo nombre ("%").', v_vname using hint = 'invalid';
      end if;
      v_delta := coalesce(public.to_int(v_var ->> 'delta'), 0);
      v_patties := public.to_int(v_var ->> 'patties');
      if v_patties is not null and (v_patties < 1 or v_patties > 5) then v_patties := null; end if;

      insert into public.variants (product_id, slug, name, delta, patties, sold_out, position)
      values (v_id, v_slug, v_vname, v_delta, v_patties, coalesce((v_var ->> 'soldOut')::boolean, false), v_pos)
      on conflict (product_id, slug) do update set
        name = excluded.name, delta = excluded.delta, patties = excluded.patties,
        sold_out = excluded.sold_out, position = excluded.position;
      v_keep := v_keep || v_slug;
      v_pos := v_pos + 1;
    end loop;
    delete from public.variants where product_id = v_id and not (slug = any (v_keep));
  end if;

  -- Extras que admite el producto (lista de ids)
  if jsonb_typeof(p -> 'extras') = 'array' then
    delete from public.product_extras where product_id = v_id;
    insert into public.product_extras (product_id, extra_id)
    select v_id, e.id from public.extras e
    where e.id in (select jsonb_array_elements_text(p -> 'extras'))
    on conflict do nothing;
  end if;

  select * into v_row from public.products where id = v_id;
  return public.product_json(v_row);
end $$;

-- Subir/bajar: ahora también extras
create or replace function public.admin_move(p_kind text, p_id text, p_dir int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_ids text[];
  i     int;
  j     int;
  v_cat text;
begin
  perform public.require_admin();
  if p_kind = 'category' then
    select array_agg(id order by position, name) into v_ids from public.categories;
  elsif p_kind = 'product' then
    select category_id into v_cat from public.products where id = p_id;
    select array_agg(id order by position, name) into v_ids from public.products where category_id = v_cat;
  elsif p_kind = 'zone' then
    select array_agg(id order by position, name) into v_ids from public.zones;
  elsif p_kind = 'extra' then
    select array_agg(id order by position, name) into v_ids from public.extras;
  else
    raise exception 'Tipo desconocido.' using hint = 'invalid';
  end if;

  i := array_position(v_ids, p_id);
  if i is null then raise exception 'No encontramos ese elemento.' using hint = 'not_found'; end if;
  j := i + sign(p_dir)::int;
  if j >= 1 and j <= cardinality(v_ids) then
    v_ids[i] := v_ids[j];
    v_ids[j] := p_id;
  end if;

  for i in 1 .. cardinality(v_ids) loop
    if p_kind = 'category' then update public.categories set position = i - 1 where id = v_ids[i];
    elsif p_kind = 'product' then update public.products set position = i - 1 where id = v_ids[i];
    elsif p_kind = 'zone' then update public.zones set position = i - 1 where id = v_ids[i];
    else update public.extras set position = i - 1 where id = v_ids[i];
    end if;
  end loop;
  return jsonb_build_object('order', to_jsonb(v_ids));
end $$;


-- =============================================================================
-- 5. PERMISOS (se repiten todos: las funciones nuevas nacen con permisos por
--    defecto de Supabase y hay que cerrarlas)
-- =============================================================================
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.public_menu()                     to anon, authenticated;
grant execute on function public.create_order(jsonb)               to anon, authenticated;
grant execute on function public.order_status(text, text)          to anon, authenticated;

grant execute on function public.is_admin()                        to authenticated; -- lo usan las reglas de fotos
grant execute on function public.my_profile()                      to authenticated;
grant execute on function public.kitchen_orders()                  to authenticated;
grant execute on function public.set_order_status(text, text)      to authenticated;
grant execute on function public.set_orders_open(boolean)          to authenticated;
grant execute on function public.admin_menu()                      to authenticated;
grant execute on function public.admin_save_category(jsonb)        to authenticated;
grant execute on function public.admin_delete_category(text)       to authenticated;
grant execute on function public.admin_save_product(jsonb)         to authenticated;
grant execute on function public.admin_quick_product(text, jsonb)  to authenticated;
grant execute on function public.admin_delete_product(text)        to authenticated;
grant execute on function public.admin_move(text, text, int)       to authenticated;
grant execute on function public.admin_save_extra(jsonb)           to authenticated;
grant execute on function public.admin_delete_extra(text)          to authenticated;
grant execute on function public.admin_zones()                     to authenticated;
grant execute on function public.admin_save_zone(jsonb)            to authenticated;
grant execute on function public.admin_delete_zone(text)           to authenticated;
grant execute on function public.admin_settings()                  to authenticated;
grant execute on function public.admin_save_settings(jsonb)        to authenticated;
grant execute on function public.admin_sales(int)                  to authenticated;


-- =============================================================================
-- 6. DATOS INICIALES (solo la primera vez: no pisa lo que se cargó en el panel)
-- =============================================================================
do $$
begin
  if exists (select 1 from public.extras) then
    return;
  end if;

  insert into public.extras (id, name, price, position) values
    ('cheddar-extra', 'Cheddar extra', 900, 0),
    ('panceta-extra', 'Panceta extra', 1500, 1),
    ('huevo', 'Huevo a la plancha', 900, 2),
    ('cebolla-caramelizada', 'Cebolla caramelizada', 800, 3),
    ('papas-cheddar', 'Papas con cheddar y verdeo', 2500, 4),
    ('bocha-helado', 'Bocha de helado', 1800, 5);

  -- Hamburguesas: todos los extras de hamburguesa (los productos que existan)
  insert into public.product_extras (product_id, extra_id)
  select p.id, e.id from public.products p
  cross join (values ('cheddar-extra'), ('panceta-extra'), ('huevo'), ('cebolla-caramelizada'), ('papas-cheddar')) e(id)
  where p.category_id = 'hamburguesas'
  on conflict do nothing;

  -- Postres que van bien con helado
  insert into public.product_extras (product_id, extra_id)
  select p.id, 'bocha-helado' from public.products p
  where p.id in ('chocotorta', 'flan', 'panqueque')
  on conflict do nothing;
end $$;

-- Fotos de ejemplo (assets/img/productos/): solo donde todavía no hay foto
update public.products set image_url = 'assets/img/productos/' || id || '.jpg'
where image_url = ''
  and id in ('la-galpon', 'clasica', 'cheese', 'provoleta', 'completa', 'ahumada', 'veggie',
             'gaseosa', 'agua', 'limonada', 'cerveza', 'chocotorta', 'flan', 'brownie', 'panqueque');

-- Avisa a la API que hay cambios
notify pgrst, 'reload schema';
