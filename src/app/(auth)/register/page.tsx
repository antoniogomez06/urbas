import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { Alert } from "@/components/Alert";
import { PasswordInput } from "@/components/PasswordInput";
import { SubmitButton } from "@/components/SubmitButton";
import { card, input, label } from "@/components/ui";
import { signUp } from "@/app/auth/actions";
import { authError } from "@/lib/auth-messages";

export const metadata: Metadata = { title: "Crear cuenta · Urbas" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams;
  return (
    <div className={`${card} space-y-5 p-6 sm:p-8`}>
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Crea tu cuenta</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Te enviaremos un correo para verificarla.</p>
      </div>

      <Alert error={authError(sp.e)} />

      <form action={signUp} className="space-y-4">
        <div>
          <label htmlFor="name" className={label}>
            Nombre completo
          </label>
          <input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" className={input} />
        </div>
        <div>
          <label htmlFor="email" className={label}>
            Correo electrónico
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" className={input} />
        </div>
        <PasswordInput name="password" text="Contraseña" autoComplete="new-password" hint="Mínimo 8 caracteres, con letras y números." />
        <PasswordInput name="confirm" text="Repite la contraseña" autoComplete="new-password" />
        <label className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" name="terms" required className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300" />
          <span>
            He leído y acepto la{" "}
            <Link href="/privacidad" target="_blank" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        <SubmitButton className="w-full" pending="Creando cuenta…">
          Crear cuenta
        </SubmitButton>
      </form>

      <div className="flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" /> o <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
      </div>

      <GoogleButton label="Registrarse con Google" />

      <p className="text-center text-sm text-slate-500">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Inicia sesión
        </Link>
      </p>
    </div>
  );
}
