export interface Billing {
  manager_id: string;
  /** Precio ANUAL por comunidad. */
  price_per_community: number;
  billing_day: number;
  billing_month: number;
  start_date: string;
  active: boolean;
  last_reminder_period: string | null;
}
export interface Payment {
  id: string;
  number: number;
  manager_id: string;
  /** Primer día del año que cubre el pago (YYYY-01-01). */
  period: string;
  amount: number;
  paid_at: string;
  method: string | null;
  note: string | null;
}

export type BillingState = "inactive" | "paid" | "upcoming" | "due_soon" | "overdue";

export interface BillingSummary {
  state: BillingState;
  /** Años (YYYY-01-01) vencidos y sin pagar. */
  overdue: string[];
  currentPeriod: string;
  /** Fecha de cobro del año en curso. */
  currentDue: string;
  daysUntilDue: number;
  /** El próximo cobro que toca: el de este año o, si ya está pagado, el del siguiente. */
  nextDue: string;
  /** Importe anual: precio por comunidad × comunidades. */
  annualAmount: number;
}

/** Días de antelación con los que se avisa de un cobro anual. */
export const DUE_SOON_DAYS = 30;

const pad = (n: number) => String(n).padStart(2, "0");
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * Fecha de cobro de un año. En el año de alta, si la fecha habitual ya pasó
 * antes del inicio del contrato, el primer cobro es el propio día de inicio.
 */
function dueDateFor(year: number, billing: Billing): string {
  const due = `${year}-${pad(billing.billing_month)}-${pad(billing.billing_day)}`;
  return due < billing.start_date ? billing.start_date : due;
}

/** Estado de cobro anual de un administrador: años vencidos, próxima fecha e importe. */
export function summarizeBilling(
  billing: Billing,
  payments: Payment[],
  communityCount: number,
  today: string,
): BillingSummary {
  const paid = new Set(payments.map((p) => p.period));
  const year = Number(today.slice(0, 4));
  const currentPeriod = `${year}-01-01`;
  const currentDue = dueDateFor(year, billing);
  const annualAmount = Math.round(billing.price_per_community * communityCount * 100) / 100;

  const overdue: string[] = [];
  if (billing.active) {
    for (let y = Number(billing.start_date.slice(0, 4)); y <= year; y++) {
      const period = `${y}-01-01`;
      if (!paid.has(period) && dueDateFor(y, billing) < today) overdue.push(period);
    }
  }
  const daysUntilDue = daysBetween(today, currentDue);

  let state: BillingState;
  if (!billing.active) state = "inactive";
  else if (overdue.length) state = "overdue";
  else if (paid.has(currentPeriod)) state = "paid";
  else if (daysUntilDue >= 0 && daysUntilDue <= DUE_SOON_DAYS) state = "due_soon";
  else state = "upcoming";

  const nextDue = state === "paid" ? dueDateFor(year + 1, billing) : currentDue;

  return { state, overdue, currentPeriod, currentDue, daysUntilDue, nextDue, annualAmount };
}

export const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
