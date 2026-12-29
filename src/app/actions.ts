"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isDate, isTime, isUuid, safePath, str } from "@/lib/utils";
import { isSportKey } from "@/lib/sports";
import { zonedToUtc } from "@/lib/time";
import { isDemoUser } from "@/lib/demo";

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
  const guests = Number(str(form, "guests", 2) || "0");
  if (!isUuid(court) || Number.isNaN(Date.parse(start))) fail(form, "Datos de reserva no válidos.");
  if (!Number.isInteger(guests) || guests < 0 || guests > 8) fail(form, "El número de invitados debe estar entre 0 y 8.");
  await rpc(form, "create_reservation", { p_court: court, p_start: new Date(start).toISOString(), p_guests: guests });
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
      rules: str(form, "rules", 2000) || null,
      max_active_reservations: maxRes,
      cancel_min_hours: cancelH,
    })
    .eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export async function saveCourt(form: FormData) {
  const id = str(form, "id");
  const community = str(form, "community");
  const name = str(form, "name", 60);
  const sport = str(form, "sport", 20);
  const open = str(form, "open_time", 5);
  const close = str(form, "close_time", 5);
  const slot = Number(str(form, "slot_minutes", 4));
  if (!isUuid(community) || !name) fail(form, "Datos no válidos.");
  if (id && !isUuid(id)) fail(form, "Pista no válida.");
  if (!isSportKey(sport)) fail(form, "Elige un tipo de pista.");
  if (!isTime(open) || !isTime(close) || close <= open) fail(form, "El horario de cierre debe ser posterior al de apertura.");
  if (!Number.isInteger(slot) || slot < 15 || slot > 480) fail(form, "La duración debe estar entre 15 y 480 minutos.");

  const image = form.get("image");
  const hasImage = image instanceof File && image.size > 0;
  if (hasImage && !IMAGE_TYPES[image.type]) fail(form, "La imagen debe ser JPG, PNG o WebP.");
  if (hasImage && image.size > MAX_IMAGE_BYTES) fail(form, "La imagen no puede superar 3 MB.");

  const row = {
    name,
    sport,
    description: str(form, "description", 300) || null,
    open_time: open,
    close_time: close,
    slot_minutes: slot,
  };
  const supabase = await createClient();

  let courtId = id;
  let oldImage: string | null = null;
  if (id) {
    const { data: current } = await supabase.from("courts").select("image_path").eq("id", id).maybeSingle();
    oldImage = current?.image_path ?? null;
    const { error } = await supabase.from("courts").update(row).eq("id", id);
    if (error) fail(form, error.message);
  } else {
    const { data, error } = await supabase.from("courts").insert({ ...row, community_id: community }).select("id").single();
    if (error) fail(form, error.message);
    courtId = data!.id;
  }

  if (hasImage) {
    const filePath = `${community}/${courtId}-${crypto.randomUUID().slice(0, 8)}.${IMAGE_TYPES[image.type]}`;
    const { error: upErr } = await supabase.storage.from("court-images").upload(filePath, image, { contentType: image.type });
    if (upErr) fail(form, "No se pudo subir la imagen: " + upErr.message);
    await supabase.from("courts").update({ image_path: filePath }).eq("id", courtId);
    if (oldImage) await supabase.storage.from("court-images").remove([oldImage]);
  } else if (form.get("remove_image") === "on" && oldImage) {
    await supabase.from("courts").update({ image_path: null }).eq("id", courtId);
    await supabase.storage.from("court-images").remove([oldImage]);
  }
  back(safePath(form.get("path")));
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
  const feeRaw = str(form, "fee", 10);
  const fee = feeRaw === "" ? null : Number(feeRaw.replace(",", "."));
  if (fee !== null && (!Number.isFinite(fee) || fee < 0 || fee > 100000)) fail(form, "El precio no es válido.");
  const { data, error } = await supabase.rpc("create_community", {
    p_name: name,
    p_address: str(form, "address", 200) || null,
    p_fee: fee,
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

// ---------- Horas de descanso ----------

export async function addQuietHours(form: FormData) {
  const community = str(form, "community");
  const start = str(form, "start_time", 5);
  const end = str(form, "end_time", 5);
  if (!isUuid(community)) fail(form, "Comunidad no válida.");
  if (!isTime(start) || !isTime(end) || end <= start) fail(form, "La hora de fin debe ser posterior a la de inicio.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("quiet_hours")
    .insert({ community_id: community, start_time: start, end_time: end, label: str(form, "label", 60) || null });
  back(safePath(form.get("path")), error?.message);
}

export async function deleteQuietHours(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Franja no válida.");
  const supabase = await createClient();
  const { error } = await supabase.from("quiet_hours").delete().eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

// ---------- Precio de la comunidad (solo administrador / superAdmin) ----------

export async function setCommunityFee(form: FormData) {
  const community = str(form, "community");
  const fee = Number(str(form, "fee", 10).replace(",", "."));
  if (!isUuid(community) || !Number.isFinite(fee) || fee < 0 || fee > 100000) fail(form, "El precio no es válido.");
  const supabase = await createClient();
  const { error } = await supabase.from("community_fees").upsert({ community_id: community, annual_fee: fee });
  back(safePath(form.get("path")), error?.message);
}

// ---------- Cuenta ----------

export async function setEmailReminders(form: FormData) {
  const enabled = form.get("enabled") === "true";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (isDemoUser(user)) fail(form, "En la demo no se envían correos.");
  const { error } = await supabase.from("profiles").update({ email_reminders: enabled }).eq("id", user.id);
  back(safePath(form.get("path")), error?.message);
}

// ---------- Facturación (solo superAdmin; la base de datos lo impone) ----------

function money(form: FormData, key: string): number {
  const n = Number(str(form, key, 12).replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? Math.round(n * 100) / 100 : NaN;
}

export async function saveBilling(form: FormData) {
  const manager = str(form, "manager");
  const price = money(form, "price");
  const day = Number(str(form, "billing_day", 2));
  const month = Number(str(form, "billing_month", 2));
  const start = str(form, "start_date", 10);
  if (!isUuid(manager) || Number.isNaN(price)) fail(form, "Datos no válidos.");
  if (!Number.isInteger(day) || day < 1 || day > 28) fail(form, "El día de cobro debe estar entre 1 y 28.");
  if (!Number.isInteger(month) || month < 1 || month > 12) fail(form, "Mes de cobro no válido.");
  if (!isDate(start)) fail(form, "Fecha de inicio no válida.");
  const supabase = await createClient();
  const { error } = await supabase.from("manager_billing").upsert({
    manager_id: manager,
    price_per_community: price,
    billing_day: day,
    billing_month: month,
    start_date: start,
    active: form.get("active") === "on",
  });
  back(safePath(form.get("path")), error?.message);
}

export async function recordPayment(form: FormData) {
  const manager = str(form, "manager");
  const year = str(form, "period_year", 4);
  const period = /^20\d{2}$/.test(year) ? `${year}-01-01` : "";
  const amount = money(form, "amount");
  const paidAt = str(form, "paid_at", 10);
  if (!isUuid(manager) || !isDate(period) || !period.endsWith("-01") || Number.isNaN(amount) || !isDate(paidAt))
    fail(form, "Datos del pago no válidos.");
  const supabase = await createClient();
  const { error } = await supabase.from("payments").upsert(
    {
      manager_id: manager,
      period,
      amount,
      paid_at: paidAt,
      method: str(form, "method", 40) || null,
      note: str(form, "note", 200) || null,
    },
    { onConflict: "manager_id,period" },
  );
  back(safePath(form.get("path")), error?.message);
}

export async function deletePayment(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Pago no válido.");
  const supabase = await createClient();
  const { error } = await supabase.from("payments").delete().eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function setCommunityManager(form: FormData) {
  const community = str(form, "community");
  const email = str(form, "email", 254).toLowerCase();
  if (!isUuid(community) || !email) fail(form, "Datos no válidos.");
  await rpc(form, "set_community_manager", { p_community: community, p_email: email });
}

// ---------- Lista de espera y notificaciones ----------

export async function joinWaitlist(form: FormData) {
  const court = str(form, "court");
  const start = str(form, "start", 40);
  if (!isUuid(court) || Number.isNaN(Date.parse(start))) fail(form, "Datos no válidos.");
  await rpc(form, "join_waitlist", { p_court: court, p_start: new Date(start).toISOString() });
}

export async function leaveWaitlist(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Entrada no válida.");
  const supabase = await createClient();
  const { error } = await supabase.from("waitlist").delete().eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function markNotificationsRead(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  revalidatePath("/", "layout");
  back(safePath(form.get("path"), "/notifications"), error?.message);
}

// ---------- Foro ----------

/** Si el formulario trae un apodo (primera vez, o cambio voluntario), lo guarda antes de publicar. */
async function ensureForumNickname(form: FormData, community: string) {
  const nickname = str(form, "nickname", 24);
  if (!nickname) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_forum_nickname", { p_community: community, p_nickname: nickname });
  if (error) fail(form, error.message);
}

export async function setForumNickname(form: FormData) {
  const community = str(form, "community");
  if (!isUuid(community)) fail(form, "Comunidad no válida.");
  await ensureForumNickname(form, community);
  back(safePath(form.get("path")));
}

export async function setForumProfile(form: FormData) {
  const community = str(form, "community");
  const nickname = str(form, "nickname", 24);
  const sport = str(form, "favorite_sport", 20);
  const bio = str(form, "bio", 300);
  if (!isUuid(community) || !nickname) fail(form, "Elige un apodo válido.");
  await rpc(form, "set_forum_profile", { p_community: community, p_nickname: nickname, p_favorite_sport: sport || null, p_bio: bio || null });
}

export async function createForumThread(form: FormData) {
  const community = str(form, "community");
  const title = str(form, "title", 120);
  const body = str(form, "body", 4000);
  const sport = str(form, "sport", 20);
  const playDate = str(form, "play_date", 10);
  const playTime = str(form, "play_time", 5);
  const tz = str(form, "tz", 60);
  if (!isUuid(community)) fail(form, "Comunidad no válida.");
  if (!title || !body) fail(form, "Rellena el título y el mensaje.");
  let playAt: string | null = null;
  if (sport || playDate || playTime) {
    if (!sport || !isDate(playDate) || !isTime(playTime))
      fail(form, "Para convocar un partido indica el deporte y la fecha; si no, deja los dos en blanco.");
    try {
      playAt = zonedToUtc(playDate, playTime, tz).toISOString();
    } catch {
      return fail(form, "Zona horaria no válida.");
    }
  }
  await ensureForumNickname(form, community);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_forum_thread", {
    p_community: community,
    p_title: title,
    p_body: body,
    p_sport: sport || null,
    p_play_at: playAt,
  });
  if (error) fail(form, error.message);
  revalidatePath(`/c/${community}/forum`);
  redirect(`/c/${community}/forum/${(data as { id: string }).id}`);
}

export async function joinForumThread(form: FormData) {
  const thread = str(form, "thread");
  const community = str(form, "community");
  if (!isUuid(thread) || !isUuid(community)) fail(form, "Datos no válidos.");
  await ensureForumNickname(form, community);
  await rpc(form, "join_forum_thread", { p_thread: thread });
}

export async function leaveForumThread(form: FormData) {
  const thread = str(form, "thread");
  if (!isUuid(thread)) fail(form, "Tema no válido.");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("forum_signups").delete().eq("thread_id", thread).eq("user_id", user.id);
  back(safePath(form.get("path")), error?.message);
}

export async function createForumReply(form: FormData) {
  const thread = str(form, "thread");
  const community = str(form, "community");
  const body = str(form, "body", 2000);
  if (!isUuid(thread) || !isUuid(community)) fail(form, "Datos no válidos.");
  if (!body) fail(form, "Escribe un mensaje.");
  await ensureForumNickname(form, community);
  await rpc(form, "create_forum_reply", { p_thread: thread, p_body: body });
}

export async function deleteForumThread(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Tema no válido.");
  const supabase = await createClient();
  const { error } = await supabase.from("forum_threads").delete().eq("id", id);
  back(safePath(form.get("path"), "/dashboard"), error?.message);
}

export async function deleteForumReply(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Mensaje no válido.");
  const supabase = await createClient();
  const { error } = await supabase.from("forum_replies").delete().eq("id", id);
  back(safePath(form.get("path")), error?.message);
}

export async function setForumThreadPinned(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Tema no válido.");
  await rpc(form, "set_forum_thread_pinned", { p_thread: id, p_pinned: form.get("pinned") === "true" });
}

export async function setForumThreadLocked(form: FormData) {
  const id = str(form, "id");
  if (!isUuid(id)) fail(form, "Tema no válido.");
  await rpc(form, "set_forum_thread_locked", { p_thread: id, p_locked: form.get("locked") === "true" });
}

// ---------- Mensajes privados ----------

export async function startDm(form: FormData) {
  const community = str(form, "community");
  const other = str(form, "user");
  if (!isUuid(community) || !isUuid(other)) fail(form, "Datos no válidos.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_dm", { p_community: community, p_other_user: other });
  if (error) fail(form, error.message);
  redirect(`/c/${community}/messages/${data as string}`);
}

export async function sendDm(form: FormData) {
  const conversation = str(form, "conversation");
  const body = str(form, "body", 2000);
  if (!isUuid(conversation)) fail(form, "Conversación no válida.");
  if (!body) fail(form, "Escribe un mensaje.");
  await rpc(form, "send_dm", { p_conversation: conversation, p_body: body });
}
