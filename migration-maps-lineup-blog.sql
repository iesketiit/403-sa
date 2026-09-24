-- 1) Coordenadas reales (lat/lng) para los botones de Google Maps / Apple
--    Maps — separadas del campo de texto "secret_coordinates" (que sigue
--    siendo solo ambientación/flavor text, no cambia).
alter table public.events
  add column if not exists secret_lat double precision,
  add column if not exists secret_lng double precision;

-- 2) Line Up del evento — lista de {artist, time}. Vacío = el sitio muestra
--    la animación "Próximamente" en bucle en vez de la lista.
alter table public.events
  add column if not exists lineup jsonb not null default '[]'::jsonb;

-- 3) Blog propio de cada ciudad/evento — posts administrados desde King
--    (a diferencia del blog general de la marca, que es fijo en el código).
create table if not exists public.city_blog_posts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  slug text not null,
  title text not null,
  excerpt text not null default '',
  image_url text,
  content jsonb not null default '[]'::jsonb, -- array de párrafos (strings)
  display_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  unique (event_id, slug)
);

create index if not exists idx_city_blog_posts_event
  on public.city_blog_posts (event_id, display_order);

alter table public.city_blog_posts enable row level security;

-- Lectura pública solo de posts publicados (para el sitio de invitados).
-- Un admin autenticado (King) puede leer todo, incluidos los no publicados.
drop policy if exists "city_blog_posts_select" on public.city_blog_posts;
create policy "city_blog_posts_select"
  on public.city_blog_posts for select
  using (published = true or public.is_admin());

-- Escritura solo para admins (mismo patrón que el resto de tablas de eventos).
drop policy if exists "city_blog_posts_insert_admin" on public.city_blog_posts;
create policy "city_blog_posts_insert_admin"
  on public.city_blog_posts for insert
  with check (public.is_admin());

drop policy if exists "city_blog_posts_update_admin" on public.city_blog_posts;
create policy "city_blog_posts_update_admin"
  on public.city_blog_posts for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "city_blog_posts_delete_admin" on public.city_blog_posts;
create policy "city_blog_posts_delete_admin"
  on public.city_blog_posts for delete
  using (public.is_admin());

-- ROLLBACK (si hace falta deshacer):
-- drop table if exists public.city_blog_posts;
-- alter table public.events drop column if exists lineup;
-- alter table public.events drop column if exists secret_lat;
-- alter table public.events drop column if exists secret_lng;
