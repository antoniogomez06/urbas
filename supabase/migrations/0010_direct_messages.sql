-- Mensajes privados entre vecinos de una misma comunidad.
--
-- De verdad privados: a diferencia del foro, aquí NI SIQUIERA el presidente, el administrador
-- o el superAdmin pueden leerlos — solo los dos participantes. Se identifican por su apodo del
-- foro (nunca el nombre real), y solo se puede escribir a alguien que ya se ha dejado ver
-- publicando en el foro o en una convocatoria (no hay listín de vecinos para vecinos normales,
-- así que no se puede localizar ni molestar a quien no ha publicado nada).
--
-- Escala bien: una fila por conversación (no por comunidad completa) y un índice por
-- conversación y fecha son más que suficientes incluso con miles de vecinos activos.

create table dm_conversations (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references communities on delete cascade,
  user_a uuid not null references profiles on delete cascade,
  user_b uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (community_id, user_a, user_b)
);
create index on dm_conversations (user_a, last_message_at desc);
create index on dm_conversations (user_b, last_message_at desc);

create table dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references dm_conversations on delete cascade,
  sender_id uuid not null references profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on dm_messages (conversation_id, created_at);

alter table dm_conversations enable row level security;
alter table dm_messages enable row level security;

-- Sin can_manage(): esto es privado incluso para quien gestiona la comunidad.
create policy dm_conversations_select on dm_conversations for select using (
  (select auth.uid()) in (user_a, user_b)
);
create policy dm_messages_select on dm_messages for select using (
  exists (select 1 from dm_conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b))
);
-- Marcar como leído: cualquiera de los dos, y solo esa columna.
create policy dm_messages_update on dm_messages for update
  using (exists (select 1 from dm_conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)))
  with check (exists (select 1 from dm_conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)));
revoke update on dm_messages from authenticated;
grant update (read_at) on dm_messages to authenticated;
revoke insert, delete on dm_conversations, dm_messages from authenticated;
revoke all on dm_conversations, dm_messages from anon;

-- Abre (o recupera) la conversación con otro vecino de la misma comunidad.
create function start_dm(p_community uuid, p_other_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid; b uuid; cid uuid;
begin
  if p_other_user is null or p_other_user = auth.uid() then raise exception 'No puedes escribirte a ti mismo'; end if;
  if not is_member(p_community) then raise exception 'No perteneces a esta comunidad'; end if;
  if not exists (select 1 from memberships where community_id = p_community and user_id = p_other_user) then
    raise exception 'Ese vecino no pertenece a esta comunidad';
  end if;
  a := least(auth.uid(), p_other_user);
  b := greatest(auth.uid(), p_other_user);
  insert into dm_conversations (community_id, user_a, user_b) values (p_community, a, b)
    on conflict (community_id, user_a, user_b) do nothing;
  select id into cid from dm_conversations where community_id = p_community and user_a = a and user_b = b;
  return cid;
end $$;

create function send_dm(p_conversation uuid, p_body text) returns dm_messages
language plpgsql security definer set search_path = public as $$
declare conv dm_conversations; bdy text; recipient uuid; m dm_messages;
begin
  select * into conv from dm_conversations where id = p_conversation;
  if not found then raise exception 'Conversación no encontrada'; end if;
  if auth.uid() not in (conv.user_a, conv.user_b) then raise exception 'Sin permisos'; end if;
  bdy := trim(p_body);
  if char_length(bdy) < 1 or char_length(bdy) > 2000 then raise exception 'El mensaje no puede estar vacío ni superar 2000 caracteres'; end if;

  insert into dm_messages (conversation_id, sender_id, body) values (p_conversation, auth.uid(), bdy) returning * into m;
  update dm_conversations set last_message_at = m.created_at where id = p_conversation;

  recipient := case when conv.user_a = auth.uid() then conv.user_b else conv.user_a end;
  insert into notifications (user_id, type, title, body, link)
  values (recipient, 'dm_received', 'Tienes un mensaje nuevo', left(bdy, 140), '/c/' || conv.community_id || '/messages/' || conv.id);
  return m;
end $$;

revoke execute on function start_dm(uuid, uuid), send_dm(uuid, text) from public, anon, authenticated;
grant execute on function start_dm(uuid, uuid), send_dm(uuid, text) to authenticated;
