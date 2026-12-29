import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Alert } from "@/components/Alert";
import { Euro, Moon, ShieldAlert } from "lucide-react";
import { CourtCover } from "@/components/CourtCover";
import { SportSelect } from "@/components/SportSelect";
import { btn, btnDanger, btnSecondary, card, h2, input, label } from "@/components/ui";
import {
  addQuietHours,
  deleteQuietHours,
  setCommunityFee,
  cancelReservation,
  createBlock,
  deleteBlock,
  deleteCourt,
  regenerateCode,
  removeMember,
  saveCourt,
  setMemberRole,
  toggleCourt,
  updateCommunity,
} from "@/app/actions";
import { formatDateTime, todayIn } from "@/lib/time";
import { isUuid } from "@/lib/utils";

export const metadata: Metadata = { title: "Gestión de comunidad · Urbas" };

interface Court {
  id: string;
  name: string;
  sport: string;
  image_path: string | null;
  description: string | null;
  open_time: string;
  close_time: string;
  slot_minutes: number;
  active: boolean;
}

function CourtFields({ court }: { court?: Court }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className={label}>Nombre</label>
        <input name="name" required maxLength={60} defaultValue={court?.name} className={input} />
      </div>
      <div>
        <label className={label}>Tipo de pista / espacio</label>
        <SportSelect defaultValue={court?.sport ?? "padel"} />
      </div>
      <div>
        <label className={label}>Apertura</label>
        <input type="time" name="open_time" required defaultValue={court?.open_time.slice(0, 5) ?? "09:00"} className={input} />
      </div>
      <div>
        <label className={label}>Cierre</label>
        <input type="time" name="close_time" required defaultValue={court?.close_time.slice(0, 5) ?? "22:00"} className={input} />
      </div>
      <div>
        <label className={label}>Duración de cada franja (min)</label>
        <input type="number" name="slot_minutes" required min={15} max={480} step={15} defaultValue={court?.slot_minutes ?? 60} className={input} />
      </div>
      <div>
        <label className={label}>Descripción</label>
        <input name="description" maxLength={300} defaultValue={court?.description ?? ""} className={input} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Foto (JPG, PNG o WebP, máx. 3 MB)</label>
        <input
          type="file"
          name="image"
          accept="image/jpeg,image/png,image/webp"
          className={`${input} file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-sm file:font-medium file:text-indigo-700`}
        />
        {court?.image_path && (
          <label className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <input type="checkbox" name="remove_image" /> Quitar la foto actual
          </label>
        )}
      </div>
    </div>
  );
}

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireUser();

  const { data: canManage } = await supabase.rpc("can_manage", { cid: id });
  if (!canManage) notFound();
  const { data: isAdmin } = await supabase.rpc("is_community_admin", { cid: id });

  const { data: community } = await supabase
    .from("communities")
    .select("id, name, address, rules, timezone, max_active_reservations, cancel_min_hours")
    .eq("id", id)
    .single();
  if (!community) notFound();
  const tz = community.timezone;
  const nowIso = new Date().toISOString();

  const [{ data: joinCode }, { data: courts }, { data: members }, { data: reservations }, { data: blocks }, { data: quiet }, { data: fee }] =
    await Promise.all([
      supabase.rpc("get_join_code", { p_community: id }),
      supabase
        .from("courts")
        .select("id, name, sport, image_path, description, open_time, close_time, slot_minutes, active")
        .eq("community_id", id)
        .order("name")
        .returns<Court[]>(),
      supabase
        .from("memberships")
        .select("user_id, role, joined_at, profiles(full_name, email)")
        .eq("community_id", id)
        .order("joined_at")
        .returns<{ user_id: string; role: "neighbor" | "president"; joined_at: string; profiles: { full_name: string | null; email: string } }[]>(),
      supabase
        .from("reservations")
        .select("id, starts_at, courts(name), profiles!reservations_user_id_fkey(full_name, email)")
        .eq("community_id", id)
        .eq("status", "active")
        .gt("ends_at", nowIso)
        .order("starts_at")
        .limit(100)
        .returns<{ id: string; starts_at: string; courts: { name: string }; profiles: { full_name: string | null; email: string } }[]>(),
      supabase
        .from("court_blocks")
        .select("id, starts_at, ends_at, reason, courts!inner(name, community_id)")
        .eq("courts.community_id", id)
        .gt("ends_at", nowIso)
        .order("starts_at")
        .returns<{ id: string; starts_at: string; ends_at: string; reason: string | null; courts: { name: string } }[]>(),
      supabase.from("quiet_hours").select("id, start_time, end_time, label").eq("community_id", id).order("start_time"),
      isAdmin ? supabase.from("community_fees").select("annual_fee").eq("community_id", id).maybeSingle() : Promise.resolve({ data: null }),
    ]);

  const path = `/c/${id}/manage`;
  const today = todayIn(tz);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/c/${id}`} className="text-sm text-indigo-600 hover:underline">
            ← Volver a la comunidad
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Gestionar {community.name}</h1>
        </div>
        <Link href={`/c/${id}/manage/audit`} className={btnSecondary}>
          <ShieldAlert size={16} className="mr-1.5" /> Consultar auditoría
        </Link>
      </div>
      <Alert error={error} />

      <section className={card}>
        <h2 className={h2}>Código de acceso</h2>
        <p className="mb-3 text-sm text-slate-500">Compártelo solo con los vecinos. Si se filtra, genera uno nuevo: el anterior deja de funcionar.</p>
        <div className="flex flex-wrap items-center gap-3">
          <code className="rounded-lg bg-slate-100 px-4 py-2 font-mono text-lg tracking-widest dark:bg-slate-800">{joinCode}</code>
          <form action={regenerateCode}>
            <input type="hidden" name="path" value={path} />
            <input type="hidden" name="community" value={id} />
            <button className={btnSecondary}>Regenerar código</button>
          </form>
        </div>
      </section>

      <section className={card}>
        <h2 className={h2}>Ajustes</h2>
        <form action={updateCommunity} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="path" value={path} />
          <input type="hidden" name="community" value={id} />
          <div>
            <label className={label}>Nombre</label>
            <input name="name" required maxLength={100} defaultValue={community.name} className={input} />
          </div>
          <div>
            <label className={label}>Dirección</label>
            <input name="address" maxLength={200} defaultValue={community.address ?? ""} className={input} />
          </div>
          <div>
            <label className={label}>Máx. reservas activas por vecino</label>
            <input type="number" name="max_active_reservations" min={1} max={20} required defaultValue={community.max_active_reservations} className={input} />
          </div>
          <div>
            <label className={label}>Horas mínimas de antelación para cancelar</label>
            <input type="number" name="cancel_min_hours" min={0} max={168} required defaultValue={community.cancel_min_hours} className={input} />
          </div>
          <div className="sm:col-span-2">
            <label className={label}>Normas de la comunidad (las verán los vecinos antes de reservar)</label>
            <textarea
              name="rules"
              rows={5}
              maxLength={2000}
              defaultValue={community.rules ?? ""}
              placeholder="Ej.: Uso máximo de 1 hora. Prohibido el calzado de calle en la pista. Respetar el silencio de 14:00 a 16:00."
              className={input}
            />
          </div>
          <div className="sm:col-span-2">
            <button className={btn}>Guardar ajustes</button>
          </div>
        </form>
      </section>

      <section className={card}>
        <h2 className={`${h2} flex items-center gap-2`}>
          <Moon size={18} /> Horas de descanso
        </h2>
        <p className="mb-4 text-sm text-slate-500">
          Franjas en las que no se puede reservar ninguna pista de la comunidad (siesta, silencio, etc.). Se aplican todos los días.
        </p>
        {quiet?.length ? (
          <ul className="mb-4 divide-y divide-slate-200 dark:divide-slate-800">
            {quiet.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <strong className="tabular-nums">
                    {q.start_time.slice(0, 5)} – {q.end_time.slice(0, 5)}
                  </strong>
                  {q.label && <span className="text-slate-500"> · {q.label}</span>}
                </span>
                <form action={deleteQuietHours}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={q.id} />
                  <button className={btnDanger}>Quitar</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-slate-500">No hay horas de descanso configuradas.</p>
        )}
        <form action={addQuietHours} className="grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="path" value={path} />
          <input type="hidden" name="community" value={id} />
          <div>
            <label className={label}>Desde</label>
            <input type="time" name="start_time" required defaultValue="14:00" className={input} />
          </div>
          <div>
            <label className={label}>Hasta</label>
            <input type="time" name="end_time" required defaultValue="16:00" className={input} />
          </div>
          <div className="sm:col-span-2">
            <label className={label}>Motivo (opcional)</label>
            <input name="label" maxLength={60} placeholder="Siesta, silencio…" className={input} />
          </div>
          <div className="sm:col-span-4">
            <button className={btn}>Añadir franja</button>
          </div>
        </form>
      </section>

      {isAdmin && (
        <section className={card}>
          <h2 className={`${h2} flex items-center gap-2`}>
            <Euro size={18} /> Precio de la comunidad
          </h2>
          <p className="mb-3 text-sm text-slate-500">
            Lo que cobras a esta comunidad al año. Es privado: solo lo ven tú y el superAdmin (ni el presidente ni los vecinos).
          </p>
          <form action={setCommunityFee} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="path" value={path} />
            <input type="hidden" name="community" value={id} />
            <div>
              <label className={label}>Precio anual (€)</label>
              <input name="fee" inputMode="decimal" required defaultValue={fee?.annual_fee ?? 0} className={input} />
            </div>
            <button className={btn}>Guardar precio</button>
          </form>
        </section>
      )}

      <section className={card}>
        <h2 className={h2}>Pistas</h2>
        <ul className="mb-6 space-y-3">
          {courts?.map((c) => (
            <li key={c.id} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <CourtCover sport={c.sport} imagePath={c.image_path} name={c.name} className="mb-3 h-28" />
              <form action={saveCourt} className="space-y-3">
                <input type="hidden" name="path" value={path} />
                <input type="hidden" name="community" value={id} />
                <input type="hidden" name="id" value={c.id} />
                <CourtFields court={c} />
                <div className="flex flex-wrap gap-2">
                  <button className={btn}>Guardar</button>
                  {!c.active && <span className="self-center text-xs text-amber-600">Desactivada</span>}
                </div>
              </form>
              <div className="mt-2 flex gap-2">
                <form action={toggleCourt}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value={String(!c.active)} />
                  <button className={btnSecondary}>{c.active ? "Desactivar" : "Activar"}</button>
                </form>
                <form action={deleteCourt}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={c.id} />
                  <button className={btnDanger}>Eliminar (borra sus reservas)</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
        <h3 className="mb-2 font-medium">Añadir pista</h3>
        <form action={saveCourt} className="space-y-3">
          <input type="hidden" name="path" value={path} />
          <input type="hidden" name="community" value={id} />
          <CourtFields />
          <button className={btn}>Crear pista</button>
        </form>
      </section>

      <section className={card}>
        <h2 className={h2}>Bloqueos de pistas</h2>
        <p className="mb-4 text-sm text-slate-500">
          Al bloquear un tramo se cancelan las reservas que caigan dentro y se avisa a los vecinos afectados.
        </p>
        {courts?.length ? (
          <form action={createBlock} className="mb-6 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="path" value={path} />
            <input type="hidden" name="tz" value={tz} />
            <div className="sm:col-span-2">
              <label className={label}>Pista</label>
              <select name="court" required className={input}>
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Desde</label>
              <div className="flex gap-2">
                <input type="date" name="start_date" required min={today} defaultValue={today} className={input} />
                <input type="time" name="start_time" required defaultValue="09:00" className={input} />
              </div>
            </div>
            <div>
              <label className={label}>Hasta</label>
              <div className="flex gap-2">
                <input type="date" name="end_date" required min={today} defaultValue={today} className={input} />
                <input type="time" name="end_time" required defaultValue="22:00" className={input} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={label}>Motivo (opcional)</label>
              <input name="reason" maxLength={200} placeholder="Mantenimiento, evento…" className={input} />
            </div>
            <div className="sm:col-span-2">
              <button className={btn}>Bloquear</button>
            </div>
          </form>
        ) : (
          <p className="mb-4 text-sm text-slate-500">Crea una pista para poder bloquearla.</p>
        )}
        {blocks?.length ? (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <strong>{b.courts.name}</strong> · {formatDateTime(b.starts_at, tz)} → {formatDateTime(b.ends_at, tz)}
                  {b.reason && <span className="text-slate-500"> · {b.reason}</span>}
                </span>
                <form action={deleteBlock}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={b.id} />
                  <button className={btnDanger}>Quitar</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No hay bloqueos activos.</p>
        )}
      </section>

      <section className={card}>
        <h2 className={h2}>Vecinos ({members?.length ?? 0})</h2>
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {members?.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
              <span>
                <strong>{m.profiles.full_name ?? m.profiles.email}</strong>
                <span className="text-slate-500"> · {m.profiles.email}</span>
                {m.role === "president" && (
                  <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    Presidente
                  </span>
                )}
              </span>
              {m.user_id !== user.id && (
                <span className="flex gap-2">
                  {isAdmin && (
                    <form action={setMemberRole}>
                      <input type="hidden" name="path" value={path} />
                      <input type="hidden" name="community" value={id} />
                      <input type="hidden" name="user" value={m.user_id} />
                      <input type="hidden" name="role" value={m.role === "president" ? "neighbor" : "president"} />
                      <button className={btnSecondary}>{m.role === "president" ? "Quitar presidente" : "Nombrar presidente"}</button>
                    </form>
                  )}
                  {(isAdmin || m.role !== "president") && (
                    <form action={removeMember}>
                      <input type="hidden" name="path" value={path} />
                      <input type="hidden" name="community" value={id} />
                      <input type="hidden" name="user" value={m.user_id} />
                      <button className={btnDanger}>Expulsar</button>
                    </form>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className={h2}>Próximas reservas</h2>
        {reservations?.length ? (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {reservations.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <strong>{r.courts.name}</strong> · {formatDateTime(r.starts_at, tz)} ·{" "}
                  <span className="text-slate-500">{r.profiles.full_name ?? r.profiles.email}</span>
                </span>
                <form action={cancelReservation}>
                  <input type="hidden" name="path" value={path} />
                  <input type="hidden" name="id" value={r.id} />
                  <button className={btnDanger}>Cancelar</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No hay reservas próximas.</p>
        )}
      </section>
    </div>
  );
}
