import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import {
  ArrowLeft,
  CalendarClock,
  CalendarX2,
  KeyRound,
  Lock,
  MessageSquareOff,
  ShieldAlert,
  UserMinus,
  UserCog,
} from "lucide-react";
import { formatDateTime } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Auditoría · Urbas" };

const LABELS: Record<string, string> = {
  reservation_created: "Reserva creada",
  reservation_cancelled: "Reserva cancelada",
  member_left: "Un vecino salió de la comunidad",
  member_removed: "Vecino expulsado",
  member_role_changed: "Cambio de rol",
  court_blocked: "Pista bloqueada",
  court_unblocked: "Bloqueo de pista eliminado",
  join_code_regenerated: "Código de acceso regenerado",
  forum_thread_removed: "Tema del foro eliminado",
  forum_reply_removed: "Respuesta del foro eliminada",
};

const ICONS: Record<string, typeof ShieldAlert> = {
  reservation_created: CalendarClock,
  reservation_cancelled: CalendarX2,
  member_left: UserMinus,
  member_removed: UserMinus,
  member_role_changed: UserCog,
  court_blocked: Lock,
  court_unblocked: Lock,
  join_code_regenerated: KeyRound,
  forum_thread_removed: MessageSquareOff,
  forum_reply_removed: MessageSquareOff,
};

interface Person {
  id: string;
  full_name: string | null;
  email: string;
}

interface AuditRow {
  id: string;
  action: string;
  detail: string | null;
  created_at: string;
  actor: Person | null;
  target: Person | null;
}

export default async function AuditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireUser();

  const { data: canManage } = await supabase.rpc("can_manage", { cid: id });
  if (!canManage) notFound();

  const { data: community } = await supabase.from("communities").select("id, name, timezone").eq("id", id).maybeSingle();
  if (!community) notFound();

  const { data: rows } = await supabase
    .from("audit_log")
    .select(
      "id, action, detail, created_at, actor:profiles!audit_log_actor_id_fkey(id, full_name, email), target:profiles!audit_log_target_user_id_fkey(id, full_name, email)",
    )
    .eq("community_id", id)
    .order("created_at", { ascending: false })
    .limit(300)
    .returns<AuditRow[]>();

  const who = (p: AuditRow["actor"]) => (p ? (p.full_name ?? p.email) : "—");

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/c/${id}/manage`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
          <ArrowLeft size={14} /> Gestionar {community.name}
        </Link>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight">
          <ShieldAlert size={22} className="text-indigo-600" /> Auditoría
        </h1>
        <p className="text-sm text-slate-500">
          Expulsiones, cambios de rol, reservas, cancelaciones, bloqueos de pista y moderación del foro. Solo se conservan los últimos 30 días.
        </p>
      </div>

      {rows?.length ? (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {rows.map((r) => {
            const Icon = ICONS[r.action] ?? ShieldAlert;
            return (
              <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{LABELS[r.action] ?? r.action}</p>
                  <p className="text-sm text-slate-500">
                    {who(r.actor)}
                    {r.target && r.target.id !== r.actor?.id ? ` → ${who(r.target)}` : ""}
                    {r.detail ? ` · ${r.detail}` : ""}
                  </p>
                  <p className="text-xs text-slate-400">{formatDateTime(r.created_at, community.timezone)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No hay actividad registrada en los últimos 30 días.</p>
      )}
    </div>
  );
}
