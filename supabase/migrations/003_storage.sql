-- ============================================================
-- Storage: bucket receipts (comprobantes de pago)
-- ============================================================

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

-- Solo usuarios autenticados pueden ver comprobantes.
-- El control granular (un negocio solo ve los suyos) se hace por nombre de archivo:
-- usamos prefijos `{business_id}/{payment_id}.{ext}`.

drop policy if exists "leer comprobantes propios o admin" on storage.objects;
create policy "leer comprobantes propios o admin"
on storage.objects for select
to authenticated
using (
  bucket_id = 'receipts'
  and (
    is_admin()
    or (storage.foldername(name))[1] = my_business_id()::text
  )
);

drop policy if exists "subir comprobantes propios o admin" on storage.objects;
create policy "subir comprobantes propios o admin"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'receipts'
  and (
    is_admin()
    or (storage.foldername(name))[1] = my_business_id()::text
  )
);

drop policy if exists "borrar comprobantes solo admin" on storage.objects;
create policy "borrar comprobantes solo admin"
on storage.objects for delete
to authenticated
using (bucket_id = 'receipts' and is_admin());
