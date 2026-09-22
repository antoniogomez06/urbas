# Urbas · Estado del proyecto

Aplicación web para que los vecinos de urbanizaciones reserven pistas e instalaciones comunes.
Repositorio: https://github.com/antoniogomez06/portfolio-urbas

## Stack y servicios

- Next.js 16 (App Router, `proxy.ts` en lugar de middleware), TypeScript, Tailwind, lucide-react, pdf-lib.
- Supabase: proyecto `portfolio-urbas` (ref `uqebulcpndscscpboppq`, región eu-central-1). Auth con Google, Postgres con RLS, Storage (bucket `court-images`), `pg_cron` (borrado diario de la auditoría antigua, ver más abajo — job `prune_audit_log`, visible en `cron.job`, no en el código del repo).
- Despliegue: Vercel, https://portfolio-urbas.vercel.app (desplegado el 21/09/2026 desde `main`; login con Google verificado en producción). Ahora en plan Hobby: pasar a Pro antes de uso comercial y de activar el cron horario.
- Emails: Resend, **pospuesto** (requiere dominio propio verificado; sin él solo envía al propio dueño de la cuenta).

## Roles

| Rol | Cómo se obtiene | Alcance |
| --- | --- | --- |
| SuperAdmin | Asignado por SQL | Todo. Único que concede el rol de administrador de fincas. |
| Administrador de fincas | Lo concede el SuperAdmin por email | Crea y gestiona sus comunidades; nombra presidentes; ve el precio que cobra a cada comunidad. |
| Presidente | Lo nombra el administrador (o SuperAdmin) | Gestiona su comunidad como el administrador, salvo nombrar presidentes, expulsar presidentes y ver precios. Conserva su vista de vecino. |
| Vecino | Se une con el código de 8 caracteres | Reserva pistas, ve sus estadísticas. |

Un usuario puede pertenecer a varias comunidades. Límite de reservas activas y horas mínimas de cancelación configurables por comunidad.

## Facturación (ANUAL)

- Cada administrador tiene un **precio anual por comunidad** acordado con el SuperAdmin (`manager_billing`: precio, día y mes de cobro, inicio de contrato, activo).
- Importe anual = precio × nº de comunidades del administrador.
- Los pagos se registran a mano (`payments`); cada pago cubre un año (`period` = `YYYY-01-01`) y tiene número correlativo. Recibo PDF en `/api/receipts/[id]` (solo SuperAdmin y el propio administrador). Es un justificante de pago, no una factura. Datos del emisor opcionales por variables `RECEIPT_ISSUER_*`.
- Estados: al día, próximo, vence pronto (≤ 30 días), impagado. Avisos en el panel y, cuando haya email, por correo.
- El precio que el administrador cobra a cada comunidad (`community_fees.annual_fee`) es privado: solo administrador y SuperAdmin.

## Funcionalidades hechas

