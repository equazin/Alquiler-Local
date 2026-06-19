-- Seguridad, integridad y flujos operativos.
-- Ejecutar después de 001_init.sql, 002_rls.sql y 003_storage.sql.

-- Los cargos conservan el porcentaje con el que fueron creados. Cambiar el
-- reparto desde Configuración afecta únicamente a períodos nuevos.
alter table public.business_charges
  add column if not exists percentage_applied numeric(5,4);

update public.business_charges c
set percentage_applied = case
  when p.total_rent > 0 then round(c.rent_amount / p.total_rent, 4)
  else b.percentage
end
from public.monthly_periods p, public.businesses b
where c.period_id = p.id
  and c.business_id = b.id
  and c.percentage_applied is null;

alter table public.business_charges
  alter column percentage_applied set not null;

alter table public.business_charges
  drop constraint if exists business_charges_percentage_applied_check;
alter table public.business_charges
  add constraint business_charges_percentage_applied_check
  check (percentage_applied > 0 and percentage_applied <= 1);

alter table public.payments
  add column if not exists reversal_of uuid references public.payments(id);

create unique index if not exists idx_payments_single_reversal
  on public.payments(reversal_of)
  where reversal_of is not null;

create index if not exists idx_users_business on public.users(business_id);
create index if not exists idx_service_costs_created_by on public.service_costs(created_by);
create index if not exists idx_payments_registered_by on public.payments(registered_by);

-- Helpers RLS sin recursión. El search_path vacío evita object shadowing.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.my_business_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select business_id
  from public.users
  where id = (select auth.uid());
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.my_business_id() from public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_business_id() to authenticated;

