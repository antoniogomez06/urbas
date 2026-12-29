/**
 * Las páginas de autenticación reciben códigos (?e=…, ?m=…) y no texto libre,
 * para que nadie pueda fabricar un enlace con un mensaje falso en nuestra web.
 */
export const AUTH_ERRORS: Record<string, string> = {
  missing: "Rellena todos los campos.",
  email: "Introduce un correo electrónico válido.",
  name: "Escribe tu nombre (entre 2 y 80 caracteres).",
  credentials: "Correo o contraseña incorrectos.",
  pw_short: "La contraseña debe tener al menos 8 caracteres.",
  pw_long: "La contraseña no puede superar los 72 caracteres.",
  pw_chars: "La contraseña debe incluir letras y números.",
  pw_match: "Las contraseñas no coinciden.",
  pw_current: "La contraseña actual no es correcta.",
  terms: "Debes aceptar la política de privacidad para crear la cuenta.",
  signup: "No se pudo crear la cuenta. Inténtalo de nuevo en unos minutos.",
  mail_off: "Todavía no podemos enviar correos, así que de momento solo se puede entrar con Google.",
  link: "El enlace ha caducado o no es válido. Solicita uno nuevo.",
  session: "Tu sesión ha caducado. Vuelve a solicitar el cambio de contraseña.",
  oauth: "No se pudo iniciar sesión con Google. Inténtalo de nuevo.",
  auth: "No se pudo iniciar sesión. Inténtalo de nuevo.",
  rate: "Demasiados intentos. Espera unos minutos antes de volver a intentarlo.",
  captcha: "No hemos podido comprobar que eres una persona. Inténtalo de nuevo.",
  confirm: "Escribe tu correo exactamente como aparece para confirmar.",
  owns: "Tienes comunidades a tu cargo. Pide que las reasignen antes de eliminar tu cuenta.",
  protected: "Esta cuenta no se puede eliminar desde la aplicación.",
  demo: "La demo no está disponible ahora mismo. Inténtalo en unos minutos.",
  demo_locked: "En la demo no se pueden cambiar los datos de la cuenta.",
  generic: "Ha ocurrido un error. Inténtalo de nuevo.",
};

export const AUTH_NOTICES: Record<string, string> = {
  reset_sent: "Si existe una cuenta con ese correo, te hemos enviado un enlace para restablecer la contraseña.",
  resent: "Si la cuenta está pendiente de verificar, te hemos reenviado el correo.",
  pw_changed: "Contraseña actualizada correctamente.",
  name_saved: "Nombre actualizado.",
  pw_reset_needed: "Te hemos enviado un correo para que crees tu contraseña.",
  verified: "Correo verificado. Ya puedes iniciar sesión.",
  deleted: "Tu cuenta y tus datos se han eliminado.",
};

export const authError = (code?: string | string[]) => (typeof code === "string" ? AUTH_ERRORS[code] : undefined);
export const authNotice = (code?: string | string[]) => (typeof code === "string" ? AUTH_NOTICES[code] : undefined);

/** Resultado de las acciones de acceso: el error (código) y lo escrito, para no perderlo al fallar. */
export interface AuthState {
  error?: string;
  values?: { name?: string; email?: string };
}
