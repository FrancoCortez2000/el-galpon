-- =============================================================================
-- EL GALPÓN — FUNCIONES Y PERMISOS
-- -----------------------------------------------------------------------------
-- Lo único que pueden usar la página y el panel. Cada función revisa quién
-- la llama:
--   · Cualquiera (la página):   public_menu, create_order
--   · Personal (admin/cocina):  my_profile, kitchen_orders, set_order_status,
--                               set_orders_open
--   · Solo admin:               admin_*
--   · Solo SQL Editor:          add_staff, remove_staff
-- =============================================================================

-- =============================================================================
-- 2. UTILIDADES
-- =============================================================================

-- Zona horaria del local (para "ventas por día")
create or replace function public.app_tz() returns text
language sql immutable as $$ select 'America/Argentina/Buenos_Aires' $$;

-- "Cola sin azúcar" → "cola-sin-azucar" (mismo criterio que la página)
create or replace function public.slugify(t text) returns text
language sql immutable as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(t, ''), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')),
    '[^a-z0-9]+', '-', 'g'))
$$;

-- Texto limpio: sin caracteres de control, sin espacios de más, con largo máximo
create or replace function public.clean(t text, max_len int) returns text
language sql immutable as $$
  select left(btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:]]+', ' ', 'g')), max_len)
$$;

-- Entero positivo desde un texto ("12900") o null si no es válido
create or replace function public.to_int(t text) returns int
language sql immutable as $$
  select case when btrim(coalesce(t, '')) ~ '^-?\d{1,9}$' then btrim(t)::int end
$$;

create or replace function public.staff_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.staff where user_id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role() = 'admin', false)
$$;

create or replace function public.require_staff() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  r text := public.staff_role();
begin
  if r is null then
    raise exception 'Tu usuario no tiene acceso al panel.' using hint = 'auth';
  end if;
  return r;
end $$;

create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  if not public.is_admin() then
    raise exception 'Solo el administrador puede hacer esto.' using hint = 'forbidden';
  end if;
end $$;


-- =============================================================================
-- 3. FORMATO JSON (lo que recibe la página)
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
      from public.variants v where v.product_id = p.id), '[]'::jsonb)
  )
$$;

create or replace function public.settings_json() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'ordersOpen', s.orders_open,
    'notice', s.notice,
    'whatsapp', s.whatsapp,
    'freeFrom', s.free_from,
    'deliveryEta', s.delivery_eta,
    'pickupEta', s.pickup_eta,
    'alias', s.alias,
    'holder', s.holder,
    'address', jsonb_build_object('street', s.address_street, 'city', s.address_city, 'mapsUrl', s.maps_url),
    'instagram', s.instagram,
    'schedule', s.schedule)
  from public.settings s where s.id = 1
$$;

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
        case when i.variant_name <> '' then ' (' || i.variant_name || ')' else '' end order by i.id)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
$$;


-- =============================================================================
-- 4. PÁGINA PÚBLICA
-- =============================================================================

-- Carta + ajustes + zonas activas
create or replace function public.public_menu() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'settings', public.settings_json(),
    'zones', coalesce((
      select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'fee', z.fee) order by z.position, z.name)
      from public.zones z where z.active), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'note', c.note, 'layout', c.layout)
        order by c.position, c.name)
      from public.categories c), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(public.product_json(p) order by p.position, p.name)
      from public.products p where p.visible), '[]'::jsonb)
  )
$$;

-- Número de pedido corto, sin letras que se confunden
create or replace function public.random_order_number() returns text
language sql volatile as $$
  select string_agg(substr('ACDFGHJKMNPQRTUVWXY34679', 1 + floor(random() * 24)::int, 1), '')
  from generate_series(1, 4)
$$;

