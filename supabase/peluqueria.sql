-- Peluquería: barberos (con su horario), duración de cada servicio, horarios bloqueados, comentario al reservar (con uno o varios
-- servicios), fidelización, turnos que se repiten y lista de espera.
-- Necesita turnos.sql y reservas.sql. Se puede correr las veces que quieras.

-- Barberos (o peluqueros, manicuras...): los carga el dueño en Ajustes → Turnos. No necesitan cuenta.
-- Cada uno tiene su agenda: en "atiende" del turno va su nombre. El teléfono es para avisarle por WhatsApp.
create table if not exists public.barberos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  telefono text not null default '' check (length(telefono) <= 30),
  activo boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists barberos_nombre_uq on public.barberos (business_id, lower(btrim(nombre)));
alter table public.barberos enable row level security;
drop policy if exists barberos_select on public.barberos;
create policy barberos_select on public.barberos for select using (public.is_member(business_id));
drop policy if exists barberos_delete on public.barberos;
create policy barberos_delete on public.barberos for delete using (public.is_manager(business_id));
revoke all on public.barberos from anon;
grant select, insert, update, delete on public.barberos to authenticated;

-- Fidelización: {"visitas": 10, "premio": "Un corte gratis"}. Vacío = apagada.
alter table public.businesses add column if not exists fidelidad jsonb;
grant update (fidelidad) on public.businesses to authenticated;

-- Turnos que se repiten (por ejemplo cada 3 semanas): todos los de la misma serie comparten "serie".
-- "avisado": ya se le mandó el recordatorio. "confirmado": el cliente respondió que viene.
alter table public.turnos add column if not exists serie uuid;
alter table public.turnos add column if not exists avisado boolean not null default false;
alter table public.turnos add column if not exists confirmado boolean not null default false;
create index if not exists turnos_serie_idx on public.turnos (serie) where serie is not null;
grant update (avisado, confirmado) on public.turnos to authenticated;

-- Negocios con más de un local: cada turno y cada barbero puede ser de un local (vacío = de todos).
alter table public.turnos add column if not exists shop_id uuid references public.shops (id) on delete set null;
alter table public.barberos add column if not exists shop_id uuid references public.shops (id) on delete set null;
grant update (shop_id) on public.turnos to authenticated;
-- Turnos que se dieron a alguien de la lista de espera: los "rescatados".
alter table public.turnos add column if not exists de_espera boolean not null default false;
create or replace function public.shop_in_business(s uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select s is null or exists (select 1 from shops where id = s and business_id = b);
$$;
revoke all on function public.shop_in_business(uuid, uuid) from public, anon;
grant execute on function public.shop_in_business(uuid, uuid) to authenticated;
drop policy if exists barberos_insert on public.barberos;
create policy barberos_insert on public.barberos for insert with check (public.is_manager(business_id) and public.shop_in_business(shop_id, business_id));
drop policy if exists barberos_update on public.barberos;
create policy barberos_update on public.barberos for update using (public.is_manager(business_id)) with check (public.is_manager(business_id) and public.shop_in_business(shop_id, business_id));

-- Lista de espera de un día: si alguien cancela, el negocio les avisa por WhatsApp.
create table if not exists public.espera (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null,
  cliente text not null check (length(btrim(cliente)) between 1 and 80),
  telefono text not null default '' check (length(telefono) <= 30),
  nota text not null default '' check (length(nota) <= 300),
  origen text not null default 'local' check (origen in ('local', 'online')),
  avisado boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id)
);
create index if not exists espera_business_day_idx on public.espera (business_id, day);
alter table public.espera enable row level security;
drop policy if exists espera_select on public.espera;
create policy espera_select on public.espera for select using (public.is_member(business_id));
drop policy if exists espera_insert on public.espera;
create policy espera_insert on public.espera for insert with check (public.is_member(business_id) and created_by = auth.uid() and origen = 'local');
drop policy if exists espera_update on public.espera;
create policy espera_update on public.espera for update using (public.is_member(business_id)) with check (public.is_member(business_id));
drop policy if exists espera_delete on public.espera;
create policy espera_delete on public.espera for delete using (public.is_member(business_id));
revoke all on public.espera from anon;
revoke update on public.espera from authenticated;
grant select, insert, delete on public.espera to authenticated;
grant update (avisado) on public.espera to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'espera') then
      alter publication supabase_realtime add table public.espera;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------
