-- Privacidad: los vecinos solo ven su propio perfil y membresía.
-- Quien gestiona la comunidad (administrador, presidente, superAdmin) ve a sus miembros.
drop policy profiles_select on profiles;
create policy profiles_select on profiles for select using (
  id = (select auth.uid()) or is_super_admin()
  or exists (select 1 from memberships m
             where m.user_id = profiles.id and can_manage(m.community_id))
);

drop policy memberships_select on memberships;
create policy memberships_select on memberships for select using (
  user_id = (select auth.uid()) or can_manage(community_id)
);
