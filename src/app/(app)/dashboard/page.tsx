import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { btn, btnDanger, card, h2, input, label } from "@/components/ui";
import { cancelReservation, joinCommunity } from "@/app/actions";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Mis comunidades · Urbas" };

interface MembershipRow {
  role: "neighbor" | "president";
  communities: { id: string; name: string; address: string | null; timezone: string };
}
interface ReservationRow {
  id: string;
  starts_at: string;
  courts: { name: string };
  communities: { name: string; timezone: string };
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, user } = await requireUser();

  const [{ data: memberships }, { data: reservations }] = await Promise.all([
    supabase
      .from("memberships")
      .select("role, communities(id, name, address, timezone)")
      .eq("user_id", user.id)
      .returns<MembershipRow[]>(),
    supabase
      .from("reservations")
      .select("id, starts_at, courts(name), communities(name, timezone)")
      .eq("user_id", user.id)
      .eq("status", "active")
      .gt("ends_at", new Date().toISOString())
      .order("starts_at")
      .returns<ReservationRow[]>(),
  ]);

  return (
    <div className="space-y-8">
      <Alert error={error} />

      <section>
        <h2 className={h2}>Mis comunidades</h2>
        {memberships?.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {memberships.map(({ role, communities: c }) => (
              <Link key={c.id} href={`/c/${c.id}`} className={`${card} transition hover:border-indigo-400`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{c.name}</h3>
                  {role === "president" && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      Presidente
                    </span>
                  )}
                </div>
                {c.address && <p className="mt-1 text-sm text-slate-500">{c.address}</p>}
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Aún no perteneces a ninguna comunidad. Únete con el código que te haya dado tu administrador.</p>
        )}
      </section>

      <section className={`${card} max-w-md`}>
        <h2 className={h2}>Unirme a una comunidad</h2>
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

      <section>
        <h2 className={h2}>Mis próximas reservas</h2>
        {reservations?.length ? (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {reservations.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{r.courts.name}</p>
                  <p className="text-sm text-slate-500">
                    {r.communities.name} · {formatDateTime(r.starts_at, r.communities.timezone)}
                  </p>
                </div>
                <form action={cancelReservation}>
                  <input type="hidden" name="path" value="/dashboard" />
                  <input type="hidden" name="id" value={r.id} />
                  <button className={btnDanger}>Cancelar</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No tienes reservas próximas.</p>
        )}
      </section>
    </div>
  );
}
