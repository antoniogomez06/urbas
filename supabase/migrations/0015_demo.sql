-- Demo pública: tres comunidades inventadas para enseñar la aplicación sin registrarse.
--
-- Los datos de la demo son filas normales de las mismas tablas, así que quien entra pasa por los
-- mismos permisos (RLS y funciones) que un usuario de verdad: solo ve las comunidades inventadas.
-- Como cualquiera puede tocarlo todo, demo.restore() lo deja como al principio. Las fechas se
-- calculan respecto al momento en que se ejecuta, para que la demo siempre parezca viva.

create schema demo;
revoke all on schema demo from public;

-- ===== Cuentas =====
create table demo.accounts (
  id uuid primary key,
  email text not null unique,
  full_name text not null,
  nickname text,
  favorite_sport text,
  bio text
);

insert into demo.accounts (id, email, full_name, nickname, favorite_sport, bio) values
  ('de300000-0000-4000-8000-000000000001', 'vecina@urbas.example',     'Lucía Ferrer',   'Lucía 3ºA',  'padel', 'Juego casi siempre entre semana por la tarde. Nivel medio.'),
  ('de300000-0000-4000-8000-000000000002', 'presidente@urbas.example', 'Javier Soler',   'Javi Soler', 'tenis', 'Presidente este año. Para temas de la comunidad, mejor por aquí.'),
  ('de300000-0000-4000-8000-000000000003', 'fincas@urbas.example',     'Marta Ripoll',   null, null, null),
  ('de300000-0000-4000-8000-000000000004', 'carmen@urbas.example',     'Carmen Ibáñez',  'Carmen',     'tenis', null),
  ('de300000-0000-4000-8000-000000000005', 'oscar@urbas.example',      'Óscar Pastor',   'oscarp',     'padel', 'Zurdo. Busco pareja de revés.'),
  ('de300000-0000-4000-8000-000000000006', 'nerea@urbas.example',      'Nerea Llopis',   'Nerea',      'padel', null),
  ('de300000-0000-4000-8000-000000000007', 'ruben@urbas.example',      'Rubén Cano',     'Rubén C.',   'futbol', null),
  ('de300000-0000-4000-8000-000000000008', 'elena@urbas.example',      'Elena Brotons',  'Elena B',    'tenis', 'Volviendo a jugar después de años.'),
  ('de300000-0000-4000-8000-000000000009', 'dani@urbas.example',       'Daniel Quesada', 'dani_q',     'padel', null),
  ('de300000-0000-4000-8000-000000000010', 'paco@urbas.example',       'Paco Segarra',   'Paco',       'tenis', null),
  ('de300000-0000-4000-8000-000000000011', 'irene@urbas.example',      'Irene Molina',   'Irene',      'padel', null),
  ('de300000-0000-4000-8000-000000000012', 'hugo@urbas.example',       'Hugo Navarro',   'hugo',       'futbol', null),
  ('de300000-0000-4000-8000-000000000013', 'sofia@urbas.example',      'Sofía Espinosa', 'Sofi',       'padel', null);

-- Solo las tres primeras tienen contraseña; el resto existe para que haya vecinos con quien coincidir.
-- La contraseña no es un secreto: la usa el botón de la pantalla de acceso (src/lib/demo.ts).
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select '00000000-0000-0000-0000-000000000000', a.id, 'authenticated', 'authenticated', a.email,
       case when a.id <= 'de300000-0000-4000-8000-000000000003'
            then extensions.crypt('demo-urbas', extensions.gen_salt('bf')) else '' end,
       now(),
       '{"provider":"email","providers":["email"],"demo":true}',
       jsonb_build_object('full_name', a.full_name),
       now(), now(), '', '', '', ''
  from demo.accounts a;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), a.id, a.id::text, 'email',
       jsonb_build_object('sub', a.id, 'email', a.email, 'email_verified', true), now(), now(), now()
  from demo.accounts a;

update profiles set global_role = 'property_manager' where id = 'de300000-0000-4000-8000-000000000003';

