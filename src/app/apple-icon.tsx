import { ImageResponse } from "next/og";
import { BrandIcon } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  // iOS aplica sus propias esquinas redondeadas: se entrega a sangre.
  return new ImageResponse(<BrandIcon size={180} maskable />, { ...size });
}
