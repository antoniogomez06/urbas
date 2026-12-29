-- La auditoría impedía eliminar cuentas y comunidades.
--
-- Al borrar una cuenta, Postgres elimina en cascada sus membresías, y ahí saltaba el disparador
-- que anota "ha salido de la comunidad"... apuntando a un perfil que ya no existe. La clave ajena
-- fallaba y se deshacía todo: "Eliminar mi cuenta" no funcionaba para nadie que perteneciera a una
-- comunidad. Pasaba lo mismo al borrar una comunidad con vecinos o con temas en el foro.
--
-- Ahora, si la comunidad ya no existe no hay nada que anotar, y si el que no existe es el perfil
-- se guarda la entrada sin autor (igual que hace "on delete set null" con las entradas antiguas).

create or replace function audit_log_member_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from communities where id = old.community_id) then return old; end if;
  insert into audit_log (community_id, actor_id, target_user_id, action, detail)
  values (old.community_id,
          (select id from profiles where id = auth.uid()),
          (select id from profiles where id = old.user_id),
          case when auth.uid() = old.user_id then 'member_left' else 'member_removed' end,
          case when old.role = 'president' then 'Era presidente' else null end);
  return old;
end $$;

create or replace function audit_log_forum_thread_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not distinct from old.user_id
     or not exists (select 1 from communities where id = old.community_id) then
    return old;
  end if;
  insert into audit_log (community_id, actor_id, target_user_id, action, detail)
  values (old.community_id,
          (select id from profiles where id = auth.uid()),
          (select id from profiles where id = old.user_id),
          'forum_thread_removed', left(old.title, 80));
  return old;
end $$;

create or replace function audit_log_forum_reply_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not distinct from old.user_id
     or not exists (select 1 from communities where id = old.community_id) then
    return old;
  end if;
  insert into audit_log (community_id, actor_id, target_user_id, action, detail)
  values (old.community_id,
          (select id from profiles where id = auth.uid()),
          (select id from profiles where id = old.user_id),
          'forum_reply_removed', left(old.body, 80));
  return old;
end $$;

-- Las funciones de los disparadores no están pensadas para llamarse desde la API.
revoke execute on function
  audit_log_reservation(), audit_log_member_removed(), audit_log_member_role(),
  audit_log_block_created(), audit_log_block_deleted(), audit_log_join_code(),
  audit_log_forum_thread_removed(), audit_log_forum_reply_removed()
  from public, anon, authenticated;
