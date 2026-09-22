import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { ArrowLeft, Lock, Pin, Users } from "lucide-react";
import { NicknameAvatar } from "@/components/NicknameAvatar";
import { btn, btnSecondary, card, input, label } from "@/components/ui";
import { createForumThread, setForumProfile } from "@/app/actions";
import { formatDateTime } from "@/lib/time";
import { isUuid } from "@/lib/utils";
import { SPORT_GROUPS, SPORTS, sportInfo } from "@/lib/sports";

export const metadata: Metadata = { title: "Foro · Urbas" };

interface ThreadRow {
  id: string;
  title: string;
  author_nickname: string;
  pinned: boolean;
  locked: boolean;
  sport: string | null;
  play_at: string | null;
  last_activity_at: string;
}

export default async function ForumPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; tab?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireUser();
  const path = `/c/${id}/forum`;
  const tab = sp.tab === "partidos" ? "partidos" : "todos";

  const { data: community } = await supabase.from("communities").select("id, name, timezone").eq("id", id).maybeSingle();
  if (!community) notFound();

  let threadsBase = supabase
    .from("forum_threads")
    .select("id, title, author_nickname, pinned, locked, sport, play_at, last_activity_at")
    .eq("community_id", id);
  threadsBase =
    tab === "partidos"
      ? threadsBase.not("play_at", "is", null).order("play_at", { ascending: true })
      : threadsBase.order("pinned", { ascending: false }).order("last_activity_at", { ascending: false });

  const [{ data: membership }, { data: threads }] = await Promise.all([
    supabase.from("memberships").select("forum_nickname, favorite_sport, bio").eq("community_id", id).eq("user_id", user.id).maybeSingle(),
    threadsBase.returns<ThreadRow[]>(),
  ]);
  const nickname = membership?.forum_nickname ?? null;

  const tabClass = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-indigo-600 text-white" : "bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"} border border-slate-200 dark:border-slate-800`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/c/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
            <ArrowLeft size={14} /> {community.name}
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Foro</h1>
          <p className="text-sm text-slate-500">Habla con tus vecinos: organiza partidos, propuestas o avisos.</p>
        </div>
        <Link href={`/c/${id}/messages`} className={btnSecondary}>
          Mensajes
        </Link>
      </div>

      <Alert error={sp.error} />

      <details className={card}>
        <summary className="cursor-pointer list-none font-semibold">Tu perfil en el foro {nickname && `· ${nickname}`}</summary>
        <p className="my-3 text-xs text-slate-500">
          Para no mostrar tu nombre real a otros vecinos, en el foro usas un apodo que tú eliges (único en esta comunidad), sin foto real.
        </p>
        <form action={setForumProfile} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="path" value={path} />
          <input type="hidden" name="community" value={id} />
          <div>
            <label htmlFor="nickname" className={label}>
              Apodo
            </label>
            <input id="nickname" name="nickname" required minLength={2} maxLength={24} defaultValue={nickname ?? ""} placeholder="Ej. Vecino3E" className={input} />
          </div>
          <div>
            <label htmlFor="favorite_sport" className={label}>
              Deporte favorito (opcional)
            </label>
            <select id="favorite_sport" name="favorite_sport" defaultValue={membership?.favorite_sport ?? ""} className={input}>
              <option value="">Sin indicar</option>
              {SPORT_GROUPS.flatMap((g) => g.items).map((k) => (
                <option key={k} value={k}>
                  {SPORTS[k].emoji} {SPORTS[k].label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="bio" className={label}>
              Sobre ti (opcional)
            </label>
            <textarea id="bio" name="bio" maxLength={300} rows={2} defaultValue={membership?.bio ?? ""} className={input} />
          </div>
          <button className={`${btnSecondary} sm:col-span-2`}>{nickname ? "Guardar" : "Guardar y poder publicar"}</button>
        </form>
      </details>

      {nickname ? (
        <details className={card}>
          <summary className="cursor-pointer list-none font-semibold">Nuevo tema</summary>
          <form action={createForumThread} className="mt-3 space-y-3">
            <input type="hidden" name="path" value={path} />
            <input type="hidden" name="community" value={id} />
            <input type="hidden" name="tz" value={community.timezone} />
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
            <fieldset className="rounded-lg border border-dashed border-slate-300 p-3 dark:border-slate-700">
              <legend className="px-1 text-xs font-medium text-slate-500">¿Es una convocatoria para jugar? (opcional)</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <select name="sport" defaultValue="" className={input}>
                  <option value="">No es una convocatoria</option>
                  {SPORT_GROUPS.flatMap((g) => g.items).map((k) => (
                    <option key={k} value={k}>
                      {SPORTS[k].emoji} {SPORTS[k].label}
                    </option>
                  ))}
                </select>
                <input type="date" name="play_date" className={input} />
                <input type="time" name="play_time" className={input} />
              </div>
            </fieldset>
            <button className={btn}>Publicar</button>
          </form>
        </details>
      ) : (
        <p className="text-sm text-slate-500">Elige un apodo arriba para poder publicar. Ya puedes leer los temas.</p>
      )}

      <div className="flex gap-2">
        <Link href={`/c/${id}/forum`} className={tabClass(tab === "todos")}>
          Todos los temas
        </Link>
        <Link href={`/c/${id}/forum?tab=partidos`} className={tabClass(tab === "partidos")}>
          <Users size={14} className="mr-1 inline" /> Buscar compañero
        </Link>
      </div>

      <section>
        {threads?.length ? (
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {threads.map((t) => (
              <li key={t.id}>
                <Link href={`/c/${id}/forum/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <NicknameAvatar nickname={t.author_nickname} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {t.pinned && <Pin size={14} className="shrink-0 text-indigo-600" />}
                      {t.locked && <Lock size={14} className="shrink-0 text-slate-400" />}
                      {t.sport && <span aria-hidden="true">{sportInfo(t.sport).emoji}</span>}
                      {t.title}
                    </p>
                    <p className="text-sm text-slate-500">
                      {t.author_nickname}
                      {t.play_at ? ` · Partido: ${formatDateTime(t.play_at, community.timezone)}` : ` · ${formatDateTime(t.last_activity_at, community.timezone)}`}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">
            {tab === "partidos" ? "No hay convocatorias abiertas ahora mismo." : "Todavía no hay ningún tema. ¡Empieza tú!"}
          </p>
        )}
      </section>
    </div>
  );
}
