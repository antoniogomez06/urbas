-- Foro por comunidad: temas y respuestas.
--
-- Decisión de privacidad: los vecinos siguen sin verse el nombre real entre sí (ver
-- decisiones de diseño). En el foro cada uno usa un apodo propio de esa comunidad
-- (memberships.forum_nickname), y cada tema/respuesta guarda el apodo usado en ese
-- momento (author_nickname), así que un cambio de apodo no reescribe lo ya publicado.

alter table memberships add column forum_nickname text check (char_length(forum_nickname) between 2 and 24);
-- Único por comunidad (sin distinguir mayúsculas); varios NULL conviven sin problema.
create unique index memberships_forum_nickname_key on memberships (community_id, lower(forum_nickname));

create table forum_threads (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  author_nickname text not null,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  pinned boolean not null default false,
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);
create index on forum_threads (community_id, pinned desc, last_activity_at desc);
create index on forum_threads (user_id);

create table forum_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references forum_threads on delete cascade,
  community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  author_nickname text not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on forum_replies (thread_id, created_at);
create index on forum_replies (user_id);

-- ===== RPCs =====

-- Elige o cambia el apodo del foro para una comunidad (único por comunidad).
create function set_forum_nickname(p_community uuid, p_nickname text) returns text
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if not is_member(p_community) then raise exception 'No perteneces a esta comunidad'; end if;
  n := trim(p_nickname);
  if char_length(n) < 2 or char_length(n) > 24 then raise exception 'El apodo debe tener entre 2 y 24 caracteres'; end if;
  if exists (select 1 from memberships
              where community_id = p_community and lower(forum_nickname) = lower(n) and user_id <> auth.uid()) then
    raise exception 'Ese apodo ya lo usa otro vecino de esta comunidad';
  end if;
  update memberships set forum_nickname = n where community_id = p_community and user_id = auth.uid();
  return n;
end $$;

create function create_forum_thread(p_community uuid, p_title text, p_body text) returns forum_threads
language plpgsql security definer set search_path = public as $$
declare nick text; ttl text; bdy text; t forum_threads;
begin
  if not is_member(p_community) then raise exception 'No perteneces a esta comunidad'; end if;
  select forum_nickname into nick from memberships where community_id = p_community and user_id = auth.uid();
  if nick is null then raise exception 'Elige primero un apodo para el foro'; end if;
  ttl := trim(p_title); bdy := trim(p_body);
  if char_length(ttl) < 1 or char_length(ttl) > 120 then raise exception 'El título debe tener entre 1 y 120 caracteres'; end if;
  if char_length(bdy) < 1 or char_length(bdy) > 4000 then raise exception 'El mensaje no puede estar vacío ni superar 4000 caracteres'; end if;
  insert into forum_threads (community_id, user_id, author_nickname, title, body)
  values (p_community, auth.uid(), nick, ttl, bdy) returning * into t;
  return t;
end $$;

create function create_forum_reply(p_thread uuid, p_body text) returns forum_replies
language plpgsql security definer set search_path = public as $$
declare th forum_threads; nick text; bdy text; r forum_replies;
begin
  select * into th from forum_threads where id = p_thread;
  if not found then raise exception 'Tema no encontrado'; end if;
  if not is_member(th.community_id) then raise exception 'No perteneces a esta comunidad'; end if;
  if th.locked and not can_manage(th.community_id) then raise exception 'Este tema está cerrado'; end if;
  select forum_nickname into nick from memberships where community_id = th.community_id and user_id = auth.uid();
  if nick is null then raise exception 'Elige primero un apodo para el foro'; end if;
  bdy := trim(p_body);
  if char_length(bdy) < 1 or char_length(bdy) > 2000 then raise exception 'El mensaje no puede estar vacío ni superar 2000 caracteres'; end if;
  insert into forum_replies (thread_id, community_id, user_id, author_nickname, body)
  values (p_thread, th.community_id, auth.uid(), nick, bdy) returning * into r;
  update forum_threads set last_activity_at = r.created_at where id = p_thread;
  return r;
end $$;

-- Fijar arriba / cerrar un tema: solo quien gestiona la comunidad (presidente, administrador o superAdmin)
create function set_forum_thread_pinned(p_thread uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select community_id into cid from forum_threads where id = p_thread;
  if cid is null then raise exception 'Tema no encontrado'; end if;
  if not can_manage(cid) then raise exception 'Sin permisos'; end if;
  update forum_threads set pinned = p_pinned where id = p_thread;
end $$;

create function set_forum_thread_locked(p_thread uuid, p_locked boolean) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select community_id into cid from forum_threads where id = p_thread;
  if cid is null then raise exception 'Tema no encontrado'; end if;
  if not can_manage(cid) then raise exception 'Sin permisos'; end if;
  update forum_threads set locked = p_locked where id = p_thread;
end $$;

-- ===== RLS =====
alter table forum_threads enable row level security;
alter table forum_replies enable row level security;

create policy forum_threads_select on forum_threads for select using (is_member(community_id) or can_manage(community_id));
-- Crear, fijar y cerrar solo por RPC (validan apodo, permisos y límites); borrar sí es una acción simple.
create policy forum_threads_delete on forum_threads for delete using (user_id = (select auth.uid()) or can_manage(community_id));
revoke insert, update on forum_threads from authenticated;

create policy forum_replies_select on forum_replies for select using (is_member(community_id) or can_manage(community_id));
create policy forum_replies_delete on forum_replies for delete using (user_id = (select auth.uid()) or can_manage(community_id));
revoke insert, update on forum_replies from authenticated;

revoke all on forum_threads, forum_replies from anon;

revoke execute on function
  set_forum_nickname(uuid, text), create_forum_thread(uuid, text, text), create_forum_reply(uuid, text),
  set_forum_thread_pinned(uuid, boolean), set_forum_thread_locked(uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  set_forum_nickname(uuid, text), create_forum_thread(uuid, text, text), create_forum_reply(uuid, text),
  set_forum_thread_pinned(uuid, boolean), set_forum_thread_locked(uuid, boolean)
  to authenticated;