- Autenticación: registro e inicio de sesión con correo y contraseña (nombre, verificación por correo, recuperación de contraseña, reenvío de verificación, mostrar/ocultar contraseña, cambio de nombre y contraseña en Ajustes) y con Google. Detalles y pasos de configuración en `docs/AUTH_SETUP.md`. Mensajes de error por códigos (`lib/auth-messages.ts`), sin texto libre en URLs; respuestas que no revelan si un correo está registrado; al cambiar la contraseña se cierran las otras sesiones.
- Tema claro / oscuro / sistema: selector en Ajustes y botón rápido en la cabecera y en las pantallas de acceso; se guarda en el dispositivo (`components/theme.ts`) y se aplica antes de pintar para evitar parpadeos. El modo oscuro usa la clase `dark` (variante de Tailwind personalizada en `globals.css`).
- Formularios de acceso (`components/AuthForms.tsx`) conservan lo escrito si hay un error (sin poner datos en la URL). Botón "Eliminar mi cuenta" con confirmación por correo.
- Rutas protegidas (`src/proxy.ts`), cabeceras de seguridad (CSP, HSTS…).
- Reservas por franjas fijas por pista, sin solapes (restricción de exclusión en BD), bloqueos temporales (cancelan las reservas afectadas y avisan), horas de descanso por comunidad.
- Tipos de pista con selector agrupado, fotos opcionales.
- Normas de la comunidad (texto que ven los vecinos antes de reservar).
- Lista de espera: en una franja ocupada, "Avisarme"; si se cancela, el vecino recibe una notificación en la app (máx. 10 listas activas por usuario).
- Notificaciones dentro de la app (`/notifications`, campana con contador): franja liberada y reserva cancelada por otra persona.
- Estadísticas del vecino (`/stats`): semana/mes/año/todo, por deporte, excluye barbacoa y sala común.
- Paneles: gestión de comunidad (`/c/[id]/manage`), administrador (`/admin`), SuperAdmin (`/superadmin`).
- Añadir reserva al calendario del móvil: botón "Calendario" en `/dashboard` y en `/c/[id]` que descarga un `.ics` (`/api/calendar/[id]`, `lib/ics.ts`); lo abren Google Calendar, Apple Calendario, Outlook, etc. Es un archivo suelto por reserva: si luego se cancela, no se borra sola del calendario del vecino.
- Foro por comunidad (`/c/[id]/forum`): temas y respuestas para organizar partidos o hablar entre vecinos. Para no romper la privacidad (los vecinos no se ven el nombre real entre sí), cada uno elige un apodo por comunidad (`memberships.forum_nickname`, único, guardado en cada mensaje para que sobreviva a un cambio de apodo), con avatar de iniciales+color (sin foto real: `components/NicknameAvatar.tsx`). El presidente/administrador/superAdmin puede fijar arriba, cerrar y borrar cualquier tema o respuesta; cualquiera borra lo suyo. Sin notificaciones de respuesta ni edición de mensajes (de momento).
- Perfil del vecino en el foro: deporte favorito y una breve bio junto al apodo (`memberships.favorite_sport`, `memberships.bio`), editable en un desplegable de la propia página del foro.
- "Busco compañero de partido": integrado en el propio foro (no es una sección aparte). Un tema puede marcarse opcionalmente con un deporte y una fecha/hora de partido; los demás se apuntan con un botón "Apuntarme" (`forum_signups`) sin tener que responder. Pestaña "Buscar compañero" en el foro para verlas ordenadas por fecha del partido.
- Mensajes privados entre vecinos (`/c/[id]/messages`): de verdad privados — ni el presidente, ni el administrador, ni el superAdmin pueden leerlos, solo los dos participantes (`dm_conversations`, `dm_messages`, sin política de `can_manage` en su RLS). Se identifican por su apodo del foro, nunca el nombre real. Solo se puede escribir a alguien que se ha dejado ver publicando en el foro o en una convocatoria (botón "Mensaje" junto a su nombre): no hay listín de vecinos, así que no se puede localizar a quien no ha publicado nada. Los avisos de mensaje nuevo usan el sistema de notificaciones ya existente (la campana de la cabecera).
- Reserva con invitados: al reservar se indica cuántos acompañan (0–8, columna `reservations.guests`). Solo lo ve el propio vecino y quien gestiona la comunidad; a los demás se les sigue mostrando la franja como "Ocupada" sin más detalle.
- Auditoría por comunidad (`/c/[id]/manage/audit`, botón "Consultar auditoría" en la gestión, visible desde presidente hasta superAdmin): expulsiones, cambios de rol, reservas creadas/canceladas, bloqueos de pista, regeneración del código de acceso y moderación del foro. Se completa con disparadores (triggers) sobre las tablas ya existentes, no tocando cada función una a una. Solo se conservan los **últimos 30 días**: un trabajo programado dentro de la propia base de datos (extensión `pg_cron`, tabla `cron.job`) borra cada noche lo más antiguo, sin depender de que la aplicación esté desplegada ni gastar los cron (limitados) de Vercel.
- Recordatorios por email 24 h antes (opt-in) y avisos de cobro anual: código en `/api/cron/reminders` (cron en `vercel.json`), **sin activar**. Ahora está a diario (`0 8 * * *`) porque el plan Hobby de Vercel no admite crons más frecuentes; con el plan Pro y los emails activos, volver a horario (`0 * * * *`) para que los recordatorios de 24 h lleguen a su hora.

## Móvil y PWA

- Web adaptable, sin descarga. En móvil: barra de navegación inferior fija (`components/Nav.tsx`, con contador de avisos y respeto de la zona segura de iPhone); en escritorio, menú superior con la sección activa resaltada.
- Tablas de administrador y superAdmin se muestran como tarjetas en móvil; botones con área táctil mínima de 40 px; campos a 16 px para que iOS no haga zoom; tarjetas de estadísticas compactas.
- PWA instalable: `app/manifest.ts`, iconos generados por código (`lib/brand.tsx`, `/pwa-icon/192|512`, `icon.tsx`, `apple-icon.tsx`), `public/sw.js` mínimo sin caché a propósito (la app muestra datos privados) y registro en `components/PwaRegister.tsx`. `proxy.ts` deja pasar manifiesto, service worker e iconos sin sesión.
- Verificado con capturas emuladas de 360 y 390 px (sin desbordes) y comprobación de manifiesto/iconos/service worker. Herramienta usada: puppeteer-core con Edge (solo en local, no está en el proyecto).
- Pendiente de ver en un móvil real: pantallas con sesión (gestión de comunidad, paneles admin y superAdmin) y el flujo "Añadir a pantalla de inicio" (requiere HTTPS: tras desplegar).

## Migraciones (`supabase/migrations`)

