const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const validEmail = (v: string) => v.length <= 254 && EMAIL_RE.test(v);

export const validName = (v: string) => v.length >= 2 && v.length <= 80;

/** Devuelve el código de error de la contraseña, o null si es válida. */
export function passwordProblem(pw: string): "pw_short" | "pw_long" | "pw_chars" | null {
  if (pw.length < 8) return "pw_short";
  if (pw.length > 72) return "pw_long"; // límite de bcrypt
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "pw_chars";
  return null;
}

/** Lee un campo de contraseña sin recortarlo (los espacios pueden ser parte de ella). */
export function rawField(form: FormData, key: string, max = 200): string {
  const v = form.get(key);
  return typeof v === "string" ? v.slice(0, max) : "";
}
