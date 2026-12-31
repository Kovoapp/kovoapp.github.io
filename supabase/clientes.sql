-- Peluquería, segunda parte: suscripciones de clientes, sorteos y tienda online.
-- Necesita turnos.sql, reservas.sql y peluqueria.sql. Se puede correr las veces que quieras.

-- Planes que ofrece el negocio: un precio por tantos días, con cortes ilimitados o una cantidad fija.
create table if not exists public.planes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  precio numeric(14, 2) not null check (precio >= 0),
  dias int not null default 30 check (dias between 1 and 366),
  cortes int check (cortes is null or cortes between 1 and 100), -- vacío = ilimitados
  activo boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.planes enable row level security;
drop policy if exists planes_select on public.planes;
create policy planes_select on public.planes for select using (public.is_member(business_id));
drop policy if exists planes_write on public.planes;
create policy planes_write on public.planes for all using (public.is_manager(business_id)) with check (public.is_manager(business_id));
revoke all on public.planes from anon;
grant select, insert, update, delete on public.planes to authenticated;

-- La suscripción de un cliente: copia el plan (si después cambia el plan, la de cada cliente sigue igual).
create table if not exists public.suscripciones (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  plan_id uuid references public.planes (id) on delete set null,
  plan_nombre text not null check (length(btrim(plan_nombre)) between 1 and 60),
  cliente text not null check (length(btrim(cliente)) between 1 and 80),
  telefono text not null default '' check (length(telefono) <= 30),
  desde date not null,
  hasta date not null,
  cortes int check (cortes is null or cortes between 1 and 100),
  precio numeric(14, 2) not null default 0 check (precio >= 0),
  sale_id uuid references public.sales (id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users (id),
  check (hasta >= desde)
);
create index if not exists suscripciones_business_idx on public.suscripciones (business_id, hasta);
alter table public.suscripciones enable row level security;
-- Todo el equipo vende y usa las suscripciones (como los turnos).
drop policy if exists suscripciones_select on public.suscripciones;
create policy suscripciones_select on public.suscripciones for select using (public.is_member(business_id));
drop policy if exists suscripciones_insert on public.suscripciones;
create policy suscripciones_insert on public.suscripciones for insert with check (
  public.is_member(business_id) and created_by = auth.uid() and public.sale_in_business(sale_id, business_id));
drop policy if exists suscripciones_update on public.suscripciones;
create policy suscripciones_update on public.suscripciones for update using (public.is_member(business_id))
  with check (public.is_member(business_id) and public.sale_in_business(sale_id, business_id));
drop policy if exists suscripciones_delete on public.suscripciones;
create policy suscripciones_delete on public.suscripciones for delete using (public.is_member(business_id));
revoke all on public.suscripciones from anon;
revoke update on public.suscripciones from authenticated;
grant select, insert, delete on public.suscripciones to authenticated;
grant update (cliente, telefono, desde, hasta, sale_id) on public.suscripciones to authenticated;

-- El turno que se pagó con la suscripción (cuenta como un corte usado).
alter table public.turnos add column if not exists suscripcion_id uuid references public.suscripciones (id) on delete set null;
create index if not exists turnos_suscripcion_idx on public.turnos (suscripcion_id) where suscripcion_id is not null;
grant update (suscripcion_id) on public.turnos to authenticated;
-- Tiene que ser una suscripción del mismo negocio.
create or replace function public.susc_in_business(s uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select s is null or exists (select 1 from suscripciones where id = s and business_id = b);
$$;
revoke all on function public.susc_in_business(uuid, uuid) from public, anon;
grant execute on function public.susc_in_business(uuid, uuid) to authenticated;
drop policy if exists turnos_insert on public.turnos;
create policy turnos_insert on public.turnos for insert with check (
  public.is_member(business_id) and created_by = auth.uid() and public.sale_in_business(sale_id, business_id) and public.susc_in_business(suscripcion_id, business_id) and public.shop_in_business(shop_id, business_id));
drop policy if exists turnos_update on public.turnos;
create policy turnos_update on public.turnos for update using (public.is_member(business_id))
  with check (public.is_member(business_id) and public.sale_in_business(sale_id, business_id) and public.susc_in_business(suscripcion_id, business_id) and public.shop_in_business(shop_id, business_id));

-- Sorteos (ropa, perfumes...): se anotan participantes y la app elige un ganador al azar.
create table if not exists public.sorteos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  titulo text not null check (length(btrim(titulo)) between 1 and 80),
  premio text not null default '' check (length(premio) <= 120),
  ganador text not null default '' check (length(ganador) <= 80),
  ganador_tel text not null default '' check (length(ganador_tel) <= 30),
  sorteado_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.sorteo_participantes (
  id uuid primary key default gen_random_uuid(),
  sorteo_id uuid not null references public.sorteos (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  cliente text not null check (length(btrim(cliente)) between 1 and 80),
  telefono text not null default '' check (length(telefono) <= 30),
  created_at timestamptz not null default now()
);
create index if not exists sorteo_part_idx on public.sorteo_participantes (sorteo_id);
alter table public.sorteos enable row level security;
alter table public.sorteo_participantes enable row level security;
drop policy if exists sorteos_all on public.sorteos;
create policy sorteos_all on public.sorteos for all using (public.is_member(business_id)) with check (public.is_member(business_id));
-- El participante tiene que ser de un sorteo del mismo negocio.
drop policy if exists sorteo_part_all on public.sorteo_participantes;
create policy sorteo_part_all on public.sorteo_participantes for all using (public.is_member(business_id))
  with check (public.is_member(business_id) and exists (select 1 from sorteos s where s.id = sorteo_id and s.business_id = sorteo_participantes.business_id));
revoke all on public.sorteos, public.sorteo_participantes from anon;
grant select, insert, update, delete on public.sorteos, public.sorteo_participantes to authenticated;

-- Tienda online: un link (appkovo.com/tienda/?n=...) con los productos que el negocio elige; el pedido llega por WhatsApp.
alter table public.businesses add column if not exists tienda boolean not null default false;
alter table public.businesses add column if not exists tienda_whatsapp text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_tienda_whatsapp_check') then
    alter table public.businesses add constraint businesses_tienda_whatsapp_check check (length(tienda_whatsapp) <= 30);
  end if;
end $$;
grant update (tienda, tienda_whatsapp) on public.businesses to authenticated;
alter table public.products add column if not exists en_tienda boolean not null default false;
grant update (en_tienda) on public.products to authenticated;

-- Lo que muestra la tienda: nombre, WhatsApp y los productos elegidos que tienen stock (o no lo llevan).
create or replace function public.tienda_info(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nombre', b.name, 'pais', b.pais, 'whatsapp', b.tienda_whatsapp,
    'productos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.name, 'precio', p.price, 'unidad', p.unit, 'stock', p.stock) order by p.name)
                           from products p where p.business_id = b.id and p.en_tienda and (p.stock is null or p.stock > 0)), '[]'::jsonb))
  from businesses b where b.tienda and b.reservas_slug = lower(btrim(p_slug))
$$;
revoke all on function public.tienda_info(text) from public;
grant execute on function public.tienda_info(text) to anon, authenticated;
