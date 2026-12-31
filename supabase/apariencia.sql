-- Apariencia propia de cada negocio: color principal, fondo y logo.
-- Se puede correr más de una vez.

alter table public.businesses add column if not exists color text;
alter table public.businesses add column if not exists fondo text not null default 'auto';
alter table public.businesses add column if not exists logo text;

alter table public.businesses drop constraint if exists businesses_color_check;
alter table public.businesses add constraint businesses_color_check check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
alter table public.businesses drop constraint if exists businesses_fondo_check;
alter table public.businesses add constraint businesses_fondo_check check (fondo in ('auto', 'claro', 'oscuro'));
-- El logo se guarda achicado (256 px) como data URL de imagen; nada de archivos ni scripts.
alter table public.businesses drop constraint if exists businesses_logo_check;
alter table public.businesses add constraint businesses_logo_check check (
  logo is null or (length(logo) <= 150000 and logo ~ '^data:image/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$'));

grant update (color, fondo, logo) on public.businesses to authenticated;

-- Para la página pública de turnos: el color y el logo del negocio, solo si tiene los turnos online activados.
create or replace function public.reservas_marca(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('color', b.color, 'fondo', b.fondo, 'logo', b.logo)
  from businesses b where b.reservas and b.turnos and b.reservas_slug = lower(btrim(p_slug))
$$;
revoke all on function public.reservas_marca(text) from public;
grant execute on function public.reservas_marca(text) to anon, authenticated;