-- Recalcula usando el porcentaje congelado del período.
create or replace function public.recalculate_period_charges(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total_rent numeric;
  v_total_services numeric;
  b record;
  v_percentage numeric(5,4);
begin
  select total_rent into v_total_rent
  from public.monthly_periods where id = p_period_id;

  if v_total_rent is null then
    raise exception 'Período inexistente';
  end if;

  select coalesce(sum(total_amount), 0) into v_total_services
  from public.service_costs where period_id = p_period_id;

  for b in select id, percentage from public.businesses where active = true loop
    select percentage_applied into v_percentage
    from public.business_charges
    where period_id = p_period_id and business_id = b.id;

    v_percentage := coalesce(v_percentage, b.percentage);

    insert into public.business_charges (
      period_id, business_id, percentage_applied,
      rent_amount, services_amount, total_due
    ) values (
      p_period_id, b.id, v_percentage,
      round(v_total_rent * v_percentage, 2),
      round(v_total_services * v_percentage, 2),
      round((v_total_rent + v_total_services) * v_percentage, 2)
    )
    on conflict (period_id, business_id) do update set
      percentage_applied = excluded.percentage_applied,
      rent_amount = excluded.rent_amount,
      services_amount = excluded.services_amount,
      total_due = excluded.total_due,
      generated_at = now();
  end loop;
end;
$$;

revoke all on function public.recalculate_period_charges(uuid) from public;

-- Un período cerrado es inmutable hasta que el admin lo reabra.
create or replace function public.guard_period_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'closed' then
      raise exception 'Reabrí el período antes de eliminarlo';
    end if;
    return old;
  end if;

  if old.status = 'closed' and new.status = 'closed' and new is distinct from old then
    raise exception 'El período está cerrado';
  end if;

  if old.status = 'open' and new.status = 'closed' then
    new.closed_at := now();
  elsif old.status = 'closed' and new.status = 'open' then
    new.closed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_monthly_period_state on public.monthly_periods;
create trigger guard_monthly_period_state
  before update or delete on public.monthly_periods
  for each row execute function public.guard_period_state();

create or replace function public.guard_open_period_child()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_period_id uuid;
  v_status public.period_status;
begin
  v_period_id := case when tg_op = 'DELETE' then old.period_id else new.period_id end;
  select status into v_status from public.monthly_periods where id = v_period_id;
  if v_status is distinct from 'open'::public.period_status then
    raise exception 'El período está cerrado';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists guard_service_open_period on public.service_costs;
create trigger guard_service_open_period
  before insert or update or delete on public.service_costs
  for each row execute function public.guard_open_period_child();

drop trigger if exists guard_payment_open_period on public.payments;
create trigger guard_payment_open_period
  before insert on public.payments
  for each row execute function public.guard_open_period_child();

-- Los pagos no se editan ni eliminan: se compensan con una anulación.
create or replace function public.guard_payment_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Los pagos son inmutables; registrá una anulación';
end;
$$;

drop trigger if exists guard_payment_immutable on public.payments;
create trigger guard_payment_immutable
  before update or delete on public.payments
  for each row execute function public.guard_payment_immutable();

alter table public.payments
  drop constraint if exists payments_amount_nonzero;
alter table public.payments
  add constraint payments_amount_nonzero check (amount <> 0);

create or replace function public.reverse_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_original public.payments;
  v_reversal public.payments;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede anular pagos';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Indicá el motivo de la anulación';
  end if;

  select * into v_original from public.payments where id = p_payment_id;
  if v_original.id is null then raise exception 'Pago inexistente'; end if;
  if v_original.amount <= 0 then raise exception 'No se puede anular una anulación'; end if;

  insert into public.payments (
    period_id, business_id, amount, payment_date, payment_method,
    notes, registered_by, reversal_of
  ) values (
    v_original.period_id, v_original.business_id, -v_original.amount,
    current_date, v_original.payment_method,
    'ANULACIÓN: ' || trim(p_reason), (select auth.uid()), v_original.id
  ) returning * into v_reversal;

  return v_reversal;
end;
$$;

revoke all on function public.reverse_payment(uuid, text) from public;
grant execute on function public.reverse_payment(uuid, text) to authenticated;

-- Actualización atómica del reparto. Recibe { business_uuid: porcentaje_decimal }.
create or replace function public.update_business_percentages(p_percentages jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
  v_expected int;
  v_sum numeric;
begin
  if not public.is_admin() then raise exception 'Solo administrador'; end if;
  if jsonb_typeof(p_percentages) <> 'object' then raise exception 'Formato inválido'; end if;

  perform 1 from public.businesses where active for update;
  select count(*) into v_expected from public.businesses where active;

  select count(*), sum(value::numeric)
  into v_count, v_sum
  from jsonb_each_text(p_percentages);

  if v_count <> v_expected then raise exception 'Debés informar todos los negocios activos'; end if;
  if abs(v_sum - 1) > 0.0001 then raise exception 'Los porcentajes deben sumar 100%%'; end if;
  if exists (select 1 from jsonb_each_text(p_percentages) where value::numeric <= 0 or value::numeric > 1) then
    raise exception 'Cada porcentaje debe estar entre 0 y 100%%';
  end if;
  if exists (
    select 1 from jsonb_each_text(p_percentages) p
    left join public.businesses b on b.id::text = p.key and b.active
    where b.id is null
  ) then raise exception 'Negocio inválido'; end if;

  update public.businesses b
  set percentage = p.value::numeric
  from jsonb_each_text(p_percentages) p
  where b.id::text = p.key;
end;
$$;

revoke all on function public.update_business_percentages(jsonb) from public;
grant execute on function public.update_business_percentages(jsonb) to authenticated;

-- Activa/desactiva un negocio y normaliza el reparto futuro entre los activos.
create or replace function public.set_business_active(p_business_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sum numeric;
begin
  if not public.is_admin() then raise exception 'Solo administrador'; end if;
  perform 1 from public.businesses for update;
  if not exists (select 1 from public.businesses where id = p_business_id) then raise exception 'Negocio inexistente'; end if;
  if not p_active and (select count(*) from public.businesses where active and id <> p_business_id) = 0 then
    raise exception 'Debe quedar al menos un negocio activo';
  end if;
  update public.businesses set active = p_active where id = p_business_id;
  select sum(percentage) into v_sum from public.businesses where active;
  update public.businesses set percentage = round(percentage / v_sum, 4) where active;
  update public.businesses
  set percentage = percentage + (1 - (select sum(percentage) from public.businesses where active))
  where id = (select id from public.businesses where active order by percentage desc, id limit 1);
end;
$$;

revoke all on function public.set_business_active(uuid, boolean) from public;
grant execute on function public.set_business_active(uuid, boolean) to authenticated;

-- Políticas explícitas para usuarios autenticados.
drop policy if exists "todos ven negocios activos" on public.businesses;
drop policy if exists "solo admin edita negocios" on public.businesses;
create policy "autenticados ven negocios activos" on public.businesses
  for select to authenticated using (active or public.is_admin());
create policy "solo admin edita negocios" on public.businesses
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "usuario ve su propio perfil" on public.users;
drop policy if exists "solo admin gestiona usuarios" on public.users;
drop policy if exists "solo admin actualiza usuarios" on public.users;
create policy "usuario ve su perfil" on public.users
  for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "solo admin crea usuarios" on public.users
  for insert to authenticated with check (public.is_admin());
create policy "solo admin actualiza usuarios" on public.users
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "todos ven períodos" on public.monthly_periods;
drop policy if exists "solo admin gestiona períodos" on public.monthly_periods;
create policy "autenticados ven períodos" on public.monthly_periods
  for select to authenticated using (true);
create policy "solo admin gestiona períodos" on public.monthly_periods
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "todos ven servicios" on public.service_costs;
drop policy if exists "solo admin gestiona servicios" on public.service_costs;
create policy "autenticados ven servicios" on public.service_costs
  for select to authenticated using (true);
create policy "solo admin gestiona servicios" on public.service_costs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ven sus charges o admin" on public.business_charges;
drop policy if exists "solo admin escribe charges" on public.business_charges;
create policy "ven sus cargos o admin" on public.business_charges
  for select to authenticated using (public.is_admin() or business_id = public.my_business_id());
create policy "solo admin escribe cargos" on public.business_charges
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ven sus pagos o admin" on public.payments;
drop policy if exists "registra pagos propios o admin cualquiera" on public.payments;
drop policy if exists "solo admin modifica pagos" on public.payments;
drop policy if exists "solo admin borra pagos" on public.payments;
create policy "ven sus pagos o admin" on public.payments
  for select to authenticated using (public.is_admin() or business_id = public.my_business_id());
create policy "registra pagos propios o admin" on public.payments
  for insert to authenticated with check (
    registered_by = (select auth.uid())
    and (public.is_admin() or business_id = public.my_business_id())
    and (amount > 0 or public.is_admin())
  );

drop policy if exists "todos leen settings" on public.settings;
drop policy if exists "solo admin edita settings" on public.settings;
create policy "autenticados leen settings" on public.settings
  for select to authenticated using (true);
create policy "solo admin edita settings" on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Límites defensivos de comprobantes: 10 MB e imagen/PDF.
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf']
where id = 'receipts';
