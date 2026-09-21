"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { safePath, str } from "@/lib/utils";
import { passwordProblem, rawField, validEmail, validName } from "@/lib/validation";

/** Redirige a `path` con un parámetro de estado (?e=código de error o ?m=código de aviso). */
function go(path: string, params: Record<string, string>): never {
  redirect(`${path}?${new URLSearchParams(params)}`);
}

const isRateLimit = (e: { status?: number; code?: string }) => e.status === 429 || e.code === "over_request_rate_limit" || e.code === "over_email_send_rate_limit";

export async function signIn(form: FormData) {
  const email = str(form, "email", 254).toLowerCase();
  const password = rawField(form, "password");
  const next = safePath(form.get("next"));
  if (!validEmail(email) || !password) go("/login", { e: "missing" });

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "email_not_confirmed") go("/check-email", { email });
    if (isRateLimit(error)) go("/login", { e: "rate" });
    // Mismo mensaje exista o no la cuenta: no revelamos qué correos están registrados.
    go("/login", { e: "credentials" });
  }
  redirect(next);
}

export async function signUp(form: FormData) {
  const name = str(form, "name", 80);
  const email = str(form, "email", 254).toLowerCase();
  const password = rawField(form, "password");
  const confirm = rawField(form, "confirm");

  if (!validName(name)) go("/register", { e: "name" });
  if (!validEmail(email)) go("/register", { e: "email" });
  const problem = passwordProblem(password);
  if (problem) go("/register", { e: problem });
  if (password !== confirm) go("/register", { e: "pw_match" });
  if (form.get("terms") !== "on") go("/register", { e: "terms" });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name },
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=/dashboard`,
    },
  });
  if (error) {
    if (isRateLimit(error)) go("/register", { e: "rate" });
    if (error.code === "weak_password") go("/register", { e: "pw_chars" });
    go("/register", { e: "signup" });
  }
  // Con la verificación de correo desactivada (p. ej. en demos) Supabase ya devuelve sesión.
  if (data.session) redirect("/dashboard");
  // Con la verificación activada la respuesta es la misma exista o no el correo.
  go("/check-email", { email });
}

export async function resendVerification(form: FormData) {
  const email = str(form, "email", 254).toLowerCase();
  if (!validEmail(email)) go("/login", { e: "email" });
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${await siteUrl()}/auth/callback?next=/dashboard` },
  });
  if (error && isRateLimit(error)) go("/check-email", { email, e: "rate" });
  go("/check-email", { email, m: "resent" });
}

export async function requestPasswordReset(form: FormData) {
  const email = str(form, "email", 254).toLowerCase();
  if (!validEmail(email)) go("/forgot-password", { e: "email" });
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
  });
  if (error && isRateLimit(error)) go("/forgot-password", { e: "rate" });
  // Siempre el mismo aviso: no se revela si el correo tiene cuenta.
  go("/forgot-password", { m: "reset_sent" });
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

  // Se comprueba la contraseña actual antes de permitir el cambio.
  const { error: authError } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (authError) go("/settings", { e: isRateLimit(authError) ? "rate" : "pw_current" });

  const { error } = await supabase.auth.updateUser({ password });
  if (error) go("/settings", { e: error.code === "weak_password" ? "pw_chars" : "generic" });
  await supabase.auth.signOut({ scope: "others" });
  go("/settings", { m: "pw_changed" });
}

/** Cuentas creadas solo con Google: reciben un enlace para crear su primera contraseña. */
export async function sendPasswordSetupLink() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  await supabase.auth.resetPasswordForEmail(user.email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
  });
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
