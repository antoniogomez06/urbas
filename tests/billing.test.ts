import { describe, expect, it } from "vitest";
import { summarizeBilling, type Billing, type Payment } from "@/lib/billing";

const billing: Billing = {
  manager_id: "m",
  price_per_community: 120,
  billing_day: 15,
  billing_month: 2,
  start_date: "2025-02-15",
  active: true,
  last_reminder_period: null,
};
const paid = (...years: number[]) =>
  years.map((y) => ({ id: String(y), number: y, manager_id: "m", period: `${y}-01-01`, amount: 360, paid_at: `${y}-02-12`, method: null, note: null }) satisfies Payment);

describe("summarizeBilling", () => {
  it("multiplica el precio por las comunidades", () => {
    expect(summarizeBilling(billing, [], 3, "2025-01-10").annualAmount).toBe(360);
    expect(summarizeBilling({ ...billing, price_per_community: 33.33 }, [], 3, "2025-01-10").annualAmount).toBe(99.99);
  });

  it("avisa con 30 días de antelación, no antes", () => {
    expect(summarizeBilling(billing, paid(2025), 3, "2026-01-15").state).toBe("upcoming");
    expect(summarizeBilling(billing, paid(2025), 3, "2026-01-16").state).toBe("due_soon");
    expect(summarizeBilling(billing, paid(2025), 3, "2026-02-15")).toMatchObject({ state: "due_soon", daysUntilDue: 0 });
  });

  it("acumula los años sin pagar", () => {
    const s = summarizeBilling(billing, [], 3, "2027-03-01");
    expect(s.state).toBe("overdue");
    expect(s.overdue).toEqual(["2025-01-01", "2026-01-01", "2027-01-01"]);
  });

  it("si este año está pagado, el próximo cobro es el del año que viene", () => {
    const s = summarizeBilling(billing, paid(2025, 2026), 3, "2026-12-29");
    expect(s.state).toBe("paid");
    expect(s.nextDue).toBe("2027-02-15");
  });

  it("quien empieza a mitad de año paga el día que empieza", () => {
    const s = summarizeBilling({ ...billing, start_date: "2026-06-10" }, [], 1, "2026-05-20");
    expect(s.currentDue).toBe("2026-06-10");
    expect(s.state).toBe("due_soon");
  });

  it("una suscripción parada no genera impagos", () => {
    expect(summarizeBilling({ ...billing, active: false }, [], 3, "2027-03-01")).toMatchObject({ state: "inactive", overdue: [] });
  });
});