-- Agenda por profesional: duración de cada servicio, horario de cada uno y horarios bloqueados
-- ---------------------------------------------------------------
-- Cuánto dura cada servicio, en minutos (vacío = lo que dura un turno en el horario).
alter table public.products add column if not exists minutos int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_minutos_check') then
    alter table public.products add constraint products_minutos_check check (minutos is null or minutos between 5 and 600);
  end if;
end $$;
-- El horario de cada profesional: {"dias": [2,3,4,5,6], "desde": "10:00", "hasta": "18:00"} (vacío = el del negocio).
alter table public.barberos add column if not exists horario jsonb;

-- Horarios bloqueados: almuerzo, descanso, trámites. De una persona o de todos (atiende vacío).
-- Un día ("day") o todas las semanas ciertos días ("dias", 1 = lunes ... 7 = domingo).
create table if not exists public.bloqueos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  shop_id uuid references public.shops (id) on delete cascade,
  atiende text not null default '' check (length(atiende) <= 60),
  day date,
  dias int[],
  hora text not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  minutos int not null check (minutos between 5 and 720),
  motivo text not null default '' check (length(motivo) <= 60),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id),
  check ((day is null) <> (dias is null)),
  check (dias is null or (cardinality(dias) between 1 and 7 and dias <@ array[1,2,3,4,5,6,7]))
);
create index if not exists bloqueos_business_idx on public.bloqueos (business_id);
alter table public.bloqueos enable row level security;
drop policy if exists bloqueos_select on public.bloqueos;
create policy bloqueos_select on public.bloqueos for select using (public.is_member(business_id));
drop policy if exists bloqueos_insert on public.bloqueos;
create policy bloqueos_insert on public.bloqueos for insert with check (public.is_member(business_id) and created_by = auth.uid() and public.shop_in_business(shop_id, business_id));
drop policy if exists bloqueos_delete on public.bloqueos;
create policy bloqueos_delete on public.bloqueos for delete using (public.is_member(business_id));
revoke all on public.bloqueos from anon;
grant select, insert, delete on public.bloqueos to authenticated;

-- La plata del equipo: la comisión de cada profesional (% de lo que factura), las propinas de cada turno
-- y lo que se le pagó a cada uno. Solo el dueño o el encargado ven y anotan los pagos.
alter table public.barberos add column if not exists comision numeric;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'barberos_comision_check') then
    alter table public.barberos add constraint barberos_comision_check check (comision is null or comision between 0 and 100);
  end if;
end $$;
alter table public.turnos add column if not exists propina numeric not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'turnos_propina_check') then
    alter table public.turnos add constraint turnos_propina_check check (propina >= 0 and propina < 100000000);
  end if;
end $$;
grant update (propina) on public.turnos to authenticated;
create table if not exists public.pagos_equipo (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  atiende text not null check (length(btrim(atiende)) between 1 and 60),
  day date not null default current_date,
  monto numeric not null check (monto > 0 and monto < 100000000),
  nota text not null default '' check (length(nota) <= 120),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id)
);
create index if not exists pagos_equipo_business_day_idx on public.pagos_equipo (business_id, day);
alter table public.pagos_equipo enable row level security;
drop policy if exists pagos_equipo_select on public.pagos_equipo;
create policy pagos_equipo_select on public.pagos_equipo for select using (public.is_manager(business_id));
drop policy if exists pagos_equipo_insert on public.pagos_equipo;
create policy pagos_equipo_insert on public.pagos_equipo for insert with check (public.is_manager(business_id) and created_by = auth.uid());
drop policy if exists pagos_equipo_delete on public.pagos_equipo;
create policy pagos_equipo_delete on public.pagos_equipo for delete using (public.is_manager(business_id));
revoke all on public.pagos_equipo from anon;
grant select, insert, delete on public.pagos_equipo to authenticated;

