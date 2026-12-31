-- Precio aparte para peluquerías (negocios con turnos), por país, con un primer mes más barato:
--   Argentina: $80.000 por mes, el primer mes $60.000 (25% menos).
--   Uruguay:   $U 4.000 por mes, el primer mes $U 3.000.
--   España:    125 € por mes, el primer mes 100 €.
-- Los comercios siguen con su precio. Los precios se cambian en el panel de administración.
-- Necesita pagos.sql, pago-mes.sql y cobro-pais.sql. Se puede correr las veces que quieras.

alter table public.platform_settings add column if not exists pelu_ar numeric(12, 2) not null default 80000;
alter table public.platform_settings add column if not exists pelu_ar_1 numeric(12, 2) not null default 60000;
alter table public.platform_settings add column if not exists pelu_uy numeric(12, 2) not null default 4000;
alter table public.platform_settings add column if not exists pelu_uy_1 numeric(12, 2) not null default 3000;
alter table public.platform_settings add column if not exists pelu_es numeric(12, 2) not null default 125;
alter table public.platform_settings add column if not exists pelu_es_1 numeric(12, 2) not null default 100;

-- El precio de todos los meses (sin el descuento del primero), según rubro y país.
create or replace function public.precio_normal(b uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when z.turnos then case z.pais when 'UY' then s.pelu_uy when 'ES' then s.pelu_es else s.pelu_ar end
    else case z.pais when 'UY' then s.price_uy when 'ES' then s.price_es else s.regular_price end
  end
  from businesses z, platform_settings s where z.id = b and s.id = 1
$$;

-- Precio que paga (o pagaría) un negocio, en la moneda de su país. Quien ya está suscripto en ese país mantiene su precio.
-- Peluquería: el primer mes pagado va con descuento; después, el precio normal.
create or replace function public.subscription_price(b uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when z.turnos then coalesce(
      case when z.cobro_pais = z.pais then z.price end,
      case when exists (select 1 from month_payments m where m.business_id = z.id) then public.precio_normal(z.id)
           else case z.pais when 'UY' then s.pelu_uy_1 when 'ES' then s.pelu_es_1 else s.pelu_ar_1 end end)
    when z.pais = 'UY' then coalesce(case when z.cobro_pais = 'UY' then z.price end, s.price_uy)
    when z.pais = 'ES' then coalesce(case when z.cobro_pais = 'ES' then z.price end, s.price_es)
    else coalesce(case when coalesce(z.cobro_pais, 'AR') = 'AR' then z.price end,
                  case when (select count(*) from businesses where price is not null and coalesce(cobro_pais, 'AR') = 'AR' and not turnos) < s.founder_slots
                       then s.founder_price else s.regular_price end)
  end
  from businesses z, platform_settings s where z.id = b and s.id = 1
$$;

-- Lo llaman las funciones de cobro (con la clave de servicio), nunca la app.
-- intro_price queda en true si se suscribió con el descuento del primer mes: después de la primera cuota pasa al precio normal.
create or replace function public.mp_attach(p_business uuid, p_preapproval text, p_price numeric)
returns void language sql security definer set search_path = public as $$
  update businesses set mp_preapproval_id = p_preapproval, mp_status = 'pending', cobro_pais = pais,
         price = case when pais = 'AR' and not turnos and coalesce(cobro_pais, 'AR') = 'AR' then coalesce(price, p_price) else p_price end,
         intro_price = case when turnos or pais = 'AR'
                            then coalesce(case when pais = 'AR' and not turnos and coalesce(cobro_pais, 'AR') = 'AR' then price end, p_price) < public.precio_normal(id)
                            else false end
   where id = p_business
$$;

-- Un mes pagado. Si era el mes con descuento, desde ahora vale el precio normal.
create or replace function public.add_paid_month(p_business uuid, p_payment text, p_amount numeric, p_manual boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into month_payments (payment_id, business_id, amount, manual)
  values (p_payment, p_business, p_amount, p_manual)
  on conflict (payment_id) do nothing;
  if not found then return false; end if;
  update businesses set
    paid_until = greatest(now(), coalesce(trial_ends_at, now()), coalesce(paid_until, now())) + interval '30 days',
    plan = case when plan = 'free' then plan else 'active' end,
    price = case when p_manual then price
                 when intro_price then public.precio_normal(id)
                 when turnos then coalesce(price, public.precio_normal(id))
                 when pais <> 'AR' then p_amount
                 when price is null then (select regular_price from platform_settings where id = 1)
                 else price end,
    intro_price = case when p_manual then intro_price else false end
   where id = p_business;
  return found;
end $$;

revoke all on function public.precio_normal(uuid) from public, anon;
grant execute on function public.precio_normal(uuid) to authenticated, service_role;
revoke all on function public.add_paid_month(uuid, text, numeric, boolean) from public, anon, authenticated;
revoke all on function public.mp_attach(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.mp_attach(uuid, text, numeric) to service_role;
