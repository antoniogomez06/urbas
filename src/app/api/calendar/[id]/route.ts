import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildIcs } from "@/lib/ics";
import { siteUrl } from "@/lib/site-url";
import { isUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface ReservationRow {
  id: string;
  starts_at: string;
  ends_at: string;
  courts: { name: string };
  communities: { name: string; address: string | null };
}

/** Archivo .ics de una reserva para "Añadir al calendario". Solo la propia reserva. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse("No encontrado", { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("No autorizado", { status: 401 });

  const { data: reservation } = await supabase
    .from("reservations")
    .select("id, starts_at, ends_at, user_id, status, courts(name), communities(name, address)")
    .eq("id", id)
    .eq("status", "active")
    .maybeSingle<ReservationRow & { user_id: string; status: string }>();
  if (!reservation || reservation.user_id !== user.id) return new NextResponse("No encontrado", { status: 404 });

  const domain = new URL(await siteUrl()).host;
  const ics = buildIcs(
    {
      uid: reservation.id,
      summary: `${reservation.courts.name} · ${reservation.communities.name}`,
      description: "Reserva en Urbas",
      location: reservation.communities.address ?? reservation.communities.name,
      startsAt: reservation.starts_at,
      endsAt: reservation.ends_at,
    },
    domain,
  );

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="reserva.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
