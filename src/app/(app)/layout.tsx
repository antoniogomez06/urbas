import Link from "next/link";
import { Building2, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { BottomNav, TopNav, type NavItem } from "@/components/Nav";
import { ThemeToggleButton } from "@/components/ThemeToggle";
import { DemoBanner } from "@/components/Demo";
import { isDemoUser } from "@/lib/demo";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, profile } = await requireUser();
  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("read_at", null);

  const items: NavItem[] = [
    { href: "/dashboard", label: "Inicio", icon: "home" },
    { href: "/stats", label: "Estadísticas", icon: "stats" },
    { href: "/notifications", label: "Avisos", icon: "bell", badge: unread ?? 0 },
  ];
  if (profile.global_role !== "user") items.push({ href: "/admin", label: "Admin", icon: "admin" });
  if (profile.global_role === "super_admin") items.push({ href: "/superadmin", label: "Super", icon: "super" });
  items.push({ href: "/settings", label: "Ajustes", icon: "settings" });

  const initial = (profile.full_name ?? profile.email).charAt(0).toUpperCase();

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Building2 size={18} />
            </span>
            Urbas
          </Link>
          <TopNav items={items} />
          <div className="flex items-center gap-1">
            <ThemeToggleButton />
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">{initial}</span>
            )}
            <span className="hidden max-w-40 truncate text-sm text-slate-600 lg:block dark:text-slate-300">{profile.full_name ?? profile.email}</span>
            <form action="/auth/signout" method="post">
              <button
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="flex h-10 w-10 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <LogOut size={18} />
              </button>
            </form>
          </div>
        </div>
      </header>
      {isDemoUser(user) && <DemoBanner email={user.email} />}
      {/* En móvil se deja hueco para la barra inferior fija */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:py-8 md:pb-8">{children}</main>
      <BottomNav items={items} />
    </>
  );
}
