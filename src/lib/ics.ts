/**
 * Genera archivos .ics (iCalendar) para "Añadir al calendario". Formato estándar:
 * lo abren directamente Google Calendar, Apple Calendario, Outlook y prácticamente
 * cualquier app de calendario, en Android, iPhone o escritorio, sin API específica.
 */

export interface IcsEvent {
  /** Identificador estable del evento (p. ej. el id de la reserva). */
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  /** ISO 8601, con zona horaria (timestamptz de Postgres). */
  startsAt: string;
  endsAt: string;
}

function toIcsUtc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

/** Escapa texto según RFC 5545 (coma, punto y coma, barra invertida, saltos de línea). */
function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Pliega líneas a 75 octetos, como exige RFC 5545 (evita problemas en algunos lectores). */
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  let out = line.slice(0, 75);
  let rest = line.slice(75);
  while (rest.length > 0) {
    out += "\r\n " + rest.slice(0, 74);
    rest = rest.slice(74);
  }
  return out;
}

export function buildIcs(event: IcsEvent, domain: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Urbas//Reservas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}@${domain}`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(event.startsAt)}`,
    `DTEND:${toIcsUtc(event.endsAt)}`,
    `SUMMARY:${escapeText(event.summary)}`,
    event.description ? `DESCRIPTION:${escapeText(event.description)}` : null,
    event.location ? `LOCATION:${escapeText(event.location)}` : null,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter((l): l is string => l !== null);
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
