export interface Billing {
  manager_id: string;
  price_per_community: number;
  billing_day: number;
  start_date: string;
  active: boolean;
  last_reminder_period: string | null;
}
export interface Payment {
  id: string;
  manager_id: string;
  period: string;
  amount: number;
  paid_at: string;
  method: string | null;
  note: string | null;
}

export type BillingState = "inactive" | "paid" | "upcoming" | "due_soon" | "overdue";

export interface BillingSummary {
  state: BillingState;
  /** Periodos (YYYY-MM-01) vencidos y sin pagar, incluido el actual si ya venció. */
  overdue: string[];
  currentPeriod: string;
  currentDue: string;
  daysUntilDue: number;
  monthlyAmount: number;
}

const periodOf = (date: string) => date.slice(0, 8) + "01";
const dueDate = (period: string, day: number) => period.slice(0, 8) + String(day).padStart(2, "0");
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

function nextPeriod(period: string) {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

/** Estado de cobro de un administrador: periodos vencidos, próximo vencimiento e importe mensual. */
export function summarizeBilling(
  billing: Billing,
  payments: Payment[],
  communityCount: number,
  today: string,
): BillingSummary {
  const paid = new Set(payments.map((p) => p.period));
  const currentPeriod = periodOf(today);
  const currentDue = dueDate(currentPeriod, billing.billing_day);
  const monthlyAmount = Math.round(billing.price_per_community * communityCount * 100) / 100;

  const overdue: string[] = [];
  if (billing.active) {
    for (let p = periodOf(billing.start_date); p <= currentPeriod; p = nextPeriod(p)) {
      if (!paid.has(p) && dueDate(p, billing.billing_day) >= billing.start_date && dueDate(p, billing.billing_day) < today) {
        overdue.push(p);
      }
    }
  }
  const daysUntilDue = daysBetween(today, currentDue);

  let state: BillingState;
  if (!billing.active) state = "inactive";
  else if (overdue.length) state = "overdue";
  else if (paid.has(currentPeriod)) state = "paid";
  else if (daysUntilDue >= 0 && daysUntilDue <= 7) state = "due_soon";
  else state = "upcoming";

  return { state, overdue, currentPeriod, currentDue, daysUntilDue, monthlyAmount };
}

export const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
