# Portfolio Urbas

Aplicación web para que los vecinos de una urbanización reserven las pistas e instalaciones comunes (pádel, tenis, etc.), con paneles de gestión para administradores de fincas y presidentes.

## Roles

| Rol | Alcance | Puede |
| --- | --- | --- |
| **SuperAdmin** | Global | Verlo y gestionarlo todo. Es el único que concede el rol de administrador de fincas. |
| **Administrador de fincas** | Sus comunidades | Crear comunidades, configurar pistas, nombrar presidentes, gestionar vecinos y reservas. |
| **Presidente** | Su comunidad | Gestionar pistas, bloqueos, reservas y vecinos; ver y regenerar el código de acceso. Tiene además su vista de vecino. |
| **Vecino** | Sus comunidades | Unirse con el código y reservar pistas. |

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Supabase: Postgres con Row Level Security, Auth (Google OAuth)

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # completa las variables
npm run dev
```

Variables necesarias (ver `.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clave publishable; nunca uses la `service_role` en el cliente)

## Base de datos

Las migraciones están en [`supabase/migrations`](supabase/migrations). Toda la lógica de escritura sensible (unirse a una comunidad, reservar, cancelar, asignar roles) se ejecuta en funciones de Postgres que validan permisos; las tablas están protegidas con RLS y los clientes no pueden modificar roles directamente.

## Seguridad

- RLS activado en todas las tablas; sin acceso para el rol anónimo.
- El código de acceso de cada comunidad solo lo pueden leer quienes la gestionan.
- Reservas sin solapes garantizadas por una restricción de exclusión en base de datos.
- Cabeceras de seguridad (CSP, HSTS, X-Frame-Options, etc.) configuradas en `next.config.ts`.
- Los secretos no se versionan: `.env*` está en `.gitignore`.