-- Todo lo que ocupa la agenda de un día: los turnos, los bloqueos y las horas en que un profesional no trabaja.
-- Un bloqueo de todos ocupa a cada profesional (o todos los lugares, si no hay profesionales).
create or replace function public.agenda_ocupado(p_b uuid, p_day date)
returns table (hora text, minutos int, atiende text, shop_id uuid) language sql stable security definer set search_path = public as $$
  with k as (
    select * from bloqueos k where k.business_id = p_b and (k.day = p_day or (k.day is null and k.dias @> array[extract(isodow from p_day)::int]))
  ), x as (
    select * from barberos x where x.business_id = p_b and x.activo
  )
  select t.hora, t.minutos, t.atiende, t.shop_id from turnos t where t.business_id = p_b and t.day = p_day and t.estado <> 'no_vino'
  union all
  select k.hora, k.minutos, k.atiende, k.shop_id from k where k.atiende <> ''
  union all
  select k.hora, k.minutos, x.nombre, coalesce(k.shop_id, x.shop_id) from k join x on (k.shop_id is null or x.shop_id is null or x.shop_id = k.shop_id) where k.atiende = ''
  union all
  select k.hora, k.minutos, '', k.shop_id from k cross join generate_series(1, greatest(coalesce((select (b.reservas_horario->>'lugares')::int from businesses b where b.id = p_b), 1), 1))
    where k.atiende = '' and not exists (select 1 from x)
  union all
  select '00:00', 1440, x.nombre, x.shop_id from x where x.horario is not null and not coalesce(x.horario->'dias', '[]'::jsonb) @> to_jsonb(extract(isodow from p_day)::int)
  union all
  select '00:00', reservas_min(x.horario->>'desde'), x.nombre, x.shop_id from x where x.horario is not null and (x.horario->'dias') @> to_jsonb(extract(isodow from p_day)::int) and reservas_min(x.horario->>'desde') > 0
  union all
  select x.horario->>'hasta', 1440 - reservas_min(x.horario->>'hasta'), x.nombre, x.shop_id from x where x.horario is not null and (x.horario->'dias') @> to_jsonb(extract(isodow from p_day)::int) and reservas_min(x.horario->>'hasta') < 1440
$$;
revoke all on function public.agenda_ocupado(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Turnos online, con barbero y comentario (reemplaza lo de reservas.sql)
-- ---------------------------------------------------------------
-- Ahora también manda la lista de barberos (solo nombres).
create or replace function public.reservas_info(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nombre', b.name, 'horario', b.reservas_horario, 'hoy', reservas_hoy(b.pais), 'pais', b.pais,
    'servicios', coalesce((select jsonb_agg(jsonb_build_object('nombre', p.name, 'precio', p.price, 'minutos', p.minutos) order by p.name)
                           from products p where p.business_id = b.id and p.unit = 'u' and p.stock is null), '[]'::jsonb),
    'barberos', coalesce((select jsonb_agg(x.nombre order by x.position, x.created_at)
                          from barberos x where x.business_id = b.id and x.activo), '[]'::jsonb),
    'varios', true, -- se puede elegir más de un servicio
    -- Con más de un local, el cliente elige a cuál va; cada barbero dice de qué local es (vacío = de todos).
    'locales', case when (select count(*) from shops s where s.business_id = b.id and s.active and s.kind = 'retail') > 1
      then (select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.name) order by s.position, s.name) from shops s where s.business_id = b.id and s.active and s.kind = 'retail')
      else '[]'::jsonb end,
    'barb_local', coalesce((select jsonb_object_agg(x.nombre, x.shop_id) from barberos x where x.business_id = b.id and x.activo), '{}'::jsonb))
  from businesses b where b.reservas and b.turnos and b.reservas_slug = lower(btrim(p_slug))
$$;

-- Los horarios ocupados de un día, con quién atiende (no de quién son).
drop function if exists public.reservas_ocupado(text, date);
create function public.reservas_ocupado(p_slug text, p_day date)
returns table (hora text, minutos int, atiende text, shop_id uuid) language sql stable security definer set search_path = public as $$
  select o.hora, o.minutos, o.atiende, o.shop_id from businesses b cross join lateral public.agenda_ocupado(b.id, p_day) o
  where b.reservas and b.turnos and b.reservas_slug = lower(btrim(p_slug))
  order by o.hora
$$;

-- Con barberos cargados, cada uno da un turno a la vez: "Cualquiera" toma el primero libre.
-- Sin barberos, sigue valiendo "Turnos a la vez" del horario.
drop function if exists public.reservar_turno(text, date, text, text, text, text, text, text);
create or replace function public.reservar_turno(p_slug text, p_day date, p_hora text, p_servicio text, p_cliente text, p_telefono text, p_barbero text, p_comentario text, p_local uuid)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare
  b businesses; h jsonb; ini int; fin int; dur int; paso int; m int; ahora int; hoy date; ocupados int; tel text; id uuid; serv text := btrim(coalesce(p_servicio, '')); precio numeric;
  barb text := btrim(coalesce(p_barbero, '')); nbarb int; nom text; uno numeric; nloc int; quien text := ''; com text := left(btrim(coalesce(p_comentario, '')), 300);
