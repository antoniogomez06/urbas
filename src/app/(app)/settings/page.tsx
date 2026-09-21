import type { Metadata } from "next";
import { Bell, BellOff, KeyRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Alert, Notice } from "@/components/Alert";
import { PasswordInput } from "@/components/PasswordInput";
import { SubmitButton } from "@/components/SubmitButton";
import { btn, btnSecondary, card, h2, input, label } from "@/components/ui";
import { setEmailReminders } from "@/app/actions";
import { changePassword, sendPasswordSetupLink, updateName } from "@/app/auth/actions";
import { authError, authNotice } from "@/lib/auth-messages";

export const metadata: Metadata = { title: "Ajustes · Urbas" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ e?: string; m?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireUser();
  const { data } = await supabase.from("profiles").select("email_reminders").eq("id", user.id).single();
  const on = data?.email_reminders === true;
  // Las cuentas creadas solo con Google no tienen contraseña todavía.
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [];
  const hasPassword = providers.includes("email");

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Ajustes</h1>
      <div>
        <Alert error={authError(sp.e) ?? sp.error} />
        <Notice message={authNotice(sp.m)} />
      </div>

      <section className={card}>
        <h2 className={h2}>Perfil</h2>
        <p className="mb-3 text-sm text-slate-500">{profile.email}</p>
        <form action={updateName} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <label htmlFor="name" className={label}>
              Nombre completo
            </label>
            <input id="name" name="name" required minLength={2} maxLength={80} defaultValue={profile.full_name ?? ""} autoComplete="name" className={input} />
          </div>
          <SubmitButton pending="Guardando…">Guardar</SubmitButton>
        </form>
      </section>

      <section className={card}>
        <h2 className={`${h2} flex items-center gap-2`}>
          <KeyRound size={18} /> Contraseña
        </h2>
        {hasPassword ? (
          <form action={changePassword} className="space-y-4">
            <PasswordInput name="current" text="Contraseña actual" autoComplete="current-password" />
            <PasswordInput name="password" text="Nueva contraseña" autoComplete="new-password" hint="Mínimo 8 caracteres, con letras y números." />
            <PasswordInput name="confirm" text="Repite la nueva contraseña" autoComplete="new-password" />
            <SubmitButton pending="Guardando…">Cambiar contraseña</SubmitButton>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">
              Tu cuenta usa el acceso con Google. Si quieres poder entrar también con correo y contraseña, te enviamos un enlace para crearla.
            </p>
            <form action={sendPasswordSetupLink}>
              <button className={btnSecondary}>Enviarme el enlace</button>
            </form>
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className={h2}>Recordatorios por email</h2>
        <p className="mb-4 text-sm text-slate-500">
          Te enviamos un email cuando falten 24 horas para una reserva. Solo se usa tu email para esto.
        </p>
        <form action={setEmailReminders} className="flex items-center gap-3">
          <input type="hidden" name="path" value="/settings" />
          <input type="hidden" name="enabled" value={String(!on)} />
          <span className={`flex items-center gap-2 text-sm font-medium ${on ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500"}`}>
            {on ? <Bell size={18} /> : <BellOff size={18} />}
            {on ? "Activados" : "Desactivados"}
          </span>
          <button className={on ? btnSecondary : btn}>{on ? "Desactivar" : "Activar recordatorios"}</button>
        </form>
      </section>
    </div>
  );
}
