import type { Metadata } from "next";
import { Bell, BellOff } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { btn, btnSecondary, card, h2 } from "@/components/ui";
import { setEmailReminders } from "@/app/actions";

export const metadata: Metadata = { title: "Ajustes · Urbas" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, user, profile } = await requireUser();
  const { data } = await supabase.from("profiles").select("email_reminders").eq("id", user.id).single();
  const on = data?.email_reminders === true;

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Ajustes</h1>
      <Alert error={error} />
      <section className={card}>
        <h2 className={h2}>Cuenta</h2>
        <p className="text-sm">{profile.full_name}</p>
        <p className="text-sm text-slate-500">{profile.email}</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Recordatorios por email</h2>
        <p className="mb-4 text-sm text-slate-500">
          Te enviamos un email cuando falten 24 horas para una reserva. Solo se usa tu email para esto.
        </p>
        <form action={setEmailReminders} className="flex items-center gap-3">
          <input type="hidden" name="path" value="/settings" />
          <input type="hidden" name="enabled" value={String(!on)} />
          <span className={`flex items-center gap-2 text-sm font-medium ${on ? "text-emerald-600" : "text-slate-500"}`}>
            {on ? <Bell size={18} /> : <BellOff size={18} />}
            {on ? "Activados" : "Desactivados"}
          </span>
          <button className={on ? btnSecondary : btn}>{on ? "Desactivar" : "Activar recordatorios"}</button>
        </form>
      </section>
    </div>
  );
}
