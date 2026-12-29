-- Un vecino podía averiguar quién había reservado cada franja.
--
-- La web solo enseña "Ocupada", pero la política dejaba leer la fila entera a cualquiera de la
-- comunidad. El identificador de quien reserva es el mismo que firma sus temas en el foro, así que
-- bastaba con cruzar las dos cosas desde la API para saber cuándo baja cada uno a jugar.
--
-- Ahora cada uno lee sus reservas y quien gestiona, todas. Para pintar el día, busy_slots devuelve
-- únicamente qué horas están cogidas.
drop policy reservations_select on reservations;
create policy reservations_select on reservations for select
  using (user_id = (select auth.uid()) or can_manage(community_id));

create function busy_slots(p_court uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.starts_at, r.ends_at
    from reservations r
   where r.court_id = p_court
     and r.status = 'active'
     and r.starts_at < p_to and r.ends_at > p_from
     and (is_member(r.community_id) or can_manage(r.community_id));
$$;
revoke execute on function busy_slots(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function busy_slots(uuid, timestamptz, timestamptz) to authenticated;
