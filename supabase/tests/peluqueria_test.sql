-- Prueba lo de peluquería: barberos, reservar con barbero y comentario, lista de espera online y permisos.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000ba01', 'barber@online.com'), ('00000000-0000-0000-0000-00000000ba02', 'cajero@barber.com'), ('00000000-0000-0000-0000-00000000ba03', 'otro@negocio.com');

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  execute 'set role anon';
end $$;
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create function pg_temp.falla(q text, err text, msg text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlerrm like '%' || err || '%' then raise notice 'ok: %', msg; return; end if;
    raise exception 'FALLÓ: % (otro error: %)', msg, sqlerrm;
  end;
  raise exception 'FALLÓ: % (no dio error)', msg;
end $$;
create function pg_temp.dia() returns date language sql as $$
  select d::date from generate_series(public.reservas_hoy() + 7, public.reservas_hoy() + 14, interval '1 day') d where extract(isodow from d) between 1 and 5 limit 1
$$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
select public.create_business('Barbería Sur', 'Fede', array['Centro'], false, array['Efectivo'], '') as b_id \gset
insert into products (business_id, name, price) values (:'b_id', 'Corte', 8000);
update businesses set turnos = true, reservas = true, reservas_slug = 'barberia-sur',
  reservas_horario = '{"dias": [1, 2, 3, 4, 5], "desde": "09:00", "hasta": "12:00", "minutos": 30, "lugares": 1}' where id = :'b_id';
insert into barberos (business_id, nombre, telefono, position) values (:'b_id', 'Juan', '3329 111111', 1), (:'b_id', 'Pedro', '', 2);
select pg_temp.falla(format($$insert into barberos (business_id, nombre) values (%L, ' juan ')$$, :'b_id'), 'duplicate', 'no se repite un barbero con el mismo nombre');
update businesses set fidelidad = '{"visitas": 10, "premio": "Corte gratis"}' where id = :'b_id';
select pg_temp.check((select fidelidad->>'premio' from businesses where id = :'b_id') = 'Corte gratis', 'el dueño guarda la fidelización');
insert into invites (business_id, code, role) values (:'b_id', 'BARB0001', 'cashier');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba02');
select public.join_business('BARB0001', 'Caje');
select pg_temp.check((select count(*) from barberos) = 2, 'el cajero ve los barberos');
select pg_temp.falla(format($$insert into barberos (business_id, nombre) values (%L, 'Colado')$$, :'b_id'), 'row-level security', 'pero no los agrega');
update barberos set nombre = 'Cambiado';
select pg_temp.check((select count(*) from barberos where nombre = 'Cambiado') = 0, 'ni los cambia');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba03');
select pg_temp.check((select count(*) from barberos) = 0, 'otro negocio no ve los barberos');
reset role;

select pg_temp.as_anon();
select public.reservas_info('barberia-sur') as info \gset
select pg_temp.check((:'info'::jsonb)->'barberos' = '["Juan", "Pedro"]'::jsonb, 'el link muestra los barberos en orden');
select pg_temp.falla('select count(*) from barberos', 'permission denied', 'sin cuenta no se lee la tabla de barberos');
select public.reservar_turno('barberia-sur', pg_temp.dia(), '10:00', 'Corte', 'Ana', '3329000001', 'Pedro', 'Quiero platinado') as t1 \gset
select pg_temp.falla($$select public.reservar_turno('barberia-sur', pg_temp.dia(), '10:00', '', 'Beto', '3329000002', 'Pedro', '')$$, 'reserva_ocupado', 'Pedro ya está ocupado a las 10');
select public.reservar_turno('barberia-sur', pg_temp.dia(), '10:00', '', 'Beto', '3329000002', '', '') as t2 \gset
select pg_temp.falla($$select public.reservar_turno('barberia-sur', pg_temp.dia(), '10:00', '', 'Caro', '3329000003', '', '')$$, 'reserva_ocupado', 'con dos barberos ocupados no entra un tercero, aunque "lugares" diga 1');
select pg_temp.falla($$select public.reservar_turno('barberia-sur', pg_temp.dia(), '10:30', '', 'Caro', '3329000003', 'Inventado', '')$$, 'reserva_barbero', 'solo los barberos del negocio');
select pg_temp.check((select count(*) from public.reservas_ocupado('barberia-sur', pg_temp.dia()) where atiende = 'Juan') = 1, 'los horarios ocupados dicen con quién');
select pg_temp.check(public.reservar_turno('barberia-sur', pg_temp.dia(), '10:30', '', 'Vieja', '3329000009') is not null, 'la página vieja (sin barbero) sigue andando');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
insert into products (business_id, name, price) values (:'b_id', 'Barba', 5000);
reset role;
select pg_temp.as_anon();
select public.reservar_turno('barberia-sur', pg_temp.dia(), '11:00', 'Corte + Barba', 'Varios', '3329000010', '', '') as t3 \gset
select pg_temp.falla($$select public.reservar_turno('barberia-sur', pg_temp.dia(), '11:30', 'Corte + Inventado', 'X', '3329000011', '', '')$$, 'reserva_servicio', 'con varios servicios, todos tienen que existir');
select pg_temp.check((public.reservas_info('barberia-sur')->>'varios')::boolean, 'el link sabe que se pueden elegir varios');
-- Lista de espera
select public.anotar_espera('barberia-sur', pg_temp.dia(), 'Dani', '3329 000004', 'Cualquier hora') as e1 \gset
select pg_temp.falla($$select public.anotar_espera('barberia-sur', pg_temp.dia(), 'Dani', '(3329) 000004', '')$$, 'espera_ya', 'no se anota dos veces el mismo WhatsApp');
select pg_temp.falla($$select public.anotar_espera('barberia-sur', pg_temp.dia(), 'X', '12', '')$$, 'reserva_sin_telefono', 'pide un WhatsApp de verdad');
select pg_temp.falla($$select public.anotar_espera('barberia-sur', public.reservas_hoy() - 1, 'X', '3329000005', '')$$, 'reserva_horario', 'ni un día que pasó');
select pg_temp.falla($$select public.anotar_espera('no-existe', pg_temp.dia(), 'X', '3329000005', '')$$, 'reserva_cerrada', 'ni un link que no existe');
select pg_temp.falla('select count(*) from espera', 'permission denied', 'sin cuenta no se lee la lista de espera');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
select pg_temp.check((select atiende = 'Pedro' and nota = 'Quiero platinado' and origen = 'online' from turnos where id = :'t1'), 'el turno llega con el barbero y el comentario');
select pg_temp.check((select atiende from turnos where id = :'t2') = 'Juan', '"Cualquiera" toma el primer barbero libre');
select pg_temp.check((select servicio = 'Corte + Barba' and precio = 13000 from turnos where id = :'t3'), 'con varios servicios, el precio es la suma');
select pg_temp.check((select origen = 'online' and cliente = 'Dani' and nota = 'Cualquier hora' from espera where id = :'e1'), 'el negocio ve al anotado en la lista de espera');
update espera set avisado = true where id = :'e1';
select pg_temp.falla(format($$update espera set cliente = 'Otro' where id = %L$$, :'e1'), 'permission denied', 'de la lista de espera solo se marca si se avisó');
insert into espera (business_id, day, cliente, telefono) values (:'b_id', pg_temp.dia(), 'Local', '3329000006');
select pg_temp.falla(format($$insert into espera (business_id, day, cliente, origen) values (%L, current_date, 'X', 'online')$$, :'b_id'), 'row-level security', 'el negocio no inventa anotados online');
update turnos set avisado = true, confirmado = true where id = :'t1';
select pg_temp.check((select avisado and confirmado from turnos where id = :'t1'), 'se marca avisado y confirmado');
select gen_random_uuid() as serie \gset
insert into turnos (business_id, day, hora, cliente, serie) values (:'b_id', pg_temp.dia() + 21, '10:00', 'Habitual', :'serie'), (:'b_id', pg_temp.dia() + 42, '10:00', 'Habitual', :'serie');
select pg_temp.check((select count(*) from turnos where serie = :'serie') = 2, 'los turnos que se repiten comparten serie');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba03');
select pg_temp.check((select count(*) from espera) = 0, 'otro negocio no ve la lista de espera');
reset role;

-- Más de un local: el cliente elige el local y cada barbero atiende en el suyo.
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
select id as centro from shops where business_id = :'b_id' and name = 'Centro' \gset
insert into shops (business_id, name, position) values (:'b_id', 'Norte', 5) returning id as norte \gset
update barberos set shop_id = :'centro' where nombre = 'Juan';
update barberos set shop_id = :'norte' where nombre = 'Pedro';
select pg_temp.falla(format($$update barberos set shop_id = %L where nombre = 'Juan'$$, gen_random_uuid()), 'violates', 'un barbero solo puede ser de un local del negocio');
reset role;
select pg_temp.as_anon();
select pg_temp.check(jsonb_array_length(public.reservas_info('barberia-sur')->'locales') = 2 and public.reservas_info('barberia-sur')->'barb_local'->>'Pedro' = :'norte', 'el link muestra los dos locales y de qué local es cada barbero');
select pg_temp.falla($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 7, '09:00', '', 'Loc', '3329000020', '', '', null)$$, 'reserva_local', 'con dos locales hay que elegir uno');
select public.reservar_turno('barberia-sur', pg_temp.dia() + 7, '09:00', '', 'Norte 1', '3329000021', '', '', :'norte') as n1 \gset
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 7, '09:00', '', 'Norte 2', '3329000022', '', '', %L)$$, :'norte'), 'reserva_ocupado', 'en Norte solo atiende Pedro: no entra otro a la misma hora');
select public.reservar_turno('barberia-sur', pg_temp.dia() + 7, '09:00', '', 'Centro 1', '3329000023', '', '', :'centro') as c1 \gset
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 7, '09:30', '', 'X', '3329000024', 'Juan', '', %L)$$, :'norte'), 'reserva_barbero', 'Juan no atiende en Norte');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
select pg_temp.check((select shop_id = :'norte' and atiende = 'Pedro' from turnos where id = :'n1') and (select shop_id = :'centro' and atiende = 'Juan' from turnos where id = :'c1'), 'cada turno queda en su local, con su barbero');
select pg_temp.falla(format($$update turnos set shop_id = %L where id = %L$$, gen_random_uuid(), :'n1'), 'violates', 'un turno no puede ser de un local de otro negocio');
reset role;

