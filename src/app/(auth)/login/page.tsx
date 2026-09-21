import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { Alert, Notice } from "@/components/Alert";
import { PasswordInput } from "@/components/PasswordInput";
import { SubmitButton } from "@/components/SubmitButton";
import { card, input, label } from "@/components/ui";
import { signIn } from "@/app/auth/actions";
import { authError, authNotice } from "@/lib/auth-messages";
import { safePath } from "@/lib/utils";

export const metadata: Metadata = { title: "Iniciar sesión · Urbas" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string; m?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <div className={`${card} space-y-5 p-6 sm:p-8`}>
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Inicia sesión</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Reserva las pistas de tu urbanización.</p>
      </div>

      <div>
        <Alert error={authError(sp.e)} />
        <Notice message={authNotice(sp.m)} />
      </div>

      <form action={signIn} className="space-y-4">
        <input type="hidden" name="next" value={safePath(sp.next)} />
        <div>
          <label htmlFor="email" className={label}>
            Correo electrónico
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" className={input} />
        </div>
        <PasswordInput name="password" text="Contraseña" autoComplete="current-password" />
        <div className="text-right">
          <Link href="/forgot-password" className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            ¿Has olvidado tu contraseña?
          </Link>
        </div>
        <SubmitButton className="w-full" pending="Entrando…">
          Iniciar sesión
        </SubmitButton>
      </form>

      <div className="flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" /> o <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
      </div>

      <GoogleButton />

      <p className="text-center text-sm text-slate-500">
        ¿No tienes cuenta?{" "}
        <Link href="/register" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Crear cuenta
        </Link>
      </p>
    </div>
  );
}
