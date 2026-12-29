# Urbas

Reserva de pistas y zonas comunes para urbanizaciones. Los vecinos ven qué hay libre y reservan desde el móvil; el presidente o el administrador de fincas ponen los horarios, las normas y los bloqueos, y llevan las cuentas.

**Demo: [portfolio-urbas.vercel.app](https://portfolio-urbas.vercel.app)**. No hace falta registrarse: en la pantalla de acceso puedes entrar como vecina, como presidente o como administradora de fincas. Son datos inventados y se restauran solos cada hora, así que toca lo que quieras.

![Reservar una pista](docs/capturas/reservar.webp)

| Panel de la administradora | En el móvil |
| --- | --- |
| ![Panel con ocupación, ingresos y reservas por día](docs/capturas/administracion.webp) | ![Reservar desde el móvil en modo oscuro](docs/capturas/movil.webp) |

## Qué hace

- **Reservas por franjas**, con horario, duración y horas de descanso de cada pista. Dos personas nunca pueden quedarse con la misma franja, aunque pulsen a la vez.
- **Lista de espera**: si una franja está ocupada, «Avisarme» manda un aviso cuando alguien cancela.
- **Foro de cada comunidad**, con apodos, búsqueda de compañero de partido y mensajes privados.
- **Estadísticas** de horas jugadas por deporte y por mes.
- **Gestión**: pistas, bloqueos por obras, vecinos, normas y un registro de quién ha hecho qué en los últimos 30 días.
- **Cobros**: precio anual por comunidad, pagos, impagos y recibos en PDF.
- Se instala en el móvil como una app, tiene modo oscuro y las reservas se pueden pasar al calendario.

Aparte, en [urbas-asistente](https://github.com/antoniogomez06/urbas-asistente) hay un chat que responde sobre las normas de la comunidad y prepara reservas.

## Cómo está hecho

| | |
| --- | --- |
| Web | Next.js 16 (App Router y Server Actions), React 19, TypeScript, Tailwind CSS 4 |
| Datos | PostgreSQL en Supabase: seguridad por filas (RLS), funciones en PL/pgSQL, disparadores y tareas con `pg_cron` |
| Acceso | Supabase Auth, con correo y contraseña o con Google |
| Pruebas | Vitest para el código y pgTAP para la base de datos, en GitHub Actions |
| Despliegue | Vercel |

Las reglas importantes viven en la base de datos, no en la web. Una reserva no es un `insert`: es una función que comprueba que eres de la comunidad, que la franja existe, que no cae en horas de descanso y que no te pasas del límite. La tabla ni siquiera admite escrituras directas, así que llamar a la API por tu cuenta no sirve para saltarse nada.

En [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) están el modelo de datos, los permisos de cada papel y el porqué de las decisiones.

### Problemas que tuvieron su miga

- **Dos reservas a la vez.** Mirar si está libre y luego insertar no basta: entre una cosa y la otra puede colarse otro vecino. Lo resuelve una restricción de exclusión de Postgres sobre el intervalo de tiempo ([0001_init.sql](supabase/migrations/0001_init.sql)).
- **El límite de reservas por vecino** tenía el mismo problema: con cuatro peticiones simultáneas y un límite de una, entraban las cuatro. Ahora se hacen de una en una por persona ([0013_quiet_hours_check.sql](supabase/migrations/0013_quiet_hours_check.sql)).
- **El cambio de hora.** Una reserva de las 9:00 tiene que seguir siendo a las 9:00 el último domingo de marzo. Las horas se guardan en UTC y se calculan en la zona horaria de cada comunidad ([time.ts](src/lib/time.ts)).
- **Un error que encontraron los tests.** Una migración había rehecho la función de reservar sin la comprobación de las horas de descanso. En la web no se notaba, porque esas franjas no salen, pero la base de datos las dejaba pasar.

## Probarlo en local

Hace falta Node 22 y Docker (para la base de datos).

```bash
npm install
npx supabase start           # base de datos con las migraciones y la demo
cp .env.example .env.local   # pon la URL y la clave pública que da `npx supabase status`
npm run dev
```

```bash
npm test           # código
npm run test:db    # base de datos: reservas, permisos y borrado de cuentas
```

## Estado

Funciona, pero no está en uso en ninguna comunidad real. Lo que falta es enviar correos (recordatorios y verificación de cuentas): el código está hecho, pero necesita un dominio propio. Mientras tanto los avisos llegan dentro de la app.

## In English

Urbas lets residents of a housing development book shared courts and spaces, and gives the community president and the property manager the tools to run it. Next.js 16 and TypeScript on top of PostgreSQL (Supabase): booking rules, permissions and overlap checks are enforced in the database with row-level security, PL/pgSQL functions and an exclusion constraint. Unit tests with Vitest and database tests with pgTAP run on every push. The [demo](https://portfolio-urbas.vercel.app) needs no sign-up.

---

El código está publicado para que se pueda leer y valorar. Si quieres usarlo para algo, escríbeme.
