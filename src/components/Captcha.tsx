"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: { reset: (widget?: string | HTMLElement) => void };
  }
}

/**
 * Widget de Cloudflare Turnstile (anti-robots). No pinta nada si no hay clave configurada.
 * Debe ir dentro del <form>: el widget añade solo el campo "cf-turnstile-response".
 * `resetKey` renueva el token (son de un solo uso) cada vez que cambia, p. ej. tras un error.
 */
export function Captcha({ resetKey }: { resetKey?: unknown }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (resetKey !== undefined && ref.current) window.turnstile?.reset(ref.current);
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div ref={ref} className="cf-turnstile flex justify-center" data-sitekey={SITE_KEY} data-theme="auto" data-language="es" />
    </>
  );
}
