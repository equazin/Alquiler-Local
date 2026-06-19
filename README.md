# Costos del Local

Aplicación interna para administrar el alquiler, los servicios y los pagos de cuatro negocios que comparten un local.

## Funcionalidades

- Acceso con Supabase Auth y vistas diferenciadas para administrador y negocios.
- Períodos mensuales editables, con cierre, reapertura y reparto histórico congelado.
- Prorrateo automático del alquiler y los servicios.
- Deuda o saldo a favor arrastrado automáticamente en los resúmenes.
- Pagos parciales, comprobantes privados y anulaciones auditables mediante movimientos negativos.
- Alertas de vencimiento y estimación del recargo por mora.
- Dashboard del administrador con cobranza, alertas y gráficos.
- Dashboard de cada negocio con desglose, pagos y últimos seis meses.
- Histórico filtrable por período y negocio.
- Configuración transaccional de porcentajes y edición de los negocios.
- Reportes y exportación a Excel/PDF.
- PWA instalable, diseño mobile-first y funcionamiento offline del shell de la aplicación.

Los emails y recordatorios automáticos no están implementados.

## Stack

- React 18, TypeScript y Vite
- Tailwind CSS y componentes Radix/shadcn-style
- Supabase Auth, Postgres, RLS y Storage
- TanStack Query, React Hook Form y Zod
- Recharts, ExcelJS y jsPDF
- Vitest y ESLint

## Desarrollo local

```bash
npm install
cp .env.example .env
npm run dev
```

Variables requeridas:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
```

Comandos de validación:

```bash
npm run lint
npm test
npm run build
npm run check
```

## Configuración de Supabase

Crear un proyecto y ejecutar en orden:

1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_rls.sql`
3. `supabase/migrations/003_storage.sql`
4. `supabase/migrations/004_hardening_and_workflows.sql`
5. `supabase/seed.sql`

La migración 004 también actualiza instalaciones existentes: corrige los helpers RLS, limita comprobantes, vuelve inmutables los períodos cerrados y agrega las funciones transaccionales.

### Usuarios

Crear las cuentas desde Supabase Authentication. Después asociarlas con el perfil interno:

```sql
insert into public.users (id, business_id, role, full_name, email)
values (
  '<uuid-auth-admin>',
  (select id from public.businesses where name = 'Bartez Tecnología'),
  'admin',
  'Nico Benitez',
  'admin@ejemplo.com'
);

insert into public.users (id, business_id, role, full_name, email)
values (
  '<uuid-auth-negocio>',
  (select id from public.businesses where name = 'Mauan Construcciones'),
  'business',
  'Responsable Mauan',
  'mauan@ejemplo.com'
);
```

Repetir el segundo bloque para los demás responsables. No se deben guardar contraseñas ni service-role keys en el repositorio.

## Reglas principales

- Los porcentajes activos deben sumar 100%; se actualizan en una sola transacción.
- El porcentaje aplicado se congela al crear el período y no altera históricos.
- Un período cerrado no admite servicios, pagos ni modificaciones hasta ser reabierto.
- Los pagos no se editan ni eliminan. El administrador los anula generando un movimiento inverso con motivo.
- Los comprobantes aceptan JPG, PNG, WebP o PDF, hasta 10 MB.
- Cada negocio solo consulta sus cargos, pagos y comprobantes; el administrador consulta todo.

## Deploy en GitHub Pages

El workflow `.github/workflows/pages.yml` valida y publica automáticamente la aplicación. Requiere estos secretos del repositorio:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

La aplicación se compila con base `/Alquiler-Local/` y queda disponible en:

`https://equazin.github.io/Alquiler-Local/`

En Supabase Auth se debe agregar ese dominio a las URLs permitidas.

## CI

`.github/workflows/ci.yml` ejecuta lint, tests y build en cada pull request y push a `main`.
