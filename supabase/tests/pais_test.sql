-- Prueba el país del negocio: se guarda, solo acepta AR, UY o ES, y el link de turnos usa la hora de ese país.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-0000000000a7', 'pelu@uruguay.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000a8', 'otro@uruguay.com');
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

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a7');
select public.create_business('Pelu Montevideo', 'Flor', array['Centro'], false, array['Efectivo'], '') as b_id \gset
select pg_temp.check((select pais from businesses where id = :'b_id') = 'AR', 'un negocio nuevo arranca en Argentina');
update businesses set pais = 'UY', turnos = true, reservas = true, reservas_slug = 'pelu-mvd' where id = :'b_id';
select pg_temp.check((select pais from businesses where id = :'b_id') = 'UY', 'el dueño lo pasa a Uruguay');
do $$ begin
  begin
    update businesses set pais = 'BR';
    raise exception 'FALLÓ: aceptó un país que no está';
  exception when check_violation then raise notice 'ok: solo acepta AR, UY o ES';
  end;
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000a8');
update businesses set pais = 'ES' where id = :'b_id';
reset role;
select pg_temp.check((select pais from businesses where id = :'b_id') = 'UY', 'alguien de afuera no puede cambiarlo');

select pg_temp.as_anon();
select public.reservas_info('pelu-mvd') as info \gset
select pg_temp.check((:'info'::jsonb)->>'pais' = 'UY', 'el link de turnos dice el país');
select pg_temp.check(((:'info'::jsonb)->>'hoy')::date = (now() at time zone 'America/Montevideo')::date, 'y "hoy" es el día de Montevideo');
reset role;
update businesses set pais = 'ES' where id = :'b_id';
select pg_temp.as_anon();
select pg_temp.check((public.reservas_info('pelu-mvd')->>'hoy')::date = (now() at time zone 'Europe/Madrid')::date, 'en España, "hoy" es el día de Madrid');
reset role;
