-- Deportes, horas de descanso, precios, facturación, recordatorios e imágenes

-- ===== Tipos de pista / espacio =====
update courts set sport = 'otro'
 where sport is null or sport not in
  ('padel','tenis','pickleball','squash','ping_pong','futbol','baloncesto','voleibol',
   'piscina','gimnasio','barbacoa','sala_comun','otro');
alter table courts alter column sport set default 'otro';
alter table courts alter column sport set not null;
alter table courts add constraint courts_sport_check check (sport in
  ('padel','tenis','pickleball','squash','ping_pong','futbol','baloncesto','voleibol',
   'piscina','gimnasio','barbacoa','sala_comun','otro'));
alter table courts add column image_path text;

-- ===== Horas de descanso (aplican a todas las pistas de la comunidad) =====
create table quiet_hours (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references communities on delete cascade,
  start_time time not null,
  end_time time not null,
  label text,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index on quiet_hours (community_id);
alter table quiet_hours enable row level security;
create policy quiet_select on quiet_hours for select using (is_member(community_id) or can_manage(community_id));
create policy quiet_write on quiet_hours for all
  using (can_manage(community_id)) with check (can_manage(community_id));

-- ===== Precio que el administrador cobra a cada comunidad (privado: sin presidente ni vecinos) =====
create table community_fees (
  community_id uuid primary key references communities on delete cascade,
  monthly_fee numeric(10,2) not null default 0 check (monthly_fee >= 0)
);
alter table community_fees enable row level security;
create policy fees_all on community_fees for all
  using (is_community_admin(community_id)) with check (is_community_admin(community_id));

-- ===== Facturación de la plataforma a cada administrador de fincas =====
create table manager_billing (
  manager_id uuid primary key references profiles on delete cascade,
  price_per_community numeric(10,2) not null default 0 check (price_per_community >= 0),
  billing_day int not null default 1 check (billing_day between 1 and 28),
  start_date date not null default current_date,
  active boolean not null default true,
  last_reminder_period date
);
create table payments (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references profiles on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount numeric(10,2) not null check (amount >= 0),
  paid_at date not null default current_date,
  method text,
  note text,
  created_at timestamptz not null default now(),
  unique (manager_id, period)
);
alter table manager_billing enable row level security;
alter table payments enable row level security;
create policy billing_select on manager_billing for select using (is_super_admin() or manager_id = (select auth.uid()));
create policy billing_write on manager_billing for all using (is_super_admin()) with check (is_super_admin());
create policy payments_select on payments for select using (is_super_admin() or manager_id = (select auth.uid()));
create policy payments_write on payments for all using (is_super_admin()) with check (is_super_admin());
revoke all on community_fees, manager_billing, payments, quiet_hours from anon;

-- ===== Recordatorios por email (opt-in) =====
alter table profiles add column email_reminders boolean;  -- null = aún no ha respondido
alter table reservations add column reminder_sent_at timestamptz;
revoke update on profiles from authenticated;
grant update (full_name, avatar_url, email_reminders) on profiles to authenticated;

-- ===== Crear comunidad con precio =====
drop function create_community(text, text);
create function create_community(p_name text, p_address text default null, p_fee numeric default null)
returns communities language plpgsql security definer set search_path = public as $$
declare c communities;
begin
  if not is_property_manager() then raise exception 'Solo administradores de fincas'; end if;
  if p_fee is not null and p_fee < 0 then raise exception 'El precio no puede ser negativo'; end if;
  insert into communities (name, address, join_code, manager_id)
  values (p_name, p_address, gen_join_code(), auth.uid()) returning * into c;
  if p_fee is not null then
    insert into community_fees (community_id, monthly_fee) values (c.id, p_fee);
  end if;
  return c;
end $$;

-- SuperAdmin: reasigna una comunidad a un administrador de fincas
create function set_community_manager(p_community uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare m uuid;
begin
  if not is_super_admin() then raise exception 'Solo superAdmin'; end if;
  select id into m from profiles
   where lower(email) = lower(trim(p_email)) and global_role in ('property_manager', 'super_admin');
  if m is null then raise exception 'Ese usuario no es administrador de fincas'; end if;
  update communities set manager_id = m where id = p_community;
end $$;

-- ===== Reservas: respetar horas de descanso =====
create or replace function create_reservation(p_court uuid, p_start timestamptz) returns reservations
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

  if exists (select 1 from quiet_hours q
              where q.community_id = cm.id
                and local_start::time < q.end_time and local_end::time > q.start_time) then
    raise exception 'Esa franja está dentro del horario de descanso de la comunidad';
  end if;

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

-- ===== Estadísticas por comunidad (respeta RLS: cada rol ve lo suyo) =====
create function community_stats(p_days int default 30)
returns table (community_id uuid, name text, manager_id uuid, members bigint, courts bigint,
               reservations bigint, cancelled bigint, booked_minutes bigint, available_minutes bigint)
language sql stable security invoker set search_path = public as $$
  select c.id, c.name, c.manager_id,
    (select count(*) from memberships m where m.community_id = c.id),
    (select count(*) from courts ct where ct.community_id = c.id and ct.active),
    (select count(*) from reservations r where r.community_id = c.id and r.status = 'active'
        and r.starts_at >= now() - make_interval(days => p_days) and r.starts_at < now()),
    (select count(*) from reservations r where r.community_id = c.id and r.status = 'cancelled'
        and r.starts_at >= now() - make_interval(days => p_days) and r.starts_at < now()),
    (select coalesce(sum(extract(epoch from (r.ends_at - r.starts_at)) / 60), 0)::bigint
       from reservations r where r.community_id = c.id and r.status = 'active'
        and r.starts_at >= now() - make_interval(days => p_days) and r.starts_at < now()),
    (select coalesce(sum(extract(epoch from (ct.close_time - ct.open_time)) / 60), 0)::bigint * p_days
       from courts ct where ct.community_id = c.id and ct.active)
  from communities c;
$$;

-- ===== Imágenes de pistas =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('court-images', 'court-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy court_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'court-images' and can_manage(((storage.foldername(name))[1])::uuid));
create policy court_images_update on storage.objects for update to authenticated
  using (bucket_id = 'court-images' and can_manage(((storage.foldername(name))[1])::uuid));
create policy court_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'court-images' and can_manage(((storage.foldername(name))[1])::uuid));

-- ===== Permisos de ejecución =====
revoke execute on function create_community(text, text, numeric), set_community_manager(uuid, text),
  community_stats(int), create_reservation(uuid, timestamptz) from public, anon;
grant execute on function create_community(text, text, numeric), set_community_manager(uuid, text),
  community_stats(int), create_reservation(uuid, timestamptz) to authenticated;
