import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { BrandIcon } from "@/lib/brand";

const SIZES = new Set(["192", "512"]);

/** Iconos de la PWA: /pwa-icon/192, /pwa-icon/512 (y ?maskable=1 para Android adaptable). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (!SIZES.has(size)) return new Response("No encontrado", { status: 404 });
  const px = Number(size);
  const maskable = request.nextUrl.searchParams.get("maskable") === "1";
  return new ImageResponse(<BrandIcon size={px} maskable={maskable} />, { width: px, height: px });
}
