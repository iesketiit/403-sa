-- Plantillas de la página pública de cada ciudad (Main Event / Secret Session).
-- landing_video_url: video de fondo de la plantilla Main Event (NO activa el
--   diseño de colaboración, a diferencia de collab_background_video_url).
-- music_genres: géneros que menciona el texto. NULL = "música urbana,
--   reguetón, electrónica y funk brasileño".
alter table public.events
  add column if not exists landing_video_url text,
  add column if not exists music_genres text;

-- ROLLBACK:
-- alter table public.events drop column if exists landing_video_url;
-- alter table public.events drop column if exists music_genres;
