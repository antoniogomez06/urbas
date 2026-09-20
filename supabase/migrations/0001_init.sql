-- Reservas de pistas para comunidades de vecinos

create extension if not exists btree_gist with schema extensions;

-- ===== Tipos =====
create type global_role as enum ('user', 'property_manager', 'super_admin');
create type member_role as enum ('neighbor', 'president');
create type reservation_status as enum ('active', 'cancelled');

-- ===== Tablas =====
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  global_role global_role not null default 'user',
  created_at timestamptz not null default now()
);

create table communities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  join_code text not null unique,
  manager_id uuid references profiles on delete set null,
  timezone text not null default 'Europe/Madrid',
  max_active_reservations int not null default 2 check (max_active_reservations > 0),
  cancel_min_hours int not null default 2 check (cancel_min_hours >= 0),
  created_at timestamptz not null default now()
);

create table memberships (
  community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  role member_role not null default 'neighbor',
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index on memberships (user_id);

create table courts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references communities on delete cascade,
  name text not null,
  sport text,
  description text,
  open_time time not null default '09:00',
  close_time time not null default '22:00',
  slot_minutes int not null default 60 check (slot_minutes between 15 and 480),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (close_time > open_time)
);
create index on courts (community_id);

create table court_blocks (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references courts on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on court_blocks (court_id, starts_at);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references courts on delete cascade,
  community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status reservation_status not null default 'active',
  cancelled_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (court_id with =, tstzrange(starts_at, ends_at) with &&)
    where (status = 'active')
);
create index on reservations (community_id, starts_at);
create index on reservations (user_id, starts_at);
create index on reservations (court_id);
create index on communities (manager_id);
create index on court_blocks (created_by);

-- ===== Helpers de permisos =====
create function is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and global_role = 'super_admin');
$$;

create function is_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where community_id = cid and user_id = auth.uid());
$$;

-- Administrador de fincas de esa comunidad, o superAdmin
create function is_community_admin(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_super_admin()
    or exists (select 1 from communities where id = cid and manager_id = auth.uid());
$$;

-- Puede gestionar: superAdmin, administrador de esa comunidad o su presidente
create function can_manage(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_community_admin(cid)
    or exists (select 1 from memberships where community_id = cid and user_id = auth.uid() and role = 'president');
$$;

create function is_property_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and global_role in ('property_manager', 'super_admin'));
$$;

create function gen_join_code() returns text
language plpgsql set search_path = public as $$
declare c text;
begin
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from communities where join_code = c);
  end loop;
  return c;
end $$;

-- ===== Alta automática de perfil =====
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, avatar_url)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
          new.raw_user_meta_data->>'avatar_url');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ===== RPCs =====
create function create_community(p_name text, p_address text default null)
returns communities language plpgsql security definer set search_path = public as $$
declare c communities;
begin
  if not is_property_manager() then raise exception 'Solo administradores de fincas'; end if;
  insert into communities (name, address, join_code, manager_id)
  values (p_name, p_address, gen_join_code(), auth.uid()) returning * into c;
  return c;
end $$;

