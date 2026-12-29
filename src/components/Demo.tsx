import { FlaskConical } from "lucide-react";
import { enterDemo } from "@/app/auth/actions";
import { DEMO_ROLES, type DemoRole } from "@/lib/demo";

const roles = Object.entries(DEMO_ROLES) as [DemoRole, (typeof DEMO_ROLES)[DemoRole]][];

/** Acceso a la demo desde la pantalla de inicio de sesión. */
export function DemoAccess() {
  return (
    <section aria-labelledby="demo-title" className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
      <h2 id="demo-title" className="flex items-center gap-2 text-sm font-semibold">
        <FlaskConical size={16} className="text-indigo-600 dark:text-indigo-400" /> ¿Solo quieres verla?
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Entra en una comunidad inventada, sin registrarte.</p>
      <ul className="mt-3 space-y-2">
        {roles.map(([role, { label, hint }]) => (
          <li key={role}>
            <form action={enterDemo}>
              <button
                name="role"
                value={role}
                className="flex min-h-11 w-full items-baseline justify-between gap-3 rounded-lg border border-indigo-200 bg-white px-3 py-2.5 text-left text-sm transition hover:border-indigo-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-indigo-900 dark:bg-slate-900 dark:hover:border-indigo-600"
              >
                <span className="font-medium">{label}</span>
                <span className="text-right text-xs text-slate-500 dark:text-slate-400">{hint}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Aviso fijo mientras se usa la demo, con el cambio rápido de papel. */
export function DemoBanner({ email }: { email?: string }) {
  return (
    <div className="border-b border-indigo-200 bg-indigo-50 dark:border-indigo-900 dark:bg-indigo-950/60">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 text-sm">
        <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
          <FlaskConical size={16} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
          Demo con datos inventados. Toca lo que quieras: se restaura sola.
        </p>
        <form action={enterDemo} className="flex flex-wrap items-center gap-1.5" aria-label="Ver la demo como">
          <span className="text-xs text-slate-500 dark:text-slate-400">Ver como</span>
          {roles.map(([role, { email: e, label }]) => (
            <button
              key={role}
              name="role"
              value={role}
              disabled={e === email}
              className="min-h-8 rounded-full border border-indigo-200 bg-white px-3 text-xs font-medium text-indigo-700 transition hover:border-indigo-400 disabled:border-indigo-600 disabled:bg-indigo-600 disabled:text-white dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 dark:disabled:bg-indigo-600 dark:disabled:text-white"
            >
              {label}
            </button>
          ))}
        </form>
      </div>
    </div>
  );
}