-- Las cuentas son compartidas: nadie puede cambiarles el correo o la contraseña ni borrarlas.
create function demo.protect_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((old.raw_app_meta_data->>'demo')::boolean, false) then
    if tg_op = 'DELETE' then
      raise exception 'La cuenta de demo no se puede eliminar';
    end if;
    if new.email is distinct from old.email
       or new.encrypted_password is distinct from old.encrypted_password
       or new.raw_app_meta_data is distinct from old.raw_app_meta_data then
      raise exception 'La cuenta de demo no se puede modificar';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger protect_demo_account before update or delete on auth.users
  for each row execute function demo.protect_account();

-- Tampoco se pueden subir fotos: el almacén es público.
create function is_demo() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt()->'app_metadata'->>'demo')::boolean, false);
$$;
revoke execute on function is_demo() from public, anon;
grant execute on function is_demo() to authenticated;
create policy demo_no_uploads on storage.objects as restrictive for insert to authenticated
  with check (not public.is_demo());
create policy demo_no_updates on storage.objects as restrictive for update to authenticated
  using (not public.is_demo());

-- ===== Datos =====

-- Reservas creíbles: más por la tarde y en fin de semana. El "azar" sale de un hash, así que el
-- mismo día siempre da el mismo resultado.
create function demo.fill_reservations(p_community uuid, p_from date, p_to date, p_busy int) returns void
language sql security definer set search_path = public as $$
  with cm as (select id, timezone from communities where id = p_community),
  people as (
    select m.user_id, row_number() over (order by m.user_id) - 1 as n, count(*) over () as total
      from memberships m
     where m.community_id = p_community and m.user_id <> 'de300000-0000-4000-8000-000000000001'
  ),
  slots as (
    select c.id as court_id, c.slot_minutes, d::date as day, s.i,
           c.open_time + make_interval(mins => s.i * c.slot_minutes) as t,
           ('x' || substr(md5(c.id::text || d::date::text || s.i), 1, 7))::bit(28)::int as h
      from courts c
      cross join generate_series(p_from, p_to, interval '1 day') d
      cross join lateral generate_series(
        0, (extract(epoch from c.close_time - c.open_time) / 60 / c.slot_minutes)::int - 1) s(i)
     where c.community_id = p_community
  )
  insert into reservations (court_id, community_id, user_id, starts_at, ends_at, guests, status)
  select s.court_id, cm.id, p.user_id,
         (s.day + s.t) at time zone cm.timezone,
         (s.day + s.t + make_interval(mins => s.slot_minutes)) at time zone cm.timezone,
         (s.h / 7) % 4,
         case when s.h % 13 = 0 and s.day < current_date then 'cancelled' else 'active' end::reservation_status
    from slots s cross join cm
    join people p on p.n = (s.h / 100) % p.total
   where s.h % 100 < p_busy
           + case when s.t between '18:00' and '21:00' then 35 when s.t < '10:00' then -10 else 0 end
           + case when extract(isodow from s.day) >= 6 then 15 else 0 end
     and not exists (select 1 from quiet_hours q
                      where q.community_id = cm.id and s.t < q.end_time
                        and s.t + make_interval(mins => s.slot_minutes) > q.start_time)
  on conflict do nothing;
$$;

create table demo.state (id boolean primary key default true check (id), restored_at timestamptz not null);

create function demo.restore() returns void
language plpgsql security definer set search_path = public as $$
declare
  almendros constant uuid := 'de300000-0000-4000-8000-0000000000a1';
  cala      constant uuid := 'de300000-0000-4000-8000-0000000000a2';
  jardines  constant uuid := 'de300000-0000-4000-8000-0000000000a3';
  padel1    constant uuid := 'de300000-0000-4000-8000-0000000000b1';
  padel2    constant uuid := 'de300000-0000-4000-8000-0000000000b2';
  tenis     constant uuid := 'de300000-0000-4000-8000-0000000000b3';
  lucia     constant uuid := 'de300000-0000-4000-8000-000000000001';
  javier    constant uuid := 'de300000-0000-4000-8000-000000000002';
  marta     constant uuid := 'de300000-0000-4000-8000-000000000003';
  oscar     constant uuid := 'de300000-0000-4000-8000-000000000005';
  tz        constant text := 'Europe/Madrid';
  today     constant date := (now() at time zone tz)::date;
  th uuid; dm uuid;
