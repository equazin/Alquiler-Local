-- ============================================================
-- Seed inicial
-- ============================================================

insert into settings (id, current_total_rent, payment_due_day, late_fee_percentage)
values (1, 1600000, 5, 0.05)
on conflict (id) do nothing;

insert into businesses (name, responsible_name, percentage, color) values
  ('Bartez Tecnología', 'Nico', 0.25, '#1F4D2E'),
  ('Mauan Construcciones', 'Tío', 0.30, '#b45309'),
  ('Dojo de Karate', 'Sensei', 0.30, '#1e40af'),
  ('Bioproductos SRL', 'Papá', 0.15, '#6d28d9')
on conflict do nothing;

-- Para crear los usuarios:
-- 1. Crear el auth.user desde el panel de Supabase (Authentication > Add user)
-- 2. Ejecutar manualmente:
--
-- insert into users (id, business_id, role, full_name, email) values
--   ('<uuid-de-auth>', null, 'admin', 'Nico Benitez', 'nicopbenitez84@gmail.com');
--
-- Y para business users, con el business_id correspondiente y role='business'.
