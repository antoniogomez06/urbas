import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Alert, Notice } from "@/components/Alert";
import { Captcha } from "@/components/Captcha";
import { SubmitButton } from "@/components/SubmitButton";
import { card } from "@/components/ui";
import { resendVerification } from "@/app/auth/actions";
import { authError, authNotice } from "@/lib/auth-messages";
import { validEmail } from "@/lib/validation";

export const metadata: Metadata = { title: "Revisa tu correo · Urbas" };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; e?: string; m?: string }> }) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" && validEmail(sp.email) ? sp.email : null;
  return (
    <div className={`${card} space-y-5 p-6 text-center sm:p-8`}>
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
        <MailCheck size={28} />
      </span>
      <div className="space-y-2">
        <h1 className="text-xl font-semibold tracking-tight">Revisa tu correo</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {email ? (
            <>
              Hemos enviado un enlace de verificación a <strong className="break-all text-slate-900 dark:text-slate-100">{email}</strong>.
            </>
          ) : (
            "Te hemos enviado un enlace de verificación."
          )}{" "}
          Ábrelo para activar tu cuenta. Si no lo ves, mira en la carpeta de spam.
        </p>
      </div>

      <div className="text-left">
        <Alert error={authError(sp.e)} />
        <Notice message={authNotice(sp.m)} />
      </div>

      {email && (
        <form action={resendVerification} className="space-y-3">
          <input type="hidden" name="email" value={email} />
          <Captcha />
          <SubmitButton className="w-full" pending="Enviando…">
            Reenviar correo
          </SubmitButton>
        </form>
      )}

      <Link href="/login" className="block text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
        Volver a iniciar sesión
      </Link>
    </div>
  );
}
