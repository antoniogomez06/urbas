import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/Alert";
import { PasswordInput } from "@/components/PasswordInput";
import { SubmitButton } from "@/components/SubmitButton";
import { card } from "@/components/ui";
import { resetPassword } from "@/app/auth/actions";
import { authError } from "@/lib/auth-messages";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nueva contraseña · Urbas" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams;
  // Solo se llega aquí desde el enlace del correo, que deja una sesión temporal.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/forgot-password?e=session");

  return (
    <div className={`${card} space-y-5 p-6 sm:p-8`}>
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Crea una nueva contraseña</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Cuando la guardes, cerraremos tus otras sesiones abiertas.</p>
      </div>
      <Alert error={authError(sp.e)} />
      <form action={resetPassword} className="space-y-4">
        <PasswordInput name="password" text="Nueva contraseña" autoComplete="new-password" hint="Mínimo 8 caracteres, con letras y números." />
        <PasswordInput name="confirm" text="Repite la contraseña" autoComplete="new-password" />
        <SubmitButton className="w-full" pending="Guardando…">
          Guardar contraseña
        </SubmitButton>
      </form>
    </div>
  );
}