create function join_community(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  select id into cid from communities where join_code = upper(trim(p_code));
  if cid is null then raise exception 'Código de comunidad no válido'; end if;
  insert into memberships (community_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  return cid;
end $$;

create function get_join_code(p_community uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not can_manage(p_community) then raise exception 'Sin permisos'; end if;
  return (select join_code from communities where id = p_community);
end $$;

create function regenerate_join_code(p_community uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not can_manage(p_community) then raise exception 'Sin permisos'; end if;
  c := gen_join_code();
  update communities set join_code = c where id = p_community;
  return c;
end $$;

-- Nombrar/quitar presidente: solo administrador de la comunidad o superAdmin
create function set_member_role(p_community uuid, p_user uuid, p_role member_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_community_admin(p_community) then
    raise exception 'Solo el administrador de fincas puede asignar presidentes';
  end if;
  update memberships set role = p_role where community_id = p_community and user_id = p_user;
end $$;

create function remove_member(p_community uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_manage(p_community) then raise exception 'Sin permisos'; end if;
  if p_user = auth.uid() then raise exception 'No puedes expulsarte a ti mismo'; end if;
  if exists (select 1 from memberships where community_id = p_community and user_id = p_user and role = 'president')
     and not is_community_admin(p_community) then
    raise exception 'Solo el administrador puede expulsar a un presidente';
  end if;
  update reservations set status = 'cancelled', cancelled_by = auth.uid()
   where community_id = p_community and user_id = p_user and status = 'active' and starts_at > now();
  delete from memberships where community_id = p_community and user_id = p_user;
end $$;

-- SuperAdmin: da o quita acceso de administrador de fincas por email
create function set_property_manager(p_email text, p_enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_super_admin() then raise exception 'Solo superAdmin'; end if;
  update profiles
     set global_role = case when p_enabled then 'property_manager'::global_role else 'user'::global_role end
   where lower(email) = lower(trim(p_email)) and global_role <> 'super_admin';
  if not found then raise exception 'Usuario no encontrado (debe haberse registrado antes)'; end if;
end $$;

create function create_reservation(p_court uuid, p_start timestamptz) returns reservations
language plpgsql security definer set search_path = public as $$
declare
  ct courts; cm communities; r reservations;
  p_end timestamptz; local_start timestamp; local_end timestamp;
  minutes_from_open int;
begin
  select * into ct from courts where id = p_court and active;
  if not found then raise exception 'Pista no disponible'; end if;
  select * into cm from communities where id = ct.community_id;
  if not is_member(cm.id) then raise exception 'No perteneces a esta comunidad'; end if;

  p_end := p_start + make_interval(mins => ct.slot_minutes);
  if p_start <= now() then raise exception 'La hora ya ha pasado'; end if;

  local_start := p_start at time zone cm.timezone;
  local_end := p_end at time zone cm.timezone;
  if local_start::date <> local_end::date
     or local_start::time < ct.open_time
     or local_end::time > ct.close_time then
    raise exception 'Fuera del horario de la pista';
  end if;
  minutes_from_open := (extract(epoch from (local_start::time - ct.open_time)) / 60)::int;
  if minutes_from_open % ct.slot_minutes <> 0 then raise exception 'Franja horaria no válida'; end if;

  if exists (select 1 from court_blocks
              where court_id = p_court and tstzrange(starts_at, ends_at) && tstzrange(p_start, p_end)) then
    raise exception 'La pista está bloqueada en ese horario';
  end if;

  if (select count(*) from reservations
       where community_id = cm.id and user_id = auth.uid()
         and status = 'active' and ends_at > now()) >= cm.max_active_reservations then
    raise exception 'Has alcanzado el límite de % reservas activas', cm.max_active_reservations;
  end if;

  begin
    insert into reservations (court_id, community_id, user_id, starts_at, ends_at)
    values (p_court, cm.id, auth.uid(), p_start, p_end) returning * into r;
  exception when exclusion_violation then
    raise exception 'Esa franja ya está reservada';
  end;
  return r;
end $$;

create function cancel_reservation(p_reservation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r reservations; cm communities;
begin
  select * into r from reservations where id = p_reservation and status = 'active';
  if not found then raise exception 'Reserva no encontrada'; end if;
  select * into cm from communities where id = r.community_id;
  if can_manage(r.community_id) then
    null;
  elsif r.user_id = auth.uid() then
    if r.starts_at - make_interval(hours => cm.cancel_min_hours) < now() then
      raise exception 'Solo se puede cancelar con % horas de antelación', cm.cancel_min_hours;
    end if;
  else
    raise exception 'Sin permisos';
  end if;
  update reservations set status = 'cancelled', cancelled_by = auth.uid() where id = p_reservation;
end $$;

-- ===== RLS =====
alter table profiles enable row level security;
alter table communities enable row level security;
alter table memberships enable row level security;
alter table courts enable row level security;
alter table court_blocks enable row level security;
alter table reservations enable row level security;

-- Perfiles: uno mismo, superAdmin, compañeros de comunidad o miembros de tus comunidades
create policy profiles_select on profiles for select using (
  id = (select auth.uid()) or is_super_admin()
  or exists (select 1 from memberships m
             where m.user_id = profiles.id
               and (is_member(m.community_id) or is_community_admin(m.community_id)))
);
create policy profiles_update_self on profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Solo nombre y avatar son editables: el rol global nunca se toca desde el cliente
revoke update on profiles from authenticated, anon;
grant update (full_name, avatar_url) on profiles to authenticated;

-- Comunidades
create policy communities_select on communities for select using (
  is_community_admin(id) or is_member(id)
);
create policy communities_update on communities for update
  using (can_manage(id)) with check (can_manage(id));
create policy communities_delete on communities for delete using (is_community_admin(id));
revoke update on communities from authenticated, anon;
grant update (name, address, max_active_reservations, cancel_min_hours) on communities to authenticated;
-- join_code no es legible directamente: se obtiene con get_join_code() (solo quien gestiona)
revoke select on communities from authenticated, anon;
grant select (id, name, address, manager_id, timezone, max_active_reservations, cancel_min_hours, created_at)
  on communities to authenticated;

-- Membresías: lectura; escritura solo vía RPC (salvo salirse uno mismo)
create policy memberships_select on memberships for select using (
  user_id = (select auth.uid()) or is_member(community_id) or can_manage(community_id)
);
create policy memberships_leave on memberships for delete using (user_id = (select auth.uid()));
revoke insert, update on memberships from authenticated, anon;

-- Pistas
create policy courts_select on courts for select using (is_member(community_id) or can_manage(community_id));
create policy courts_insert on courts for insert with check (can_manage(community_id));
create policy courts_update on courts for update using (can_manage(community_id)) with check (can_manage(community_id));
create policy courts_delete on courts for delete using (can_manage(community_id));

-- Bloqueos
create policy blocks_select on court_blocks for select using (
  exists (select 1 from courts c where c.id = court_id and (is_member(c.community_id) or can_manage(c.community_id)))
);
create policy blocks_write on court_blocks for all
  using (exists (select 1 from courts c where c.id = court_id and can_manage(c.community_id)))
  with check (exists (select 1 from courts c where c.id = court_id and can_manage(c.community_id)));

-- Reservas: lectura para la comunidad; escritura solo vía RPC
create policy reservations_select on reservations for select using (is_member(community_id) or can_manage(community_id));
revoke insert, update, delete on reservations from authenticated, anon;

-- Ejecución de funciones: solo usuarios autenticados
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  is_super_admin(), is_member(uuid), is_community_admin(uuid), can_manage(uuid), is_property_manager(),
  create_community(text, text), join_community(text), regenerate_join_code(uuid), get_join_code(uuid),
  set_member_role(uuid, uuid, member_role), remove_member(uuid, uuid), set_property_manager(text, boolean),
  create_reservation(uuid, timestamptz), cancel_reservation(uuid)
  to authenticated;
