# Urbas · Estado del proyecto

Aplicación web para que los vecinos de urbanizaciones reserven pistas e instalaciones comunes.
Repositorio: https://github.com/antoniogomez06/portfolio-urbas

## Stack y servicios

- Next.js 16 (App Router, `proxy.ts` en lugar de middleware), TypeScript, Tailwind, lucide-react.
- Supabase: proyecto `portfolio-urbas` (ref `uqebulcpndscscpboppq`, región eu-central-1). Auth con Google, Postgres con RLS, Storage (bucket `court-images`).
- Despliegue previsto: Vercel (plan Pro por uso comercial). Aún no desplegado.
- Emails: Resend, **pendiente** (requiere dominio propio verificado; sin él solo envía al propio dueño de la cuenta).

## Roles

| Rol | Cómo se obtiene | Alcance |
| --- | --- | --- |
| SuperAdmin | Asignado por SQL | Todo. Único que concede el rol de administrador de fincas. |
| Administrador de fincas | Lo concede el SuperAdmin por email | Crea y gestiona sus comunidades; nombra presidentes; ve el precio que cobra a cada comunidad. |
| Presidente | Lo nombra el administrador (o SuperAdmin) | Gestiona su comunidad como el administrador, salvo nombrar presidentes, expulsar presidentes y ver precios. Conserva su vista de vecino. |
| Vecino | Se une con el código de 8 caracteres | Reserva pistas, ve sus estadísticas. |

Un usuario puede pertenecer a varias comunidades. Límite de reservas activas y horas mínimas de cancelación configurables por comunidad.

## Funcionalidades hechas

- Login con Google, rutas protegidas (`src/proxy.ts`), cabeceras de seguridad (CSP, HSTS…).
- Reservas por franjas fijas por pista, sin solapes (restricción de exclusión en BD), bloqueos temporales, horas de descanso por comunidad.
- Tipos de pista con selector agrupado (pádel, tenis, fútbol, barbacoa, sala común…), fotos opcionales.
- Estadísticas del vecino (`/stats`): semana/mes/año/todo, por deporte, excluye barbacoa y sala común.
- Panel de gestión de comunidad (`/c/[id]/manage`), panel del administrador (`/admin`), panel SuperAdmin (`/superadmin`).
- Facturación: precio por comunidad al mes acordado con cada administrador (tabla `manager_billing`), pagos registrados a mano (`payments`), MRR, impagos, avisos. Precio que el administrador cobra a cada comunidad en `community_fees` (solo administrador y SuperAdmin).
- Recordatorios por email 24 h antes (opt-in) y avisos de pago: código hecho en `/api/cron/reminders` (cron horario en `vercel.json`), **sin activar**.

## Migraciones (`supabase/migrations`)

`0001_init.sql` esquema base, RLS y RPCs · `0002_restrict_member_visibility.sql` privacidad de vecinos · `0003_features.sql` deportes, descanso, precios, facturación, recordatorios, imágenes. Las tres ya están aplicadas en Supabase.

## Decisiones de diseño

- Los vecinos solo ven su propio perfil; nombres y emails solo los ven quienes gestionan la comunidad.
- El código de acceso solo lo lee quien gestiona (función `get_join_code`); se puede regenerar.
- Toda escritura sensible pasa por funciones de Postgres que validan permisos; el rol global no es editable desde el cliente.
- Las horas se calculan en la zona horaria de la comunidad (por defecto Europe/Madrid).
- Pagos manuales de momento; Stripe descartado por ahora.

## Pendiente (acordado)

1. Avisar por email al vecino cuando se cancela su reserva (p. ej. por un bloqueo). *Depende del dominio de email.*
2. Lista de espera para franjas ocupadas, con aviso si se libera.
3. Normas de la comunidad visibles antes de reservar.
4. Recibos en PDF por cada pago registrado.
5. Activar emails: comprar dominio, verificarlo en Resend y configurar variables.
6. Desplegar en Vercel y añadir la URL de producción a Supabase (Redirect URLs) y a Google (orígenes y redirecciones autorizadas).
7. Prueba completa con dos cuentas (administrador y vecino) y datos reales.

Descartado: reservas recurrentes, cobro con Stripe (por ahora).

## Variables de entorno (ver `.env.example`)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, y solo servidor: `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`. Nunca se versionan (`.env*` en `.gitignore`).

## Convenciones

Todo en español de cara al usuario. Proyecto profesional: seguridad y privacidad primero, commits limpios con la identidad privada de GitHub (`190376027+antoniogomez06@users.noreply.github.com`).
