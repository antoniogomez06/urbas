import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildReceiptPdf } from "@/lib/receipt";
import { eur } from "@/lib/billing";
import { isUuid } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** Justificante PDF de un pago: solo el superAdmin y el propio administrador (lo garantiza RLS). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse("No encontrado", { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("No autorizado", { status: 401 });

  const { data: payment } = await supabase
    .from("payments")
    .select("id, number, manager_id, period, amount, paid_at, method, note")
    .eq("id", id)
    .maybeSingle();
  if (!payment) return new NextResponse("No encontrado", { status: 404 });

  const [{ data: manager }, { data: billing }, { count }] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", payment.manager_id).maybeSingle(),
    supabase.from("manager_billing").select("price_per_community").eq("manager_id", payment.manager_id).maybeSingle(),
    supabase.from("communities").select("id", { count: "exact", head: true }).eq("manager_id", payment.manager_id),
  ]);

  const pdf = await buildReceiptPdf({
    number: Number(payment.number),
    year: payment.period.slice(0, 4),
    paidAt: payment.paid_at,
    amount: eur(Number(payment.amount)),
    method: payment.method,
    note: payment.note,
    payerName: manager?.full_name ?? manager?.email ?? "—",
    payerEmail: manager?.email ?? "",
    communities: count ?? 0,
    pricePerCommunity: billing ? eur(Number(billing.price_per_community)) : null,
    issuerName: process.env.RECEIPT_ISSUER_NAME ?? "Urbas",
    issuerTaxId: process.env.RECEIPT_ISSUER_TAX_ID ?? null,
    issuerAddress: process.env.RECEIPT_ISSUER_ADDRESS ?? null,
  });

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="justificante-${payment.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
