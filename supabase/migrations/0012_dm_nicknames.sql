-- En los mensajes privados el otro vecino salía siempre como "Vecino".
--
-- Desde 0002 cada uno solo puede leer su propia membresía, y el apodo está ahí. En vez de abrir
-- esa tabla, esta función devuelve únicamente el apodo de la gente con la que ya se tiene una
-- conversación.
create function dm_partners(p_community uuid) returns table (user_id uuid, nickname text)
language sql stable security definer set search_path = public as $$
  select m.user_id, m.forum_nickname
    from dm_conversations c
    join memberships m
      on m.community_id = c.community_id
     and m.user_id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
   where c.community_id = p_community
     and auth.uid() in (c.user_a, c.user_b);
$$;
revoke execute on function dm_partners(uuid) from public, anon;
grant execute on function dm_partners(uuid) to authenticated;
