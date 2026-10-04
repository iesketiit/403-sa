-- Estilo "Uncensored" para el blog de ciudad: dos campos nuevos por post.
alter table public.city_blog_posts
  add column if not exists subtitle text,
  add column if not exists cover_image_url text;

-- ROLLBACK (si hace falta deshacer):
-- alter table public.city_blog_posts drop column if exists subtitle;
-- alter table public.city_blog_posts drop column if exists cover_image_url;
