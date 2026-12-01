-- =============================================================================
-- EL GALPÓN — DATOS DE EJEMPLO
-- -----------------------------------------------------------------------------
-- Carta, zonas y ajustes de ejemplo. Solo cargan si la carta está vacía,
-- así que se puede correr sin miedo a pisar datos reales.
-- Se aplica con:  npm run db:aplicar-con-ejemplo
-- =============================================================================

-- =============================================================================
-- 10. DATOS DE EJEMPLO (solo si la carta está vacía)
-- =============================================================================
insert into public.settings (id, whatsapp, free_from, alias, holder, address_street, address_city,
                             maps_url, instagram, schedule)
values (1, '5493410000000', 30000, 'elgalpon.burgers', 'El Galpón', 'Av. de los Galpones 1234',
        'Rosario, Santa Fe',
        'https://www.google.com/maps/search/?api=1&query=Av.+de+los+Galpones+1234+Rosario',
        'elgalpon.burgers',
        '{"0": [["12:00","15:30"],["19:30","00:30"]], "1": [], "2": [["19:30","00:00"]],
          "3": [["19:30","00:00"]], "4": [["19:30","00:00"]], "5": [["19:30","01:00"]],
          "6": [["19:30","01:00"]]}')
on conflict (id) do nothing;

do $$
begin
  if exists (select 1 from public.products) then
    return;
  end if;

  insert into public.categories (id, name, note, layout, position) values
    ('hamburguesas', 'Hamburguesas', 'Todas salen con papas fritas. Medallones de 150 g hechos a la parrilla.', 'full', 0),
    ('bebidas', 'Bebidas', '', 'compact', 1),
    ('postres', 'Postres', '', 'compact', 2)
  on conflict (id) do nothing;

  insert into public.products (id, category_id, name, description, price, tag, variant_label, position) values
    ('la-galpon', 'hamburguesas', 'La Galpón', 'Cheddar, panceta crocante, cebolla caramelizada y nuestra salsa de la casa.', 12900, 'La de la casa', 'tamaño', 0),
    ('clasica', 'hamburguesas', 'Clásica', 'Queso tybo, lechuga, tomate y mayonesa casera.', 10500, '', 'tamaño', 1),
    ('cheese', 'hamburguesas', 'Cheese', 'Cheddar fundido, pepinos, cebolla picada, ketchup y mostaza.', 10900, '', 'tamaño', 2),
    ('provoleta', 'hamburguesas', 'Provoleta', 'Provoleta a la parrilla, chimichurri, rúcula y tomate.', 13400, 'Nueva', 'tamaño', 3),
    ('completa', 'hamburguesas', 'Completa', 'Jamón, queso tybo, huevo a la plancha, lechuga y tomate.', 13200, '', 'tamaño', 4),
    ('ahumada', 'hamburguesas', 'Ahumada', 'Cheddar, panceta, aros de cebolla y salsa barbacoa ahumada.', 13600, '', 'tamaño', 5),
    ('veggie', 'hamburguesas', 'Veggie', 'Medallón de garbanzos y quinoa, queso tybo, rúcula, tomate y alioli de limón.', 11400, '', 'tamaño', 6),
    ('gaseosa', 'bebidas', 'Gaseosa 500 ml', 'Bien fría.', 2800, '', 'sabor', 0),
    ('agua', 'bebidas', 'Agua mineral 500 ml', 'Para acompañar sin vueltas.', 2200, '', 'tipo', 1),
    ('limonada', 'bebidas', 'Limonada de la casa', 'Limón exprimido, menta y jengibre. 500 ml.', 3900, '', '', 2),
    ('cerveza', 'bebidas', 'Cerveza artesanal en lata', '473 ml de cervecería local. Solo para mayores de 18 años.', 4800, '', 'estilo', 3),
    ('chocotorta', 'postres', 'Chocotorta', 'Galletitas de chocolate, dulce de leche y queso crema. Porción generosa.', 4900, '', '', 0),
    ('flan', 'postres', 'Flan casero', 'Flan de huevo con dulce de leche y crema.', 4200, '', '', 1),
    ('brownie', 'postres', 'Brownie con helado', 'Brownie tibio de chocolate amargo con una bocha de crema americana.', 5400, '', '', 2),
    ('panqueque', 'postres', 'Panqueque con dulce de leche', 'Recién hecho, con azúcar quemada por arriba.', 4400, '', '', 3);

  insert into public.variants (product_id, slug, name, delta, patties, position)
  select b.id, s.slug, s.name, s.delta, s.patties, s.pos
  from (values ('la-galpon'), ('clasica'), ('cheese'), ('provoleta'), ('completa'), ('ahumada')) b(id)
  cross join (values ('simple', 'Simple', 0, 1, 0), ('doble', 'Doble', 2800, 2, 1), ('triple', 'Triple', 5200, 3, 2))
    s(slug, name, delta, patties, pos);

  insert into public.variants (product_id, slug, name, delta, patties, position) values
    ('veggie', 'simple', 'Simple', 0, 1, 0), ('veggie', 'doble', 'Doble', 2800, 2, 1),
    ('gaseosa', 'cola', 'Cola', 0, null, 0), ('gaseosa', 'cola-sin-azucar', 'Cola sin azúcar', 0, null, 1),
    ('gaseosa', 'lima-limon', 'Lima-limón', 0, null, 2), ('gaseosa', 'naranja', 'Naranja', 0, null, 3),
    ('agua', 'sin-gas', 'Sin gas', 0, null, 0), ('agua', 'con-gas', 'Con gas', 0, null, 1),
    ('cerveza', 'golden', 'Golden', 0, null, 0), ('cerveza', 'ipa', 'IPA', 500, null, 1),
    ('cerveza', 'stout', 'Stout', 500, null, 2);

  insert into public.zones (id, name, fee, position) values
    ('centro', 'Centro', 1500, 0), ('pichincha', 'Pichincha', 1500, 1), ('echesortu', 'Echesortu', 2000, 2),
    ('abasto', 'Abasto', 2000, 3), ('barrio-martin', 'Barrio Martin', 2500, 4)
  on conflict (id) do nothing;

  -- Extras (la migración de extras los crea; acá se asegura y se vinculan)
  insert into public.extras (id, name, price, position) values
    ('cheddar-extra', 'Cheddar extra', 900, 0),
    ('panceta-extra', 'Panceta extra', 1500, 1),
    ('huevo', 'Huevo a la plancha', 900, 2),
    ('cebolla-caramelizada', 'Cebolla caramelizada', 800, 3),
    ('papas-cheddar', 'Papas con cheddar y verdeo', 2500, 4),
    ('bocha-helado', 'Bocha de helado', 1800, 5)
  on conflict (id) do nothing;

  insert into public.product_extras (product_id, extra_id)
  select p.id, e.id from public.products p
  cross join (values ('cheddar-extra'), ('panceta-extra'), ('huevo'), ('cebolla-caramelizada'), ('papas-cheddar')) e(id)
  where p.category_id = 'hamburguesas'
  on conflict do nothing;

  insert into public.product_extras (product_id, extra_id)
  select p.id, 'bocha-helado' from public.products p
  where p.id in ('chocotorta', 'flan', 'panqueque')
  on conflict do nothing;

  -- Fotos de ejemplo guardadas en el sitio (assets/img/productos/)
  update public.products set image_url = 'assets/img/productos/' || id || '.jpg' where image_url = '';
end $$;
