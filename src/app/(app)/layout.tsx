import Link from "next/link";
import { BarChart3, Bell, Building2, LayoutDashboard, LogOut, Settings, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";

const link =
  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, profile } = await requireUser();
  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("read_at", null);
  const isManager = profile.global_role !== "user";
  const isSuper = profile.global_role === "super_admin";
  const initial = (profile.full_name ?? profile.email).charAt(0).toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <nav className="flex flex-wrap items-center gap-1">
            <Link href="/dashboard" className="mr-3 flex items-center gap-2 text-lg font-bold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Building2 size={18} />
              </span>
              Urbas
            </Link>
            <Link href="/dashboard" className={link}>
              <LayoutDashboard size={16} /> Mis comunidades
            </Link>
            <Link href="/stats" className={link}>
              <BarChart3 size={16} /> Estadísticas
            </Link>
            {isManager && (
              <Link href="/admin" className={link}>
                <Building2 size={16} /> Administración
              </Link>
            )}
            {isSuper && (
              <Link href="/superadmin" className={link}>
                <ShieldCheck size={16} /> SuperAdmin
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-1">
            <Link href="/notifications" className={`${link} relative`} aria-label={`Notificaciones${unread ? ` (${unread} sin leer)` : ""}`}>
              <Bell size={16} />
              {!!unread && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <Link href="/settings" className={link} aria-label="Ajustes">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" className="h-6 w-6 rounded-full" />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">{initial}</span>
              )}
              <span className="hidden sm:inline">{profile.full_name ?? profile.email}</span>
              <Settings size={15} className="text-slate-400" />
            </Link>
            <form action="/auth/signout" method="post">
              <button className={link} aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut size={16} />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
