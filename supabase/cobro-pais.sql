-- Cobro de la suscripción según el país del negocio:
--   Argentina: Mercado Pago de Argentina, en pesos argentinos (como siempre).
--   Uruguay:   Mercado Pago de Uruguay, en pesos uruguayos.
--   España:    Paddle, en euros (Paddle cobra en nombre de Kovo y se encarga del IVA).
-- Cada país tiene su precio fijo (platform_settings.price_uy y price_es). El precio de lanzamiento
-- (founder_price) es solo para Argentina. Necesita pagos.sql y pago-mes.sql. Se puede correr las veces que quieras.

-- El país del negocio (también lo agrega reservas.sql).
alter table public.businesses add column if not exists pais text not null default 'AR';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_pais_check') then
    alter table public.businesses add constraint businesses_pais_check check (pais in ('AR', 'UY', 'ES'));
  end if;
end $$;
grant update (pais) on public.businesses to authenticated;

-- Con qué cuenta se hizo la suscripción (AR, UY o ES), para cancelarla o revisarla en la misma
-- cuenta aunque después cambien el país del negocio.
alter table public.businesses add column if not exists cobro_pais text;

alter table public.platform_settings add column if not exists price_uy numeric(12, 2) not null default 600;
alter table public.platform_settings add column if not exists price_es numeric(12, 2) not null default 15;

-- Precio que paga (o pagaría) un negocio, en la moneda de su país.
create or replace function public.subscription_price(b uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case
    when z.pais = 'UY' then coalesce(case when z.cobro_pais = 'UY' then z.price end, s.price_uy)
    when z.pais = 'ES' then coalesce(case when z.cobro_pais = 'ES' then z.price end, s.price_es)
    else coalesce(case when coalesce(z.cobro_pais, 'AR') = 'AR' then z.price end,
                  case when (select count(*) from businesses where price is not null and coalesce(cobro_pais, 'AR') = 'AR') < s.founder_slots
                       then s.founder_price else s.regular_price end)
  end
  from businesses z, platform_settings s where z.id = b and s.id = 1
$$;

-- Lo llaman las funciones de cobro (con la clave de servicio), nunca la app.
create or replace function public.mp_attach(p_business uuid, p_preapproval text, p_price numeric)
returns void language sql security definer set search_path = public as $$
  update businesses set mp_preapproval_id = p_preapproval, mp_status = 'pending', cobro_pais = pais,
         price = case when pais = 'AR' and coalesce(cobro_pais, 'AR') = 'AR' then coalesce(price, p_price) else p_price end,
         intro_price = pais = 'AR' and coalesce(case when coalesce(cobro_pais, 'AR') = 'AR' then price end, p_price)
                       < (select regular_price from platform_settings where id = 1)
   where id = p_business
$$;

-- Un mes pagado. El precio de lanzamiento solo existe en Argentina.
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
                 when pais <> 'AR' then p_amount
                 when price is null or intro_price then (select regular_price from platform_settings where id = 1)
                 else price end,
    intro_price = case when p_manual then intro_price else false end
   where id = p_business;
  return found;
end $$;
revoke all on function public.add_paid_month(uuid, text, numeric, boolean) from public, anon, authenticated;
revoke all on function public.mp_attach(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.mp_attach(uuid, text, numeric) to service_role;
