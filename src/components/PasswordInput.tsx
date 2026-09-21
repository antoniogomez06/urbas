"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { input, label } from "@/components/ui";

/** Campo de contraseña con botón para mostrar/ocultar. */
export function PasswordInput({
  name,
  text,
  autoComplete,
  hint,
}: {
  name: string;
  text: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = `pw-${name}`;
  return (
    <div>
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          maxLength={72}
          autoComplete={autoComplete}
          className={`${input} pr-11`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