-- Agenda por profesional: duración de cada servicio, horarios bloqueados y el horario de cada uno.
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
update products set minutos = 60 where business_id = :'b_id' and name = 'Corte';
insert into bloqueos (business_id, atiende, dias, hora, minutos, motivo) values (:'b_id', '', array[1,2,3,4,5], '11:00', 30, 'Almuerzo');
select pg_temp.falla(format($$insert into bloqueos (business_id, day, dias, hora, minutos) values (%L, current_date, array[1], '10:00', 30)$$, :'b_id'), 'violates', 'un bloqueo es de un día o de todas las semanas, no las dos cosas');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba03');
select pg_temp.falla(format($$insert into bloqueos (business_id, day, hora, minutos) values (%L, current_date, '10:00', 30)$$, :'b_id'), 'row-level security', 'otro negocio no bloquea horarios ajenos');
select pg_temp.check((select count(*) from bloqueos) = 0, 'ni los ve');
reset role;
select pg_temp.as_anon();
select pg_temp.falla('select count(*) from bloqueos', 'permission denied', 'sin cuenta no se leen los bloqueos');
select pg_temp.check((select (s->>'minutos')::int = 60 from jsonb_array_elements(public.reservas_info('barberia-sur')->'servicios') s where s->>'nombre' = 'Corte'), 'el link sabe cuánto dura cada servicio');
select public.reservar_turno('barberia-sur', pg_temp.dia() + 14, '09:00', 'Corte', 'Largo', '3329000030', 'Juan', '', :'centro') as l1 \gset
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 14, '09:30', '', 'X', '3329000031', 'Juan', '', %L)$$, :'centro'), 'reserva_ocupado', 'un corte de una hora ocupa a Juan hasta las 10');
select pg_temp.check(exists (select 1 from public.reservas_ocupado('barberia-sur', pg_temp.dia() + 14) o where o.hora = '11:00' and o.atiende = 'Juan'), 'el almuerzo de todos aparece ocupado para cada barbero');
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 14, '11:00', '', 'X', '3329000032', '', '', %L)$$, :'centro'), 'reserva_ocupado', 'en el horario del almuerzo no se puede reservar');
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 14, '10:30', 'Corte', 'X', '3329000033', 'Juan', '', %L)$$, :'centro'), 'reserva_ocupado', 'un corte de una hora a las 10:30 se pisaría con el almuerzo');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
update barberos set horario = '{"dias": [1, 2, 3, 4, 5], "desde": "10:00", "hasta": "12:00"}' where nombre = 'Juan';
reset role;
select pg_temp.as_anon();
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 21, '09:00', '', 'X', '3329000034', 'Juan', '', %L)$$, :'centro'), 'reserva_ocupado', 'Juan entra a las 10: a las 9 no se le puede reservar');
select pg_temp.check(public.reservar_turno('barberia-sur', pg_temp.dia() + 21, '10:30', '', 'Temprano', '3329000035', 'Juan', '', :'centro') is not null, 'dentro de su horario sí');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
update barberos set horario = '{"dias": [6], "desde": "09:00", "hasta": "12:00"}' where nombre = 'Juan';
reset role;
select pg_temp.as_anon();
select pg_temp.falla(format($$select public.reservar_turno('barberia-sur', pg_temp.dia() + 28, '10:00', '', 'X', '3329000036', 'Juan', '', %L)$$, :'centro'), 'reserva_ocupado', 'el día que Juan no trabaja no se le reserva');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
select pg_temp.check((select minutos = 60 from turnos where id = :'l1'), 'el turno dura lo que dura el servicio');
reset role;

-- La plata del equipo: comisión, propinas y pagos (solo el dueño o el encargado).
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba01');
update barberos set comision = 40 where nombre = 'Juan';
select pg_temp.falla($$update barberos set comision = 140 where nombre = 'Juan'$$, 'violates', 'la comisión va de 0 a 100');
update turnos set propina = 1500 where id = :'l1';
select pg_temp.falla(format($$update turnos set propina = -1 where id = %L$$, :'l1'), 'violates', 'la propina no puede ser negativa');
insert into pagos_equipo (business_id, atiende, monto, nota) values (:'b_id', 'Juan', 20000, 'Adelanto');
select pg_temp.check((select count(*) from pagos_equipo) = 1, 'el dueño anota lo que le pagó a Juan');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000ba02');
select pg_temp.check((select count(*) from pagos_equipo) = 0, 'un cajero no ve lo que se le paga al equipo');
select pg_temp.falla(format($$insert into pagos_equipo (business_id, atiende, monto) values (%L, 'Juan', 100)$$, :'b_id'), 'row-level security', 'ni lo anota');
reset role;
select pg_temp.as_anon();
select pg_temp.falla('select count(*) from pagos_equipo', 'permission denied', 'sin cuenta no se leen los pagos al equipo');
reset role;
