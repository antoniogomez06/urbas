-- Perfil de vecino en el foro (deporte favorito, breve bio) y "busco compañero de partido"
-- integrado en el propio foro: un tema puede marcarse opcionalmente con un deporte y una
-- fecha/hora de partido, y los demás se apuntan con un botón en vez de tener que responder.
--
-- Sigue sin haber foto real (se decidió así para no romper el anonimato del apodo): el
-- avatar se genera en el cliente a partir del apodo (iniciales + color), sin nuevo dato aquí.

alter table memberships add column favorite_sport text check (char_length(favorite_sport) <= 20);
alter table memberships add column bio text check (char_length(bio) <= 300);

alter table forum_threads add column sport text check (char_length(sport) <= 20);
alter table forum_threads add column play_at timestamptz;
create index on forum_threads (community_id, play_at) where play_at is not null;

-- Editar el perfil completo del foro (a diferencia de set_forum_nickname, que solo toca el
-- apodo y se usa para el aviso rápido de "elige un apodo" antes de publicar).
create function set_forum_profile(p_community uuid, p_nickname text, p_favorite_sport text, p_bio text) returns void
language plpgsql security definer set search_path = public as $$
declare n text; v_sport text; v_bio text;
begin
  if not is_member(p_community) then raise exception 'No perteneces a esta comunidad'; end if;
  n := trim(p_nickname);
  if char_length(n) < 2 or char_length(n) > 24 then raise exception 'El apodo debe tener entre 2 y 24 caracteres'; end if;
  if exists (select 1 from memberships
              where community_id = p_community and lower(forum_nickname) = lower(n) and user_id <> auth.uid()) then
    raise exception 'Ese apodo ya lo usa otro vecino de esta comunidad';
  end if;
  v_sport := nullif(trim(coalesce(p_favorite_sport, '')), '');
  v_bio := nullif(trim(coalesce(p_bio, '')), '');
  if v_bio is not null and char_length(v_bio) > 300 then raise exception 'La bio no puede superar 300 caracteres'; end if;
  update memberships set forum_nickname = n, favorite_sport = v_sport, bio = v_bio
   where community_id = p_community and user_id = auth.uid();
end $$;

-- create_forum_thread pasa a admitir una convocatoria opcional (deporte + fecha del partido).
drop function create_forum_thread(uuid, text, text);

create function create_forum_thread(
  p_community uuid, p_title text, p_body text, p_sport text default null, p_play_at timestamptz default null
) returns forum_threads
language plpgsql security definer set search_path = public as $$
declare nick text; ttl text; bdy text; sport text; t forum_threads;
begin
  if not is_member(p_community) then raise exception 'No perteneces a esta comunidad'; end if;
  select forum_nickname into nick from memberships where community_id = p_community and user_id = auth.uid();
  if nick is null then raise exception 'Elige primero un apodo para el foro'; end if;
  ttl := trim(p_title); bdy := trim(p_body);
  if char_length(ttl) < 1 or char_length(ttl) > 120 then raise exception 'El título debe tener entre 1 y 120 caracteres'; end if;
  if char_length(bdy) < 1 or char_length(bdy) > 4000 then raise exception 'El mensaje no puede estar vacío ni superar 4000 caracteres'; end if;

  sport := nullif(trim(coalesce(p_sport, '')), '');
  if (sport is not null) <> (p_play_at is not null) then
    raise exception 'Para convocar un partido indica el deporte y la fecha; si no, deja los dos en blanco';
  end if;
  if p_play_at is not null and p_play_at <= now() then raise exception 'La fecha del partido ya ha pasado'; end if;

  insert into forum_threads (community_id, user_id, author_nickname, title, body, sport, play_at)
  values (p_community, auth.uid(), nick, ttl, bdy, sport, p_play_at) returning * into t;
  return t;
end $$;

-- ===== Apuntarse a una convocatoria =====
create table forum_signups (
  thread_id uuid not null references forum_threads on delete cascade,
  community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index on forum_signups (community_id);

alter table forum_signups enable row level security;
create policy forum_signups_select on forum_signups for select using (is_member(community_id) or can_manage(community_id));
create policy forum_signups_delete on forum_signups for delete using (user_id = (select auth.uid()) or can_manage(community_id));
revoke insert, update on forum_signups from authenticated;
revoke all on forum_signups from anon;

create function join_forum_thread(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare th forum_threads; nick text;
begin
  select * into th from forum_threads where id = p_thread;
  if not found then raise exception 'Tema no encontrado'; end if;
  if th.play_at is null then raise exception 'Este tema no es una convocatoria para jugar'; end if;
  if th.play_at <= now() then raise exception 'Esa convocatoria ya ha pasado'; end if;
  if not is_member(th.community_id) then raise exception 'No perteneces a esta comunidad'; end if;
  select forum_nickname into nick from memberships where community_id = th.community_id and user_id = auth.uid();
  if nick is null then raise exception 'Elige primero un apodo para el foro'; end if;
  insert into forum_signups (thread_id, community_id, user_id, nickname)
  values (p_thread, th.community_id, auth.uid(), nick)
  on conflict (thread_id, user_id) do update set nickname = excluded.nickname;
end $$;

revoke execute on function set_forum_profile(uuid, text, text, text), create_forum_thread(uuid, text, text, text, timestamptz), join_forum_thread(uuid)
  from public, anon, authenticated;
grant execute on function set_forum_profile(uuid, text, text, text), create_forum_thread(uuid, text, text, text, timestamptz), join_forum_thread(uuid)
  to authenticated;
