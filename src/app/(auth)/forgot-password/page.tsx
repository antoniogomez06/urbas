import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/components/AuthForms";
import { card } from "@/components/ui";

export const metadata: Metadata = { title: "Recuperar contraseña · Urbas" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ e?: string; m?: string }> }) {
  const sp = await searchParams;
  return (
    <div className={`${card} space-y-5 p-6 sm:p-8`}>
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Recupera tu contraseña</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Escribe tu correo y te enviaremos un enlace para crear una nueva.</p>
      </div>

      <ForgotForm initialError={sp.e} initialNotice={sp.m} />

      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Volver a iniciar sesión
        </Link>
      </p>
    </div>
  );
}
