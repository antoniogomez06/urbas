import { describe, expect, it } from "vitest";
import { addDays, addMinutes, formatDate, formatTime, todayIn, zonedToUtc } from "@/lib/time";

const TZ = "Europe/Madrid";

describe("zonedToUtc", () => {
  it("aplica el horario de invierno y el de verano", () => {
    expect(zonedToUtc("2027-01-15", "19:00", TZ).toISOString()).toBe("2027-01-15T18:00:00.000Z");
    expect(zonedToUtc("2027-07-15", "19:00", TZ).toISOString()).toBe("2027-07-15T17:00:00.000Z");
  });

  // Los dos domingos en que cambia la hora: una reserva de las 9:00 tiene que seguir siendo a las 9:00.
  it.each([
    ["2027-03-28", "2027-03-28T07:00:00.000Z"],
    ["2027-10-31", "2027-10-31T08:00:00.000Z"],
  ])("no se desplaza el día del cambio de hora (%s)", (date, utc) => {
    const start = zonedToUtc(date, "09:00", TZ);
    expect(start.toISOString()).toBe(utc);
    expect(formatTime(start.toISOString(), TZ)).toBe("09:00");
  });

  it("respeta la zona horaria de cada comunidad", () => {
    expect(zonedToUtc("2027-01-15", "19:00", "Atlantic/Canary").toISOString()).toBe("2027-01-15T19:00:00.000Z");
  });
});

describe("fechas y horas sueltas", () => {
  it("suma minutos y días cambiando de hora, mes y año", () => {
    expect(addMinutes("21:00", 90)).toBe("22:30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("da la fecha de hoy en la zona pedida", () => {
    expect(todayIn(TZ)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(todayIn(TZ, 1)).toBe(addDays(todayIn(TZ), 1));
  });

  it("escribe las fechas como se leen en España", () => {
    expect(formatDate("2027-02-15")).toBe("15/2/2027");
  });
});
