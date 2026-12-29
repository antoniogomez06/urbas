/**
 * Demo sin registro. Las cuentas y sus datos se crean en la migración 0015_demo.sql, que también
 * impide cambiarles la contraseña o borrarlas y restaura todo cada hora.
 */
export const DEMO_ROLES = {
  neighbor: { email: "vecina@urbas.example", label: "Vecina", hint: "Reservar, foro y estadísticas", home: "/dashboard" },
  president: { email: "presidente@urbas.example", label: "Presidente", hint: "Gestionar pistas y vecinos", home: "/dashboard" },
  manager: { email: "fincas@urbas.example", label: "Administradora", hint: "Varias comunidades y cobros", home: "/admin" },
} as const;

export type DemoRole = keyof typeof DEMO_ROLES;

/** No es un secreto: son cuentas públicas y cualquiera puede entrar con el botón. */
export const DEMO_PASSWORD = "demo-urbas";

export const isDemoRole = (v: unknown): v is DemoRole => typeof v === "string" && Object.hasOwn(DEMO_ROLES, v);

/** Las filas de la demo comparten prefijo, para poder dejarlas fuera de las cuentas reales. */
export const isDemoId = (id: string | null | undefined) => id?.startsWith("de300000-0000-4000-8000-") ?? false;

/** El dato lo pone la base de datos en app_metadata; el usuario no puede cambiarlo. */
export const isDemoUser = (user: { app_metadata?: Record<string, unknown> }) => user.app_metadata?.demo === true;
