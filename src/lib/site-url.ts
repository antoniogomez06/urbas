import "server-only";
import { headers } from "next/headers";

/**
 * URL pública de la app, para los enlaces de los correos. Se prefiere la variable
 * de entorno; si falta, se deduce de la petición. Supabase solo aceptará redirecciones
 * a URLs que estén en su lista permitida, así que no es un vector de redirección abierta.
 */
export async function siteUrl(): Promise<string> {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
