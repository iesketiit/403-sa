-- =========================================================================
-- TRANSFERENCIAS v2
--
--   1) Referencia única por comprador (ej. 403-K7M2) para escribir en la
--      descripción de la transferencia y ubicar el pago en segundos.
--   2) Comprobante subido desde la web (bucket PRIVADO "transfer-receipts").
--      Solo el dueño lo sube; solo el dueño y el admin de esa ciudad lo ven.
--   3) Cupos reales: el conteo de vendidas ya no incluye intentos de tarjeta
--      abandonados ni transferencias vencidas, y ahora cuenta TODAS las
--      compras del evento (antes el navegador solo veía las propias).
--   4) Transferencias sin comprobante y sin aprobar en 48 h → vencen solas
--      (pasan a 'rejected' con expired_at). Si usó Saldo 403, se le
--      devuelve (trigger que ya existe). En King se pueden aprobar igual si
--      el pago llegó tarde.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- -------------------------------------------------------------------------
-- 0) Columnas nuevas
-- -------------------------------------------------------------------------
alter table public.purchased_tickets
  add column if not exists payment_reference text,
  add column if not exists receipt_path text,
  add column if not exists receipt_uploaded_at timestamptz,
  add column if not exists expired_at timestamptz;

create index if not exists purchased_tickets_payment_reference_idx
  on public.purchased_tickets (payment_reference);

create index if not exists purchased_tickets_event_tier_status_idx
  on public.purchased_tickets (event_id, ticket_tier, status);

-- -------------------------------------------------------------------------
-- 1) Referencia única por comprador
-- -------------------------------------------------------------------------
create table if not exists public.payment_references (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

alter table public.payment_references enable row level security;

drop policy if exists "payment_references_select" on public.payment_references;
create policy "payment_references_select" on public.payment_references
  for select using (user_id = auth.uid() or public.is_admin());
-- Sin políticas de insert/update/delete: solo se crean desde las funciones.

create or replace function public.ensure_payment_reference(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- sin 0/O/1/I/L
  i int;
  attempt int := 0;
begin
  if p_user_id is null then
    return null;
  end if;

  select code into v_code from public.payment_references where user_id = p_user_id;
  if v_code is not null then
    return v_code;
  end if;

  loop
    attempt := attempt + 1;
    v_code := '403-';
    for i in 1..4 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;

    begin
      insert into public.payment_references (user_id, code) values (p_user_id, v_code)
        on conflict (user_id) do nothing;
      select code into v_code from public.payment_references where user_id = p_user_id;
      return v_code;
    exception when unique_violation then
      -- El código ya lo tiene otra persona: probar otro.
      if attempt > 20 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.ensure_payment_reference(uuid) from public, anon, authenticated;

-- La web la pide ANTES de transferir, para mostrarla como "descripción".
create or replace function public.my_payment_reference()
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  return public.ensure_payment_reference(auth.uid());
end;
$$;

revoke all on function public.my_payment_reference() from public, anon;
grant execute on function public.my_payment_reference() to authenticated;

-- Al crear una compra: la referencia la pone SIEMPRE el servidor, y el
-- comprador no puede traer ya puesto un comprobante ni una fecha de
-- vencimiento.
create or replace function public.set_transfer_fields_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.payment_reference := public.ensure_payment_reference(new.user_id);
  new.receipt_path := null;
  new.receipt_uploaded_at := null;
  new.expired_at := null;
  return new;
end;
$$;

revoke all on function public.set_transfer_fields_on_insert() from public, anon, authenticated;

drop trigger if exists trg_set_transfer_fields_on_insert on public.purchased_tickets;
create trigger trg_set_transfer_fields_on_insert
  before insert on public.purchased_tickets
  for each row
  execute function public.set_transfer_fields_on_insert();

-- Compras por transferencia que ya están esperando revisión: se les pone
-- su referencia (solo esas — no se toca nada más).
update public.purchased_tickets
   set payment_reference = public.ensure_payment_reference(user_id)
 where payment_reference is null
   and status = 'pending_verification'
   and bank_account_id is not null;

-- -------------------------------------------------------------------------
-- 2) Comprobantes (bucket privado)
-- -------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'transfer-receipts', 'transfer-receipts', false, 8388608,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Subir: solo dentro de tu propia carpeta ("<tu user id>/archivo").
drop policy if exists "transfer_receipts_insert_own" on storage.objects;
create policy "transfer_receipts_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'transfer-receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Ver: el dueño, o el admin/finanzas con acceso al evento de esa compra.
drop policy if exists "transfer_receipts_select" on storage.objects;
create policy "transfer_receipts_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'transfer-receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.purchased_tickets t
         where t.receipt_path = storage.objects.name
           and (public.has_event_access(t.event_id) or public.has_finance_access())
      )
    )
  );
-- Sin update/delete para compradores: un comprobante subido no se cambia
-- ni se borra desde la web.

