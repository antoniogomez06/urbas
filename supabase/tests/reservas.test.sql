begin;
\ir comun.psql
select plan(13);

select tests.login('ana');
select lives_ok($$ select create_reservation(tests.id('padel'), tests.at(3, '10:30'), 3) $$, 'Una vecina reserva una franja libre');

select tests.login('luis');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(3, '10:30')) $$, 'Esa franja ya está reservada', 'Dos vecinos no pueden tener la misma franja');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(3, '10:00')) $$, 'Franja horaria no válida', 'Solo se reservan franjas completas');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(3, '21:00')) $$, 'Fuera del horario de la pista', 'No se reserva con la pista cerrada');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(3, '15:00')) $$, 'Esa franja está dentro del horario de descanso de la comunidad', 'Se respetan las horas de descanso');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(-1, '10:30')) $$, 'La hora ya ha pasado', 'No se reserva en el pasado');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(3, '18:00'), 9) $$, 'El número de invitados debe estar entre 0 y 8', 'Hay un máximo de invitados');

select create_reservation(tests.id('padel'), tests.at(4, '09:00'));
select create_reservation(tests.id('padel'), tests.at(4, '10:30'));
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(5, '09:00')) $$, 'Has alcanzado el límite de 2 reservas activas', 'Se respeta el límite por vecino');

select tests.login('ajeno');
select throws_ok($$ select create_reservation(tests.id('padel'), tests.at(6, '09:00')) $$, 'No perteneces a esta comunidad', 'Hay que ser de la comunidad para reservar');

-- Lista de espera: cuando se libera la franja, avisa a quien la esperaba.
select tests.login('luis');
select join_waitlist(tests.id('padel'), tests.at(3, '10:30'));
select tests.login('ana');
select cancel_reservation(id) from reservations where user_id = tests.id('ana');
select tests.login('luis');
select is((select count(*)::int from notifications where type = 'slot_freed'), 1, 'Al cancelar se avisa a la lista de espera');

-- Una reserva de dentro de una hora ya no la puede cancelar el vecino, pero sí el presidente.
select tests.logout();
insert into reservations (id, court_id, community_id, user_id, starts_at, ends_at)
values (tests.id('inminente'), tests.id('padel'), tests.id('comunidad'), tests.id('ana'), now() + interval '1 hour', now() + interval '2 hours');
select tests.login('ana');
select throws_ok($$ select cancel_reservation(tests.id('inminente')) $$, 'Solo se puede cancelar con 4 horas de antelación', 'Se respeta la antelación mínima');
select tests.login('presi');
select lives_ok($$ select cancel_reservation(tests.id('inminente')) $$, 'Quien gestiona puede cancelar siempre');

-- Bloquear la pista cancela lo que caiga dentro.
insert into court_blocks (court_id, starts_at, ends_at, created_by) values (tests.id('padel'), tests.at(4, '09:00'), tests.at(4, '10:30'), tests.id('presi'));
select is((select count(*)::int from reservations where user_id = tests.id('luis') and status = 'active'), 1, 'Un bloqueo solo cancela las reservas que pisa');

select * from finish();
rollback;
