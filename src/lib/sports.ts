export type SportKey =
  | "padel"
  | "tenis"
  | "pickleball"
  | "squash"
  | "ping_pong"
  | "futbol"
  | "baloncesto"
  | "voleibol"
  | "piscina"
  | "gimnasio"
  | "barbacoa"
  | "sala_comun"
  | "otro";

interface SportInfo {
  label: string;
  emoji: string;
  /** Clases de Tailwind para el fondo cuando la pista no tiene foto. */
  gradient: string;
}

export const SPORTS: Record<SportKey, SportInfo> = {
  padel: { label: "Pádel", emoji: "🎾", gradient: "from-sky-500 to-blue-700" },
  tenis: { label: "Tenis", emoji: "🎾", gradient: "from-orange-500 to-amber-700" },
  pickleball: { label: "Pickleball", emoji: "🏓", gradient: "from-lime-500 to-emerald-700" },
  squash: { label: "Squash", emoji: "🥎", gradient: "from-slate-500 to-slate-800" },
  ping_pong: { label: "Ping pong", emoji: "🏓", gradient: "from-red-500 to-rose-700" },
  futbol: { label: "Fútbol / Fútbol sala", emoji: "⚽", gradient: "from-green-500 to-emerald-800" },
  baloncesto: { label: "Baloncesto", emoji: "🏀", gradient: "from-orange-500 to-red-700" },
  voleibol: { label: "Voleibol", emoji: "🏐", gradient: "from-yellow-400 to-orange-600" },
  piscina: { label: "Piscina", emoji: "🏊", gradient: "from-cyan-400 to-blue-600" },
  gimnasio: { label: "Gimnasio", emoji: "🏋️", gradient: "from-zinc-600 to-zinc-900" },
  barbacoa: { label: "Barbacoa", emoji: "🍖", gradient: "from-amber-600 to-red-800" },
  sala_comun: { label: "Sala común", emoji: "🛋️", gradient: "from-violet-500 to-purple-800" },
  otro: { label: "Otro espacio", emoji: "📍", gradient: "from-indigo-500 to-indigo-800" },
};

/** Orden lógico para el selector: de lo más habitual a lo menos. */
export const SPORT_GROUPS: { label: string; items: SportKey[] }[] = [
  { label: "Deportes de raqueta", items: ["padel", "tenis", "pickleball", "squash", "ping_pong"] },
  { label: "Deportes de equipo", items: ["futbol", "baloncesto", "voleibol"] },
  { label: "Ocio y bienestar", items: ["piscina", "gimnasio"] },
  { label: "Zonas comunes", items: ["barbacoa", "sala_comun", "otro"] },
];

/** Espacios que no cuentan como actividad deportiva en las estadísticas. */
export const NON_SPORT: SportKey[] = ["barbacoa", "sala_comun"];

export function sportInfo(key: string | null | undefined): SportInfo {
  return SPORTS[(key ?? "otro") as SportKey] ?? SPORTS.otro;
}

export const isSportKey = (v: unknown): v is SportKey => typeof v === "string" && v in SPORTS;
