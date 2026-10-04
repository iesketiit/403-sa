-- =========================================================================
-- FINANZAS 403 — esquema completo
--
-- Agrega:
--   1) Dos roles nuevos: 'finance_editor' (carga ingresos/egresos) y
--      'finance_viewer' (solo lectura) — para el equipo de 403 Global,
--      con su propio usuario/contraseña, SIN acceso a nada más de King
--      (eso lo controla el código de king-main, no la base de datos).
--   2) % de comisión de tarjeta, editable por ciudad (events.card_fee_percent).
--   3) Tablas para ingresos manuales (patrocinios / extra), egresos
--      manuales, y el reparto de ganancia del equipo — todo por ciudad
--      (event_id).
--   4) Funciones de acceso (has_finance_access / can_edit_finance) y las
--      políticas RLS correspondientes.
--
-- No toca nada de lo que ya funciona: es 100% aditivo.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1) Roles nuevos — se busca y reemplaza el CHECK constraint de
--    profiles.role sin importar cómo se llame hoy (por si se creó a mano
--    desde el dashboard en vez de por una migración), para no terminar
--    con dos constraints pisándose entre sí.
-- -------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_attribute att on att.attrelid = rel.oid and att.attnum = any(con.conkey)
    where rel.relname = 'profiles'
      and con.contype = 'c'
      and att.attname = 'role'
  loop
    execute format('alter table public.profiles drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('guest','promoter','admin','local_admin','door_staff','finance_editor','finance_viewer'));

-- -------------------------------------------------------------------------
-- 2) % de comisión de tarjeta (Payphone), editable por ciudad — para
--    saber cuánto entra REALMENTE a cuenta después del descuento de la
--    pasarela. 0 por defecto (no cambia ningún cálculo existente hasta
--    que lo configures desde Finanzas).
-- -------------------------------------------------------------------------
alter table public.events
  add column if not exists card_fee_percent numeric not null default 0;

-- -------------------------------------------------------------------------
-- 3) Funciones de acceso para Finanzas.
-- -------------------------------------------------------------------------
create or replace function public.has_finance_access()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'finance_editor', 'finance_viewer')
  );
$$;

revoke all on function public.has_finance_access() from public;
grant execute on function public.has_finance_access() to authenticated;

create or replace function public.can_edit_finance()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'finance_editor')
  );
$$;

revoke all on function public.can_edit_finance() from public;
grant execute on function public.can_edit_finance() to authenticated;

-- Función angosta para cambiar SOLO card_fee_percent — así finance_editor
-- puede ajustarlo sin necesitar permiso de update sobre toda la tabla
-- events (nombres, fechas, etc. de los eventos siguen protegidos).
create or replace function public.set_event_card_fee_percent(p_event_id uuid, p_percent numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_edit_finance() then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_percent < 0 or p_percent > 100 then
    raise exception 'INVALID_PERCENT' using errcode = 'P0001';
  end if;
  update public.events set card_fee_percent = p_percent where id = p_event_id;
end;
$$;

revoke all on function public.set_event_card_fee_percent(uuid, numeric) from public;
grant execute on function public.set_event_card_fee_percent(uuid, numeric) to authenticated;

-- -------------------------------------------------------------------------
-- 4) Tablas de Finanzas — todas por ciudad (event_id).
-- -------------------------------------------------------------------------

-- Ingresos manuales: patrocinios (dinero o producto) e ingresos extra.
create table if not exists public.finance_income_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('sponsorship', 'extra')),
  -- Nombre de la marca (patrocinio) u origen del ingreso (extra).
  source text not null,
  -- Monto en dinero — null si el patrocinio fue 100% en producto.
  amount numeric,
  -- true = fue producto (no dinero) — solo aplica a 'sponsorship'.
  is_in_kind boolean not null default false,
  note text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  constraint finance_income_amount_or_kind check (
    is_in_kind = true or amount is not null
  )
);

-- Egresos manuales (NO incluye la comisión de Arcontes — esa se calcula
-- sola a partir de purchased_tickets.promoter_commission_credited, para
-- que siempre esté exacta y no haya que duplicarla a mano).
create table if not exists public.finance_expense_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  description text not null,
  amount numeric not null check (amount >= 0),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Reparto de ganancia del equipo, por ciudad (ej. "Taty 40%").
create table if not exists public.finance_team_shares (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  person_name text not null,
  percentage numeric not null check (percentage >= 0 and percentage <= 100),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.finance_income_entries enable row level security;
alter table public.finance_expense_entries enable row level security;
alter table public.finance_team_shares enable row level security;

drop policy if exists "finance_income_select" on public.finance_income_entries;
create policy "finance_income_select" on public.finance_income_entries
  for select using (public.has_finance_access());

drop policy if exists "finance_income_insert" on public.finance_income_entries;
create policy "finance_income_insert" on public.finance_income_entries
  for insert to authenticated with check (public.can_edit_finance());

drop policy if exists "finance_income_delete" on public.finance_income_entries;
create policy "finance_income_delete" on public.finance_income_entries
  for delete using (public.can_edit_finance());

drop policy if exists "finance_expense_select" on public.finance_expense_entries;
create policy "finance_expense_select" on public.finance_expense_entries
  for select using (public.has_finance_access());

drop policy if exists "finance_expense_insert" on public.finance_expense_entries;
create policy "finance_expense_insert" on public.finance_expense_entries
  for insert to authenticated with check (public.can_edit_finance());

drop policy if exists "finance_expense_delete" on public.finance_expense_entries;
create policy "finance_expense_delete" on public.finance_expense_entries
  for delete using (public.can_edit_finance());

drop policy if exists "finance_team_shares_select" on public.finance_team_shares;
create policy "finance_team_shares_select" on public.finance_team_shares
  for select using (public.has_finance_access());

drop policy if exists "finance_team_shares_insert" on public.finance_team_shares;
create policy "finance_team_shares_insert" on public.finance_team_shares
  for insert to authenticated with check (public.can_edit_finance());

drop policy if exists "finance_team_shares_delete" on public.finance_team_shares;
create policy "finance_team_shares_delete" on public.finance_team_shares
  for delete using (public.can_edit_finance());

-- -------------------------------------------------------------------------
-- 5) El equipo de Finanzas necesita poder LEER purchased_tickets (para
--    calcular el ingreso automático por entradas) — se amplía la misma
--    política que ya existe (usuario dueño, o admin/local_admin por
--    ciudad), sin quitarle nada a nadie.
-- -------------------------------------------------------------------------
drop policy if exists "tickets_select" on public.purchased_tickets;
create policy "tickets_select" on public.purchased_tickets
  for select using (
    user_id = auth.uid()
    or public.has_event_access(event_id)
    or public.has_finance_access()
  );

-- =========================================================================
-- ROLLBACK
--
-- drop table if exists public.finance_team_shares;
-- drop table if exists public.finance_expense_entries;
-- drop table if exists public.finance_income_entries;
-- drop function if exists public.set_event_card_fee_percent(uuid, numeric);
-- drop function if exists public.can_edit_finance();
-- drop function if exists public.has_finance_access();
-- alter table public.events drop column if exists card_fee_percent;
-- (para el rollback del constraint de roles, quita 'finance_editor' y
-- 'finance_viewer' de la lista y vuelve a correr el "add constraint")
-- =========================================================================
