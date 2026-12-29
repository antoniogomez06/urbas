begin;
\ir comun.psql
select plan(11);

-- Ana tiene de todo: reserva, mensaje, tema en el foro con respuesta de otro.
select tests.login('ana');
select create_reservation(tests.id('padel'), tests.at(3, '10:30'));
select create_forum_thread(tests.id('comunidad'), 'Hola', 'Primer tema');
select tests.login('luis');
select create_forum_reply((select id from forum_threads), 'Bienvenida');

select tests.login('ana');
select lives_ok('select delete_my_account()', 'Una vecina con actividad puede eliminar su cuenta');
select tests.logout();
select is((select count(*)::int from profiles where id = tests.id('ana')), 0, 'Desaparece su perfil');
select is((select count(*)::int from reservations where user_id = tests.id('ana')), 0, 'Y sus reservas');
select is((select count(*)::int from audit_log where action = 'member_left' and target_user_id is null), 1, 'Queda anotado que salió alguien, sin decir quién');

select tests.login('fincas');
select throws_ok('select delete_my_account()', 'Tienes comunidades a tu cargo: pide que las reasignen antes de eliminar tu cuenta', 'Quien administra comunidades no puede dejarlas huérfanas');
select lives_ok($$ delete from communities where id = tests.id('comunidad') $$, 'El administrador puede borrar una comunidad con vecinos');

-- Demo
select tests.logout();
select throws_ok($$ update auth.users set encrypted_password = 'x' where email = 'vecina@urbas.example' $$, 'La cuenta de demo no se puede modificar', 'Nadie cambia la contraseña de la demo');
select set_config('request.jwt.claims', '{"sub":"de300000-0000-4000-8000-000000000003","role":"authenticated","app_metadata":{"demo":true}}', true);
set local role authenticated;
select is((select count(*)::int from communities where id::text not like 'de300000%'), 0, 'La demo no ve comunidades de verdad');
delete from communities;
reset role;
select demo.restore();
select is((select count(*)::int from communities where id::text like 'de300000%'), 3, 'Se borre lo que se borre, la demo se restaura');
select is((select count(*)::int from (
    select 1 from reservations r join communities c on c.id = r.community_id
     where c.id::text like 'de300000%' and r.status = 'active' and r.ends_at > now()
     group by r.user_id, c.id having count(*) > c.max_active_reservations) x), 0, 'Nadie en la demo pasa del límite de reservas activas');
select set_config('request.jwt.claims', '{"sub":"de300000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"demo":true}}', true);
set local role authenticated;
select lives_ok($$ select create_reservation('de300000-0000-4000-8000-0000000000b3', tests.at(12, '10:00')) $$, 'El presidente de la demo puede reservar');
reset role;

select * from finish();
rollback;
