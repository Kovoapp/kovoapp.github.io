-- Tres planes para peluquerías: Esencial, Profesional y Premium.
--   Esencial:    1 profesional y 1 local.
--   Profesional: hasta 5 profesionales y 1 local.
--   Premium:     profesionales y locales sin límite.
-- Cada plan tiene su precio por mes en cada país, y el primer mes pagado va con descuento (un porcentaje por país).
-- Quien ya está suscripto mantiene su precio hasta que cambie de plan.
-- Los comercios siguen con su precio. Los precios se cambian en el panel de administración.
-- Necesita precio-peluqueria.sql y peluqueria.sql. Se puede correr las veces que quieras.

alter table public.platform_settings add column if not exists niveles jsonb not null default
  '{"AR": {"esencial": 24900, "profesional": 44900, "premium": 79900},
    "UY": {"esencial": 1290, "profesional": 2290, "premium": 3990},
    "ES": {"esencial": 39, "profesional": 69, "premium": 125}}'::jsonb;
alter table public.platform_settings add column if not exists niveles_desc jsonb not null default
  '{"AR": 25, "UY": 25, "ES": 20}'::jsonb;

alter table public.businesses add column if not exists nivel text not null default 'profesional';
alter table public.businesses drop constraint if exists businesses_nivel_check;
alter table public.businesses add constraint businesses_nivel_check check (nivel in ('esencial', 'profesional', 'premium'));

-- Las peluquerías que ya usan más de lo que permite Profesional quedan en Premium, para no quitarles nada.
update public.businesses b set nivel = 'premium'
 where b.turnos and b.nivel = 'profesional'
   and ((select count(*) from barberos x where x.business_id = b.id and x.activo) > 5
        or (select count(*) from shops s where s.business_id = b.id and s.kind = 'retail') > 1);

-- Cuántos profesionales o locales permite cada plan (null: sin límite).
create or replace function public.nivel_limite(p_nivel text, p_que text)
returns int language sql immutable as $$
  select case p_que
    when 'profesionales' then case p_nivel when 'esencial' then 1 when 'profesional' then 5 end
    when 'locales' then case p_nivel when 'esencial' then 1 when 'profesional' then 1 end
  end
$$;

