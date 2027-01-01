-- Prueba el precio de peluquerías: primer mes con descuento por país y después el precio normal; comercios igual que antes.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-0000000000fc', 'pelu@ar.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000fd', 'pelu@uy.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000fe', 'pelu@es.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000ff', 'kiosco@ar.com');
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fc', false);
select public.create_business('Barbería Ar', 'Ana', array['Centro'], false, array['Efectivo'], '') as ar \gset
update businesses set turnos = true where id = :'ar';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fd', false);
select public.create_business('Barbería Uy', 'Ana', array['Centro'], false, array['Efectivo'], '') as uy \gset
update businesses set turnos = true, pais = 'UY' where id = :'uy';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fe', false);
select public.create_business('Barbería Es', 'Ana', array['Centro'], false, array['Efectivo'], '') as es \gset
update businesses set turnos = true, pais = 'ES' where id = :'es';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ff', false);
select public.create_business('Kiosco Ar', 'Ana', array['Centro'], false, array['Efectivo'], '') as k \gset
reset role;

select pg_temp.check(public.subscription_price(:'ar') = 60000 and public.precio_normal(:'ar') = 80000, 'peluquería en Argentina: $60.000 el primer mes y $80.000 después');
select pg_temp.check(public.subscription_price(:'uy') = 3000 and public.precio_normal(:'uy') = 4000, 'peluquería en Uruguay: $U 3.000 el primer mes y $U 4.000 después');
select pg_temp.check(public.subscription_price(:'es') = 100 and public.precio_normal(:'es') = 125, 'peluquería en España: 100 € el primer mes y 125 € después');
select pg_temp.check(public.subscription_price(:'k') in ((select founder_price from platform_settings), (select regular_price from platform_settings)) and public.precio_normal(:'k') = (select regular_price from platform_settings), 'el comercio sigue con su precio');

-- Suscripción en Uruguay: se anota con el descuento y, pagado el primer mes, pasa al normal
select public.mp_attach(:'uy', 'pre-uy', 3000);
select pg_temp.check((select price = 3000 and intro_price from businesses where id = :'uy'), 'se suscribe con el precio del primer mes');
select pg_temp.check(public.subscription_price(:'uy') = 3000, 'mientras no pagó, sigue mostrando el primer mes');
select public.mp_pay_month(:'uy', 'cuota-1', 3000);
select pg_temp.check((select price = 4000 and not intro_price from businesses where id = :'uy'), 'pagado el primer mes, queda en $U 4.000');
select pg_temp.check(public.subscription_price(:'uy') = 4000, 'y ese es el precio desde ahora');

-- Pagar un mes suelto en Argentina: el primero con descuento, el segundo ya normal
select public.mp_pay_month(:'ar', 'mes-1', 60000);
select pg_temp.check(public.subscription_price(:'ar') = 80000, 'después del primer mes pagado, una peluquería argentina paga $80.000');

-- Si cambian los precios, quien ya se suscribió mantiene el suyo
update platform_settings set pelu_uy = 4500;
select pg_temp.check(public.subscription_price(:'uy') = 4000, 'quien ya está suscripto mantiene su precio');
select pg_temp.check(public.precio_normal(:'es') = 125, 'los otros países no cambian');
