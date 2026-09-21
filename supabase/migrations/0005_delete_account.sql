-- Eliminar la propia cuenta (derecho de supresión).
-- Borrar de auth.users arrastra en cascada el perfil, membresías, reservas, listas de espera,
-- notificaciones, etc. Se bloquea cuando borrar dejaría datos importantes huérfanos.

create function delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'No autenticado'; end if;
  if is_super_admin() then
    raise exception 'La cuenta de superAdmin no se puede eliminar desde la aplicación';
  end if;
  if exists (select 1 from communities where manager_id = uid) then
    raise exception 'Tienes comunidades a tu cargo: pide que las reasignen antes de eliminar tu cuenta';
  end if;
  if exists (select 1 from payments where manager_id = uid) then
    raise exception 'Tu cuenta tiene pagos registrados y no se puede eliminar desde la aplicación';
  end if;
  delete from auth.users where id = uid;
end $$;

revoke execute on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;
