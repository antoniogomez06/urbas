begin;
\ir comun.psql
select plan(16);

insert into community_fees (community_id, annual_fee) values (tests.id('comunidad'), 500);
select tests.login('ana');
select start_dm(tests.id('comunidad'), tests.id('luis'));
select send_dm((select id from dm_conversations), '¿Jugamos mañana?');

select results_eq('select full_name from profiles', array['Ana'], 'Una vecina solo ve su propio perfil');
select results_eq('select name from communities', array['Prueba'], 'Y solo sus comunidades');
select is((select count(*)::int from community_fees), 0, 'No ve lo que paga la comunidad');
select throws_ok('select join_code from communities', '42501', null, 'Ni puede leer el código de acceso');
select throws_ok($$ select get_join_code(tests.id('comunidad')) $$, 'Sin permisos', 'Tampoco con la función');
select throws_ok($$ update profiles set global_role = 'super_admin' where id = tests.id('ana') $$, '42501', null, 'No puede darse permisos');
select throws_ok($$ insert into reservations (court_id, community_id, user_id, starts_at, ends_at) values (tests.id('padel'), tests.id('comunidad'), tests.id('ana'), now(), now() + interval '1 hour') $$, '42501', null, 'No puede saltarse la función de reservar');
select results_eq($$ select nickname from dm_partners(tests.id('comunidad')) $$, array['luis'], 'Ve el apodo de la persona con la que habla');

-- Luis reserva. Ana ve que la franja está cogida, pero no por quién.
select tests.login('luis');
select create_reservation(tests.id('padel'), tests.at(3, '10:30'));
select tests.login('ana');
select is((select count(*)::int from reservations), 0, 'No ve las reservas de los demás');
select results_eq($$ select starts_at from busy_slots(tests.id('padel'), tests.at(3, '00:00'), tests.at(4, '00:00')) $$,
  $$ select tests.at(3, '10:30') $$, 'Solo que la franja está ocupada');
select tests.login('ajeno');
select is((select count(*)::int from busy_slots(tests.id('padel'), tests.at(3, '00:00'), tests.at(4, '00:00'))), 0, 'Y quien no es de la comunidad, ni eso');

select tests.login('presi');
select is((select count(*)::int from profiles), 3, 'El presidente ve a los vecinos de su comunidad');
select is((select count(*)::int from community_fees), 0, 'Pero no lo que cobra el administrador');
select is((select count(*)::int from dm_messages), 0, 'Los mensajes privados no los lee ni el presidente');

select tests.login('fincas');
select is((select annual_fee::int from community_fees), 500, 'El administrador sí ve su precio');

select tests.logout();
set local role anon;
select throws_ok('select id from communities', '42501', null, 'Sin iniciar sesión no se ve nada');

reset role;
select * from finish();
rollback;
