"use client";

import { useFormStatus } from "react-dom";
import { btn } from "@/components/ui";

/** Botón de envío que se desactiva mientras el formulario se procesa (evita dobles envíos). */
export function SubmitButton({ children, pending: pendingText = "Un momento…", className = "" }: { children: React.ReactNode; pending?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${btn} ${className}`}>
      {pending ? pendingText : children}
    </button>
  );
}