begin
  select * into b from businesses where reservas and turnos and reservas_slug = lower(btrim(p_slug));
  if b.id is null then raise exception 'reserva_cerrada'; end if;
  h := b.reservas_horario; paso := coalesce((h->>'minutos')::int, 30); hoy := reservas_hoy(b.pais);
  if length(btrim(coalesce(p_cliente, ''))) not between 1 and 80 then raise exception 'reserva_sin_nombre'; end if;
  tel := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  if length(tel) not between 8 and 15 then raise exception 'reserva_sin_telefono'; end if;
  if p_hora !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'reserva_horario'; end if;
  -- Uno o varios servicios ("Corte + Barba"): cada uno tiene que existir. El precio es la suma, y la duración también
  -- (un servicio sin duración cargada dura un turno del horario).
  dur := 0;
  if serv <> '' then
    precio := 0;
    if array_length(string_to_array(serv, ' + '), 1) > 6 then raise exception 'reserva_servicio'; end if;
    foreach nom in array string_to_array(serv, ' + ') loop
      select p.price, p.minutos into uno, m from products p where p.business_id = b.id and p.unit = 'u' and p.stock is null and p.name = btrim(nom);
      if not found then raise exception 'reserva_servicio'; end if;
      precio := precio + uno; dur := dur + coalesce(m, paso);
    end loop;
  end if;
  if dur = 0 then dur := paso; end if;
  ini := reservas_min(p_hora); fin := ini + dur;
  if p_day < hoy or p_day > hoy + 60
     or not (h->'dias') @> to_jsonb(extract(isodow from p_day)::int)
     or ini < reservas_min(h->>'desde') or fin > reservas_min(h->>'hasta')
     or (ini - reservas_min(h->>'desde')) % paso <> 0 then raise exception 'reserva_horario'; end if;
  ahora := extract(hour from now() at time zone zona_de(b.pais))::int * 60 + extract(minute from now() at time zone zona_de(b.pais))::int;
  if p_day = hoy and ini <= ahora then raise exception 'reserva_horario'; end if;
  -- Con más de un local hay que elegir uno; los barberos y los lugares ocupados son de ese local.
  select count(*) into nloc from shops s where s.business_id = b.id and s.active and s.kind = 'retail';
  if nloc > 1 and not exists (select 1 from shops s where s.id = p_local and s.business_id = b.id and s.active and s.kind = 'retail') then raise exception 'reserva_local'; end if;
  if nloc <= 1 then p_local := null; end if;
  select count(*) into nbarb from barberos x where x.business_id = b.id and x.activo and (p_local is null or x.shop_id is null or x.shop_id = p_local);
  if barb <> '' and not exists (select 1 from barberos x where x.business_id = b.id and x.activo and x.nombre = barb and (p_local is null or x.shop_id is null or x.shop_id = p_local)) then raise exception 'reserva_barbero'; end if;
  -- Uno a la vez por negocio y día, para que dos personas no se queden con el mismo lugar.
  perform pg_advisory_xact_lock(hashtext(b.id::text || p_day::text));
  if (select count(*) from turnos t where t.business_id = b.id and t.estado = 'pendiente' and t.origen = 'online'
        and t.day >= hoy and regexp_replace(t.telefono, '\D', '', 'g') = tel) >= 2 then raise exception 'reserva_muchos'; end if;
  -- Turnos, bloqueos y horas en que un profesional no trabaja.
  select count(*) into ocupados from agenda_ocupado(b.id, p_day) t where (p_local is null or t.shop_id is null or t.shop_id = p_local)
    and reservas_min(t.hora) < fin and ini < reservas_min(t.hora) + t.minutos;
  if ocupados >= (case when nbarb > 0 then nbarb else greatest(coalesce((h->>'lugares')::int, 1), 1) end) then raise exception 'reserva_ocupado'; end if;
  if nbarb > 0 then
    -- El barbero elegido (o el primero libre) no puede tener otro turno a esa hora.
    select x.nombre into quien from barberos x where x.business_id = b.id and x.activo and (barb = '' or x.nombre = barb)
      and (p_local is null or x.shop_id is null or x.shop_id = p_local)
      and not exists (select 1 from agenda_ocupado(b.id, p_day) t where t.atiende = x.nombre
                        and reservas_min(t.hora) < fin and ini < reservas_min(t.hora) + t.minutos)
      order by x.position, x.created_at limit 1;
    if quien is null then raise exception 'reserva_ocupado'; end if;
  end if;
  insert into turnos (business_id, day, hora, minutos, cliente, telefono, servicio, precio, atiende, nota, origen, created_by, shop_id)
    values (b.id, p_day, p_hora, dur, btrim(p_cliente), left(btrim(p_telefono), 30), serv, precio, coalesce(quien, ''), com, 'online', b.created_by, p_local)
    returning turnos.id into id;
  return id;
