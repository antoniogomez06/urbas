import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Building2, CalendarCheck, Euro, TrendingUp, UserCog, Users, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { HBars, Panel, StatCard, VBars, type BarDatum } from "@/components/Charts";
import { btn, btnDanger, btnSecondary, card, h2, input, label } from "@/components/ui";
import { deletePayment, recordPayment, saveBilling, setCommunityManager, setPropertyManager } from "@/app/actions";
import { eur, summarizeBilling, type Billing, type BillingState, type Payment } from "@/lib/billing";
import { todayIn } from "@/lib/time";
import { isDemoId } from "@/lib/demo";

export const metadata: Metadata = { title: "SuperAdmin · Urbas" };

const TZ = "Europe/Madrid";
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const pct = (n: number) => `${Math.round(n)} %`;

const STATE_BADGE: Record<BillingState, { text: string; cls: string }> = {
  paid: { text: "Al día", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  upcoming: { text: "Próximo", cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  due_soon: { text: "Vence pronto", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  overdue: { text: "Impagado", cls: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" },
  inactive: { text: "Inactivo", cls: "bg-slate-100 text-slate-500 dark:bg-slate-800" },
};

const ROLE_LABEL: Record<string, string> = {
  user: "Usuario",
  property_manager: "Administrador de fincas",
  super_admin: "SuperAdmin",
};

interface UserRow {
  id: string;
  email: string;
  full_name: string | null;
  global_role: string;
  created_at: string;
}
interface CommunityRow {
  id: string;
  name: string;
  manager_id: string | null;
  created_at: string;
}
interface StatRow {
  community_id: string;
  members: number;
  reservations: number;
  booked_minutes: number;
  available_minutes: number;
}

export default async function SuperAdminPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, profile } = await requireUser();
  if (profile.global_role !== "super_admin") notFound();
  const today = todayIn(TZ);

  const [allUsers, allCommunities, allBillings, allPayments, allStats] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, global_role, created_at").order("created_at", { ascending: false }).returns<UserRow[]>(),
    supabase.from("communities").select("id, name, manager_id, created_at").order("name").returns<CommunityRow[]>(),
    supabase.from("manager_billing").select("*").returns<Billing[]>(),
    supabase.from("payments").select("*").order("period", { ascending: false }).returns<Payment[]>(),
    supabase.rpc("community_stats", { p_days: 30 }),
  ]);
  // La demo pública no cuenta como negocio.
  const users = allUsers.data?.filter((u) => !isDemoId(u.id));
  const communities = allCommunities.data?.filter((c) => !isDemoId(c.manager_id));
  const billings = allBillings.data?.filter((b) => !isDemoId(b.manager_id));
  const payments = allPayments.data?.filter((p) => !isDemoId(p.manager_id));
  const stats = (allStats.data as (StatRow & { manager_id: string | null })[] | null)?.filter((s) => !isDemoId(s.manager_id));

  const managers = (users ?? []).filter((u) => u.global_role === "property_manager");
  const statOf = new Map<string, StatRow>((stats ?? []).map((s: StatRow) => [s.community_id, s]));
  const nameOf = new Map((users ?? []).map((u) => [u.id, u.full_name ?? u.email]));

  const rows = managers.map((m) => {
    const owned = (communities ?? []).filter((c) => c.manager_id === m.id);
    const billing = billings?.find((b) => b.manager_id === m.id) ?? null;
    const pays = payments?.filter((p) => p.manager_id === m.id) ?? [];
    const summary = billing ? summarizeBilling(billing, pays, owned.length, today) : null;
    return { m, owned, billing, pays, summary };
  });

  const annualRevenue = rows.reduce((a, r) => a + (r.billing?.active ? r.summary?.annualAmount ?? 0 : 0), 0);
  const collectedMonth = (payments ?? []).filter((p) => p.paid_at.slice(0, 7) === today.slice(0, 7)).reduce((a, p) => a + Number(p.amount), 0);
  const collectedYear = (payments ?? []).filter((p) => p.paid_at.slice(0, 4) === today.slice(0, 4)).reduce((a, p) => a + Number(p.amount), 0);
  const overdueRows = rows.filter((r) => r.summary?.state === "overdue");
  const overdueAmount = overdueRows.reduce((a, r) => a + r.summary!.overdue.length * r.summary!.annualAmount, 0);
  const totalRes = (stats ?? []).reduce((a: number, s: StatRow) => a + Number(s.reservations), 0);

  // Altas de usuarios por mes (últimos 6)
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - (5 - i), 1));
    return d.toISOString().slice(0, 7);
  });
  const signups: BarDatum[] = months.map((k) => ({
    label: k.slice(5) + "/" + k.slice(2, 4),
    value: (users ?? []).filter((u) => u.created_at.slice(0, 7) === k).length,
  }));

  const perCommunity = (communities ?? [])
    .map((c) => {
      const r = rows.find((x) => x.m.id === c.manager_id);
      const price = r?.billing?.active ? Number(r.billing.price_per_community) : 0;
      return { c, price, s: statOf.get(c.id) };
    })
    .sort((a, b) => b.price - a.price);

  const revenueBars = rows
    .map((r) => ({ label: r.m.full_name ?? r.m.email, value: r.summary?.annualAmount ?? 0, display: eur(r.summary?.annualAmount ?? 0) }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Panel SuperAdmin</h1>
        <p className="text-sm text-slate-500">Ingresos, administradores de fincas y comunidades de toda la plataforma.</p>
      </div>
      <Alert error={error} />

      {overdueRows.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" />
          <p>
            <strong>{overdueRows.length} administrador(es) con pagos pendientes</strong> por un total aproximado de {eur(overdueAmount)}:{" "}
            {overdueRows.map((r) => r.m.full_name ?? r.m.email).join(", ")}.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Ingresos anuales contratados" value={eur(annualRevenue)} icon={<TrendingUp size={22} />} tone="emerald" hint={`Equivale a ${eur(annualRevenue / 12)}/mes`} />
        <StatCard label="Cobrado este mes" value={eur(collectedMonth)} icon={<Wallet size={22} />} tone="emerald" hint={`Este año: ${eur(collectedYear)}`} />
        <StatCard label="Pendiente de cobro" value={eur(overdueAmount)} icon={<Euro size={22} />} tone={overdueAmount ? "rose" : "emerald"} hint={`${overdueRows.length} administrador(es)`} />
        <StatCard label="Ingreso anual medio por comunidad" value={eur(communities?.length ? annualRevenue / communities.length : 0)} icon={<Building2 size={22} />} tone="sky" />
        <StatCard label="Administradores de fincas" value={managers.length} icon={<UserCog size={22} />} />
        <StatCard label="Comunidades" value={communities?.length ?? 0} icon={<Building2 size={22} />} tone="sky" />
        <StatCard label="Usuarios" value={users?.length ?? 0} icon={<Users size={22} />} tone="amber" />
        <StatCard label="Reservas (30 días)" value={totalRes} icon={<CalendarCheck size={22} />} tone="emerald" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Ingresos por administrador (anual)">
          <HBars data={revenueBars} empty="Aún no hay administradores." />
        </Panel>
        <Panel title="Altas de usuarios (últimos 6 meses)">
          <VBars data={signups} />
        </Panel>
      </div>

      <section>
        <h2 className={h2}>Administradores de fincas</h2>
        <div className="space-y-3">
          {rows.length === 0 && <p className="text-sm text-slate-500">Todavía no hay administradores de fincas.</p>}
          {rows.map(({ m, owned, billing, pays, summary }) => {
            const badge = STATE_BADGE[summary?.state ?? "inactive"];
            return (
              <details key={m.id} className={`${card} group`}>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{m.full_name ?? m.email}</p>
                    <p className="text-sm text-slate-500">
                      {m.email} · {owned.length} comunidad(es)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="font-semibold tabular-nums">{summary ? eur(summary.annualAmount) : "Sin tarifa"} / año</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${summary ? badge.cls : STATE_BADGE.inactive.cls}`}>
                      {summary ? badge.text : "Sin configurar"}
                    </span>
                  </div>
                </summary>

                <div className="mt-5 grid gap-6 border-t border-slate-200 pt-5 lg:grid-cols-2 dark:border-slate-800">
                  <div>
                    <h3 className="mb-3 font-medium">Tarifa acordada</h3>
                    <form action={saveBilling} className="grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="path" value="/superadmin" />
                      <input type="hidden" name="manager" value={m.id} />
                      <div>
                        <label className={label}>Precio por comunidad al año (€)</label>
                        <input name="price" inputMode="decimal" required defaultValue={billing?.price_per_community ?? 0} className={input} />
                      </div>
                      <div>
                        <label className={label}>Fecha de cobro anual (día)</label>
                        <input type="number" name="billing_day" min={1} max={28} required defaultValue={billing?.billing_day ?? 1} className={input} />
                      </div>
                      <div>
                        <label className={label}>Mes de cobro</label>
                        <select name="billing_month" defaultValue={billing?.billing_month ?? 1} className={input}>
                          {MONTHS.map((m, i) => (
                            <option key={m} value={i + 1}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={label}>Inicio del contrato</label>
                        <input type="date" name="start_date" required defaultValue={billing?.start_date ?? today} className={input} />
                      </div>
                      <label className="flex items-center gap-2 self-end pb-2 text-sm">
                        <input type="checkbox" name="active" defaultChecked={billing?.active ?? true} /> Contrato activo
                      </label>
                      <div className="sm:col-span-2">
                        <button className={btn}>Guardar tarifa</button>
                      </div>
                    </form>

                    <h3 className="mb-2 mt-6 font-medium">Comunidades</h3>
                    <ul className="space-y-2 text-sm">
                      {owned.map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                          <Link href={`/c/${c.id}/manage`} className="font-medium text-indigo-600 hover:underline">
                            {c.name}
                          </Link>
                          <form action={setCommunityManager} className="flex gap-1">
                            <input type="hidden" name="path" value="/superadmin" />
                            <input type="hidden" name="community" value={c.id} />
                            <input type="email" name="email" required placeholder="Mover a otro admin (email)" className={`${input} !w-52 !py-1 text-xs`} />
                            <button className={btnSecondary}>Mover</button>
                          </form>
                        </li>
                      ))}
                      {!owned.length && <li className="text-slate-500">Sin comunidades.</li>}
                    </ul>
                  </div>

                  <div>
                    <h3 className="mb-3 font-medium">Registrar pago recibido</h3>
                    <form action={recordPayment} className="grid gap-3 sm:grid-cols-2">
                      <input type="hidden" name="path" value="/superadmin" />
                      <input type="hidden" name="manager" value={m.id} />
                      <div>
                        <label className={label}>Año que cubre</label>
                        <input type="number" name="period_year" required min={2020} max={2100} defaultValue={today.slice(0, 4)} className={input} />
                      </div>
                      <div>
                        <label className={label}>Importe (€)</label>
                        <input name="amount" inputMode="decimal" required defaultValue={summary?.annualAmount ?? 0} className={input} />
                      </div>
                      <div>
                        <label className={label}>Fecha de pago</label>
                        <input type="date" name="paid_at" required defaultValue={today} className={input} />
                      </div>
                      <div>
                        <label className={label}>Método</label>
                        <input name="method" maxLength={40} placeholder="Transferencia, Bizum…" className={input} />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={label}>Nota (opcional)</label>
                        <input name="note" maxLength={200} className={input} />
                      </div>
                      <div className="sm:col-span-2">
                        <button className={btn}>Registrar pago</button>
                      </div>
                    </form>

                    <h3 className="mb-2 mt-6 font-medium">Historial</h3>
                    {summary?.overdue.length ? (
                      <p className="mb-2 text-xs text-red-600">Años sin pagar: {summary.overdue.map((p) => p.slice(0, 4)).join(", ")}</p>
                    ) : null}
                    <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                      {pays.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                          <span>
                            Año {p.period.slice(0, 4)} · {eur(Number(p.amount))}
                            <span className="text-slate-500"> · {p.paid_at}{p.method ? ` · ${p.method}` : ""} · </span>
                            <a href={`/api/receipts/${p.id}`} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline">
                              Recibo PDF
                            </a>
                          </span>
                          <form action={deletePayment}>
                            <input type="hidden" name="path" value="/superadmin" />
                            <input type="hidden" name="id" value={p.id} />
                            <button className={btnDanger}>Borrar</button>
                          </form>
                        </li>
                      ))}
                      {!pays.length && <li className="py-1.5 text-slate-500">Sin pagos registrados.</li>}
                    </ul>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <Panel title="Ingresos por comunidad">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Comunidad</th>
                <th className="pb-2 font-medium">Administrador</th>
                <th className="pb-2 font-medium">Vecinos</th>
                <th className="pb-2 font-medium">Reservas 30d</th>
                <th className="pb-2 font-medium">Ocupación</th>
                <th className="pb-2 text-right font-medium">Ingreso/año</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {perCommunity.map(({ c, price, s }) => (
                <tr key={c.id}>
                  <td className="py-2.5 font-medium">{c.name}</td>
                  <td>{c.manager_id ? nameOf.get(c.manager_id) ?? "—" : "Sin asignar"}</td>
                  <td>{s ? Number(s.members) : 0}</td>
                  <td>{s ? Number(s.reservations) : 0}</td>
                  <td>{s && Number(s.available_minutes) ? pct((Number(s.booked_minutes) / Number(s.available_minutes)) * 100) : "—"}</td>
                  <td className="text-right font-semibold tabular-nums">{eur(price)}</td>
                </tr>
              ))}
              {!perCommunity.length && (
                <tr>
                  <td colSpan={6} className="py-3 text-slate-500">
                    Todavía no hay comunidades.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <ul className="space-y-3 md:hidden">
          {perCommunity.map(({ c, price, s }) => (
            <li key={c.id} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="truncate text-sm text-slate-500">{c.manager_id ? nameOf.get(c.manager_id) ?? "—" : "Sin asignar"}</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{eur(price)}/año</p>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {s ? Number(s.members) : 0} vecinos · {s ? Number(s.reservations) : 0} reservas (30 d) ·{" "}
                {s && Number(s.available_minutes) ? pct((Number(s.booked_minutes) / Number(s.available_minutes)) * 100) : "—"} ocupación
              </p>
            </li>
          ))}
          {!perCommunity.length && <li className="text-sm text-slate-500">Todavía no hay comunidades.</li>}
        </ul>
      </Panel>

      <section className={`${card} max-w-lg`}>
        <h2 className={h2}>Dar acceso de administrador de fincas</h2>
        <p className="mb-3 text-sm text-slate-500">Escribe el correo de su cuenta de Urbas. Si todavía no tiene, tiene que crearla antes.</p>
        <form action={setPropertyManager} className="space-y-3">
          <input type="hidden" name="path" value="/superadmin" />
          <input type="hidden" name="enabled" value="true" />
          <div>
            <label htmlFor="email" className={label}>
              Email
            </label>
            <input id="email" type="email" name="email" required maxLength={254} className={input} />
          </div>
          <button className={btn}>Conceder acceso</button>
        </form>
      </section>

      <Panel title={`Usuarios (${users?.length ?? 0})`}>
        <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
          {users?.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {u.full_name ?? "—"} <span className="text-slate-500">· {u.email}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="text-xs text-slate-500">{ROLE_LABEL[u.global_role] ?? u.global_role}</span>
                {u.global_role === "property_manager" && (
                  <form action={setPropertyManager}>
                    <input type="hidden" name="path" value="/superadmin" />
                    <input type="hidden" name="email" value={u.email} />
                    <input type="hidden" name="enabled" value="false" />
                    <button className={btnDanger}>Revocar</button>
                  </form>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
