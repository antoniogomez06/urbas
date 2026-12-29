-- La base de datos dejaba reservar en horas de descanso.
--
-- La 0003 añadió esa comprobación, pero la 0008 volvió a crear la función para admitir invitados
-- partiendo de la versión anterior y se quedó fuera. La web no enseña esas franjas, así que no se
-- notaba: solo se podía hacer llamando a la API directamente.
--
-- De paso se cierra otro hueco: con dos peticiones a la vez, el mismo vecino podía pasarse del
-- límite de reservas, porque ninguna de las dos veía todavía la otra. El bloqueo dura lo que la
-- transacción y es por persona, así que no frena a los demás.
create or replace function create_reservation(p_court uuid, p_start timestamptz, p_guests int default 0) returns reservations
language plpgsql security definer set search_path = public as $$
declare
  ct courts; cm communities; r reservations; g int := coalesce(p_guests, 0);
  p_end timestamptz; local_start timestamp; local_end timestamp;
  minutes_from_open int;
begin
  if g < 0 or g > 8 then raise exception 'El número de invitados debe estar entre 0 y 8'; end if;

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

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  if (select count(*) from reservations
       where community_id = cm.id and user_id = auth.uid()
         and status = 'active' and ends_at > now()) >= cm.max_active_reservations then
    raise exception 'Has alcanzado el límite de % reservas activas', cm.max_active_reservations;
  end if;

  begin
    insert into reservations (court_id, community_id, user_id, starts_at, ends_at, guests)
    values (p_court, cm.id, auth.uid(), p_start, p_end, g) returning * into r;
  exception when exclusion_violation then
    raise exception 'Esa franja ya está reservada';
  end;
  return r;
end $$;
