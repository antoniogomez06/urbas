"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert, Notice } from "@/components/Alert";
import { Captcha } from "@/components/Captcha";
import { PasswordInput } from "@/components/PasswordInput";
import { SubmitButton } from "@/components/SubmitButton";
import { input, label } from "@/components/ui";
import { requestPasswordReset, signIn, signUp } from "@/app/auth/actions";
import { authError, authNotice, type AuthState } from "@/lib/auth-messages";

const initial: AuthState = {};
const linkCls = "font-medium text-indigo-600 hover:underline dark:text-indigo-400";

/** Errores/avisos que llegan por la URL (enlaces de correo, Google…) y los devueltos por el formulario. */
function Messages({ state, initialError, initialNotice }: { state: AuthState; initialError?: string; initialNotice?: string }) {
  return (
    <div>
      <Alert error={authError(state.error) ?? (state.error ? undefined : authError(initialError))} />
      {!state.error && <Notice message={authNotice(initialNotice)} />}
    </div>
  );
}

export function LoginForm({ next, initialError, initialNotice }: { next: string; initialError?: string; initialNotice?: string }) {
  const [state, action] = useActionState(signIn, initial);
  return (
    <>
      <Messages state={state} initialError={initialError} initialNotice={initialNotice} />
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="email" className={label}>
            Correo electrónico
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" defaultValue={state.values?.email} className={input} />
        </div>
        <PasswordInput name="password" text="Contraseña" autoComplete="current-password" />
        <div className="text-right">
          <Link href="/forgot-password" className={`text-sm ${linkCls}`}>
            ¿Has olvidado tu contraseña?
          </Link>
        </div>
        <Captcha resetKey={state} />
        <SubmitButton className="w-full" pending="Entrando…">
          Iniciar sesión
        </SubmitButton>
      </form>
    </>
  );
}

export function RegisterForm({ initialError }: { initialError?: string }) {
  const [state, action] = useActionState(signUp, initial);
  return (
    <>
      <Messages state={state} initialError={initialError} />
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="name" className={label}>
            Nombre completo
          </label>
          <input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={state.values?.name} className={input} />
        </div>
        <div>
          <label htmlFor="email" className={label}>
            Correo electrónico
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" defaultValue={state.values?.email} className={input} />
        </div>
        <PasswordInput name="password" text="Contraseña" autoComplete="new-password" hint="Mínimo 8 caracteres, con letras y números." />
        <PasswordInput name="confirm" text="Repite la contraseña" autoComplete="new-password" />
        <label className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" name="terms" required className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300" />
          <span>
            He leído y acepto la{" "}
            <Link href="/privacidad" target="_blank" className={linkCls}>
              política de privacidad
            </Link>
            .
          </span>
        </label>
        <Captcha resetKey={state} />
        <SubmitButton className="w-full" pending="Creando cuenta…">
          Crear cuenta
        </SubmitButton>
      </form>
    </>
  );
}

export function ForgotForm({ initialError, initialNotice }: { initialError?: string; initialNotice?: string }) {
  const [state, action] = useActionState(requestPasswordReset, initial);
  return (
    <>
      <Messages state={state} initialError={initialError} initialNotice={initialNotice} />
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="email" className={label}>
            Correo electrónico
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" defaultValue={state.values?.email} className={input} />
        </div>
        <Captcha resetKey={state} />
        <SubmitButton className="w-full" pending="Enviando…">
          Enviar enlace
        </SubmitButton>
      </form>
    </>
  );
}
