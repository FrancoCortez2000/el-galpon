-- =============================================================================
-- EL GALPÓN — FOTOS DE PRODUCTOS
-- -----------------------------------------------------------------------------
-- Carpeta pública "fotos" en Storage: cualquiera las ve, solo un admin sube.
-- =============================================================================

-- =============================================================================
-- 9. FOTOS DE PRODUCTOS (Storage)
-- -----------------------------------------------------------------------------
-- Carpeta pública "fotos": cualquiera puede verlas; solo un admin las sube.
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do update set public = true;

drop policy if exists "galpon_fotos_subir" on storage.objects;
drop policy if exists "galpon_fotos_cambiar" on storage.objects;
drop policy if exists "galpon_fotos_borrar" on storage.objects;

create policy "galpon_fotos_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.is_admin());
create policy "galpon_fotos_cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and public.is_admin())
  with check (bucket_id = 'fotos' and public.is_admin());
create policy "galpon_fotos_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.is_admin());
