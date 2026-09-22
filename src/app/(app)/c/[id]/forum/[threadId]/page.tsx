import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { ArrowLeft, Lock, LockOpen, Pin, PinOff, Trash2 } from "lucide-react";
import { btn, btnDanger, btnSecondary, card, h2, input, label } from "@/components/ui";
import {
  createForumReply,
  deleteForumReply,
  deleteForumThread,
  setForumNickname,
  setForumThreadLocked,
  setForumThreadPinned,
} from "@/app/actions";
import { formatDateTime } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Tema · Foro · Urbas" };

interface Thread {
  id: string;
  community_id: string;
  user_id: string;
  author_nickname: string;
  title: string;
  body: string;
  pinned: boolean;
  locked: boolean;
  created_at: string;
}
interface Reply {
  id: string;
  user_id: string;
  author_nickname: string;
  body: string;
  created_at: string;
}

export default async function ForumThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; threadId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id, threadId } = await params;
  const sp = await searchParams;
  if (!isUuid(id) || !isUuid(threadId)) notFound();
  const { supabase, user } = await requireUser();
  const path = `/c/${id}/forum/${threadId}`;

  const { data: community } = await supabase.from("communities").select("id, name, timezone").eq("id", id).maybeSingle();
  if (!community) notFound();

  const { data: thread } = await supabase
    .from("forum_threads")
    .select("id, community_id, user_id, author_nickname, title, body, pinned, locked, created_at")
    .eq("id", threadId)
    .maybeSingle<Thread>();
  if (!thread || thread.community_id !== id) notFound();

  const [{ data: replies }, { data: membership }, { data: canManage }] = await Promise.all([
    supabase
      .from("forum_replies")
      .select("id, user_id, author_nickname, body, created_at")
      .eq("thread_id", threadId)
      .order("created_at")
      .returns<Reply[]>(),
    supabase.from("memberships").select("forum_nickname").eq("community_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("can_manage", { cid: id }),
  ]);
  const nickname = membership?.forum_nickname ?? null;
  const canModerate = Boolean(canManage);
  const canDeleteThread = canModerate || thread.user_id === user.id;

  return (
    <div className="space-y-6">
      <Link href={`/c/${id}/forum`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
        <ArrowLeft size={14} /> Foro de {community.name}
      </Link>

      <Alert error={sp.error} />

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
              {thread.pinned && <Pin size={16} className="text-indigo-600" />}
              {thread.locked && <Lock size={16} className="text-slate-400" />}
              {thread.title}
            </h1>
            <p className="text-sm text-slate-500">
              {thread.author_nickname} · {formatDateTime(thread.created_at, community.timezone)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canModerate && (
              <>
                <form action={setForumThreadPinned}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={thread.id} />
                  <input type="hidden" name="pinned" value={(!thread.pinned).toString()} />
                  <button className={btnSecondary}>
                    {thread.pinned ? <PinOff size={14} className="mr-1.5" /> : <Pin size={14} className="mr-1.5" />}
                    {thread.pinned ? "Desfijar" : "Fijar arriba"}
                  </button>
                </form>
                <form action={setForumThreadLocked}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={thread.id} />
                  <input type="hidden" name="locked" value={(!thread.locked).toString()} />
                  <button className={btnSecondary}>
                    {thread.locked ? <LockOpen size={14} className="mr-1.5" /> : <Lock size={14} className="mr-1.5" />}
                    {thread.locked ? "Reabrir" : "Cerrar tema"}
                  </button>
                </form>
              </>
            )}
            {canDeleteThread && (
              <form action={deleteForumThread}>
                <input type="hidden" name="path" value={`/c/${id}/forum`} />
                <input type="hidden" name="id" value={thread.id} />
                <button className={btnDanger}>
                  <Trash2 size={14} className="mr-1.5" /> Eliminar tema
                </button>
              </form>
            )}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-line text-sm">{thread.body}</p>
      </section>

      <section className="space-y-3">
        {replies?.map((r) => (
          <div key={r.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-slate-500">
                {r.author_nickname} · {formatDateTime(r.created_at, community.timezone)}
              </p>
              {(canModerate || r.user_id === user.id) && (
                <form action={deleteForumReply}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={r.id} />
                  <button className="text-slate-400 hover:text-red-600" title="Eliminar mensaje">
                    <Trash2 size={14} />
                  </button>
                </form>
              )}
            </div>
            <p className="mt-1 whitespace-pre-line text-sm">{r.body}</p>
          </div>
        ))}
      </section>

      {!nickname && (
        <section className={card}>
          <h2 className={h2}>Elige tu apodo para responder</h2>
          <form action={setForumNickname} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="path" value={path} />
            <input type="hidden" name="community" value={id} />
            <div className="flex-1">
              <label htmlFor="nickname" className={label}>
                Apodo
              </label>
              <input id="nickname" name="nickname" required minLength={2} maxLength={24} placeholder="Ej. Vecino3E" className={input} />
            </div>
            <button className={btnSecondary}>Guardar apodo</button>
          </form>
        </section>
      )}

      {thread.locked && !canModerate ? (
        <p className="text-sm text-slate-500">Este tema está cerrado: no se pueden añadir más respuestas.</p>
      ) : (
        nickname && (
          <section className={card}>
            <h2 className={h2}>Responder</h2>
            <form action={createForumReply} className="space-y-3">
              <input type="hidden" name="path" value={path} />
              <input type="hidden" name="community" value={id} />
              <input type="hidden" name="thread" value={thread.id} />
              <textarea name="body" required maxLength={2000} rows={3} placeholder="Escribe tu respuesta…" className={input} />
              <button className={btn}>Responder</button>
            </form>
          </section>
        )
      )}
    </div>
  );
}
