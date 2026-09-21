import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { RegisterForm } from "@/components/AuthForms";
import { card } from "@/components/ui";

export const metadata: Metadata = { title: "Crear cuenta · Urbas" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams;
  return (
    <div className={`${card} space-y-5 p-6 sm:p-8`}>
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Crea tu cuenta</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Te enviaremos un correo para verificarla.</p>
      </div>

      <RegisterForm initialError={sp.e} />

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
