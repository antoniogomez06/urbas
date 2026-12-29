import { describe, expect, it } from "vitest";
import { buildIcs } from "@/lib/ics";

const event = {
  uid: "abc",
  summary: "Pádel 1 · Residencial Los Almendros",
  description: "Lleva pala, bolas; y agua\nSuela limpia",
  startsAt: "2027-01-15T18:00:00+00:00",
  endsAt: "2027-01-15T19:30:00+00:00",
};

describe("buildIcs", () => {
  it("escribe las horas en UTC", () => {
    const ics = buildIcs(event, "urbas.test");
    expect(ics).toContain("DTSTART:20270115T180000Z\r\n");
    expect(ics).toContain("DTEND:20270115T193000Z\r\n");
    expect(ics).toContain("UID:abc@urbas.test\r\n");
  });

  it("escapa comas, puntos y coma y saltos de línea", () => {
    expect(buildIcs(event, "x")).toContain("DESCRIPTION:Lleva pala\\, bolas\\; y agua\\nSuela limpia");
  });

  it("parte las líneas de más de 75 caracteres", () => {
    const ics = buildIcs({ ...event, summary: "a".repeat(200) }, "x");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, "")).toContain("a".repeat(200));
  });
});
