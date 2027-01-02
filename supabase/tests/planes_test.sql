-- Prueba los tres planes de peluquería: precio por plan y país, elegir plan y el límite de profesionales.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-0000000000b7', 'plan@ar.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000b8', 'plan@es.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000b9', 'otro@ar.com');
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create function pg_temp.falla(q text, esperado text) returns boolean language plpgsql as $$
begin
  execute q; return false;
exception when others then return sqlerrm like '%' || esperado || '%';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
select public.create_business('Barbería Plan', 'Ana', array['Centro'], false, array['Efectivo'], '') as ar \gset
update businesses set turnos = true where id = :'ar';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b8', false);
select public.create_business('Barbería Madrid', 'Ana', array['Centro'], false, array['Efectivo'], '') as es \gset
update businesses set turnos = true, pais = 'ES' where id = :'es';
reset role;

select pg_temp.check((select nivel from businesses where id = :'ar') = 'profesional', 'una peluquería nueva arranca en Profesional');
select pg_temp.check(public.subscription_price(:'ar') = 33700 and public.precio_normal(:'ar') = 44900, 'Profesional en Argentina: $33.700 el primer mes y $44.900 después');
select pg_temp.check(public.subscription_price(:'es') = 55 and public.precio_normal(:'es') = 69, 'Profesional en España: 55 € el primer mes y 69 € después');
select pg_temp.check(public.nivel_precio('AR', 'esencial', false) = 24900 and public.nivel_precio('AR', 'premium', false) = 79900, 'Esencial $24.900 y Premium $79.900');

-- El dueño elige Esencial: cambia el precio
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
select public.elegir_nivel(:'ar', 'esencial');
reset role;
select pg_temp.check(public.subscription_price(:'ar') = 18700 and public.precio_normal(:'ar') = 24900, 'en Esencial: $18.700 el primer mes y $24.900 después');

-- Esencial permite 1 profesional
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
insert into barberos (business_id, nombre) values (:'ar', 'Juan');
select pg_temp.check(pg_temp.falla(format('insert into barberos (business_id, nombre) values (%L, %L)', :'ar', 'Pedro'), 'limite_profesionales'), 'Esencial no deja sumar un segundo profesional');
select public.elegir_nivel(:'ar', 'profesional');
insert into barberos (business_id, nombre) values (:'ar', 'Pedro');
select pg_temp.check(pg_temp.falla(format('select public.elegir_nivel(%L, %L)', :'ar', 'esencial'), 'excede_profesionales'), 'con dos profesionales no puede volver a Esencial');
update barberos set activo = false where business_id = :'ar' and nombre = 'Pedro';
select public.elegir_nivel(:'ar', 'esencial');
select pg_temp.check(pg_temp.falla(format('update barberos set activo = true where business_id = %L and nombre = %L', :'ar', 'Pedro'), 'limite_profesionales'), 'tampoco deja reactivar uno si se pasa del plan');
-- Un local más solo en Premium
insert into shops (business_id, name, kind, position) values (:'ar', 'Norte', 'retail', 2);
select pg_temp.check(pg_temp.falla(format('select public.elegir_nivel(%L, %L)', :'ar', 'profesional'), 'excede_locales'), 'con dos locales, Profesional no alcanza');
select public.elegir_nivel(:'ar', 'premium');
-- Otro usuario no puede cambiar el plan
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b9', false);
select pg_temp.check(pg_temp.falla(format('select public.elegir_nivel(%L, %L)', :'ar', 'esencial'), 'no_autorizado'), 'solo el dueño elige el plan');
-- Nadie puede aplicar un precio directo
select pg_temp.check(pg_temp.falla(format('select public.nivel_aplicar(%L, %L, 1, false)', :'ar', 'premium'), 'permission denied'), 'la app no puede ponerse un precio');
reset role;
select pg_temp.check((select nivel from businesses where id = :'ar') = 'premium', 'quedó en Premium');

-- Suscripción activa: el plan se cambia con la función de cobro, no desde la app
select public.mp_attach(:'es', 'sub_es', 55);
update businesses set mp_status = 'authorized' where id = :'es';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b8', false);
select pg_temp.check(pg_temp.falla(format('select public.elegir_nivel(%L, %L)', :'es', 'premium'), 'suscripcion_activa'), 'con la suscripción activa, la app no cambia el plan sola');
reset role;
select public.nivel_aplicar(:'es', 'premium', 100, true);
select pg_temp.check((select nivel = 'premium' and price = 100 and intro_price from businesses where id = :'es'), 'la función de cobro cambia plan y precio');
select public.mp_pay_month(:'es', 'cuota-es-1', 100);
select pg_temp.check((select price = 125 and not intro_price from businesses where id = :'es'), 'pagado el primer mes, pasa al precio normal de Premium: 125 €');