`0001_init` esquema base, RLS, RPCs · `0002_restrict_member_visibility` privacidad · `0003_features` deportes, descanso, precios, facturación, recordatorios, imágenes · `0004_annual_billing_rules_waitlist` facturación anual, normas, lista de espera, notificaciones, recibos. `0005_delete_account` eliminar la propia cuenta · `0006_forum` foro por comunidad · `0007_audit_log` auditoría (30 días, `pg_cron`) · `0008_reservation_guests` invitados en la reserva · `0009_forum_profile_matchmaking` perfil del foro y "busco compañero" · `0010_direct_messages` mensajes privados. Todas aplicadas en Supabase.

## Decisiones de diseño

- Los vecinos solo ven su propio perfil y membresía; nombres y emails solo los ven quienes gestionan la comunidad.
- El código de acceso solo lo lee quien gestiona (`get_join_code`); se puede regenerar.
- Toda escritura sensible pasa por funciones de Postgres que validan permisos; el rol global no es editable desde el cliente.
- Las horas se calculan en la zona horaria de la comunidad (por defecto Europe/Madrid).
- Pagos manuales; Stripe descartado por ahora. Reservas recurrentes descartadas.

## Pendiente

0. **Móvil / PWA: hecho** (ver abajo). Falta comprobarlo en el móvil real con las pantallas con sesión (no se pudieron abrir en automático por el login de Google) y probar la instalación en HTTPS tras desplegar.
0b. **APLAZADO (decidido, se hará más adelante, antes de lanzar a clientes) — todo esto tiene la misma causa: sin dominio propio verificado, Supabase solo envía correo a miembros de la organización de Supabase, no a los vecinos reales:**
   - **Verificación de email al registrarse**: hoy el enlace de confirmación no le llega a un vecino normal (solo si es miembro de la organización de Supabase). Mientras tanto Google funciona para todos, y se puede desactivar "Confirm email" en Supabase para hacer demos con correo.
   - **Recuperar / cambiar contraseña por email**: el correo de "olvidé mi contraseña" tiene el mismo problema — no llega a un vecino real. (Cambiar la contraseña ya sabiendo la actual, desde Ajustes, sí funciona siempre: no depende de email.)
   - **Notificaciones por email** (recordatorio 24 h antes, franja liberada, reserva cancelada, aviso de cobro anual): el código ya existe (`/api/cron/reminders`) pero estas en concreto usan Resend, no el correo de Supabase, así que además hace falta verificar el dominio en Resend. Hoy solo llegan como notificación dentro de la app (campana).
   - Pasos para arreglarlo todo junto: ver `docs/AUTH_SETUP.md` (activar proveedor Email y confirmación en Supabase, Site URL / Redirect URLs, plantillas de `docs/email-templates/`) y verificar dominio en Resend (variables `RESEND_API_KEY`, `EMAIL_FROM`).
   - Activar el CAPTCHA (Turnstile): implementado pero apagado; el orden importa (clave pública + redespliegue, y luego activarlo en Supabase). Ver `docs/AUTH_SETUP.md`.
   - Política de privacidad (`/privacidad`): es un borrador; completar los datos del responsable y hacerla revisar.
0c. **Migración `0005_delete_account.sql`: aplicada** (21/09/2026) y verificada (función existente, sin permiso para `anon`). Lo siguiente es el despliegue en Vercel.
1. **Emails** (cuando se compre dominio): verificar dominio en Resend, configurar variables, y extender el cron para enviar también el email de cancelación y de franja liberada (hoy solo hay notificación en la app).
2. ~~Desplegar en Vercel y configurar Supabase/Google~~ **Hecho.** Falta: probar en un móvil real la instalación "Añadir a pantalla de inicio" desde la URL de producción.
3. Prueba completa en el navegador con dos cuentas (administrador y vecino) y datos reales. Lo construido hasta ahora está probado a nivel de base de datos, pero no de interfaz.
4. Rellenar `RECEIPT_ISSUER_*` con los datos fiscales reales antes de emitir recibos a clientes.
5. Ideas sin decidir: avisos de fin de contrato, exportar métricas a CSV, notificaciones push del navegador (además de las de dentro de la app, para enterarse sin abrir Urbas), notificaciones de respuestas en el foro, un enlace de calendario suscribible (se actualiza solo con cancelaciones) en vez del `.ics` suelto de hoy, editar el número de invitados sin cancelar la reserva, incidencias de mantenimiento, tablón de documentos y votaciones para el administrador.

## Variables de entorno (ver `.env.example`)

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, y solo servidor: `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `RECEIPT_ISSUER_NAME`, `RECEIPT_ISSUER_TAX_ID`, `RECEIPT_ISSUER_ADDRESS`. Nunca se versionan (`.env*` en `.gitignore`).

## Convenciones

Todo en español de cara al usuario. Proyecto profesional: seguridad y privacidad primero, commits limpios con la identidad privada de GitHub (`190376027+antoniogomez06@users.noreply.github.com`).
