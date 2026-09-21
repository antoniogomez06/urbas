-- Facturación anual, normas de comunidad, lista de espera, notificaciones y recibos

-- ===== Facturación anual =====
-- price_per_community pasa a ser el precio ANUAL por comunidad.
-- payments.period es ahora el primer día del año que cubre el pago (YYYY-01-01).
alter table manager_billing add column billing_month int not null default 1
  check (billing_month between 1 and 12);
alter table community_fees rename column monthly_fee to annual_fee;
alter table payments add column number bigint generated always as identity;
create unique index payments_number_key on payments (number);

create or replace function create_community(p_name text, p_address text default null, p_fee numeric default null)
returns communities language plpgsql security definer set search_path = public as $$
declare c communities;
begin
  if not is_property_manager() then raise exception 'Solo administradores de fincas'; end if;
  if p_fee is not null and p_fee < 0 then raise exception 'El precio no puede ser negativo'; end if;
  insert into communities (name, address, join_code, manager_id)
  values (p_name, p_address, gen_join_code(), auth.uid()) returning * into c;
  if p_fee is not null then
    insert into community_fees (community_id, annual_fee) values (c.id, p_fee);
  end if;
  return c;
end $$;

-- ===== Normas de la comunidad =====
alter table communities add column rules text check (char_length(rules) <= 2000);
grant select (rules) on communities to authenticated;
grant update (rules) on communities to authenticated;

-- ===== Notificaciones dentro de la app =====
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
alter table notifications enable row level security;
create policy notifications_select on notifications for select using (user_id = (select auth.uid()));
create policy notifications_update on notifications for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on notifications for delete using (user_id = (select auth.uid()));
revoke all on notifications from anon;
revoke insert, update on notifications from authenticated;
grant update (read_at) on notifications to authenticated;

-- ===== Lista de espera =====
create table waitlist (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references courts on delete cascade,
  community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (court_id, starts_at, user_id)
);
create index on waitlist (user_id);
create index on waitlist (community_id);
alter table waitlist enable row level security;
create policy waitlist_select on waitlist for select using (user_id = (select auth.uid()) or can_manage(community_id));
create policy waitlist_delete on waitlist for delete using (user_id = (select auth.uid()));
revoke all on waitlist from anon;
revoke insert, update on waitlist from authenticated;

create function join_waitlist(p_court uuid, p_start timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare ct courts; r reservations;
begin
  select * into ct from courts where id = p_court and active;
  if not found then raise exception 'Pista no disponible'; end if;
  if not is_member(ct.community_id) then raise exception 'No perteneces a esta comunidad'; end if;
  if p_start <= now() then raise exception 'La hora ya ha pasado'; end if;
  select * into r from reservations where court_id = p_court and starts_at = p_start and status = 'active';
  if not found then raise exception 'La franja no está ocupada: puedes reservarla directamente'; end if;
  if r.user_id = auth.uid() then raise exception 'Esa reserva es tuya'; end if;
  if (select count(*) from waitlist where user_id = auth.uid() and starts_at > now()) >= 10 then
    raise exception 'Solo puedes estar en 10 listas de espera a la vez';
  end if;
  insert into waitlist (court_id, community_id, user_id, starts_at, ends_at)
  values (p_court, ct.community_id, auth.uid(), p_start, r.ends_at)
  on conflict do nothing;
end $$;

-- ===== Al cancelarse una reserva: avisar al vecino y a la lista de espera =====
create function notify_on_cancel() returns trigger
language plpgsql security definer set search_path = public as $$
declare ct courts; cm communities; blocked boolean;
begin
  if not (old.status = 'active' and new.status = 'cancelled') then return new; end if;
  select * into ct from courts where id = new.court_id;
  select * into cm from communities where id = new.community_id;

  if new.cancelled_by is not null and new.cancelled_by <> new.user_id then
    insert into notifications (user_id, type, title, body, link)
    values (new.user_id, 'reservation_cancelled', 'Se ha cancelado tu reserva',
            format('%s · %s (%s)', ct.name, to_char(new.starts_at at time zone cm.timezone, 'DD/MM HH24:MI'), cm.name),
            '/c/' || cm.id);
  end if;

  blocked := exists (select 1 from court_blocks b
                      where b.court_id = new.court_id
                        and tstzrange(b.starts_at, b.ends_at) && tstzrange(new.starts_at, new.ends_at));
  if not blocked and new.starts_at > now() then
    insert into notifications (user_id, type, title, body, link)
    select w.user_id, 'slot_freed', 'Se ha liberado una franja',
           format('%s · %s (%s)', ct.name, to_char(new.starts_at at time zone cm.timezone, 'DD/MM HH24:MI'), cm.name),
           '/c/' || cm.id || '?court=' || ct.id || '&date=' || to_char(new.starts_at at time zone cm.timezone, 'YYYY-MM-DD')
      from waitlist w
     where w.court_id = new.court_id and w.starts_at = new.starts_at and w.user_id <> new.user_id;
  end if;
  delete from waitlist where court_id = new.court_id and starts_at = new.starts_at;
  return new;
end $$;
create trigger reservations_notify_cancel after update of status on reservations
  for each row execute function notify_on_cancel();

-- Al bloquear una pista se cancelan las reservas que caigan dentro (y se avisa a los vecinos)
create function cancel_on_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update reservations set status = 'cancelled', cancelled_by = new.created_by
   where court_id = new.court_id and status = 'active' and ends_at > now()
     and tstzrange(starts_at, ends_at) && tstzrange(new.starts_at, new.ends_at);
  return new;
end $$;
create trigger court_blocks_cancel after insert on court_blocks
  for each row execute function cancel_on_block();

-- ===== Permisos de ejecución =====
revoke execute on function join_waitlist(uuid, timestamptz), notify_on_cancel(), cancel_on_block()
  from public, anon, authenticated;
grant execute on function join_waitlist(uuid, timestamptz) to authenticated;
