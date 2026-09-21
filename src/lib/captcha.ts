/**
 * CAPTCHA (Cloudflare Turnstile). Es opcional: solo actúa si está definida
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY y se ha activado también en Supabase
 * (Authentication → Attack Protection). El widget añade el campo
 * "cf-turnstile-response" al formulario.
 */
export function captchaToken(form: FormData): string | undefined {
  const v = form.get("cf-turnstile-response");
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
