"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { captchaToken } from "@/lib/captcha";
import type { AuthState } from "@/lib/auth-messages";
import { safePath, str } from "@/lib/utils";
import { passwordProblem, rawField, validEmail, validName } from "@/lib/validation";
import { DEMO_PASSWORD, DEMO_ROLES, isDemoRole, isDemoUser } from "@/lib/demo";

/** Redirige a `path` con un parámetro de estado (?e=código de error o ?m=código de aviso). */
function go(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params)}`);
}

type AuthErr = { status?: number; code?: string };
const isRateLimit = (e: AuthErr) => e.status === 429 || e.code === "over_request_rate_limit" || e.code === "over_email_send_rate_limit";
const isCaptcha = (e: AuthErr) => e.code === "captcha_failed";
/** Sin un SMTP propio, Supabase solo entrega correos a los miembros de la organización. */
const isMailOff = (e: AuthErr) => e.code === "email_address_not_authorized";

// ---------- Acceso (devuelven el error para conservar lo escrito; en éxito redirigen) ----------

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = str(form, "email", 254).toLowerCase();
  const password = rawField(form, "password");
  const next = safePath(form.get("next"));
  const values = { email };
  if (!validEmail(email) || !password) return { error: "missing", values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken(form) } });
  if (error) {
    if (error.code === "email_not_confirmed") go("/check-email", { email });
    if (isRateLimit(error)) return { error: "rate", values };
    if (isCaptcha(error)) return { error: "captcha", values };
    // Mismo mensaje exista o no la cuenta: no revelamos qué correos están registrados.
    return { error: "credentials", values };
  }
  redirect(next);
}

/** Entra en la demo, o cambia de papel si ya se está dentro. */
export async function enterDemo(form: FormData) {
  const role = form.get("role");
  if (!isDemoRole(role)) go("/login", { e: "demo" });
  const { email, home } = DEMO_ROLES[role];
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error) go("/login", { e: isRateLimit(error) ? "rate" : "demo" });
  revalidatePath("/", "layout");
  redirect(home);
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const name = str(form, "name", 80);
  const email = str(form, "email", 254).toLowerCase();
  const password = rawField(form, "password");
  const confirm = rawField(form, "confirm");
  const values = { name, email };

  if (!validName(name)) return { error: "name", values };
  if (!validEmail(email)) return { error: "email", values };
  const problem = passwordProblem(password);
  if (problem) return { error: problem, values };
  if (password !== confirm) return { error: "pw_match", values };
  if (form.get("terms") !== "on") return { error: "terms", values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name },
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/dashboard`,
      captchaToken: captchaToken(form),
    },
  });
  if (error) {
    if (isRateLimit(error)) return { error: "rate", values };
    if (isCaptcha(error)) return { error: "captcha", values };
    if (isMailOff(error)) return { error: "mail_off", values };
    if (error.code === "weak_password") return { error: "pw_chars", values };
    return { error: "signup", values };
  }
  // Con la verificación de correo desactivada (p. ej. en demos) Supabase ya devuelve sesión.
  if (data.session) redirect("/dashboard");
  // Con la verificación activada la respuesta es la misma exista o no el correo.
  go("/check-email", { email });
}

export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = str(form, "email", 254).toLowerCase();
  const values = { email };
  if (!validEmail(email)) return { error: "email", values };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    captchaToken: captchaToken(form),
  });
  if (error && isRateLimit(error)) return { error: "rate", values };
  if (error && isCaptcha(error)) return { error: "captcha", values };
  // Siempre el mismo aviso: no se revela si el correo tiene cuenta.
  go("/forgot-password", { m: "reset_sent" });
}

export async function resendVerification(form: FormData) {
  const email = str(form, "email", 254).toLowerCase();
  if (!validEmail(email)) go("/login", { e: "email" });
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${await siteUrl()}/auth/callback?next=/dashboard`, captchaToken: captchaToken(form) },
  });
  if (error && isRateLimit(error)) go("/check-email", { email, e: "rate" });
  if (error && isCaptcha(error)) go("/check-email", { email, e: "captcha" });
  go("/check-email", { email, m: "resent" });
}

/** Fija la nueva contraseña tras abrir el enlace de recuperación (hay sesión temporal). */
export async function resetPassword(form: FormData) {
  const password = rawField(form, "password");
  const confirm = rawField(form, "confirm");
  const problem = passwordProblem(password);
  if (problem) go("/reset-password", { e: problem });
  if (password !== confirm) go("/reset-password", { e: "pw_match" });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) go("/forgot-password", { e: "session" });

  const { error } = await supabase.auth.updateUser({ password });
  if (error) go("/reset-password", { e: error.code === "weak_password" ? "pw_chars" : "generic" });
  // Por seguridad, se cierran las demás sesiones abiertas de la cuenta.
  await supabase.auth.signOut({ scope: "others" });
  go("/dashboard", { m: "pw_changed" });
}

// ---------- Ajustes de cuenta (usuario con sesión) ----------

export async function changePassword(form: FormData) {
  const current = rawField(form, "current");
  const password = rawField(form, "password");
  const confirm = rawField(form, "confirm");
  const problem = passwordProblem(password);
  if (!current) go("/settings", { e: "missing" });
  if (problem) go("/settings", { e: problem });
  if (password !== confirm) go("/settings", { e: "pw_match" });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  if (isDemoUser(user)) go("/settings", { e: "demo_locked" });

  // Se comprueba la contraseña actual antes de permitir el cambio.
  const { error: authError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: current,
    options: { captchaToken: captchaToken(form) },
  });
  if (authError) go("/settings", { e: isRateLimit(authError) ? "rate" : isCaptcha(authError) ? "captcha" : "pw_current" });

  const { error } = await supabase.auth.updateUser({ password });
  if (error) go("/settings", { e: error.code === "weak_password" ? "pw_chars" : "generic" });
  await supabase.auth.signOut({ scope: "others" });
  go("/settings", { m: "pw_changed" });
}

/** Cuentas creadas solo con Google: reciben un enlace para crear su primera contraseña. */
export async function sendPasswordSetupLink(form: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    captchaToken: captchaToken(form),
  });
  if (error && isCaptcha(error)) go("/settings", { e: "captcha" });
  if (error && isMailOff(error)) go("/settings", { e: "mail_off" });
  go("/settings", { m: "pw_reset_needed" });
}

export async function updateName(form: FormData) {
  const name = str(form, "name", 80);
  if (!validName(name)) go("/settings", { e: "name" });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("profiles").update({ full_name: name }).eq("id", user.id);
  if (error) go("/settings", { e: "generic" });
  revalidatePath("/", "layout");
  go("/settings", { m: "name_saved" });
}

/**
 * Elimina la cuenta y todos sus datos. Exige escribir el correo para confirmar y
 * delega el borrado en la función SQL delete_my_account (migración 0005).
 */
export async function deleteAccount(form: FormData) {
  const typed = str(form, "confirm", 254).toLowerCase();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  if (isDemoUser(user)) go("/settings", { e: "demo_locked" });
  if (typed !== user.email.toLowerCase()) go("/settings", { e: "confirm" });

  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("a tu cargo")) go("/settings", { e: "owns" });
    if (msg.includes("no se puede eliminar")) go("/settings", { e: "protected" });
    go("/settings", { e: "generic" });
  }
  await supabase.auth.signOut();
  go("/login", { m: "deleted" });
}
