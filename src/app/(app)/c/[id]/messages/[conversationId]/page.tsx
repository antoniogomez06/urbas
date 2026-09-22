import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { ArrowLeft } from "lucide-react";
import { NicknameAvatar } from "@/components/NicknameAvatar";
import { btn, input } from "@/components/ui";
import { sendDm } from "@/app/actions";
import { formatDateTime } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Mensaje · Urbas" };

interface Message {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; conversationId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id, conversationId } = await params;
  const sp = await searchParams;
  if (!isUuid(id) || !isUuid(conversationId)) notFound();
  const { supabase, user } = await requireUser();
  const path = `/c/${id}/messages/${conversationId}`;

  const { data: community } = await supabase.from("communities").select("id, name, timezone").eq("id", id).maybeSingle();
  if (!community) notFound();

  const { data: conversation } = await supabase
    .from("dm_conversations")
    .select("id, community_id, user_a, user_b")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conversation || conversation.community_id !== id) notFound();
  const other = conversation.user_a === user.id ? conversation.user_b : conversation.user_a;

  const [{ data: otherMembership }, { data: messages }] = await Promise.all([
    supabase.from("memberships").select("forum_nickname").eq("community_id", id).eq("user_id", other).maybeSingle(),
    supabase
      .from("dm_messages")
      .select("id, sender_id, body, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at")
      .returns<Message[]>(),
  ]);
  const nickname = otherMembership?.forum_nickname ?? "Vecino";

  // Se marcan como leídos los mensajes del otro en cuanto se abre la conversación.
  await supabase.from("dm_messages").update({ read_at: new Date().toISOString() }).eq("conversation_id", conversationId).is("read_at", null).neq("sender_id", user.id);

  return (
    <div className="mx-auto flex max-w-2xl flex-col space-y-4">
      <div className="flex items-center gap-3">
        <Link href={`/c/${id}/messages`} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          <ArrowLeft size={18} />
        </Link>
        <NicknameAvatar nickname={nickname} />
        <h1 className="text-lg font-bold tracking-tight">{nickname}</h1>
      </div>

      <Alert error={sp.error} />

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {messages?.length ? (
          messages.map((m) => {
            const mine = m.sender_id === user.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-indigo-600 text-white" : "bg-slate-100 dark:bg-slate-800"}`}>
                  <p className="whitespace-pre-line">{m.body}</p>
                  <p className={`mt-1 text-[10px] ${mine ? "text-indigo-200" : "text-slate-400"}`}>{formatDateTime(m.created_at, community.timezone)}</p>
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-sm text-slate-500">Escribe el primer mensaje.</p>
        )}
      </div>

      <form action={sendDm} className="flex gap-2">
        <input type="hidden" name="path" value={path} />
        <input type="hidden" name="conversation" value={conversationId} />
        <input name="body" required maxLength={2000} placeholder="Escribe un mensaje…" className={input} />
        <button className={btn}>Enviar</button>
      </form>
    </div>
  );
}
