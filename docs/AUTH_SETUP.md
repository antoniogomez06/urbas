# Autenticación: configuración en Supabase

El código ya soporta registro e inicio de sesión con correo y contraseña, verificación por correo,
recuperación de contraseña y Google. Falta ajustar el proyecto de Supabase (no se puede hacer desde el código).

## 1. Proveedor de correo y verificación

Supabase → **Authentication → Sign In / Providers → Email**:

- **Enable Email provider**: activado.
- **Confirm email**: activado (es lo que exige verificar el correo antes de entrar).
- **Minimum password length**: 8 (el código también lo exige).
- Contraseña con letras y números: opcional aquí, ya se valida en la app.

## 2. URLs

**Authentication → URL Configuration**:

- **Site URL**: en local `http://localhost:3000`; en producción `https://tu-dominio`.
- **Redirect URLs**: añade `http://localhost:3000/**` y, al desplegar, `https://tu-dominio/**`.

Y en `.env.local` / Vercel: `NEXT_PUBLIC_SITE_URL` con esa misma URL.

## 3. Plantillas de correo (en español)

**Authentication → Emails → Templates**. Pega el contenido de:

| Plantilla de Supabase | Archivo |
| --- | --- |
| Confirm signup | `docs/email-templates/confirmar-cuenta.html` |
| Reset password | `docs/email-templates/recuperar-contrasena.html` |

Las plantillas usan enlaces `…/auth/confirm?token_hash=…` (funcionan aunque el usuario abra el correo en otro dispositivo).
Si no las cambias, también funciona con las plantillas por defecto de Supabase, pero en inglés.

## 4. Envío de correos: limitación importante

El envío de correos que incluye Supabase por defecto es solo para pruebas: según su documentación
solo entrega a miembros de tu organización y tiene un límite muy bajo por hora. Para que los vecinos
reciban el correo de verificación hace falta un **SMTP propio** (Authentication → Emails → SMTP Settings),
por ejemplo Resend, con un **dominio verificado**. Es el mismo pendiente que los recordatorios por correo.

Mientras no haya dominio:

- **Google** funciona para todo el mundo (Google ya verifica el correo).
- Para probar el registro con correo, usa tu propio email (el de la cuenta de Supabase) u otros de tu organización.
- Para una demo con terceros puedes **desactivar temporalmente "Confirm email"**: el registro entra directo, sin correo.
  Vuelve a activarlo antes de lanzar.

## 5. CAPTCHA (Cloudflare Turnstile) — opcional, recomendado en producción

El código ya lo soporta en registro, inicio de sesión, recuperación de contraseña, reenvío de verificación y cambio de contraseña. Solo actúa si defines la clave.

**Orden importante** (si lo haces al revés, nadie podrá entrar):

1. En Cloudflare (dash.cloudflare.com → Turnstile, es gratis) crea un widget y añade tus dominios (`localhost` para desarrollo y tu dominio de producción). Copia la **Site key** y la **Secret key**.
2. Pon la Site key en `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (en `.env.local` y en Vercel) y **redespliega** (es una variable pública que se incrusta al compilar).
3. Solo entonces, en Supabase → **Authentication → Attack Protection**, activa CAPTCHA, elige Turnstile y pega la Secret key.

Para desarrollar sin bloqueos, Cloudflare ofrece claves de prueba que siempre pasan (documentadas en su sección de "testing"). Si algún día desactivas el CAPTCHA en Supabase, quita también la variable.

## 6. Eliminar cuenta

El botón "Eliminar mi cuenta" (Ajustes) llama a la función SQL `delete_my_account`, definida en `supabase/migrations/0005_delete_account.sql`.
**Hay que ejecutar ese archivo una vez** en Supabase (SQL Editor). Hasta entonces el botón mostrará un error genérico.
La función se niega a borrar superAdmins, administradores con comunidades a su cargo y cuentas con pagos registrados.

## 7. Seguridad recomendada

- **Authentication → Rate Limits**: revisa los límites de registro e inicio de sesión.
- **Leaked password protection** (comprobación contra contraseñas filtradas): disponible en planes de pago de Supabase.
