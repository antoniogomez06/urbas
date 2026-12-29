# Configurar el acceso

La web admite correo y contraseña (con verificación y recuperación) y Google. En local no hay que tocar nada: `npx supabase start` lo deja listo. Para un proyecto de Supabase en la nube faltan unos ajustes que no se pueden hacer desde el código.

## Correo y contraseña

En **Authentication → Sign In / Providers → Email**: proveedor activado, *Confirm email* activado y longitud mínima de 8 caracteres. Que la contraseña lleve letras y números lo comprueba la web.

## Direcciones

En **Authentication → URL Configuration**:

- *Site URL*: la de producción.
- *Redirect URLs*: `http://localhost:3000/**` y la de producción acabada en `/**`.

La misma dirección va en la variable `NEXT_PUBLIC_SITE_URL`.

## Correos en español

En **Authentication → Emails → Templates** se pega el contenido de estos dos archivos:

| Plantilla | Archivo |
| --- | --- |
| Confirm signup | [`confirmar-cuenta.html`](email-templates/confirmar-cuenta.html) |
| Reset password | [`recuperar-contrasena.html`](email-templates/recuperar-contrasena.html) |

Los enlaces llevan el código en la dirección, así que funcionan aunque el correo se abra en otro dispositivo.

El envío que trae Supabase es solo para pruebas: entrega a los miembros de la organización y con un límite muy bajo por hora. Para que lleguen a cualquiera hace falta un SMTP propio con un dominio verificado. Mientras tanto, Google funciona para todo el mundo.

## CAPTCHA (opcional)

Está preparado para Cloudflare Turnstile en el registro, el inicio de sesión y la recuperación de contraseña, pero solo se activa si existe la variable `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. El orden importa, porque al revés no podría entrar nadie:

1. Crear el widget en Cloudflare y copiar las dos claves.
2. Poner la clave pública en la variable y volver a desplegar.
3. Activarlo en Supabase, en **Authentication → Attack Protection**, con la clave secreta.

## Superadministrador

El primero se asigna a mano desde el editor SQL de Supabase, después de haberse registrado:

```sql
update profiles set global_role = 'super_admin' where email = 'correo@ejemplo.com';
```
