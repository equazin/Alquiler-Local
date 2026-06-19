-- ============================================================
-- Sistema de costos del local — Schema inicial
-- ============================================================

create extension if not exists "uuid-ossp";

-- ============================================================
-- businesses
-- ============================================================
create table if not exists businesses (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  responsible_name text not null,
  percentage numeric(5,4) not null check (percentage > 0 and percentage <= 1),
  color text not null default '#1F4D2E',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================
-- users (extiende auth.users)
-- ============================================================
create type user_role as enum ('admin', 'business');

create table if not exists users (
  id uuid primary key references auth.users(id) on delete cascade,
  business_id uuid references businesses(id) on delete set null,
  role user_role not null default 'business',
  full_name text not null,
  email text not null unique,
  created_at timestamptz not null default now()
);

-- ============================================================
-- monthly_periods
-- ============================================================
create type period_status as enum ('open', 'closed');

create table if not exists monthly_periods (
  id uuid primary key default uuid_generate_v4(),
  year int not null check (year >= 2024),
  month int not null check (month between 1 and 12),
  total_rent numeric(12,2) not null check (total_rent >= 0),
  status period_status not null default 'open',
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (year, month)
);

-- ============================================================
-- service_costs
-- ============================================================
create type service_type as enum (
  'luz','agua','gas','internet','expensas','abl','tgi','api','otro'
);

create table if not exists service_costs (
  id uuid primary key default uuid_generate_v4(),
  period_id uuid not null references monthly_periods(id) on delete cascade,
  service_type service_type not null,
  description text,
  total_amount numeric(12,2) not null check (total_amount >= 0),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_service_costs_period on service_costs(period_id);

-- ============================================================
-- business_charges (lo que cada negocio debe en cada período)
-- ============================================================
create table if not exists business_charges (
  id uuid primary key default uuid_generate_v4(),
  period_id uuid not null references monthly_periods(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  rent_amount numeric(12,2) not null default 0,
  services_amount numeric(12,2) not null default 0,
  total_due numeric(12,2) not null default 0,
  generated_at timestamptz not null default now(),
  unique (period_id, business_id)
);

create index if not exists idx_business_charges_period on business_charges(period_id);
create index if not exists idx_business_charges_business on business_charges(business_id);

-- ============================================================
-- payments
-- ============================================================
create table if not exists payments (
  id uuid primary key default uuid_generate_v4(),
  period_id uuid not null references monthly_periods(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  amount numeric(12,2) not null,
  payment_date date not null default current_date,
  payment_method text not null check (payment_method in ('transferencia','efectivo','cheque','otro')),
  notes text,
  receipt_url text,
  registered_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_period on payments(period_id);
create index if not exists idx_payments_business on payments(business_id);

-- ============================================================
-- settings (single row)
-- ============================================================
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  current_total_rent numeric(12,2) not null default 1600000,
  payment_due_day int not null default 5 check (payment_due_day between 1 and 28),
  late_fee_percentage numeric(5,4) not null default 0.05,
  notification_emails text[] not null default '{}'::text[]
);

-- ============================================================
-- Función: recalcular business_charges de un período
-- ============================================================
create or replace function recalculate_period_charges(p_period_id uuid)
returns void language plpgsql as $$
declare
  v_total_rent numeric;
  v_total_services numeric;
  b record;
begin
  select total_rent into v_total_rent
  from monthly_periods where id = p_period_id;

  select coalesce(sum(total_amount),0) into v_total_services
  from service_costs where period_id = p_period_id;

  for b in select id, percentage from businesses where active = true loop
    insert into business_charges (period_id, business_id, rent_amount, services_amount, total_due)
    values (
      p_period_id,
      b.id,
      round(v_total_rent * b.percentage, 2),
      round(v_total_services * b.percentage, 2),
      round((v_total_rent + v_total_services) * b.percentage, 2)
    )
    on conflict (period_id, business_id) do update set
      rent_amount = excluded.rent_amount,
      services_amount = excluded.services_amount,
      total_due = excluded.total_due,
      generated_at = now();
  end loop;
end;
$$;

-- Trigger: cuando se crea un período, generar charges
create or replace function trg_period_created()
returns trigger language plpgsql as $$
begin
  perform recalculate_period_charges(new.id);
  return new;
end;
$$;

drop trigger if exists on_period_created on monthly_periods;
create trigger on_period_created
  after insert on monthly_periods
  for each row execute function trg_period_created();

-- Trigger: cuando cambia total_rent, recalcular
create or replace function trg_period_updated()
returns trigger language plpgsql as $$
begin
  if new.total_rent <> old.total_rent and new.status = 'open' then
    perform recalculate_period_charges(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists on_period_updated on monthly_periods;
create trigger on_period_updated
  after update on monthly_periods
  for each row execute function trg_period_updated();

-- Trigger: cuando cambian servicios, recalcular charges del período
create or replace function trg_services_changed()
returns trigger language plpgsql as $$
declare
  v_pid uuid;
begin
  v_pid := coalesce(new.period_id, old.period_id);
  perform recalculate_period_charges(v_pid);
  return coalesce(new, old);
end;
$$;

drop trigger if exists on_service_inserted on service_costs;
create trigger on_service_inserted
  after insert or update or delete on service_costs
  for each row execute function trg_services_changed();
