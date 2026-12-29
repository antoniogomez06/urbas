-- Los vecinos inventados también cumplen el límite de reservas activas: antes tenían diez o doce
-- con un máximo de tres. Se quedan con las más próximas, así que los primeros días siguen llenos.

create or replace function demo.fill_reservations(p_community uuid, p_from date, p_to date, p_busy int) returns void
language sql security definer set search_path = public as $$
  with cm as (select id, timezone, max_active_reservations from communities where id = p_community),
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
  ),
  picked as (
    select s.court_id, s.h, s.day, p.user_id,
           (s.day + s.t) at time zone cm.timezone as starts_at,
           (s.day + s.t + make_interval(mins => s.slot_minutes)) at time zone cm.timezone as ends_at
      from slots s cross join cm
      join people p on p.n = (s.h / 100) % p.total
     where s.h % 100 < p_busy
             + case when s.t between '18:00' and '21:00' then 35 when s.t < '10:00' then -10 else 0 end
             + case when extract(isodow from s.day) >= 6 then 15 else 0 end
       and not exists (select 1 from quiet_hours q
                        where q.community_id = cm.id and s.t < q.end_time
                          and s.t + make_interval(mins => s.slot_minutes) > q.start_time)
  ),
  ranked as (
    select *, row_number() over (partition by user_id, ends_at > now() order by starts_at, court_id) as n from picked
  )
  insert into reservations (court_id, community_id, user_id, starts_at, ends_at, guests, status)
  select r.court_id, cm.id, r.user_id, r.starts_at, r.ends_at, (r.h / 7) % 4,
         case when r.h % 13 = 0 and r.day < current_date then 'cancelled' else 'active' end::reservation_status
    from ranked r cross join cm
   where r.ends_at <= now()
      -- El presidente solo tiene una por delante, para que quien entre como él pueda reservar.
      or r.n <= case when r.user_id = 'de300000-0000-4000-8000-000000000002' then 1 else cm.max_active_reservations end
  on conflict do nothing;
$$;
