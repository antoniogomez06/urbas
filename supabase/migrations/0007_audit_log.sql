-- Registro de auditoría por comunidad: expulsiones, cambios de rol, reservas, cancelaciones,
-- bloqueos de pista, regeneración del código y moderación del foro.
--
-- Solo quien gestiona la comunidad (presidente, administrador, superAdmin) puede consultarlo;
-- es información operativa entre gestores, no de cara al vecino. Al ser un registro netamente
-- de "quién hizo qué", aquí sí se usa el nombre real (igual que ya ven en la gestión de
-- comunidad), no el apodo del foro.
--
-- Se completa con disparadores (triggers) sobre las tablas ya existentes, en vez de tocar cada
-- función/acción una a una: así no hay que acordarse de añadir el registro cada vez que se cree
-- una nueva forma de cancelar una reserva, expulsar a alguien, etc.
--
-- Volumen: incluso una comunidad muy activa genera un puñado de filas al día. Para que esto
-- no crezca sin límite con cientos de comunidades, solo se guardan los últimos 30 días: un
-- trabajo programado dentro de la propia base de datos (pg_cron) borra cada noche lo más
-- antiguo, sin depender de que la aplicación esté desplegada ni consumir sus cron de Vercel.

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references communities on delete cascade,
  actor_id uuid references profiles on delete set null,
  target_user_id uuid references profiles on delete set null,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index on audit_log (community_id, created_at desc);

alter table audit_log enable row level security;
create policy audit_log_select on audit_log for select using (can_manage(community_id));
revoke insert, update, delete on audit_log from authenticated;
revoke all on audit_log from anon;

-- ===== Reservas: creada / cancelada =====
create function audit_log_reservation() returns trigger
language plpgsql security definer set search_path = public as $$
declare ct courts; tz text; label text;
begin
  select * into ct from courts where id = new.court_id;
  select timezone into tz from communities where id = new.community_id;
  label := format('%s · %s', ct.name, to_char(new.starts_at at time zone tz, 'DD/MM HH24:MI'));
  if tg_op = 'INSERT' then
    insert into audit_log (community_id, actor_id, target_user_id, action, detail)
    values (new.community_id, new.user_id, new.user_id, 'reservation_created', label);
  elsif old.status = 'active' and new.status = 'cancelled' then
    insert into audit_log (community_id, actor_id, target_user_id, action, detail)
    values (new.community_id, new.cancelled_by, new.user_id, 'reservation_cancelled', label);
  end if;
  return new;
end $$;
create trigger reservations_audit after insert or update of status on reservations
  for each row execute function audit_log_reservation();

-- ===== Miembros: expulsado / se ha ido, y cambio de rol =====
create function audit_log_member_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (community_id, actor_id, target_user_id, action, detail)
  values (old.community_id, auth.uid(), old.user_id,
          case when auth.uid() = old.user_id then 'member_left' else 'member_removed' end,
          case when old.role = 'president' then 'Era presidente' else null end);
  return old;
end $$;
create trigger memberships_audit_delete after delete on memberships
  for each row execute function audit_log_member_removed();

create function audit_log_member_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role <> new.role then
    insert into audit_log (community_id, actor_id, target_user_id, action, detail)
    values (new.community_id, auth.uid(), new.user_id, 'member_role_changed', format('%s → %s', old.role, new.role));
  end if;
  return new;
end $$;
create trigger memberships_audit_role after update of role on memberships
  for each row execute function audit_log_member_role();

-- ===== Bloqueos de pista: creado / eliminado =====
create function audit_log_block_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare ct courts; tz text;
begin
  select * into ct from courts where id = new.court_id;
  select timezone into tz from communities where id = ct.community_id;
  insert into audit_log (community_id, actor_id, action, detail)
  values (ct.community_id, auth.uid(), 'court_blocked',
          format('%s · %s%s', ct.name, to_char(new.starts_at at time zone tz, 'DD/MM HH24:MI'),
                 case when new.reason is not null then ' · ' || new.reason else '' end));
  return new;
end $$;
create trigger court_blocks_audit_insert after insert on court_blocks
  for each row execute function audit_log_block_created();

create function audit_log_block_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
declare ct courts; tz text;
begin
  select * into ct from courts where id = old.court_id;
  if ct is null then return old; end if; -- la pista se borró a la vez (en cascada): no hay nada que registrar
  select timezone into tz from communities where id = ct.community_id;
  insert into audit_log (community_id, actor_id, action, detail)
  values (ct.community_id, auth.uid(), 'court_unblocked', format('%s · %s', ct.name, to_char(old.starts_at at time zone tz, 'DD/MM HH24:MI')));
  return old;
end $$;
create trigger court_blocks_audit_delete after delete on court_blocks
  for each row execute function audit_log_block_deleted();

-- ===== Código de acceso regenerado =====
create function audit_log_join_code() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.join_code is distinct from new.join_code then
    insert into audit_log (community_id, actor_id, action) values (new.id, auth.uid(), 'join_code_regenerated');
  end if;
  return new;
end $$;
create trigger communities_audit_join_code after update of join_code on communities
  for each row execute function audit_log_join_code();

-- ===== Moderación del foro: solo cuando alguien borra un mensaje ajeno =====
create function audit_log_forum_thread_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is distinct from old.user_id then
    insert into audit_log (community_id, actor_id, target_user_id, action, detail)
    values (old.community_id, auth.uid(), old.user_id, 'forum_thread_removed', left(old.title, 80));
  end if;
  return old;
end $$;
create trigger forum_threads_audit_delete after delete on forum_threads
  for each row execute function audit_log_forum_thread_removed();

create function audit_log_forum_reply_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is distinct from old.user_id then
    insert into audit_log (community_id, actor_id, target_user_id, action, detail)
    values (old.community_id, auth.uid(), old.user_id, 'forum_reply_removed', left(old.body, 80));
  end if;
  return old;
end $$;
create trigger forum_replies_audit_delete after delete on forum_replies
  for each row execute function audit_log_forum_reply_removed();

-- ===== Limpieza automática: solo se conservan los últimos 30 días =====
create extension if not exists pg_cron schema cron;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'prune_audit_log') then
    perform cron.unschedule('prune_audit_log');
  end if;
end $$;

select cron.schedule('prune_audit_log', '17 3 * * *', $$delete from public.audit_log where created_at < now() - interval '30 days';$$);
