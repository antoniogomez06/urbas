import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { CalendarPlus, Hourglass, MessagesSquare, Moon, ScrollText, Settings2, UserPlus } from "lucide-react";
import { CourtCover } from "@/components/CourtCover";
import { sportInfo } from "@/lib/sports";
import { btn, btnDanger, btnSecondary, card, h2 } from "@/components/ui";
import { cancelReservation, createReservation, joinWaitlist, leaveCommunity, leaveWaitlist } from "@/app/actions";
import { addDays, addMinutes, formatDay, formatTime, todayIn, zonedToUtc } from "@/lib/time";
import { isDate, isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Comunidad · Urbas" };

interface Court {
  id: string;
  name: string;
  sport: string;
  image_path: string | null;
  description: string | null;
  open_time: string;
  close_time: string;
  slot_minutes: number;
}

export default async function CommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ court?: string; date?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireUser();

  const { data: community } = await supabase
    .from("communities")
    .select("id, name, address, rules, timezone, max_active_reservations, cancel_min_hours")
    .eq("id", id)
    .maybeSingle();
  if (!community) notFound();
  const tz = community.timezone;

  const [{ data: courts }, { data: canManage }, { data: quiet }] = await Promise.all([
    supabase
      .from("courts")
      .select("id, name, sport, image_path, description, open_time, close_time, slot_minutes")
      .eq("community_id", id)
      .eq("active", true)
      .order("name")
      .returns<Court[]>(),
    supabase.rpc("can_manage", { cid: id }),
    supabase.from("quiet_hours").select("id, start_time, end_time, label").eq("community_id", id).order("start_time"),
  ]);
  const quietRanges = (quiet ?? []).map((q) => ({ ...q, start: q.start_time.slice(0, 5), end: q.end_time.slice(0, 5) }));

  const court = courts?.find((c) => c.id === sp.court) ?? courts?.[0];
  const today = todayIn(tz);
  const date = isDate(sp.date) && sp.date >= today && sp.date <= addDays(today, 13) ? sp.date : today;
  const path = `/c/${id}?${new URLSearchParams({ ...(court && { court: court.id }), date })}`;

  type Slot = { time: string; start: Date; state: "free" | "mine" | "taken" | "blocked" | "past" | "quiet"; resId?: string; waitId?: string; guests?: number };
  const slots: Slot[] = [];
  if (court) {
    const dayStart = zonedToUtc(date, "00:00", tz);
    const dayEnd = zonedToUtc(addDays(date, 1), "00:00", tz);
    const [{ data: busy }, { data: mine }, { data: blocks }, { data: waiting }] = await Promise.all([
      // De las reservas de los demás solo se sabe la hora, no de quién son.
      supabase.rpc("busy_slots", { p_court: court.id, p_from: dayStart.toISOString(), p_to: dayEnd.toISOString() }),
      supabase
        .from("reservations")
        .select("id, starts_at, ends_at, guests")
        .eq("court_id", court.id)
        .eq("user_id", user.id)
        .eq("status", "active")
        .lt("starts_at", dayEnd.toISOString())
        .gt("ends_at", dayStart.toISOString()),
      supabase
        .from("court_blocks")
        .select("starts_at, ends_at")
        .eq("court_id", court.id)
        .lt("starts_at", dayEnd.toISOString())
        .gt("ends_at", dayStart.toISOString()),
      supabase
        .from("waitlist")
        .select("id, starts_at")
        .eq("court_id", court.id)
        .eq("user_id", user.id)
        .gte("starts_at", dayStart.toISOString())
        .lt("starts_at", dayEnd.toISOString()),
    ]);

    const open = court.open_time.slice(0, 5);
    const close = court.close_time.slice(0, 5);
    const now = new Date();
    for (let t = open; addMinutes(t, court.slot_minutes) <= close; t = addMinutes(t, court.slot_minutes)) {
      const start = zonedToUtc(date, t, tz);
      const end = new Date(start.getTime() + court.slot_minutes * 60_000);
      const overlaps = (r: { starts_at: string; ends_at: string }) => new Date(r.starts_at) < end && new Date(r.ends_at) > start;
      const own = mine?.find(overlaps);
      const slotEnd = addMinutes(t, court.slot_minutes);
      const isQuiet = quietRanges.some((q) => t < q.end && slotEnd > q.start);
      let state: Slot["state"] = "free";
      if (isQuiet) state = "quiet";
      else if (blocks?.some(overlaps)) state = "blocked";
      else if (own && end > now) state = "mine";
      else if (start <= now) state = "past";
      else if (busy?.some(overlaps)) state = "taken";
      const wait = waiting?.find((w) => new Date(w.starts_at).getTime() === start.getTime());
      slots.push({ time: t, start, state, resId: own?.id, waitId: wait?.id, guests: own?.guests });
    }
  }

  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const tab = (active: boolean) =>
    `flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-indigo-600 text-white" : "bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"} border border-slate-200 dark:border-slate-800`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{community.name}</h1>
          {community.address && <p className="text-sm text-slate-500">{community.address}</p>}
          {quietRanges.length > 0 && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-violet-600 dark:text-violet-400">
              <Moon size={13} /> Horas de descanso:{" "}
              {quietRanges.map((q) => `${q.start}–${q.end}${q.label ? ` (${q.label})` : ""}`).join(" · ")}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Máx. {community.max_active_reservations} reservas activas · Cancelación hasta {community.cancel_min_hours} h antes
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/c/${id}/forum`} className={btnSecondary}>
            <MessagesSquare size={16} className="mr-1.5" /> Foro
          </Link>
          <Link href={`/c/${id}/messages`} className={btnSecondary}>
            Mensajes
          </Link>
          {canManage && (
            <Link href={`/c/${id}/manage`} className={btn}>
              <Settings2 size={16} className="mr-1.5" /> Gestionar comunidad
            </Link>
          )}
        </div>
      </div>

      <Alert error={sp.error} />

      {community.rules && (
        <details className={`${card} group`} open>
          <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
            <ScrollText size={18} className="text-indigo-600" /> Normas de la comunidad
          </summary>
          <p className="mt-3 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">{community.rules}</p>
        </details>
      )}

      {!courts?.length ? (
        <p className="text-sm text-slate-500">Esta comunidad aún no tiene pistas disponibles.</p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Pistas">
            {courts.map((c) => (
              <Link key={c.id} href={`/c/${id}?court=${c.id}&date=${date}`} className={tab(c.id === court?.id)}>
                <span aria-hidden="true">{sportInfo(c.sport).emoji}</span> {c.name}
              </Link>
            ))}
          </div>

          {court && (
            <section className={card}>
              <CourtCover sport={court.sport} imagePath={court.image_path} name={court.name} className="mb-4 h-44" />
              <div className="mb-4">
                <h2 className={h2}>{court.name}</h2>
                {court.description && <p className="text-sm text-slate-500">{court.description}</p>}
                <p className="mt-1 text-xs text-slate-500">
                  Horario {court.open_time.slice(0, 5)}–{court.close_time.slice(0, 5)} · franjas de {court.slot_minutes} min
                </p>
              </div>

              <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                {days.map((d) => (
                  <Link key={d} href={`/c/${id}?court=${court.id}&date=${d}`} className={tab(d === date)}>
                    {formatDay(d, tz)}
                  </Link>
                ))}
              </div>

              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {slots.map((s) => (
                  <li key={s.time} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                    <span className="text-sm font-medium tabular-nums">
                      {formatTime(s.start.toISOString(), tz)} – {formatTime(new Date(s.start.getTime() + court.slot_minutes * 60_000).toISOString(), tz)}
                    </span>
                    {s.state === "free" && (
                      <form action={createReservation} className="flex items-center gap-1.5">
                        <input type="hidden" name="path" value={path} />
                        <input type="hidden" name="court" value={court.id} />
                        <input type="hidden" name="start" value={s.start.toISOString()} />
                        <label
                          title="Invitados que llevas"
                          className="flex items-center rounded-lg border border-slate-300 bg-white pl-2 text-slate-500 focus-within:ring-2 focus-within:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                        >
                          <UserPlus size={14} aria-hidden="true" />
                          <input
                            type="number"
                            name="guests"
                            min={0}
                            max={8}
                            defaultValue={0}
                            aria-label="Invitados que llevas"
                            className="w-10 bg-transparent py-2 pl-1.5 text-sm text-slate-900 outline-none dark:text-slate-100"
                          />
                        </label>
                        <button className={btn}>Reservar</button>
                      </form>
                    )}
                    {s.state === "mine" && s.resId && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          Tuya{s.guests ? ` · +${s.guests}` : ""}
                        </span>
                        <a href={`/api/calendar/${s.resId}`} className={btnSecondary} title="Añadir al calendario del móvil">
                          <CalendarPlus size={14} />
                        </a>
                        <form action={cancelReservation}>
                          <input type="hidden" name="path" value={path} />
                          <input type="hidden" name="id" value={s.resId} />
                          <button className={btnDanger}>Cancelar</button>
                        </form>
                      </div>
                    )}
                    {s.state === "taken" &&
                      (s.waitId ? (
                        <form action={leaveWaitlist} className="flex items-center gap-2">
                          <span className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                            <Hourglass size={12} /> En espera
                          </span>
                          <input type="hidden" name="path" value={path} />
                          <input type="hidden" name="id" value={s.waitId} />
                          <button className={btnSecondary}>Salir</button>
                        </form>
                      ) : (
                        <form action={joinWaitlist} className="flex items-center gap-2">
                          <span className="text-xs text-slate-400">Ocupada</span>
                          <input type="hidden" name="path" value={path} />
                          <input type="hidden" name="court" value={court.id} />
                          <input type="hidden" name="start" value={s.start.toISOString()} />
                          <button className={btnSecondary} title="Te avisaremos si se libera">
                            Avisarme
                          </button>
                        </form>
                      ))}
                    {s.state === "blocked" && <span className="text-xs text-amber-600 dark:text-amber-400">No disponible</span>}
                    {s.state === "past" && <span className="text-xs text-slate-400">Pasada</span>}
                    {s.state === "quiet" && (
                      <span className="flex items-center gap-1 text-xs text-violet-600 dark:text-violet-400">
                        <Moon size={12} /> Descanso
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <form action={leaveCommunity}>
        <input type="hidden" name="path" value={`/c/${id}`} />
        <input type="hidden" name="community" value={id} />
        <button className={btnSecondary}>Salir de la comunidad</button>
      </form>
    </div>
  );
}
