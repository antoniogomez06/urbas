import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { btnSecondary } from "@/components/ui";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireUser();
  const isManager = profile.global_role !== "user";
  const isSuper = profile.global_role === "super_admin";

  const link = "rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white";

  return (
    <>
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <nav className="flex flex-wrap items-center gap-1">
            <Link href="/dashboard" className="mr-3 text-lg font-bold tracking-tight">
              Urbas
            </Link>
            <Link href="/dashboard" className={link}>
              Mis comunidades
            </Link>
            {isManager && (
              <Link href="/admin" className={link}>
                Administración
              </Link>
            )}
            {isSuper && (
              <Link href="/superadmin" className={link}>
                SuperAdmin
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:block">{profile.full_name ?? profile.email}</span>
            <form action="/auth/signout" method="post">
              <button className={btnSecondary}>Cerrar sesión</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
    </>
  );
}