-- Si el negocio entra en ese plan, null; si no, qué se pasa ('profesionales' o 'locales').
create or replace function public.nivel_excede(b uuid, p_nivel text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when (select count(*) from barberos where business_id = b and activo) > coalesce(public.nivel_limite(p_nivel, 'profesionales'), 2147483647) then 'profesionales'
    when (select count(*) from shops where business_id = b and kind = 'retail') > coalesce(public.nivel_limite(p_nivel, 'locales'), 2147483647) then 'locales'
  end
$$;

-- Precio de un plan en un país, y el del primer mes (redondeado: $100 en Argentina, $U 10 en Uruguay, 1 € en España).
create or replace function public.nivel_precio(p_pais text, p_nivel text, p_primero boolean)
returns numeric language sql stable security definer set search_path = public as $$
  select case when p_primero
    then round(n * (100 - coalesce((s.niveles_desc ->> p)::numeric, 0)) / 100 / paso) * paso
    else n end
  from platform_settings s,
       lateral (select coalesce(p_pais, 'AR') as p) q,
       lateral (select (s.niveles -> q.p ->> coalesce(p_nivel, 'profesional'))::numeric as n,
                       case q.p when 'UY' then 10 when 'ES' then 1 else 100 end as paso) v
  where s.id = 1
$$;

-- El precio de todos los meses (sin el descuento del primero), según rubro, plan y país.
create or replace function public.precio_normal(b uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when z.turnos then public.nivel_precio(z.pais, z.nivel, false)
    else case z.pais when 'UY' then s.price_uy when 'ES' then s.price_es else s.regular_price end
  end
  from businesses z, platform_settings s where z.id = b and s.id = 1
$$;

-- Precio que paga (o pagaría) un negocio, en la moneda de su país. Quien ya está suscripto en ese país mantiene su precio.
-- Peluquería: el primer mes pagado va con descuento; después, el precio normal de su plan.
create or replace function public.subscription_price(b uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when z.turnos then coalesce(
      case when z.cobro_pais = z.pais then z.price end,
      public.nivel_precio(z.pais, z.nivel, not exists (select 1 from month_payments m where m.business_id = z.id)))
    when z.pais = 'UY' then coalesce(case when z.cobro_pais = 'UY' then z.price end, s.price_uy)
    when z.pais = 'ES' then coalesce(case when z.cobro_pais = 'ES' then z.price end, s.price_es)
    else coalesce(case when coalesce(z.cobro_pais, 'AR') = 'AR' then z.price end,
                  case when (select count(*) from businesses where price is not null and coalesce(cobro_pais, 'AR') = 'AR' and not turnos) < s.founder_slots
                       then s.founder_price else s.regular_price end)
  end
  from businesses z, platform_settings s where z.id = b and s.id = 1
$$;

-- El dueño elige el plan, si no tiene una suscripción activa (esa se cambia por las funciones de cobro).
-- Errores: 'no_autorizado', 'suscripcion_activa', 'excede_profesionales', 'excede_locales'.
create or replace function public.elegir_nivel(p_business uuid, p_nivel text)
returns void language plpgsql security definer set search_path = public as $$
declare z businesses; x text;
begin
  if p_nivel not in ('esencial', 'profesional', 'premium') then raise exception 'nivel_invalido'; end if;
  if not exists (select 1 from members where business_id = p_business and user_id = auth.uid() and role = 'owner') then
    raise exception 'no_autorizado';
  end if;
  select * into z from businesses where id = p_business;
  if z.nivel = p_nivel then return; end if;
  if z.mp_status = 'authorized' then raise exception 'suscripcion_activa'; end if;
  x := public.nivel_excede(p_business, p_nivel);
  if x is not null then raise exception 'excede_%', x; end if;
  -- Sin suscripción, el próximo pago va con el precio del plan nuevo.
  update businesses set nivel = p_nivel,
         price = case when turnos then null else price end,
         intro_price = case when turnos then false else intro_price end
   where id = p_business;
end $$;

-- Lo llaman las funciones de cobro (con la clave de servicio) después de cambiar el monto de la suscripción.
-- p_intro: si todavía no pagó el primer mes, sigue con el descuento (y después pasa al precio normal del plan nuevo).
create or replace function public.nivel_aplicar(p_business uuid, p_nivel text, p_price numeric, p_intro boolean)
returns void language sql security definer set search_path = public as $$
  update businesses set nivel = p_nivel, price = p_price, intro_price = p_intro where id = p_business
$$;

-- No se pueden sumar más profesionales de los que permite el plan.
create or replace function public.barberos_limite()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int;
begin
  if not new.activo or (tg_op = 'UPDATE' and old.activo) then return new; end if;
  select public.nivel_limite(nivel, 'profesionales') into lim from businesses where id = new.business_id and turnos;
  if lim is null then return new; end if;
  select count(*) into n from barberos where business_id = new.business_id and activo and id <> new.id;
  if n >= lim then raise exception 'limite_profesionales'; end if;
  return new;
end $$;
drop trigger if exists barberos_limite on public.barberos;
create trigger barberos_limite before insert or update of activo on public.barberos
  for each row execute function public.barberos_limite();

revoke all on function public.nivel_excede(uuid, text) from public, anon;
grant execute on function public.nivel_excede(uuid, text) to authenticated, service_role;
revoke all on function public.nivel_precio(text, text, boolean) from public;
grant execute on function public.nivel_precio(text, text, boolean) to anon, authenticated, service_role;
revoke all on function public.elegir_nivel(uuid, text) from public, anon;
grant execute on function public.elegir_nivel(uuid, text) to authenticated;
revoke all on function public.nivel_aplicar(uuid, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.nivel_aplicar(uuid, text, numeric, boolean) to service_role;
revoke all on function public.barberos_limite() from public, anon, authenticated;
