import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, Clock, Flame, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { HBars, Panel, StatCard, VBars, type BarDatum } from "@/components/Charts";
import { NON_SPORT, SPORT_GROUPS, SPORTS, isSportKey, sportInfo } from "@/lib/sports";
import { addDays, todayIn, zonedToUtc } from "@/lib/time";

export const metadata: Metadata = { title: "Mis estadísticas · Urbas" };

const TZ = "Europe/Madrid";
const PERIODS = { week: "Esta semana", month: "Este mes", year: "Este año", all: "Todo" } as const;
type Period = keyof typeof PERIODS;

function periodStart(period: Period, today: string): string | null {
  if (period === "all") return null;
  if (period === "year") return `${today.slice(0, 4)}-01-01`;
  if (period === "month") return `${today.slice(0, 7)}-01`;
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // lunes = 0
  return addDays(today, -dow);
}

const hours = (min: number) => `${(min / 60).toLocaleString("es-ES", { maximumFractionDigits: 1 })} h`;

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ period?: string; sport?: string }> }) {
  const sp = await searchParams;
  const period: Period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "month";
  const sport = isSportKey(sp.sport) && !NON_SPORT.includes(sp.sport) ? sp.sport : null;
  const { supabase, user } = await requireUser();

  const today = todayIn(TZ);
  const from = periodStart(period, today);

  let query = supabase
    .from("reservations")
    .select("starts_at, ends_at, courts(name, sport)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .lte("ends_at", new Date().toISOString())
    .order("starts_at");
  if (from) query = query.gte("starts_at", zonedToUtc(from, "00:00", TZ).toISOString());
  const { data } = await query.returns<{ starts_at: string; ends_at: string; courts: { name: string; sport: string } }[]>();

  const played = (data ?? [])
    .filter((r) => !NON_SPORT.includes(r.courts.sport as never))
    .filter((r) => !sport || r.courts.sport === sport)
    .map((r) => ({ ...r, min: (Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 60_000 }));

  const totalMin = played.reduce((a, r) => a + r.min, 0);
  const bySport = new Map<string, number>();
  const byCourt = new Map<string, number>();
  const bySlot = new Map<string, number>();
  const fmtKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
  for (const r of played) {
    bySport.set(r.courts.sport, (bySport.get(r.courts.sport) ?? 0) + r.min);
    byCourt.set(r.courts.name, (byCourt.get(r.courts.name) ?? 0) + r.min);
    const day = fmtKey.format(new Date(r.starts_at));
    const key = period === "year" || period === "all" ? day.slice(0, 7) : day;
    bySlot.set(key, (bySlot.get(key) ?? 0) + r.min);
  }

  // Serie temporal continua (días o meses) para que el gráfico no tenga huecos.
  const series: BarDatum[] = [];
  if (period === "week" || period === "month") {
    const start = from!;
    for (let d = start; d <= today; d = addDays(d, 1)) {
      series.push({ label: d.slice(5).split("-").reverse().join("/"), value: (bySlot.get(d) ?? 0) / 60, display: hours(bySlot.get(d) ?? 0) });
    }
  } else {
    const keys = [...bySlot.keys()].sort();
    const first = period === "year" ? `${today.slice(0, 4)}-01` : (keys[0] ?? today.slice(0, 7));
    for (let [y, m] = first.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= today.slice(0, 7); m === 12 ? ((y += 1), (m = 1)) : m++) {
      const k = `${y}-${String(m).padStart(2, "0")}`;
      series.push({ label: `${String(m).padStart(2, "0")}/${String(y).slice(2)}`, value: (bySlot.get(k) ?? 0) / 60, display: hours(bySlot.get(k) ?? 0) });
    }
  }

  const sportBars = [...bySport].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: `${sportInfo(k).emoji} ${sportInfo(k).label}`, value: v, display: hours(v) }));
  const topCourt = [...byCourt].sort((a, b) => b[1] - a[1])[0];
  const topSport = [...bySport].sort((a, b) => b[1] - a[1])[0];

  const href = (p: Period, s: string | null) => `/stats?period=${p}${s ? `&sport=${s}` : ""}`;
  const pill = (active: boolean) =>
    `whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${active ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mis estadísticas</h1>
        <p className="text-sm text-slate-500">Tiempo que has jugado (reservas ya disputadas). No incluye barbacoas ni salas comunes.</p>
      </div>

      <div className="space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link key={p} href={href(p, sport)} className={pill(p === period)}>
              {PERIODS[p]}
            </Link>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Link href={href(period, null)} className={pill(!sport)}>
            Todos los deportes
          </Link>
          {SPORT_GROUPS.flatMap((g) => g.items)
            .filter((k) => !NON_SPORT.includes(k))
            .map((k) => (
              <Link key={k} href={href(period, k)} className={pill(sport === k)}>
                {SPORTS[k].emoji} {SPORTS[k].label}
              </Link>
            ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Tiempo jugado" value={hours(totalMin)} icon={<Clock size={22} />} />
        <StatCard label="Partidos" value={played.length} icon={<CalendarCheck size={22} />} tone="emerald" />
        <StatCard label="Deporte favorito" value={topSport ? `${sportInfo(topSport[0]).emoji} ${sportInfo(topSport[0]).label}` : "—"} icon={<Flame size={22} />} tone="amber" />
        <StatCard label="Pista más usada" value={topCourt?.[0] ?? "—"} icon={<Trophy size={22} />} tone="sky" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={period === "year" || period === "all" ? "Horas por mes" : "Horas por día"}>
          {played.length ? <VBars data={series} /> : <p className="text-sm text-slate-500">Aún no hay partidos en este periodo.</p>}
        </Panel>
        <Panel title="Por deporte">
          <HBars data={sportBars} empty="Aún no hay partidos en este periodo." />
        </Panel>
      </div>
    </div>
  );
}
