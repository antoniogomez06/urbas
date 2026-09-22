import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { ArrowLeft, Lock, Pin } from "lucide-react";
import { btn, btnSecondary, card, h2, input, label } from "@/components/ui";
import { createForumThread, setForumNickname } from "@/app/actions";
import { formatDateTime } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Foro · Urbas" };

interface ThreadRow {
  id: string;
  title: string;
  author_nickname: string;
  pinned: boolean;
  locked: boolean;
  last_activity_at: string;
}

export default async function ForumPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireUser();
  const path = `/c/${id}/forum`;

  const { data: community } = await supabase.from("communities").select("id, name, timezone").eq("id", id).maybeSingle();
  if (!community) notFound();

  const [{ data: membership }, { data: threads }] = await Promise.all([
    supabase.from("memberships").select("forum_nickname").eq("community_id", id).eq("user_id", user.id).maybeSingle(),
    supabase
      .from("forum_threads")
      .select("id, title, author_nickname, pinned, locked, last_activity_at")
      .eq("community_id", id)
      .order("pinned", { ascending: false })
      .order("last_activity_at", { ascending: false })
      .returns<ThreadRow[]>(),
  ]);
  const nickname = membership?.forum_nickname ?? null;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/c/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          <ArrowLeft size={14} /> {community.name}
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Foro</h1>
        <p className="text-sm text-slate-500">Habla con tus vecinos: organiza partidos, propuestas o avisos.</p>
      </div>

      <Alert error={sp.error} />

      <section className={card}>
        <h2 className={h2}>Tu apodo en este foro</h2>
        <p className="mb-3 text-xs text-slate-500">
          Para no mostrar tu nombre real a otros vecinos, en el foro se usa un apodo que tú eliges (único en esta comunidad).
        </p>
        <form action={setForumNickname} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="path" value={path} />
          <input type="hidden" name="community" value={id} />
          <div className="flex-1">
            <label htmlFor="nickname" className={label}>
              Apodo
            </label>
            <input
              id="nickname"
              name="nickname"
              required
              minLength={2}
              maxLength={24}
              defaultValue={nickname ?? ""}
              placeholder="Ej. Vecino3E"
              className={input}
            />
          </div>
          <button className={btnSecondary}>{nickname ? "Cambiar apodo" : "Guardar apodo"}</button>
        </form>
      </section>

      {nickname ? (
        <section className={card}>
          <h2 className={h2}>Nuevo tema</h2>
          <form action={createForumThread} className="space-y-3">
            <input type="hidden" name="path" value={path} />
            <input type="hidden" name="community" value={id} />
            <div>
              <label htmlFor="title" className={label}>
                Título
              </label>
              <input id="title" name="title" required maxLength={120} className={input} />
            </div>
            <div>
              <label htmlFor="body" className={label}>
                Mensaje
              </label>
              <textarea id="body" name="body" required maxLength={4000} rows={3} className={input} />
            </div>
            <button className={btn}>Publicar</button>
          </form>
        </section>
      ) : (
        <p className="text-sm text-slate-500">Elige un apodo arriba para poder publicar. Ya puedes leer los temas.</p>
      )}

      <section>
        <h2 className={h2}>Temas</h2>
        {threads?.length ? (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {threads.map((t) => (
              <li key={t.id}>
                <Link href={`/c/${id}/forum/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {t.pinned && <Pin size={14} className="shrink-0 text-indigo-600" />}
                      {t.locked && <Lock size={14} className="shrink-0 text-slate-400" />}
                      {t.title}
                    </p>
                    <p className="text-sm text-slate-500">
                      {t.author_nickname} · {formatDateTime(t.last_activity_at, community.timezone)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">Todavía no hay ningún tema. ¡Empieza tú!</p>
        )}
      </section>
    </div>
  );
}