-- El comprador asocia el archivo que acaba de subir a SU compra pendiente.
-- (El comprador no tiene permiso de UPDATE sobre purchased_tickets, por
-- eso pasa por aquí, con todas las validaciones del lado del servidor.)
create or replace function public.attach_transfer_receipt(p_ticket_id uuid, p_path text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t public.purchased_tickets;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into t from public.purchased_tickets where id = p_ticket_id for update;

  if t.id is null or t.user_id <> v_uid then
    raise exception 'Compra no encontrada.';
  end if;
  if t.bank_account_id is null then
    raise exception 'Esta compra no es por transferencia.';
  end if;
  if t.status <> 'pending_verification' then
    raise exception 'Esta compra ya no está esperando pago.';
  end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> v_uid::text then
    raise exception 'Archivo inválido.';
  end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'transfer-receipts' and name = p_path
  ) then
    raise exception 'No encontramos el archivo subido. Intenta de nuevo.';
  end if;

  -- En compras de varias personas, todas las filas del grupo quedan con
  -- el mismo comprobante (el cobro va en la del titular).
  update public.purchased_tickets
     set receipt_path = p_path,
         receipt_uploaded_at = v_now
   where id = t.id
      or (t.group_batch_id is not null and group_batch_id = t.group_batch_id);

  return v_now;
end;
$$;

revoke all on function public.attach_transfer_receipt(uuid, text) from public, anon;
grant execute on function public.attach_transfer_receipt(uuid, text) to authenticated;

-- -------------------------------------------------------------------------
-- 3) Cupos reales por localidad
-- -------------------------------------------------------------------------
-- Cuenta como ocupado:
--   · pagadas (valid / used);
--   · transferencias en revisión con comprobante, o con menos de 48 h;
--   · intentos de tarjeta de los últimos 30 min (alguien pagando ahora).
create or replace function public.tier_sold_quantity(p_event_id uuid, p_tier text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(coalesce(t.quantity, 1)), 0)::int
    from public.purchased_tickets t
   where t.event_id = p_event_id
     and t.ticket_tier = p_tier
     and (
       t.status in ('valid', 'used')
       or (
         t.status = 'pending_verification'
         and t.bank_account_id is not null
         and (t.receipt_path is not null or t.purchase_date > now() - interval '48 hours')
       )
       or (
         t.status = 'pending_verification'
         and t.bank_account_id is null
         and t.purchase_date > now() - interval '30 minutes'
       )
     );
$$;

revoke all on function public.tier_sold_quantity(uuid, text) from public;
grant execute on function public.tier_sold_quantity(uuid, text) to anon, authenticated;

-- -------------------------------------------------------------------------
-- 4) Vencer transferencias sin pago (48 h, sin comprobante)
-- -------------------------------------------------------------------------
-- King la llama cada vez que abre Compras. Un admin de ciudad solo vence
-- las de sus ciudades. Si pg_cron está activo, también corre sola cada hora.
create or replace function public.expire_stale_transfers()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  with stale as (
    select t.id, t.group_batch_id
      from public.purchased_tickets t
     where t.status = 'pending_verification'
       and t.bank_account_id is not null
       and t.receipt_path is null
       and t.purchase_date < now() - interval '48 hours'
       and (auth.uid() is null or public.has_event_access(t.event_id))
  ),
  upd as (
    update public.purchased_tickets p
       set status = 'rejected',
           expired_at = now()
     where p.status = 'pending_verification'
       and (
         p.id in (select id from stale)
         or p.group_batch_id in (select group_batch_id from stale where group_batch_id is not null)
       )
    returning 1
  )
  select count(*) into v_count from upd;

  return v_count;
end;
$$;

revoke all on function public.expire_stale_transfers() from public, anon;
grant execute on function public.expire_stale_transfers() to authenticated;

-- Programación automática cada hora (solo si pg_cron ya está activado en
-- el proyecto; si no, no hace nada y King se encarga al abrir Compras).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'expire-stale-transfers';
    perform cron.schedule('expire-stale-transfers', '17 * * * *', 'select public.expire_stale_transfers();');
  end if;
end;
$$;

notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK
--
-- drop trigger if exists trg_set_transfer_fields_on_insert on public.purchased_tickets;
-- drop function if exists public.set_transfer_fields_on_insert();
-- drop function if exists public.attach_transfer_receipt(uuid, text);
-- drop function if exists public.tier_sold_quantity(uuid, text);
-- drop function if exists public.expire_stale_transfers();
-- drop function if exists public.my_payment_reference();
-- drop function if exists public.ensure_payment_reference(uuid);
-- drop policy if exists "transfer_receipts_insert_own" on storage.objects;
-- drop policy if exists "transfer_receipts_select" on storage.objects;
-- (el bucket, la tabla payment_references y las columnas nuevas se pueden
--  dejar; no afectan nada si no se usan)
-- =========================================================================
