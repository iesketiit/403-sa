-- =========================================================================
-- Vincula cada cuenta de invitado a la ciudad para la que fue aprobado,
-- para que no pueda iniciar sesión en la página de otra ciudad.
-- =========================================================================

alter table public.profiles
  add column if not exists event_id uuid references public.events(id);

-- =========================================================================
-- Fin de la migración.
-- =========================================================================
