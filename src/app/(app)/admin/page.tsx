import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Building2, CalendarCheck, CalendarClock, CheckCircle2, Euro, Gauge, TrendingUp, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { HBars, Panel, StatCard, VBars, type BarDatum } from "@/components/Charts";
import { btn, card, h2, input, label } from "@/components/ui";
import { createCommunity } from "@/app/actions";
import { eur, summarizeBilling, type Billing, type Payment } from "@/lib/billing";
import { addDays, formatDate, todayIn, zonedToUtc } from "@/lib/time";
import { sportInfo } from "@/lib/sports";
import { isDemoId } from "@/lib/demo";

export const metadata: Metadata = { title: "Administración · Urbas" };

const TZ = "Europe/Madrid";
const pct = (n: number) => `${Math.round(n)} %`;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, profile } = await requireUser();
  if (profile.global_role === "user") notFound();
  const isSuper = profile.global_role === "super_admin";
  const today = todayIn(TZ);
  const since = zonedToUtc(addDays(today, -30), "00:00", TZ).toISOString();

  const [{ data: allStats }, { data: fees }, { data: billing }, { data: payments }, { data: recent }] = await Promise.all([
    supabase.rpc("community_stats", { p_days: 30 }),
    supabase.from("community_fees").select("community_id, annual_fee"),
    supabase.from("manager_billing").select("*").eq("manager_id", profile.id).maybeSingle<Billing>(),
    supabase.from("payments").select("*").eq("manager_id", profile.id).order("period", { ascending: false }).returns<Payment[]>(),
    supabase
      .from("reservations")
      .select("starts_at, community_id, courts(sport)")
      .eq("status", "active")
      .gte("starts_at", since)
      .lt("starts_at", new Date().toISOString())
      .returns<{ starts_at: string; community_id: string; courts: { sport: string } }[]>(),
  ]);

  const stats = (allStats ?? []).filter((s: { manager_id: string | null }) =>
    isSuper ? !isDemoId(s.manager_id) : s.manager_id === profile.id,
  );
  const ids = new Set(stats.map((s: { community_id: string }) => s.community_id));
  const feeOf = new Map((fees ?? []).map((f) => [f.community_id, Number(f.annual_fee)]));

  const totals = stats.reduce(
    (a: { members: number; res: number; cancelled: number; booked: number; avail: number; income: number }, s: { community_id: string; members: number; reservations: number; cancelled: number; booked_minutes: number; available_minutes: number }) => ({
      members: a.members + Number(s.members),
      res: a.res + Number(s.reservations),
      cancelled: a.cancelled + Number(s.cancelled),
      booked: a.booked + Number(s.booked_minutes),
      avail: a.avail + Number(s.available_minutes),
      income: a.income + (feeOf.get(s.community_id) ?? 0),
    }),
    { members: 0, res: 0, cancelled: 0, booked: 0, avail: 0, income: 0 },
  );
  const occupancy = totals.avail ? (totals.booked / totals.avail) * 100 : 0;
  const cancelRate = totals.res + totals.cancelled ? (totals.cancelled / (totals.res + totals.cancelled)) * 100 : 0;

  const mine = (recent ?? []).filter((r) => ids.has(r.community_id));
  const perDay = new Map<string, number>();
  const perSport = new Map<string, number>();
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
  for (const r of mine) {
    const d = fmt.format(new Date(r.starts_at));
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
    perSport.set(r.courts.sport, (perSport.get(r.courts.sport) ?? 0) + 1);
  }
  const series: BarDatum[] = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(today, i - 29);
    return { label: d.slice(5).split("-").reverse().join("/"), value: perDay.get(d) ?? 0 };
  });
  const sportBars = [...perSport].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: `${sportInfo(k).emoji} ${sportInfo(k).label}`, value: v }));

  const communityBars = [...stats]
    .sort((a: { reservations: number }, b: { reservations: number }) => Number(b.reservations) - Number(a.reservations))
    .slice(0, 6)
    .map((s: { name: string; reservations: number }) => ({ label: s.name, value: Number(s.reservations) }));

  const summary = billing ? summarizeBilling(billing, payments ?? [], stats.length, today) : null;
  const margin = summary ? totals.income - summary.annualAmount : null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{isSuper ? "Todas las comunidades" : "Panel de administración"}</h1>
        <p className="text-sm text-slate-500">Métricas de los últimos 30 días.</p>
      </div>
      <Alert error={error} />

      {summary && (summary.state === "overdue" || summary.state === "due_soon") && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-xl border p-4 ${
            summary.state === "overdue"
              ? "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
              : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
          }`}
        >
          <AlertTriangle size={20} className="mt-0.5 shrink-0" />
          <p className="text-sm">
            {summary.state === "overdue" ? (
              <>
                <strong>Tienes {summary.overdue.length} pago(s) pendiente(s) de tu suscripción.</strong> Importe anual: {eur(summary.annualAmount)}.
              </>
            ) : (
              <>
                <strong>Tu próximo pago vence el {formatDate(summary.currentDue)}</strong> (en {summary.daysUntilDue} días): {eur(summary.annualAmount)}.
              </>
            )}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Comunidades" value={stats.length} icon={<Building2 size={22} />} />
        <StatCard label="Vecinos registrados" value={totals.members} icon={<Users size={22} />} tone="sky" />
        <StatCard label="Reservas (30 días)" value={totals.res} icon={<CalendarCheck size={22} />} tone="emerald" hint={`${pct(cancelRate)} de cancelaciones`} />
        <StatCard label="Ocupación media" value={pct(occupancy)} icon={<Gauge size={22} />} tone="amber" hint="Horas reservadas / horas disponibles" />
        <StatCard label="Ingresos anuales" value={eur(totals.income)} icon={<Euro size={22} />} tone="emerald" hint={`Lo que cobras a tus comunidades al año · ${eur(totals.income / 12)}/mes`} />
        {summary && (
          <>
            <StatCard label="Coste anual de la plataforma" value={eur(summary.annualAmount)} icon={<Euro size={22} />} tone="rose" hint={`${eur(billing!.price_per_community)}/año × ${stats.length} comunidades`} />
            <StatCard label="Margen anual" value={eur(margin!)} icon={<TrendingUp size={22} />} tone={margin! >= 0 ? "emerald" : "rose"} />
            <StatCard
              label="Próximo cobro"
              value={summary.state === "inactive" ? "—" : formatDate(summary.nextDue)}
              icon={summary.state === "paid" ? <CheckCircle2 size={22} /> : <CalendarClock size={22} />}
              tone={summary.state === "overdue" ? "rose" : summary.state === "paid" ? "emerald" : "amber"}
              hint={summary.state === "paid" ? "Este año ya está pagado" : summary.state === "overdue" ? "Pago pendiente" : undefined}
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title="Reservas por día (últimos 30 días)">
            {mine.length ? <VBars data={series} /> : <p className="text-sm text-slate-500">Todavía no hay reservas.</p>}
          </Panel>
        </div>
        <Panel title="Deportes más reservados">
          <HBars data={sportBars} />
        </Panel>
      </div>

      <Panel title="Tus comunidades">
        {stats.length ? (
          <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">Comunidad</th>
                  <th className="pb-2 font-medium">Vecinos</th>
                  <th className="pb-2 font-medium">Pistas</th>
                  <th className="pb-2 font-medium">Reservas</th>
                  <th className="pb-2 font-medium">Ocupación</th>
                  <th className="pb-2 font-medium">Precio/año</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {stats.map((s: { community_id: string; name: string; members: number; courts: number; reservations: number; booked_minutes: number; available_minutes: number }) => (
                  <tr key={s.community_id}>
                    <td className="py-2.5 font-medium">{s.name}</td>
                    <td>{Number(s.members)}</td>
                    <td>{Number(s.courts)}</td>
                    <td>{Number(s.reservations)}</td>
                    <td>{Number(s.available_minutes) ? pct((Number(s.booked_minutes) / Number(s.available_minutes)) * 100) : "—"}</td>
                    <td>{feeOf.has(s.community_id) ? eur(feeOf.get(s.community_id)!) : "—"}</td>
                    <td className="space-x-3 text-right">
                      <Link href={`/c/${s.community_id}/manage`} className="font-medium text-indigo-600 hover:underline">
                        Gestionar
                      </Link>
                      <Link href={`/c/${s.community_id}`} className="text-slate-500 hover:underline">
                        Ver
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {stats.map((s: { community_id: string; name: string; members: number; courts: number; reservations: number; booked_minutes: number; available_minutes: number }) => (
              <li key={s.community_id} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <p className="font-semibold">{s.name}</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-slate-500">Vecinos</dt>
                  <dd className="text-right font-medium">{Number(s.members)}</dd>
                  <dt className="text-slate-500">Pistas</dt>
                  <dd className="text-right font-medium">{Number(s.courts)}</dd>
                  <dt className="text-slate-500">Reservas (30 d)</dt>
                  <dd className="text-right font-medium">{Number(s.reservations)}</dd>
                  <dt className="text-slate-500">Ocupación</dt>
                  <dd className="text-right font-medium">
                    {Number(s.available_minutes) ? pct((Number(s.booked_minutes) / Number(s.available_minutes)) * 100) : "—"}
                  </dd>
                  <dt className="text-slate-500">Precio/año</dt>
                  <dd className="text-right font-medium">{feeOf.has(s.community_id) ? eur(feeOf.get(s.community_id)!) : "—"}</dd>
                </dl>
                <div className="mt-3 flex gap-2">
                  <Link href={`/c/${s.community_id}/manage`} className="flex min-h-10 flex-1 items-center justify-center rounded-lg bg-indigo-600 text-sm font-medium text-white">
                    Gestionar
                  </Link>
                  <Link href={`/c/${s.community_id}`} className="flex min-h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 text-sm font-medium dark:border-slate-700">
                    Ver
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          </>
        ) : (
          <p className="text-sm text-slate-500">Todavía no has creado ninguna comunidad.</p>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Comunidades más activas">
          <HBars data={communityBars} />
        </Panel>
        <Panel title="Historial de pagos de tu suscripción">
          {payments?.length ? (
            <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
              {payments.slice(0, 8).map((p) => (
                <li key={p.id} className="flex justify-between py-2">
                  <span>Año {p.period.slice(0, 4)}</span>
                  <span className="text-slate-500">
                    {formatDate(p.paid_at)} · <strong className="text-slate-900 dark:text-slate-100">{eur(Number(p.amount))}</strong> ·{" "}
                    <a href={`/api/receipts/${p.id}`} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline">
                      Recibo PDF
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Aún no hay pagos registrados.</p>
          )}
        </Panel>
      </div>

      <section className={`${card} max-w-lg`}>
        <h2 className={h2}>Nueva comunidad</h2>
        <form action={createCommunity} className="space-y-3">
          <input type="hidden" name="path" value="/admin" />
          <div>
            <label htmlFor="name" className={label}>
              Nombre
            </label>
            <input id="name" name="name" required maxLength={100} className={input} />
          </div>
          <div>
            <label htmlFor="address" className={label}>
              Dirección
            </label>
            <input id="address" name="address" maxLength={200} className={input} />
          </div>
          <div>
            <label htmlFor="fee" className={label}>
              Precio anual que paga la comunidad (€) — solo lo verás tú
            </label>
            <input id="fee" name="fee" inputMode="decimal" placeholder="0" className={input} />
          </div>
          <button className={btn}>Crear comunidad</button>
        </form>
      </section>
    </div>
  );
}
