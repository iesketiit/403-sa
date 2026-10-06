-- =========================================================================
-- ARREGLO: "function gen_random_bytes(integer) does not exist" al enviar
-- una cortesía desde King (v2 — sirve aunque la función que falla sea otra).
--
-- gen_random_bytes() viene de la extensión pgcrypto, que en Supabase vive en
-- el esquema "extensions". Las funciones que solo buscan en "public" no la
-- encuentran. Aquí se crea public.gen_random_bytes(), que usa la de
-- pgcrypto si existe y, si no, genera los bytes con gen_random_uuid()
-- (aleatorio seguro, incluido en Postgres). Así CUALQUIER función que la
-- llame funciona, sin tocar su código.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

do $fix$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'gen_random_bytes'
  ) then
    raise notice 'public.gen_random_bytes ya existe: no se toca.';
    return;
  end if;

  execute $f$
    create function public.gen_random_bytes(n integer)
    returns bytea
    language plpgsql
    volatile
    set search_path = pg_catalog
    as $body$
    declare
      r bytea := ''::bytea;
    begin
      if to_regprocedure('extensions.gen_random_bytes(integer)') is not null then
        execute 'select extensions.gen_random_bytes($1)' into r using n;
        return r;
      end if;
      while length(r) < n loop
        r := r || decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
      end loop;
      return substring(r from 1 for n);
    end;
    $body$
  $f$;
end;
$fix$;

-- Además, el trigger del QR busca también en "extensions".
create or replace function public.issue_qr_on_payment_confirmation()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  if new.status = 'valid'
     and (old.status is distinct from 'valid')
     and (new.qr_payload is null or new.qr_payload = 'PENDING_SERVER_QR') then
    new.qr_payload := encode(gen_random_bytes(32), 'hex');
    new.qr_issued_at := now();
    new.qr_issued_by := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function public.issue_qr_on_payment_confirmation() from public, anon, authenticated;

notify pgrst, 'reload schema';
