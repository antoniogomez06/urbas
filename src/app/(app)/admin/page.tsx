import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { btn, card, h2, input, label } from "@/components/ui";
import { createCommunity } from "@/app/actions";

export const metadata: Metadata = { title: "Administración · Urbas" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, profile } = await requireUser();
  if (profile.global_role === "user") notFound();

  let query = supabase.from("communities").select("id, name, address").order("name");
  if (profile.global_role === "property_manager") query = query.eq("manager_id", profile.id);
  const { data: communities } = await query;

  return (
    <div className="space-y-8">
      <Alert error={error} />
      <section>
        <h2 className={h2}>{profile.global_role === "super_admin" ? "Todas las comunidades" : "Mis comunidades administradas"}</h2>
        {communities?.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {communities.map((c) => (
              <div key={c.id} className={card}>
                <h3 className="font-semibold">{c.name}</h3>
                {c.address && <p className="text-sm text-slate-500">{c.address}</p>}
                <div className="mt-3 flex gap-2 text-sm">
                  <Link href={`/c/${c.id}/manage`} className="font-medium text-indigo-600 hover:underline">
                    Gestionar
                  </Link>
                  <Link href={`/c/${c.id}`} className="text-slate-500 hover:underline">
                    Ver reservas
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Todavía no has creado ninguna comunidad.</p>
        )}
      </section>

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
          <button className={btn}>Crear comunidad</button>
        </form>
      </section>
    </div>
  );
}
