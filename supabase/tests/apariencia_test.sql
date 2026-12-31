-- Prueba la apariencia: el dueño guarda color, fondo y logo; la página de turnos solo ve color, fondo y logo.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-0000000000fa', 'sol@marca.com');
insert into auth.users values ('00000000-0000-0000-0000-0000000000fb', 'otro@marca.com');
create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fa', false);
set role authenticated;
select public.create_business('Barbería Sol', 'Sol', array['Centro'], false, array['Efectivo'], '') as b \gset
update businesses set color = '#db2777', fondo = 'oscuro', logo = 'data:image/png;base64,iVBORw0KGgo=' where id = :'b';
reset role;
select pg_temp.check((select color = '#db2777' and fondo = 'oscuro' and logo like 'data:image/png%' from businesses where id = :'b'), 'el dueño guarda su color, fondo y logo');

set role authenticated;
do $$ begin
  begin update businesses set color = 'rojo'; raise exception 'FALLÓ: aceptó un color inválido';
  exception when check_violation then raise notice 'ok: no acepta un color que no es #rrggbb'; end;
  begin update businesses set logo = 'javascript:alert(1)'; raise exception 'FALLÓ: aceptó un logo que no es imagen';
  exception when check_violation then raise notice 'ok: el logo tiene que ser una imagen'; end;
  begin update businesses set fondo = 'rosa'; raise exception 'FALLÓ: aceptó un fondo inválido';
  exception when check_violation then raise notice 'ok: el fondo es auto, claro u oscuro'; end;
end $$;
-- Otro usuario no puede tocar la apariencia de un negocio ajeno
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fb', false);
update businesses set color = '#000000' where id = :'b';
reset role;
select pg_temp.check((select color = '#db2777' from businesses where id = :'b'), 'otro usuario no cambia la apariencia de un negocio ajeno');

-- La página pública ve la marca solo con turnos online activados
set role anon;
select pg_temp.check(public.reservas_marca('barberia-sol') is null, 'sin turnos online, la página no muestra nada');
reset role;
update businesses set turnos = true, reservas = true, reservas_slug = 'barberia-sol' where id = :'b';
set role anon;
select pg_temp.check((public.reservas_marca('Barberia-Sol ') ->> 'color') = '#db2777', 'con turnos online, la página ve el color del negocio');
select pg_temp.check(not (public.reservas_marca('barberia-sol') ? 'owner_id'), 'la página no ve otros datos del negocio');
reset role;
