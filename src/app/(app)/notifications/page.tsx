import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CalendarX2, Hourglass } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { btnSecondary } from "@/components/ui";
import { markNotificationsRead } from "@/app/actions";
import { safePath } from "@/lib/utils";

export const metadata: Metadata = { title: "Notificaciones · Urbas" };

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

const when = (iso: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Notification[]>();
  const unread = data?.filter((n) => !n.read_at).length ?? 0;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Notificaciones</h1>
        {unread > 0 && (
          <form action={markNotificationsRead}>
            <input type="hidden" name="path" value="/notifications" />
            <button className={btnSecondary}>Marcar todas como leídas</button>
          </form>
        )}
      </div>
      <Alert error={error} />
      {data?.length ? (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {data.map((n) => {
            const Icon = n.type === "slot_freed" ? Hourglass : n.type === "reservation_cancelled" ? CalendarX2 : Bell;
            const inner = (
              <div className="flex items-start gap-3 px-4 py-3">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${n.read_at ? "bg-slate-100 text-slate-500 dark:bg-slate-800" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"}`}>
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.read_at ? "" : "font-semibold"}`}>{n.title}</p>
                  {n.body && <p className="text-sm text-slate-500">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-slate-400">{when(n.created_at)}</p>
                </div>
                {!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-indigo-600" aria-label="Sin leer" />}
              </div>
            );
            return (
              <li key={n.id}>
                {n.link ? (
                  <Link href={safePath(n.link)} className="block transition hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    {inner}
                  </Link>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No tienes notificaciones.</p>
      )}
    </div>
  );
}
