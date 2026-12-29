import { describe, expect, it } from "vitest";
import { isDate, isTime, isUuid, safePath } from "@/lib/utils";
import { passwordProblem, validEmail } from "@/lib/validation";

describe("safePath", () => {
  it("solo deja volver a páginas de la propia web", () => {
    expect(safePath("/c/123?date=2027-01-15")).toBe("/c/123?date=2027-01-15");
    for (const bad of ["https://malo.example", "//malo.example", "/\\malo.example", "javascript:alert(1)", null, 3])
      expect(safePath(bad)).toBe("/dashboard");
  });
});

describe("datos de formularios", () => {
  it("valida fechas, horas e identificadores", () => {
    expect(isDate("2027-02-30x")).toBe(false);
    expect(isDate("2027-13-01")).toBe(false);
    expect(isTime("23:59")).toBe(true);
    expect(isTime("24:00")).toBe(false);
    expect(isUuid("de300000-0000-4000-8000-000000000001")).toBe(true);
    expect(isUuid("1 or 1=1")).toBe(false);
  });

  it("pide contraseñas con letras y números, de 8 a 72 caracteres", () => {
    expect(passwordProblem("corta1")).toBe("pw_short");
    expect(passwordProblem("solamenteletras")).toBe("pw_chars");
    expect(passwordProblem("a1".repeat(40))).toBe("pw_long");
    expect(passwordProblem("con espacios 1")).toBeNull();
  });

  it("acepta correos normales y rechaza lo que no lo es", () => {
    expect(validEmail("nombre.apellido+algo@correo.es")).toBe(true);
    for (const bad of ["sin-arroba", "a@b", "a b@c.es", "a@b.c"]) expect(validEmail(bad)).toBe(false);
  });
});
