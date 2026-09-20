"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isDate, isTime, isUuid, safePath, str } from "@/lib/utils";
import { zonedToUtc } from "@/lib/time";

/** Vuelve a la página de origen, con el error (si lo hay) en la URL. */
function back(path: string, error?: string): never {
  revalidatePath(path.split("?")[0]);
  if (!error) redirect(path);
  const base = path.split("?")[0];
  redirect(`${base}?error=${encodeURIComponent(error)}`);
}

function fail(form: FormData, message: string): never {
  return back(safePath(form.get("path")), message);
}

async function rpc(form: FormData, fn: string, args: Record<string, unknown>) {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  back(safePath(form.get("path")), error?.message);
}

// ---------- Vecinos ----------

export async function joinCommunity(form: FormData) {
  const code = str(form, "code", 20).toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) fail(form, "El código debe tener 8 caracteres.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_community", { p_code: code });
  if (error) fail(form, error.message);
  revalidatePath("/dashboard");
  redirect(`/c/${data}`);
}

export async function createReservation(form: FormData) {
  const court = str(form, "court");
  const start = str(form, "start", 40);
  if (!isUuid(court) || Number.isNaN(Date.parse(start))) fail(form, "Datos de reserva no válidos.");
  await rpc(form, "create_reservation", { p_court: court, p_start: new Date(start).toISOString() });
}

export async function cancelReservation(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Reserva no válida.");
  await rpc(form, "cancel_reservation", { p_reservation: id });
}

export async function leaveCommunity(form: FormData) {
  const id = str(form, "community");
  if (!isUuid(id)) fail(form, "Comunidad no válida.");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("memberships").delete().eq("community_id", id).eq("user_id", user.id);
  if (error) fail(form, error.message);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

// ---------- Gestión de comunidad (administrador / presidente) ----------

export async function regenerateCode(form: FormData) {
  const id = str(form, "community");
  if (!isUuid(id)) fail(form, "Comunidad no válida.");
  await rpc(form, "regenerate_join_code", { p_community: id });
}

export async function updateCommunity(form: FormData) {
  const id = str(form, "community");
  const name = str(form, "name", 100);
  const maxRes = Number(str(form, "max_active_reservations", 3));
  const cancelH = Number(str(form, "cancel_min_hours", 3));
  if (!isUuid(id) || !name) fail(form, "Datos no válidos.");
  if (!Number.isInteger(maxRes) || maxRes < 1 || maxRes > 20) fail(form, "El límite de reservas debe estar entre 1 y 20.");
  if (!Number.isInteger(cancelH) || cancelH < 0 || cancelH > 168) fail(form, "Las horas de antelación deben estar entre 0 y 168.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("communities")
    .update({
      name,
      address: str(form, "address", 200) || null,
      max_active_reservations: maxRes,
      cancel_min_hours: cancelH,
    })
    .eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function saveCourt(form: FormData) {
  const id = str(form, "id");
  const community = str(form, "community");
  const name = str(form, "name", 60);
  const open = str(form, "open_time", 5);
  const close = str(form, "close_time", 5);
  const slot = Number(str(form, "slot_minutes", 4));
  if (!isUuid(community) || !name) fail(form, "Datos no válidos.");
  if (!isTime(open) || !isTime(close) || close <= open) fail(form, "El horario de cierre debe ser posterior al de apertura.");
  if (!Number.isInteger(slot) || slot < 15 || slot > 480) fail(form, "La duración debe estar entre 15 y 480 minutos.");
  const row = {
    name,
    sport: str(form, "sport", 40) || null,
    description: str(form, "description", 300) || null,
    open_time: open,
    close_time: close,
    slot_minutes: slot,
  };
  const supabase = await createClient();
  const { error } = id
    ? isUuid(id)
      ? await supabase.from("courts").update(row).eq("id", id)
      : { error: { message: "Pista no válida." } }
    : await supabase.from("courts").insert({ ...row, community_id: community });
  back(safePath(form.get("path")), error?.message);
}

export async function toggleCourt(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Pista no válida.");
  const supabase = await createClient();
  const { error } = await supabase.from("courts").update({ active: form.get("active") === "true" }).eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function deleteCourt(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Pista no válida.");
  const supabase = await createClient();
  const { error } = await supabase.from("courts").delete().eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function createBlock(form: FormData) {
  const court = str(form, "court");
  const tz = str(form, "tz", 60);
  const startDate = str(form, "start_date", 10);
  const startTime = str(form, "start_time", 5);
  const endDate = str(form, "end_date", 10);
  const endTime = str(form, "end_time", 5);
  if (!isUuid(court) || !isDate(startDate) || !isDate(endDate) || !isTime(startTime) || !isTime(endTime))
    fail(form, "Datos del bloqueo no válidos.");
  let start: Date, end: Date;
  try {
    start = zonedToUtc(startDate, startTime, tz);
    end = zonedToUtc(endDate, endTime, tz);
  } catch {
    return fail(form, "Zona horaria no válida.");
  }
  if (end <= start) fail(form, "El fin del bloqueo debe ser posterior al inicio.");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase.from("court_blocks").insert({
    court_id: court,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    reason: str(form, "reason", 200) || null,
    created_by: user?.id,
  });
  back(safePath(form.get("path")), error?.message);
}

export async function deleteBlock(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Bloqueo no válido.");
  const supabase = await createClient();
  const { error } = await supabase.from("court_blocks").delete().eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function setMemberRole(form: FormData) {
  const community = str(form, "community");
  const user = str(form, "user");
  const role = str(form, "role", 10);
  if (!isUuid(community) || !isUuid(user) || !["neighbor", "president"].includes(role)) fail(form, "Datos no válidos.");
  await rpc(form, "set_member_role", { p_community: community, p_user: user, p_role: role });
}

export async function removeMember(form: FormData) {
  const community = str(form, "community");
  const user = str(form, "user");
  if (!isUuid(community) || !isUuid(user)) fail(form, "Datos no válidos.");
  await rpc(form, "remove_member", { p_community: community, p_user: user });
}

// ---------- Administrador de fincas / superAdmin ----------

export async function createCommunity(form: FormData) {
  const name = str(form, "name", 100);
  if (!name) fail(form, "El nombre es obligatorio.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_community", {
    p_name: name,
    p_address: str(form, "address", 200) || null,
  });
  if (error) fail(form, error.message);
  revalidatePath("/admin");
  redirect(`/c/${(data as { id: string }).id}/manage`);
}

export async function setPropertyManager(form: FormData) {
  const email = str(form, "email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(form, "Email no válido.");
  await rpc(form, "set_property_manager", { p_email: email, p_enabled: form.get("enabled") === "true" });
}
