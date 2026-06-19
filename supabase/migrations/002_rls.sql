-- ============================================================
-- Row Level Security
-- ============================================================

alter table businesses enable row level security;
alter table users enable row level security;
alter table monthly_periods enable row level security;
alter table service_costs enable row level security;
alter table business_charges enable row level security;
alter table payments enable row level security;
alter table settings enable row level security;

-- Helper: ¿soy admin?
create or replace function is_admin()
returns boolean language sql stable as $$
  select exists (
    select 1 from users where id = auth.uid() and role = 'admin'
  );
$$;

-- Helper: ¿cuál es mi business_id?
create or replace function my_business_id()
returns uuid language sql stable as $$
  select business_id from users where id = auth.uid();
$$;

-- ============================================================
-- businesses
-- ============================================================
create policy "todos ven negocios activos"
  on businesses for select using (true);

create policy "solo admin edita negocios"
  on businesses for all using (is_admin()) with check (is_admin());

-- ============================================================
-- users
-- ============================================================
create policy "usuario ve su propio perfil"
  on users for select using (id = auth.uid() or is_admin());

create policy "solo admin gestiona usuarios"
  on users for insert with check (is_admin());

create policy "solo admin actualiza usuarios"
  on users for update using (is_admin());

-- ============================================================
-- monthly_periods
-- ============================================================
create policy "todos ven períodos"
  on monthly_periods for select using (true);

create policy "solo admin gestiona períodos"
  on monthly_periods for all using (is_admin()) with check (is_admin());

-- ============================================================
-- service_costs
-- ============================================================
create policy "todos ven servicios"
  on service_costs for select using (true);

create policy "solo admin gestiona servicios"
  on service_costs for all using (is_admin()) with check (is_admin());

-- ============================================================
-- business_charges
-- ============================================================
create policy "ven sus charges o admin"
  on business_charges for select
  using (is_admin() or business_id = my_business_id());

create policy "solo admin escribe charges"
  on business_charges for all using (is_admin()) with check (is_admin());

-- ============================================================
-- payments
-- ============================================================
create policy "ven sus pagos o admin"
  on payments for select
  using (is_admin() or business_id = my_business_id());

create policy "registra pagos propios o admin cualquiera"
  on payments for insert
  with check (is_admin() or business_id = my_business_id());

create policy "solo admin modifica pagos"
  on payments for update using (is_admin());

create policy "solo admin borra pagos"
  on payments for delete using (is_admin());

-- ============================================================
-- settings
-- ============================================================
create policy "todos leen settings"
  on settings for select using (true);

create policy "solo admin edita settings"
  on settings for all using (is_admin()) with check (is_admin());
