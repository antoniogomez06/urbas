import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { btn, btnDanger, card, h2, input, label } from "@/components/ui";
import { setPropertyManager } from "@/app/actions";

export const metadata: Metadata = { title: "SuperAdmin · Urbas" };

export default async function SuperAdminPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, profile } = await requireUser();
  if (profile.global_role !== "super_admin") notFound();

  const [{ data: users }, { count: communityCount }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, global_role, created_at").order("created_at", { ascending: false }),
    supabase.from("communities").select("id", { count: "exact", head: true }),
  ]);

  const managers = users?.filter((u) => u.global_role === "property_manager") ?? [];

  return (
    <div className="space-y-8">
      <Alert error={error} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={card}>
          <p className="text-sm text-slate-500">Usuarios</p>
          <p className="text-3xl font-bold">{users?.length ?? 0}</p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-500">Administradores de fincas</p>
          <p className="text-3xl font-bold">{managers.length}</p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-500">Comunidades</p>
          <p className="text-3xl font-bold">{communityCount ?? 0}</p>
        </div>
      </div>

      <section className={`${card} max-w-lg`}>
        <h2 className={h2}>Dar acceso de administrador de fincas</h2>
        <p className="mb-3 text-sm text-slate-500">La persona debe haberse registrado antes con Google.</p>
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

      <section>
        <h2 className={h2}>Administradores de fincas</h2>
        {managers.length ? (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {managers.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <strong>{m.full_name ?? m.email}</strong> <span className="text-slate-500">· {m.email}</span>
                </span>
                <form action={setPropertyManager}>
                  <input type="hidden" name="path" value="/superadmin" />
                  <input type="hidden" name="email" value={m.email} />
                  <input type="hidden" name="enabled" value="false" />
                  <button className={btnDanger}>Revocar</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Todavía no hay administradores de fincas.</p>
        )}
      </section>

      <section>
        <h2 className={h2}>Todos los usuarios</h2>
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {users?.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <span>
                {u.full_name ?? "—"} <span className="text-slate-500">· {u.email}</span>
              </span>
              <span className="text-xs text-slate-500">{u.global_role}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
