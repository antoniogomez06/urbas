import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface ReceiptData {
  number: number;
  year: string;
  paidAt: string;
  amount: string;
  method: string | null;
  note: string | null;
  payerName: string;
  payerEmail: string;
  communities: number;
  pricePerCommunity: string | null;
  issuerName: string;
  issuerTaxId: string | null;
  issuerAddress: string | null;
}

/** Las fuentes estándar de PDF solo admiten Latin-1 (+ €): sustituimos el resto. */
const clean = (s: string) => s.replace(/[^\x20-\x7E -ÿ€]/g, "?");

export async function buildReceiptPdf(d: ReceiptData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Justificante de pago R-${d.year}-${String(d.number).padStart(6, "0")}`);
  pdf.setProducer("Urbas");
  const page = pdf.addPage([595, 842]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.06, 0.09, 0.16);
  const grey = rgb(0.4, 0.45, 0.53);
  const accent = rgb(0.31, 0.27, 0.9);

  let y = 780;
  const text = (t: string, x: number, size = 11, f = font, color = ink) =>
    page.drawText(clean(t), { x, y, size, font: f, color });
  const line = (label: string, value: string) => {
    text(label, 50, 10, font, grey);
    text(value, 200, 11, bold);
    y -= 22;
  };

  page.drawRectangle({ x: 0, y: 800, width: 595, height: 42, color: accent });
  y = 815;
  text("Urbas", 50, 18, bold, rgb(1, 1, 1));
  y = 760;
  text("JUSTIFICANTE DE PAGO", 50, 20, bold);
  y -= 24;
  text(`Nº R-${d.year}-${String(d.number).padStart(6, "0")}`, 50, 12, font, grey);
  y -= 40;

  text("Emisor", 50, 11, bold, accent);
  y -= 18;
  text(d.issuerName, 50, 11, bold);
  y -= 15;
  if (d.issuerTaxId) {
    text(`NIF/CIF: ${d.issuerTaxId}`, 50, 10, font, grey);
    y -= 14;
  }
  if (d.issuerAddress) {
    text(d.issuerAddress, 50, 10, font, grey);
    y -= 14;
  }
  y -= 16;

  text("Pagador", 50, 11, bold, accent);
  y -= 18;
  text(d.payerName, 50, 11, bold);
  y -= 15;
  text(d.payerEmail, 50, 10, font, grey);
  y -= 36;

  text("Detalle", 50, 11, bold, accent);
  y -= 22;
  line("Concepto", `Suscripción anual a Urbas · año ${d.year}`);
  line("Comunidades", String(d.communities));
  if (d.pricePerCommunity) line("Precio por comunidad", `${d.pricePerCommunity} / año`);
  line("Fecha de pago", d.paidAt);
  if (d.method) line("Método de pago", d.method);
  if (d.note) line("Nota", d.note);

  y -= 10;
  page.drawLine({ start: { x: 50, y: y + 8 }, end: { x: 545, y: y + 8 }, thickness: 0.8, color: rgb(0.85, 0.87, 0.9) });
  y -= 14;
  text("Importe total", 50, 12, bold);
  text(d.amount, 200, 16, bold, accent);

  y = 60;
  text("Este documento es un justificante de pago y no sustituye a una factura.", 50, 8.5, font, grey);

  return pdf.save();
}
