import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailLayout, escapeHtml, sendEmail } from "@/lib/email";
import { eur, summarizeBilling, type Billing, type Payment } from "@/lib/billing";
import { formatDate, formatDateTime, todayIn } from "@/lib/time";
import { isDemoId } from "@/lib/demo";

export const dynamic = "force-dynamic";

const HOUR = 3_600_000;

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Se ejecuta cada hora (ver vercel.json): recordatorios de reservas y avisos de pago. */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createAdminClient();
  const now = Date.now();
  const result = { reservationReminders: 0, paymentReminders: 0 };

  // 1) Reservas que empiezan en menos de 24 h, para usuarios que aceptaron recordatorios.
  const { data: reservations } = await db
    .from("reservations")
    .select(
      "id, starts_at, created_at, profiles!reservations_user_id_fkey!inner(email, full_name, email_reminders), courts(name), communities(name, timezone)",
    )
    .eq("status", "active")
    .is("reminder_sent_at", null)
    .eq("profiles.email_reminders", true)
    .gt("starts_at", new Date(now).toISOString())
    .lte("starts_at", new Date(now + 24 * HOUR).toISOString())
    .returns<
      {
        id: string;
        starts_at: string;
        created_at: string;
        profiles: { email: string; full_name: string | null };
        courts: { name: string };
        communities: { name: string; timezone: string };
      }[]
    >();

  for (const r of reservations ?? []) {
    // Si se reservó con menos de 24 h de antelación no hace falta recordarlo.
    if (Date.parse(r.starts_at) - Date.parse(r.created_at) < 24 * HOUR) continue;
    const when = formatDateTime(r.starts_at, r.communities.timezone);
    const ok = await sendEmail({
      to: r.profiles.email,
      subject: `Recordatorio: ${r.courts.name} mañana`,
      html: emailLayout(
        "Tu reserva es en 24 horas",
        `<p>Hola${r.profiles.full_name ? " " + escapeHtml(r.profiles.full_name) : ""},</p>
         <p>Te recordamos tu reserva de <strong>${escapeHtml(r.courts.name)}</strong> en <strong>${escapeHtml(r.communities.name)}</strong>:</p>
         <p style="font-size:18px"><strong>${escapeHtml(when)}</strong></p>
         <p>Si no puedes asistir, cancélala desde la aplicación para liberar la pista.</p>`,
      ),
    });
    if (ok) {
      await db.from("reservations").update({ reminder_sent_at: new Date().toISOString() }).eq("id", r.id);
      result.reservationReminders++;
    }
  }

  // 2) Avisos de cobro anual a administradores de fincas (una vez por año, con 30 días de antelación).
  const today = todayIn("Europe/Madrid");
  const [{ data: billings }, { data: payments }, { data: communities }] = await Promise.all([
    db.from("manager_billing").select("*, profiles(email, full_name)").eq("active", true).returns<(Billing & { profiles: { email: string; full_name: string | null } })[]>(),
    db.from("payments").select("*").returns<Payment[]>(),
    db.from("communities").select("manager_id"),
  ]);

  for (const b of billings ?? []) {
    if (isDemoId(b.manager_id)) continue;
    const count = communities?.filter((c) => c.manager_id === b.manager_id).length ?? 0;
    const s = summarizeBilling(b, payments?.filter((p) => p.manager_id === b.manager_id) ?? [], count, today);
    const needsNotice = s.state === "overdue" || s.state === "due_soon";
    if (!needsNotice || b.last_reminder_period === s.currentPeriod || s.annualAmount <= 0) continue;

    const overdue = s.state === "overdue";
    const ok = await sendEmail({
      to: b.profiles.email,
      subject: overdue ? "Pago pendiente de tu suscripción a Urbas" : "Próximo pago de tu suscripción a Urbas",
      html: emailLayout(
        overdue ? "Tienes un pago pendiente" : "Se acerca la fecha de pago",
        `<p>Importe anual: <strong>${eur(s.annualAmount)}</strong> (${count} comunidades).</p>
         <p>Fecha de cobro: <strong>${escapeHtml(formatDate(s.currentDue))}</strong>.</p>
         <p>Si ya lo has abonado, ignora este mensaje: lo registraremos en breve.</p>`,
      ),
    });
    if (ok) {
      await db.from("manager_billing").update({ last_reminder_period: s.currentPeriod }).eq("manager_id", b.manager_id);
      result.paymentReminders++;
    }
  }

  return NextResponse.json(result);
}