begin
  -- Fuera todo lo que haya tocado quien haya pasado por aquí.
  delete from communities where manager_id = marta or id in (almendros, cala, jardines);
  delete from memberships where user_id in (select id from demo.accounts);
  delete from notifications where user_id in (select id from demo.accounts);
  update profiles p set full_name = a.full_name, avatar_url = null, email_reminders = false
    from demo.accounts a where a.id = p.id;

  insert into communities (id, name, address, join_code, manager_id, max_active_reservations, cancel_min_hours, rules) values
    (almendros, 'Residencial Los Almendros', 'Calle del Almendro 12, San Vicente del Raspeig', 'ALMENDRO', marta, 3, 4,
     E'1. Cada reserva dura una hora y media en pádel y una hora en tenis.\n2. Zapatilla de suela limpia. Nada de calzado de calle dentro de la pista.\n3. Si no vas a ir, cancela con al menos 4 horas para que lo aproveche otro vecino.\n4. Los invitados entran siempre acompañados.\n5. De 15:00 a 17:00 no se juega.'),
    (cala, 'Urbanización Cala Blanca', 'Avenida de la Cala 4, El Campello', 'CALABLAN', marta, 2, 2,
     'Respetad los horarios y dejad la zona de barbacoa como os gustaría encontrarla.'),
    (jardines, 'Jardines del Mar', 'Partida Playa 31, Santa Pola', 'JARDINES', marta, 2, 2, null);

  insert into memberships (community_id, user_id, role, joined_at, forum_nickname, favorite_sport, bio)
  select c.id, a.id, case when c.id = almendros and a.id = javier then 'president' else 'neighbor' end::member_role,
         now() - make_interval(days => 40 + (('x' || substr(md5(a.id::text || c.id), 1, 6))::bit(24)::int % 300)),
         a.nickname, a.favorite_sport, a.bio
    from demo.accounts a
    join lateral (values (almendros, 1, 13), (cala, 7, 12), (jardines, 4, 6)) v(id, desde, hasta) on true
    join communities c on c.id = v.id
   where right(a.id::text, 2)::int between v.desde and v.hasta and a.id <> marta;

  insert into courts (id, community_id, name, sport, description, open_time, close_time, slot_minutes) values
    (padel1, almendros, 'Pádel 1', 'padel', 'Cristal, con luz. Es la que está junto a la entrada.', '09:00', '22:30', 90),
    (padel2, almendros, 'Pádel 2', 'padel', 'Muro. Se queda sin sol a partir de las seis.', '09:00', '22:30', 90),
    (tenis,  almendros, 'Tenis', 'tenis', 'Pista rápida.', '09:00', '22:00', 60),
    ('de300000-0000-4000-8000-0000000000b4', almendros, 'Zona de barbacoa', 'barbacoa', 'Hasta 15 personas. Trae tu carbón.', '17:00', '23:00', 180),
    ('de300000-0000-4000-8000-0000000000b5', cala, 'Pádel', 'padel', null, '09:00', '21:00', 90),
    ('de300000-0000-4000-8000-0000000000b6', cala, 'Fútbol sala', 'futbol', null, '10:00', '22:00', 60),
    ('de300000-0000-4000-8000-0000000000b7', jardines, 'Tenis', 'tenis', null, '09:00', '21:00', 60);

  insert into quiet_hours (community_id, start_time, end_time, label) values (almendros, '15:00', '17:00', 'Siesta');
  insert into community_fees (community_id, annual_fee) values (almendros, 540), (cala, 390), (jardines, 260);

  -- Un año de partidos de Lucía, para que sus estadísticas tengan algo que contar.
  insert into reservations (court_id, community_id, user_id, starts_at, ends_at, guests)
  select x.court, almendros, lucia, (d::date + x.t) at time zone tz, (d::date + x.t + x.dur) at time zone tz, 3
    from generate_series(today - 365, today - 1, interval '1 day') d
    join (values (1, padel1, time '18:00', interval '90 min'), (4, tenis, time '19:00', interval '60 min'),
                 (6, padel1, time '10:30', interval '90 min')) x(dow, court, t, dur)
      on extract(isodow from d) = x.dow
   where ('x' || substr(md5(d::date::text), 1, 4))::bit(16)::int % 10 < case x.dow when 4 then 4 else 8 end;

  -- Y una reserva por delante, para poder cancelarla o añadirla al calendario.
  insert into reservations (court_id, community_id, user_id, starts_at, ends_at, guests)
  values (padel1, almendros, lucia, (today + 2 + time '19:30') at time zone tz, (today + 2 + time '21:00') at time zone tz, 3);

  perform demo.fill_reservations(almendros, today - 60, today + 9, 22);
  perform demo.fill_reservations(cala, today - 60, today + 9, 14);
  perform demo.fill_reservations(jardines, today - 60, today + 9, 9);

  -- La próxima franja ocupada de Pádel 1, con alguien esperando a que se libere.
  insert into waitlist (court_id, community_id, user_id, starts_at, ends_at)
  select r.court_id, r.community_id, lucia, r.starts_at, r.ends_at from reservations r
   where r.court_id = padel1 and r.status = 'active' and r.user_id <> lucia and r.starts_at > now() + interval '1 day'
   order by r.starts_at limit 1;

  insert into court_blocks (court_id, starts_at, ends_at, reason, created_by)
  values (padel2, (today + 5 + time '09:00') at time zone tz, (today + 5 + time '13:30') at time zone tz, 'Cambio de red', javier);

  -- Foro
  insert into forum_threads (community_id, user_id, author_nickname, title, body, pinned, created_at, last_activity_at)
  values (almendros, javier, 'Javi Soler', 'Luz de la pista de tenis: lo que sabemos',
          E'El electricista viene esta semana. Hay que cambiar dos focos y el diferencial.\n\nMientras tanto se puede jugar hasta que anochezca. Avisaré por aquí cuando esté.',
          true, now() - interval '3 days', now() - interval '20 hours') returning id into th;
  insert into forum_replies (thread_id, community_id, user_id, author_nickname, body, created_at) values
    (th, almendros, 'de300000-0000-4000-8000-000000000004', 'Carmen', 'Gracias por avisar. ¿Se mueve la reserva del jueves o la cancelo yo?', now() - interval '2 days'),
    (th, almendros, javier, 'Javi Soler', 'Mejor cancélala tú y así queda libre para quien quiera jugar antes.', now() - interval '20 hours');

  insert into forum_threads (community_id, user_id, author_nickname, title, body, sport, play_at, created_at, last_activity_at)
  values (almendros, oscar, 'oscarp', 'Pádel el sábado, faltan dos',
          'Somos Nerea y yo, nivel medio. Tengo pista reservada.', 'padel',
          (today + ((6 - extract(isodow from today)::int + 7) % 7 + case when extract(isodow from today) = 6 then 7 else 0 end) + time '12:00') at time zone tz,
          now() - interval '30 hours', now() - interval '5 hours') returning id into th;
  insert into forum_signups (thread_id, community_id, user_id, nickname) values
    (th, almendros, 'de300000-0000-4000-8000-000000000006', 'Nerea');
  insert into forum_replies (thread_id, community_id, user_id, author_nickname, body, created_at) values
    (th, almendros, 'de300000-0000-4000-8000-000000000009', 'dani_q', 'Yo os digo algo esta tarde, que igual trabajo.', now() - interval '5 hours');

  insert into forum_threads (community_id, user_id, author_nickname, title, body, created_at, last_activity_at)
  values (almendros, 'de300000-0000-4000-8000-000000000010', 'Paco', 'Raqueta olvidada en el banco',
          'Una negra con el grip verde. La tengo yo, en el 1ºB.', now() - interval '6 days', now() - interval '6 days');

  -- Mensajes privados
  insert into dm_conversations (community_id, user_a, user_b, created_at, last_message_at)
  values (almendros, least(lucia, oscar), greatest(lucia, oscar), now() - interval '1 day', now() - interval '4 hours') returning id into dm;
  insert into dm_messages (conversation_id, sender_id, body, created_at, read_at) values
    (dm, oscar, '¿Te apuntas el sábado a las 12? Nos falta gente.', now() - interval '1 day', now() - interval '23 hours'),
    (dm, lucia, 'Puede ser, ¿quién va?', now() - interval '22 hours', now() - interval '21 hours'),
    (dm, oscar, 'Nerea y yo de momento. Dani está pensándoselo.', now() - interval '4 hours', null);

  insert into notifications (user_id, type, title, body, link, created_at) values
    (lucia, 'dm_received', 'Tienes un mensaje nuevo', 'Nerea y yo de momento. Dani está pensándoselo.', '/c/' || almendros || '/messages/' || dm, now() - interval '4 hours'),
    (lucia, 'slot_freed', 'Se ha liberado una franja',
     'Tenis · ' || to_char(today + 1, 'DD/MM') || ' 19:00 (Residencial Los Almendros)',
     '/c/' || almendros || '?court=' || tenis || '&date=' || to_char(today + 1, 'YYYY-MM-DD'), now() - interval '1 day');

  -- El registro de auditoría se ha llenado con todo lo anterior: se cambia por algo legible.
  delete from audit_log where community_id in (almendros, cala, jardines);
  insert into audit_log (community_id, actor_id, target_user_id, action, detail, created_at)
  select almendros, r.user_id, r.user_id, 'reservation_created',
         c.name || ' · ' || to_char(r.starts_at at time zone tz, 'DD/MM HH24:MI'), r.starts_at - interval '2 days'
    from reservations r join courts c on c.id = r.court_id
   where r.community_id = almendros and r.starts_at between now() - interval '3 days' and now() + interval '2 days'
   order by r.starts_at limit 25;
  insert into audit_log (community_id, actor_id, target_user_id, action, detail, created_at) values
    (almendros, javier, null, 'court_blocked', 'Pádel 2 · ' || to_char(today + 5, 'DD/MM') || ' 09:00 · Cambio de red', now() - interval '7 hours'),
    (almendros, marta, null, 'join_code_regenerated', null, now() - interval '9 days'),
    (almendros, marta, javier, 'member_role_changed', 'neighbor → president', now() - interval '20 days');

  -- Suscripción de la administradora, siempre al día. Los números son altos a propósito para no
  -- gastar la numeración de los recibos de verdad.
  insert into manager_billing (manager_id, price_per_community, billing_day, billing_month, start_date)
  values (marta, 120, 15, 2, date '2025-02-15') on conflict (manager_id) do nothing;
  insert into payments (number, manager_id, period, amount, paid_at, method)
  overriding system value
  select 900000 + y, marta, make_date(y, 1, 1), 360, make_date(y, 2, 12), 'Transferencia'
    from generate_series(2025, extract(year from today)::int) y
   where make_date(y, 2, 12) <= today
     and not exists (select 1 from payments p where p.manager_id = marta and p.period = make_date(y, 1, 1));

  insert into demo.state (restored_at) values (now())
  on conflict (id) do update set restored_at = excluded.restored_at;
end $$;

-- Cada hora se mira si alguien ha usado la demo desde la última vez, o si ha cambiado el día.
create function demo.restore_if_needed() returns boolean
language plpgsql security definer set search_path = public as $$
declare last timestamptz := (select restored_at from demo.state);
begin
  if last is null
     or (last at time zone 'Europe/Madrid')::date < (now() at time zone 'Europe/Madrid')::date
     or exists (select 1 from auth.sessions s join demo.accounts a on a.id = s.user_id
                 where greatest(s.created_at, s.refreshed_at at time zone 'UTC') > last) then
    perform demo.restore();
    return true;
  end if;
  return false;
end $$;

revoke execute on all functions in schema demo from public;

select demo.restore();
select cron.schedule('restore_demo', '7 * * * *', 'select demo.restore_if_needed()');
