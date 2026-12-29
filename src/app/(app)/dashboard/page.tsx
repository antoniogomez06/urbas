import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarClock, CalendarPlus, ChevronRight, Clock, Home, KeyRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Alert, Notice } from "@/components/Alert";
import { authNotice } from "@/lib/auth-messages";
import { StatCard } from "@/components/Charts";
import { btn, btnDanger, btnSecondary, card, h2, input, label } from "@/components/ui";
import { cancelReservation, joinCommunity, setEmailReminders } from "@/app/actions";
import { formatDateTime, todayIn, zonedToUtc, addDays } from "@/lib/time";
import { NON_SPORT, sportInfo } from "@/lib/sports";

export const metadata: Metadata = { title: "Mis comunidades · Urbas" };

interface MembershipRow {
  role: "neighbor" | "president";
  communities: { id: string; name: string; address: string | null; timezone: string };
}
interface ReservationRow {
  id: string;
  starts_at: string;
  guests: number;
  courts: { name: string; sport: string };
  communities: { name: string; timezone: string };
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string; m?: string }> }) {
  const { error, m } = await searchParams;
  const { supabase, user, profile } = await requireUser();

  const today = todayIn("Europe/Madrid");
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weekStart = zonedToUtc(addDays(today, -dow), "00:00", "Europe/Madrid").toISOString();

  const [{ data: memberships }, { data: reservations }, { data: week }, { data: pref }] = await Promise.all([
    supabase
      .from("memberships")
      .select("role, communities(id, name, address, timezone)")
      .eq("user_id", user.id)
      .returns<MembershipRow[]>(),
    supabase
      .from("reservations")
      .select("id, starts_at, guests, courts(name, sport), communities(name, timezone)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .gt("ends_at", new Date().toISOString())
      .order("starts_at")
      .returns<ReservationRow[]>(),
    supabase
      .from("reservations")
      .select("starts_at, ends_at, courts(sport)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .gte("starts_at", weekStart)
      .lte("ends_at", new Date().toISOString())
      .returns<{ starts_at: string; ends_at: string; courts: { sport: string } }[]>(),
    supabase.from("profiles").select("email_reminders").eq("id", user.id).single(),
  ]);

  const weekMin = (week ?? [])
    .filter((r) => !NON_SPORT.includes(r.courts.sport as never))
    .reduce((a, r) => a + (Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 60_000, 0);
  const first = profile.full_name?.split(" ")[0];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Hola{first ? `, ${first}` : ""} 👋</h1>
        <p className="text-sm text-slate-500">Reserva pistas y espacios de tu urbanización.</p>
      </div>

      <Alert error={error} />
      <Notice message={authNotice(m)} />

      {pref?.email_reminders === null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/50">
          <div className="flex items-center gap-3">
            <Bell className="text-indigo-600" size={22} />
            <p className="text-sm">
              <strong>¿Quieres un recordatorio por email 24 horas antes de tus reservas?</strong>
              <br />
              <span className="text-slate-600 dark:text-slate-400">Puedes cambiarlo cuando quieras en Ajustes.</span>
            </p>
          </div>
          <div className="flex gap-2">
            {(["true", "false"] as const).map((v) => (
              <form key={v} action={setEmailReminders}>
                <input type="hidden" name="path" value="/dashboard" />
                <input type="hidden" name="enabled" value={v} />
                <button className={v === "true" ? btn : btnSecondary}>{v === "true" ? "Sí, avisarme" : "No, gracias"}</button>
              </form>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Próximas reservas" value={reservations?.length ?? 0} icon={<CalendarClock size={22} />} />
        <StatCard
          label="Jugado esta semana"
          value={`${(weekMin / 60).toLocaleString("es-ES", { maximumFractionDigits: 1 })} h`}
          icon={<Clock size={22} />}
          tone="emerald"
          hint="Ver todas las estadísticas en el menú"
        />
        <StatCard label="Mis comunidades" value={memberships?.length ?? 0} icon={<Home size={22} />} tone="amber" />
      </div>

      <section>
        <h2 className={h2}>Mis comunidades</h2>
        {memberships?.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {memberships.map(({ role, communities: c }) => (
              <Link key={c.id} href={`/c/${c.id}`} className={`${card} group flex items-center gap-4 transition hover:border-indigo-400 hover:shadow-md`}>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xl font-bold text-white">
                  {c.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold">{c.name}</h3>
                  {c.address && <p className="truncate text-sm text-slate-500">{c.address}</p>}
                  {role === "president" && (
                    <span className="mt-1 inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      Presidente
                    </span>
                  )}
                </div>
                <ChevronRight className="text-slate-400 transition group-hover:translate-x-0.5" size={18} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Aún no perteneces a ninguna comunidad. Únete con el código que te haya dado tu administrador.</p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <h2 className={h2}>Mis próximas reservas</h2>
          {reservations?.length ? (
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {reservations.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="text-2xl" aria-hidden="true">
                      {sportInfo(r.courts.sport).emoji}
                    </span>
                    <div>
                      <p className="font-medium">
                        {r.courts.name}
                        {r.guests > 0 && <span className="ml-1 text-xs font-normal text-slate-500">+{r.guests}</span>}
                      </p>
                      <p className="text-sm text-slate-500">
                        {r.communities.name} · {formatDateTime(r.starts_at, r.communities.timezone)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href={`/api/calendar/${r.id}`} className={btnSecondary} title="Añadir al calendario del móvil">
                      <CalendarPlus size={14} className="mr-1.5" /> Calendario
                    </a>
                    <form action={cancelReservation}>
                      <input type="hidden" name="path" value="/dashboard" />
                      <input type="hidden" name="id" value={r.id} />
                      <button className={btnDanger}>Cancelar</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No tienes reservas próximas.</p>
          )}
        </section>

        <section className={`${card} h-fit`}>
          <h2 className={`${h2} flex items-center gap-2`}>
            <KeyRound size={18} /> Unirme a una comunidad
          </h2>
          <form action={joinCommunity} className="space-y-3">
            <input type="hidden" name="path" value="/dashboard" />
            <div>
              <label htmlFor="code" className={label}>
                Código de la comunidad
              </label>
              <input id="code" name="code" required maxLength={8} minLength={8} autoComplete="off" placeholder="A1B2C3D4" className={`${input} font-mono uppercase tracking-widest`} />
            </div>
            <button className={btn}>Unirme</button>
          </form>
        </section>
      </div>
    </div>
  );
}
