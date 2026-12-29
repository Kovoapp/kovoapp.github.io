-- Prueba el precio por país: Uruguay y España pagan su precio fijo, sin el precio de lanzamiento de Argentina.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-0000000000a9', 'flor@uy.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000aa', 'flor@es.com');
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a9', false);
set role authenticated;
select public.create_business('Pelu Uy', 'Flor', array['Centro'], false, array['Efectivo'], '') as uy \gset
update businesses set pais = 'UY' where id = :'uy';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000aa', false);
select public.create_business('Pelu Es', 'Flor', array['Centro'], false, array['Efectivo'], '') as es \gset
update businesses set pais = 'ES' where id = :'es';
reset role;

select pg_temp.check(public.subscription_price(:'uy') = (select price_uy from platform_settings), 'Uruguay paga el precio de Uruguay');
select pg_temp.check(public.subscription_price(:'es') = (select price_es from platform_settings), 'España paga el precio de España');
select public.mp_attach(:'uy', 'pre-uy', public.subscription_price(:'uy'));
select pg_temp.check((select cobro_pais = 'UY' and price = 600 and not intro_price from businesses where id = :'uy'), 'la suscripción queda anotada en la cuenta de Uruguay, sin precio de lanzamiento');
select public.mp_pay_month(:'es', 'paddle-txn_1', 15);
select pg_temp.check((select price = 15 and paid_until > now() + interval '29 days' from businesses where id = :'es'), 'un mes pagado en España guarda 15 € y suma 30 días');
update platform_settings set price_uy = 700;
select pg_temp.check(public.subscription_price(:'uy') = 600, 'quien ya está suscripto en Uruguay mantiene su precio');
-- Si un negocio suscripto en Uruguay pasa a España, para la nueva suscripción paga el precio de España
update businesses set pais = 'ES' where id = :'uy';
select pg_temp.check(public.subscription_price(:'uy') = (select price_es from platform_settings), 'al cambiar de país, el precio nuevo es el del país nuevo');
-- Los dueños no pueden cambiar con qué cuenta se cobra
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a9', false);
set role authenticated;
do $$ begin
  begin
    update businesses set cobro_pais = 'AR';
    raise exception 'FALLÓ: el dueño cambió cobro_pais';
  exception when insufficient_privilege then raise notice 'ok: el dueño no puede cambiar con qué cuenta se cobra';
  end;
end $$;
reset role;
