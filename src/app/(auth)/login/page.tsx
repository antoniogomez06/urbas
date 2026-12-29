import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { LoginForm } from "@/components/AuthForms";
import { DemoAccess } from "@/components/Demo";
import { card } from "@/components/ui";
import { safePath } from "@/lib/utils";

export const metadata: Metadata = { title: "Iniciar sesión · Urbas" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ e?: string; m?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="space-y-4">
      <DemoAccess />
      <div className={`${card} space-y-5 p-6 sm:p-8`}>
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-semibold tracking-tight">Inicia sesión</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Reserva las pistas de tu urbanización.</p>
        </div>

        <LoginForm next={safePath(sp.next)} initialError={sp.e} initialNotice={sp.m} />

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
    </div>
  );
}
