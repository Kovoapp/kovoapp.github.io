-- Prueba suscripciones de clientes, sorteos y tienda online.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000c101', 'dueno@club.com'), ('00000000-0000-0000-0000-00000000c102', 'caja@club.com'), ('00000000-0000-0000-0000-00000000c103', 'otro@club.com');
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); execute 'set role authenticated'; end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); execute 'set role anon'; end $$;
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FALLÓ: %', msg; end if; raise notice 'ok: %', msg; end $$;
create function pg_temp.falla(q text, err text, msg text) returns void language plpgsql as $$
begin
  begin execute q;
  exception when others then
    if sqlerrm like '%' || err || '%' then raise notice 'ok: %', msg; return; end if;
    raise exception 'FALLÓ: % (otro error: %)', msg, sqlerrm;
  end;
  raise exception 'FALLÓ: % (no dio error)', msg;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000c101');
select public.create_business('Club Barber', 'Fede', array['Centro'], false, array['Efectivo'], '') as b_id \gset
update businesses set turnos = true, reservas_slug = 'club-barber' where id = :'b_id';
insert into planes (business_id, nombre, precio, dias, cortes) values (:'b_id', 'Mensual 4 cortes', 30000, 30, 4) returning id as plan \gset
insert into invites (business_id, code, role) values (:'b_id', 'CLUB0001', 'cashier');
insert into products (business_id, name, price, stock, en_tienda) values (:'b_id', 'Remera negra', 15000, 3, true), (:'b_id', 'Perfume', 40000, 0, true), (:'b_id', 'Gorra', 9000, null, false);
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000c102');
select public.join_business('CLUB0001', 'Caje');
select pg_temp.check((select count(*) from planes) = 1, 'el cajero ve los planes');
select pg_temp.falla(format($$insert into planes (business_id, nombre, precio) values (%L, 'Trucho', 1)$$, :'b_id'), 'row-level security', 'pero no crea planes');
insert into suscripciones (business_id, plan_id, plan_nombre, cliente, telefono, desde, hasta, cortes, precio)
  values (:'b_id', :'plan', 'Mensual 4 cortes', 'Ana', '3329000001', current_date, current_date + 29, 4, 30000) returning id as s1 \gset
select pg_temp.check((select count(*) from suscripciones) = 1, 'el cajero vende una suscripción');
insert into turnos (business_id, day, hora, cliente) values (:'b_id', current_date, '10:00', 'Ana') returning id as t1 \gset
update turnos set estado = 'atendido', suscripcion_id = :'s1' where id = :'t1';
select pg_temp.check((select count(*) from turnos where suscripcion_id = :'s1') = 1, 'un turno se paga con la suscripción');
select pg_temp.falla(format($$update suscripciones set precio = 0 where id = %L$$, :'s1'), 'permission denied', 'el precio de la suscripción no se cambia después');
select pg_temp.falla(format($$insert into suscripciones (business_id, plan_nombre, cliente, desde, hasta) values (%L, 'X', 'Y', current_date, current_date - 1)$$, :'b_id'), 'check', 'no termina antes de empezar');
insert into sorteos (business_id, titulo, premio) values (:'b_id', 'Sorteo de fin de año', 'Perfume') returning id as so \gset
insert into sorteo_participantes (sorteo_id, business_id, cliente) values (:'so', :'b_id', 'Ana');
update sorteos set ganador = 'Ana', sorteado_at = now() where id = :'so';
select pg_temp.check((select ganador from sorteos) = 'Ana', 'el equipo hace sorteos');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000c103');
select public.create_business('Otro', 'Otro', array['X'], false, array['Efectivo'], '') as o_id \gset
select pg_temp.check((select count(*) from suscripciones) = 0 and (select count(*) from planes) = 0 and (select count(*) from sorteos) = 0 and (select count(*) from sorteo_participantes) = 0, 'otro negocio no ve suscripciones, planes ni sorteos');
select pg_temp.falla(format($$insert into sorteo_participantes (sorteo_id, business_id, cliente) values (%L, %L, 'Colado')$$, :'so', :'o_id'), 'row-level security', 'ni se anota en un sorteo ajeno');
insert into turnos (business_id, day, hora, cliente) values (:'o_id', current_date, '10:00', 'X') returning id as t2 \gset
select pg_temp.falla(format($$update turnos set suscripcion_id = %L where id = %L$$, :'s1', :'t2'), 'row-level security', 'ni usa una suscripción de otro negocio');
reset role;

select pg_temp.as_anon();
select pg_temp.check(public.tienda_info('club-barber') is null, 'con la tienda apagada el link no muestra nada');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000c101');
update businesses set tienda = true, tienda_whatsapp = '3329 999999' where id = :'b_id';
reset role;
select pg_temp.as_anon();
select public.tienda_info('club-barber') as ti \gset
select pg_temp.check((:'ti'::jsonb)->>'whatsapp' = '3329 999999' and jsonb_array_length((:'ti'::jsonb)->'productos') = 1 and (:'ti'::jsonb)->'productos'->0->>'nombre' = 'Remera negra', 'la tienda muestra solo lo elegido y con stock');
select pg_temp.falla('select count(*) from suscripciones', 'permission denied', 'sin cuenta no se leen las suscripciones');
reset role;
