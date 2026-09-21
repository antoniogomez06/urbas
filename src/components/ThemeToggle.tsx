"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { applyTheme, readTheme, type ThemeChoice } from "@/components/theme";

const OPTIONS: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Claro", Icon: Sun },
  { value: "dark", label: "Oscuro", Icon: Moon },
  { value: "system", label: "Sistema", Icon: Monitor },
];

function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice | null>(null);

  useEffect(() => {
    // Lee la preferencia guardada al montar (en el servidor no se conoce).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(readTheme());
  }, []);

  // Si se sigue al sistema, reacciona cuando el sistema cambia de tema.
  useEffect(() => {
    if (choice !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [choice]);

  const set = (next: ThemeChoice) => {
    applyTheme(next);
    setChoice(next);
  };
  return [choice, set] as const;
}

/** Selector completo (Claro / Oscuro / Sistema) para la página de Ajustes. */
export function ThemeSelector() {
  const [choice, set] = useTheme();
  return (
    <div role="radiogroup" aria-label="Tema de la aplicación" className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = choice === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => set(value)}
            className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition ${
              active
                ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-300"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Icon size={20} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Botón compacto que alterna entre claro y oscuro (cabecera y pantallas de acceso). */
export function ThemeToggleButton({ className = "" }: { className?: string }) {
  const [, set] = useTheme();
  return (
    <button
      type="button"
      onClick={() => set(document.documentElement.classList.contains("dark") ? "light" : "dark")}
      aria-label="Cambiar entre modo claro y oscuro"
      title="Cambiar tema"
      className={`flex h-10 w-10 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white ${className}`}
    >
      {/* Ambos iconos están en el HTML; el CSS muestra el que toca, así no hay desajuste al hidratar. */}
      <Sun size={18} className="hidden dark:block" />
      <Moon size={18} className="block dark:hidden" />
    </button>
  );
}