-- Registra un pedido. Recalcula todo con los precios de la base:
-- nunca confía en los importes que manda el navegador.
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
      v_subtotal := v_subtotal + v_unit * v_qty;
      v_items := v_items || jsonb_build_object(
        'product_id', v_prod.id,
        'product_name', v_prod.name,
        'variant_name', case when v_var_count > 1 then v_var.name else '' end,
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

  insert into public.order_items (order_id, product_id, product_name, variant_name, qty, unit_price, subtotal)
  select v_order_id, x ->> 'product_id', x ->> 'product_name', x ->> 'variant_name',
         (x ->> 'qty')::int, (x ->> 'unit_price')::int, (x ->> 'qty')::int * (x ->> 'unit_price')::int
  from jsonb_array_elements(v_items) x;

  return jsonb_build_object('number', v_number, 'subtotal', v_subtotal, 'deliveryFee', v_fee, 'total', v_total);
end $$;


-- =============================================================================
-- 5. PERSONAL (admin y cocina)
-- =============================================================================

create or replace function public.my_profile() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r text := public.require_staff();
begin
  return (select jsonb_build_object('role', r, 'name', s.name, 'email', u.email)
          from public.staff s join auth.users u on u.id = s.user_id
          where s.user_id = auth.uid());
end $$;

-- Pedidos activos + los cerrados en las últimas 12 horas
create or replace function public.kitchen_orders() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_staff();
  return jsonb_build_object(
    'orders', coalesce((
      select jsonb_agg(public.order_json(o) order by o.created_at)
      from public.orders o
      where o.status in ('Nuevo', 'En preparación', 'Listo')
         or o.created_at > now() - interval '12 hours'), '[]'::jsonb),
    'ordersOpen', coalesce((select orders_open from public.settings where id = 1), true),
    'now', now());
end $$;

create or replace function public.set_order_status(p_number text, p_status text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.require_staff();
  if p_status not in ('Nuevo', 'En preparación', 'Listo', 'Entregado', 'Cancelado') then
    raise exception 'Estado desconocido.' using hint = 'invalid';
  end if;
  update public.orders set status = p_status, updated_at = now() where number = p_number;
  if not found then
    raise exception 'No encontramos el pedido %.', p_number using hint = 'not_found';
  end if;
  return jsonb_build_object('number', p_number, 'status', p_status);
end $$;

-- La cocina también puede pausar (por ejemplo, si está saturada)
create or replace function public.set_orders_open(p_open boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.require_staff();
  update public.settings set orders_open = p_open, updated_at = now() where id = 1;
  return jsonb_build_object('ordersOpen', p_open);
end $$;


-- =============================================================================
-- 6. ADMINISTRACIÓN (solo admin)
-- =============================================================================

-- Carta completa, incluidos los productos ocultos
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
      from public.products p), '[]'::jsonb));
end $$;

-- ----- Categorías -----
create or replace function public.admin_save_category(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id     text := p ->> 'id';
  v_name   text := public.clean(p ->> 'name', 40);
  v_layout text := case when p ->> 'layout' = 'full' then 'full' else 'compact' end;
  v_note   text := public.clean(p ->> 'note', 200);
  n        int := 1;
  v_base   text;
begin
  perform public.require_admin();
  if length(v_name) < 2 then raise exception 'Escribí el nombre de la categoría.' using hint = 'invalid'; end if;

  if v_id is not null and exists (select 1 from public.categories where id = v_id) then
    update public.categories set name = v_name, note = v_note, layout = v_layout where id = v_id;
  else
    v_base := coalesce(nullif(public.slugify(v_name), ''), 'categoria');
    v_id := v_base;
    while exists (select 1 from public.categories where id = v_id) loop
      n := n + 1;
      v_id := v_base || '-' || n;
    end loop;
    insert into public.categories (id, name, note, layout, position)
    values (v_id, v_name, v_note, v_layout, coalesce((select max(position) + 1 from public.categories), 0));
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.admin_delete_category(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.require_admin();
  if exists (select 1 from public.products where category_id = p_id) then
    raise exception 'Primero mové o borrá los productos de esta categoría.' using hint = 'invalid';
  end if;
  delete from public.categories where id = p_id;
  return jsonb_build_object('id', p_id);
end $$;

-- ----- Productos -----
-- Crea o edita un producto completo, con sus opciones.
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
  if v_image <> '' and v_image !~ '^https://' then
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

  select * into v_row from public.products where id = v_id;
  return public.product_json(v_row);
end $$;

-- Cambios rápidos desde la lista: precio, agotado, visible
create or replace function public.admin_quick_product(p_id text, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_row public.products%rowtype;
begin
  perform public.require_admin();
  if p ? 'price' and coalesce(public.to_int(p ->> 'price'), -1) < 0 then
    raise exception 'El precio tiene que ser un número sin puntos ni comas.' using hint = 'invalid';
  end if;
  update public.products set
    price    = case when p ? 'price' then public.to_int(p ->> 'price') else price end,
    sold_out = case when p ? 'soldOut' then (p ->> 'soldOut')::boolean else sold_out end,
    visible  = case when p ? 'visible' then (p ->> 'visible')::boolean else visible end,
    updated_at = now()
  where id = p_id
  returning * into v_row;
  if not found then raise exception 'No encontramos ese producto.' using hint = 'not_found'; end if;
  return public.product_json(v_row);
end $$;

create or replace function public.admin_delete_product(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.products where id = p_id;
  return jsonb_build_object('id', p_id);
end $$;

-- Subir/bajar un elemento en su lista (p_dir: -1 sube, 1 baja)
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

  -- Renumera toda la lista (deja posiciones 0, 1, 2…)
  for i in 1 .. cardinality(v_ids) loop
    if p_kind = 'category' then update public.categories set position = i - 1 where id = v_ids[i];
    elsif p_kind = 'product' then update public.products set position = i - 1 where id = v_ids[i];
    else update public.zones set position = i - 1 where id = v_ids[i];
    end if;
  end loop;
  return jsonb_build_object('order', to_jsonb(v_ids));
end $$;

-- ----- Zonas -----
create or replace function public.admin_zones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'fee', z.fee, 'active', z.active)
      order by z.position, z.name)
    from public.zones z), '[]'::jsonb);
