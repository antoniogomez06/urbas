import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { NicknameAvatar } from "@/components/NicknameAvatar";
import { formatDateTime } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Mensajes · Urbas" };

export default async function MessagesInboxPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireUser();

  const { data: community } = await supabase.from("communities").select("id, name, timezone").eq("id", id).maybeSingle();
  if (!community) notFound();

  const { data: conversations } = await supabase
    .from("dm_conversations")
    .select("id, user_a, user_b, last_message_at")
    .eq("community_id", id)
    .order("last_message_at", { ascending: false });

  const otherIds = (conversations ?? []).map((c) => (c.user_a === user.id ? c.user_b : c.user_a));
  const convIds = (conversations ?? []).map((c) => c.id);

  const [{ data: nicks }, { data: unread }] = await Promise.all([
    otherIds.length
      ? supabase.from("memberships").select("user_id, forum_nickname").eq("community_id", id).in("user_id", otherIds)
      : Promise.resolve({ data: [] as { user_id: string; forum_nickname: string | null }[] }),
    convIds.length
      ? supabase.from("dm_messages").select("conversation_id").is("read_at", null).neq("sender_id", user.id).in("conversation_id", convIds)
      : Promise.resolve({ data: [] as { conversation_id: string }[] }),
  ]);
  const nickOf = (uid: string) => nicks?.find((n) => n.user_id === uid)?.forum_nickname ?? "Vecino";
  const unreadIds = new Set((unread ?? []).map((u) => u.conversation_id));

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href={`/c/${id}/forum`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          <ArrowLeft size={14} /> Foro de {community.name}
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Mensajes</h1>
        <p className="text-sm text-slate-500">
          Conversaciones privadas: solo tú y la otra persona las véis, ni siquiera quien gestiona la comunidad.
        </p>
      </div>

      {conversations?.length ? (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {conversations.map((c) => {
            const other = c.user_a === user.id ? c.user_b : c.user_a;
            const nickname = nickOf(other);
            const hasUnread = unreadIds.has(c.id);
            return (
              <li key={c.id}>
                <Link href={`/c/${id}/messages/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <NicknameAvatar nickname={nickname} />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate ${hasUnread ? "font-semibold" : "font-medium"}`}>{nickname}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(c.last_message_at, community.timezone)}</p>
                  </div>
                  {hasUnread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-600" aria-label="Sin leer" />}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <MessageCircle size={16} /> Aún no tienes conversaciones. Escribe a alguien desde un tema del foro.
        </p>
      )}
    </div>
  );
}