end $$;

-- Las versiones de antes (sin local, o sin barbero ni comentario) siguen andando, por si alguien tiene la página vieja abierta.
create or replace function public.reservar_turno(p_slug text, p_day date, p_hora text, p_servicio text, p_cliente text, p_telefono text, p_barbero text, p_comentario text)
returns uuid language sql volatile security definer set search_path = public as $$
  select public.reservar_turno(p_slug, p_day, p_hora, p_servicio, p_cliente, p_telefono, p_barbero, p_comentario,
    (select s.id from shops s join businesses b on b.id = s.business_id where b.reservas_slug = lower(btrim(p_slug)) and s.active and s.kind = 'retail' order by s.position, s.name limit 1))
$$;
create or replace function public.reservar_turno(p_slug text, p_day date, p_hora text, p_servicio text, p_cliente text, p_telefono text)
returns uuid language sql volatile security definer set search_path = public as $$
  select public.reservar_turno(p_slug, p_day, p_hora, p_servicio, p_cliente, p_telefono, '', '')
$$;

-- Anotarse en la lista de espera desde el link, cuando el día está lleno.
create or replace function public.anotar_espera(p_slug text, p_day date, p_cliente text, p_telefono text, p_nota text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare b businesses; tel text; id uuid; hoy date;
begin
  select * into b from businesses where reservas and turnos and reservas_slug = lower(btrim(p_slug));
  if b.id is null then raise exception 'reserva_cerrada'; end if;
  hoy := reservas_hoy(b.pais);
  if p_day < hoy or p_day > hoy + 60 or not (b.reservas_horario->'dias') @> to_jsonb(extract(isodow from p_day)::int) then raise exception 'reserva_horario'; end if;
  if length(btrim(coalesce(p_cliente, ''))) not between 1 and 80 then raise exception 'reserva_sin_nombre'; end if;
  tel := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  if length(tel) not between 8 and 15 then raise exception 'reserva_sin_telefono'; end if;
  perform pg_advisory_xact_lock(hashtext('espera' || b.id::text || p_day::text));
  if exists (select 1 from espera e where e.business_id = b.id and e.day = p_day and regexp_replace(e.telefono, '\D', '', 'g') = tel) then raise exception 'espera_ya'; end if;
  if (select count(*) from espera e where e.business_id = b.id and e.day = p_day) >= 30 then raise exception 'espera_llena'; end if;
  insert into espera (business_id, day, cliente, telefono, nota, origen, created_by)
    values (b.id, p_day, btrim(p_cliente), left(btrim(p_telefono), 30), left(btrim(coalesce(p_nota, '')), 300), 'online', null)
    returning espera.id into id;
  return id;
end $$;

revoke all on function public.reservas_info(text) from public;
revoke all on function public.reservas_ocupado(text, date) from public;
revoke all on function public.reservar_turno(text, date, text, text, text, text) from public;
revoke all on function public.reservar_turno(text, date, text, text, text, text, text, text) from public;
revoke all on function public.reservar_turno(text, date, text, text, text, text, text, text, uuid) from public;
revoke all on function public.anotar_espera(text, date, text, text, text) from public;
grant execute on function public.reservas_info(text) to anon, authenticated;
grant execute on function public.reservas_ocupado(text, date) to anon, authenticated;
grant execute on function public.reservar_turno(text, date, text, text, text, text) to anon, authenticated;
grant execute on function public.reservar_turno(text, date, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.reservar_turno(text, date, text, text, text, text, text, text, uuid) to anon, authenticated;
grant execute on function public.anotar_espera(text, date, text, text, text) to anon, authenticated;