end $$;

create or replace function public.admin_save_zone(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id   text := p ->> 'id';
  v_name text := public.clean(p ->> 'name', 60);
  v_fee  int := public.to_int(p ->> 'fee');
  v_base text;
  n      int := 1;
begin
  perform public.require_admin();
  if length(v_name) < 2 then raise exception 'Escribí el nombre del barrio.' using hint = 'invalid'; end if;
  if v_fee is null or v_fee < 0 then
    raise exception 'El costo de envío tiene que ser un número, por ejemplo 1500.' using hint = 'invalid';
  end if;

  if v_id is not null and exists (select 1 from public.zones where id = v_id) then
    update public.zones set name = v_name, fee = v_fee,
      active = coalesce((p ->> 'active')::boolean, true) where id = v_id;
  else
    v_base := coalesce(nullif(public.slugify(v_name), ''), 'zona');
    v_id := v_base;
    while exists (select 1 from public.zones where id = v_id) loop
      n := n + 1;
      v_id := v_base || '-' || n;
    end loop;
    insert into public.zones (id, name, fee, active, position)
    values (v_id, v_name, v_fee, coalesce((p ->> 'active')::boolean, true),
            coalesce((select max(position) + 1 from public.zones), 0));
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.admin_delete_zone(p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.zones where id = p_id;
  return jsonb_build_object('id', p_id);
end $$;

-- ----- Ajustes -----
create or replace function public.admin_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return public.settings_json();
end $$;

create or replace function public.admin_save_settings(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_whatsapp text := regexp_replace(coalesce(p ->> 'whatsapp', ''), '\D', '', 'g');
  v_free     int := public.to_int(p ->> 'freeFrom');
  v_maps     text := public.clean(p #>> '{address,mapsUrl}', 500);
  v_schedule jsonb := coalesce(p -> 'schedule', '{}'::jsonb);
  v_day      text;
  v_shift    jsonb;
begin
  perform public.require_admin();
  if length(v_whatsapp) < 10 or length(v_whatsapp) > 15 then
    raise exception 'El WhatsApp tiene que tener entre 10 y 15 números, por ejemplo 5493415551234.' using hint = 'invalid';
  end if;
  if coalesce(p ->> 'freeFrom', '') <> '' and (v_free is null or v_free < 0) then
    raise exception '"Envío gratis desde" tiene que ser un número o quedar vacío.' using hint = 'invalid';
  end if;
  if v_maps <> '' and v_maps !~ '^https://' then
    raise exception 'El link del mapa tiene que empezar con https://' using hint = 'invalid';
  end if;

  -- Horarios: {"0": [["19:30","00:30"]], …} con días 0 (domingo) a 6 (sábado)
  if jsonb_typeof(v_schedule) <> 'object' then
    raise exception 'Los horarios no tienen un formato válido.' using hint = 'invalid';
  end if;
  for v_day in select jsonb_object_keys(v_schedule) loop
    if v_day !~ '^[0-6]$' or jsonb_typeof(v_schedule -> v_day) <> 'array' then
      raise exception 'Los horarios no tienen un formato válido.' using hint = 'invalid';
    end if;
    for v_shift in select value from jsonb_array_elements(v_schedule -> v_day) loop
      if jsonb_typeof(v_shift) <> 'array' or jsonb_array_length(v_shift) <> 2
         or (v_shift ->> 0) !~ '^([01]\d|2[0-3]):[0-5]\d$'
         or (v_shift ->> 1) !~ '^([01]\d|2[0-3]):[0-5]\d$' then
        raise exception 'Revisá los horarios: cada turno necesita hora de apertura y de cierre (ej. 19:30).'
          using hint = 'invalid';
      end if;
    end loop;
  end loop;

  insert into public.settings (id) values (1) on conflict (id) do nothing;
  update public.settings set
    orders_open    = coalesce((p ->> 'ordersOpen')::boolean, orders_open),
    notice         = public.clean(p ->> 'notice', 200),
    whatsapp       = v_whatsapp,
    free_from      = case when coalesce(p ->> 'freeFrom', '') = '' then null else v_free end,
    delivery_eta   = public.clean(p ->> 'deliveryEta', 40),
    pickup_eta     = public.clean(p ->> 'pickupEta', 40),
    alias          = public.clean(p ->> 'alias', 60),
    holder         = public.clean(p ->> 'holder', 80),
    address_street = public.clean(p #>> '{address,street}', 120),
    address_city   = public.clean(p #>> '{address,city}', 120),
    maps_url       = v_maps,
    instagram      = regexp_replace(public.clean(p ->> 'instagram', 60), '^@', ''),
    schedule       = v_schedule,
    updated_at     = now()
  where id = 1;
  return public.settings_json();
end $$;

-- ----- Ventas -----
-- Resumen de los últimos p_days días (1 = hoy). No cuenta cancelados.
create or replace function public.admin_sales(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days int := least(greatest(coalesce(p_days, 1), 1), 366);
  v_from timestamptz := ((now() at time zone public.app_tz())::date - (v_days - 1))::timestamp
                        at time zone public.app_tz();
begin
  perform public.require_admin();
  return jsonb_build_object(
    'days', v_days,
    'summary', (
      select jsonb_build_object(
        'orders', count(*) filter (where status <> 'Cancelado'),
        'total', coalesce(sum(total) filter (where status <> 'Cancelado'), 0),
        'average', coalesce(round(avg(total) filter (where status <> 'Cancelado')), 0),
        'delivery', count(*) filter (where status <> 'Cancelado' and mode = 'delivery'),
        'pickup', count(*) filter (where status <> 'Cancelado' and mode = 'pickup'),
        'cancelled', count(*) filter (where status = 'Cancelado'))
      from public.orders where created_at >= v_from),
    'byDay', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'orders', c, 'total', t) order by d desc)
      from (
        select (created_at at time zone public.app_tz())::date as d, count(*) as c, sum(total) as t
        from public.orders
        where created_at >= v_from and status <> 'Cancelado'
        group by 1) x), '[]'::jsonb),
    'topProducts', coalesce((
      select jsonb_agg(jsonb_build_object('name', product_name, 'qty', q, 'total', t) order by q desc, t desc)
      from (
        select i.product_name, sum(i.qty) as q, sum(i.subtotal) as t
        from public.order_items i join public.orders o on o.id = i.order_id
        where o.created_at >= v_from and o.status <> 'Cancelado'
        group by i.product_name
        order by q desc, t desc
        limit 15) y), '[]'::jsonb));
end $$;


-- =============================================================================
-- 7. ALTA DE PERSONAL (se usa desde el SQL Editor, no desde la página)
-- -----------------------------------------------------------------------------
-- 1) Creá el usuario en Authentication → Users → Add user (con "Auto Confirm").
-- 2) Corré:  select public.add_staff('mail@ejemplo.com', 'admin', 'Nombre');
--    Rol 'admin' = todo el panel. Rol 'cocina' = solo pedidos.
-- Para sacarle el acceso:  select public.remove_staff('mail@ejemplo.com');
-- =============================================================================
create or replace function public.add_staff(p_email text, p_role text, p_name text default '') returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'No existe un usuario con el mail %. Crealo primero en Authentication → Users.', p_email;
  end if;
  if p_role not in ('admin', 'cocina') then
    raise exception 'El rol tiene que ser admin o cocina.';
  end if;
  insert into public.staff (user_id, role, name) values (v_user, p_role, coalesce(p_name, ''))
  on conflict (user_id) do update set role = excluded.role, name = excluded.name;
  return format('Listo: %s ahora tiene rol %s.', p_email, p_role);
end $$;

create or replace function public.remove_staff(p_email text) returns text
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.staff where user_id = (select id from auth.users where lower(email) = lower(btrim(p_email)));
  return format('Listo: %s ya no tiene acceso al panel.', p_email);
end $$;


-- =============================================================================
-- 8. PERMISOS DE LAS FUNCIONES
-- -----------------------------------------------------------------------------
-- Por defecto nadie puede ejecutar nada; después se habilita lo justo.
-- =============================================================================
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.public_menu()           to anon, authenticated;
grant execute on function public.create_order(jsonb)     to anon, authenticated;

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
grant execute on function public.admin_zones()                     to authenticated;
grant execute on function public.admin_save_zone(jsonb)            to authenticated;
grant execute on function public.admin_delete_zone(text)           to authenticated;
grant execute on function public.admin_settings()                  to authenticated;
grant execute on function public.admin_save_settings(jsonb)        to authenticated;
grant execute on function public.admin_sales(int)                  to authenticated;
-- add_staff y remove_staff quedan solo para el SQL Editor.

-- Avisa a la API que hay cambios
notify pgrst, 'reload schema';
