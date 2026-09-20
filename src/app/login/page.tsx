import type { Metadata } from "next";
import { GoogleButton } from "@/components/GoogleButton";
import { card } from "@/components/ui";

export const metadata: Metadata = { title: "Iniciar sesión · Urbas" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className={`${card} w-full max-w-sm space-y-6 p-8`}>
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Urbas</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Reserva las pistas de tu urbanización de forma sencilla.
          </p>
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
            No se pudo iniciar sesión. Inténtalo de nuevo.
          </p>
        )}
        <GoogleButton />
        <p className="text-center text-xs text-slate-400">
          Al continuar aceptas el tratamiento de tus datos (nombre, email y foto de perfil) únicamente para gestionar tus reservas.
        </p>
      </div>
    </main>
  );
}
