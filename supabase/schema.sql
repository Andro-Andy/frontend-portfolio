-- Manicure booking: install in a dedicated Supabase project as its database owner.
-- The browser only needs Project URL and publishable/anon key; never service_role.
begin;

create table if not exists public.manicure_services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 120),
  price_kopecks integer not null check (price_kopecks >= 0),
  duration_minutes integer not null check (duration_minutes between 1 and 90),
  is_active boolean not null default true
);

-- A single master works in 90-minute windows. The exclusion constraint excludes
-- overlapping windows at the database layer, even under concurrent insertion.
create table if not exists public.manicure_slots (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_open boolean not null default true,
  constraint manicure_slot_90_minutes check (ends_at = starts_at + interval '90 minutes'),
  constraint manicure_slots_no_overlap exclude using gist
    (tstzrange(starts_at, ends_at, '[)') with &&)
);

create table if not exists public.manicure_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_id uuid not null references public.manicure_services(id),
  slot_id uuid not null references public.manicure_slots(id),
  customer_email text not null check (length(customer_email) between 1 and 320),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint manicure_cancellation_after_creation check (cancelled_at is null or cancelled_at >= created_at)
);
-- Absolute database guarantee: at most one active booking per slot.
create unique index if not exists manicure_one_active_booking_per_slot
  on public.manicure_bookings(slot_id) where cancelled_at is null;
create index if not exists manicure_bookings_user_idx on public.manicure_bookings(user_id);

-- Admin privileges are granted ONLY by the owner through the SQL Editor.
create table if not exists public.manicure_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.manicure_services enable row level security;
alter table public.manicure_slots enable row level security;
alter table public.manicure_bookings enable row level security;
alter table public.manicure_admin_users enable row level security;

-- Supabase projects may have default grants to anon/authenticated. Reset them.
revoke all on table public.manicure_services, public.manicure_slots,
  public.manicure_bookings, public.manicure_admin_users from public, anon, authenticated;
grant select on table public.manicure_services, public.manicure_slots,
  public.manicure_bookings to authenticated;

create or replace function public.manicure_is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists(
    select 1 from public.manicure_admin_users a where a.user_id = auth.uid()
  );
$$;

-- Catalog and schedule are deliberately non-personal, readable only by signed-in users.
-- Slot metadata does NOT say which customer is booked, or even their booking id.
drop policy if exists manicure_services_read on public.manicure_services;
create policy manicure_services_read on public.manicure_services
  for select to authenticated using (true);
drop policy if exists manicure_slots_read on public.manicure_slots;
create policy manicure_slots_read on public.manicure_slots
  for select to authenticated using (true);

drop policy if exists manicure_bookings_read on public.manicure_bookings;
create policy manicure_bookings_read on public.manicure_bookings
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.manicure_is_admin()));
-- No policies granting INSERT/UPDATE/DELETE: even admins use narrow RPCs.
-- manicure_admin_users has no client policies or grants at all.

create or replace function public.manicure_available_slots()
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, is_open boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  return query
    select s.id, s.starts_at, s.ends_at, s.is_open
    from public.manicure_slots s
    where s.is_open and s.starts_at > now()
      and not exists (
        select 1 from public.manicure_bookings b where b.slot_id = s.id and b.cancelled_at is null
      )
    order by s.starts_at;
end;
$$;

create or replace function public.manicure_book(p_service_id uuid, p_slot_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt()->>'email';
  v_service public.manicure_services%rowtype;
  v_slot public.manicure_slots%rowtype;
  v_booking_id uuid;
begin
  if v_user_id is null or nullif(v_email, '') is null then
    raise exception using errcode = '42501', message = 'Authenticated email required';
  end if;
  -- Concurrent requests for the same slot serialize on this row.
  select * into v_slot from public.manicure_slots s where s.id = p_slot_id for update;
  if not found or not v_slot.is_open or v_slot.starts_at <= now() then
    raise exception using errcode = '22023', message = 'Slot is closed, in the past, or missing';
  end if;
  select * into v_service from public.manicure_services s where s.id = p_service_id for share;
  if not found or not v_service.is_active then
    raise exception using errcode = '22023', message = 'Service unavailable';
  end if;
  if v_service.duration_minutes * interval '1 minute' > v_slot.ends_at - v_slot.starts_at then
    raise exception using errcode = '22023', message = 'Service does not fit this slot';
  end if;
  -- This insert is protected by the unique partial index, even if a caller
  -- bypasses the UI or two transactions observed the slot as free earlier.
  insert into public.manicure_bookings(user_id, service_id, slot_id, customer_email)
    values(v_user_id, p_service_id, p_slot_id, v_email)
    returning id into v_booking_id;
  return v_booking_id;
exception when unique_violation then
  raise exception using errcode = '23505', message = 'Slot already booked';
end;
$$;

create or replace function public.manicure_cancel(p_booking_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_admin boolean := public.manicure_is_admin();
  v_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  -- Inaccessible, missing and already-cancelled rows all return false.
  -- No information about a stranger's booking is revealed.
  update public.manicure_bookings b set cancelled_at = now()
    where b.id = p_booking_id and b.cancelled_at is null
      and (b.user_id = v_user_id or v_admin);
  get diagnostics v_count = row_count;
  return v_count = 1;
end;
$$;

create or replace function public.manicure_admin_add_slot(p_starts_at timestamptz, p_ends_at timestamptz)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.manicure_is_admin() then
    raise exception using errcode = '42501', message = 'Admin required';
  end if;
  if p_starts_at is null or p_ends_at is null or p_starts_at <= now()
     or p_ends_at <> p_starts_at + interval '90 minutes' then
    raise exception using errcode = '22023', message = 'Future slot of exactly 90 minutes required';
  end if;
  insert into public.manicure_slots(starts_at, ends_at) values(p_starts_at, p_ends_at)
    returning id into v_id;
  return v_id;
exception when exclusion_violation then
  raise exception using errcode = '23P01', message = 'Slot overlaps another slot';
end;
$$;

create or replace function public.manicure_admin_set_slot_open(p_slot_id uuid, p_is_open boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_slot public.manicure_slots%rowtype;
begin
  if not public.manicure_is_admin() then
    raise exception using errcode = '42501', message = 'Admin required';
  end if;
  if p_is_open is null then
    raise exception using errcode = '22023', message = 'Open status required';
  end if;
  select * into v_slot from public.manicure_slots s where s.id = p_slot_id for update;
  if not found then return false; end if;
  if p_is_open and v_slot.starts_at <= now() then
    raise exception using errcode = '22023', message = 'Cannot open a past slot';
  end if;
  if not p_is_open and exists (
    select 1 from public.manicure_bookings b where b.slot_id = p_slot_id and b.cancelled_at is null
  ) then
    raise exception using errcode = '22023', message = 'Cancel the active booking before closing the slot';
  end if;
  update public.manicure_slots s set is_open = p_is_open where s.id = p_slot_id;
  return true;
end;
$$;

-- PostgreSQL functions default to EXECUTE for PUBLIC; revoke it explicitly.
revoke all on function public.manicure_is_admin(), public.manicure_available_slots(),
  public.manicure_book(uuid, uuid), public.manicure_cancel(uuid),
  public.manicure_admin_add_slot(timestamptz, timestamptz),
  public.manicure_admin_set_slot_open(uuid, boolean) from public, anon, authenticated;
grant execute on function public.manicure_is_admin(), public.manicure_available_slots(),
  public.manicure_book(uuid, uuid), public.manicure_cancel(uuid),
  public.manicure_admin_add_slot(timestamptz, timestamptz),
  public.manicure_admin_set_slot_open(uuid, boolean) to authenticated;

-- Illustrative catalog and future availability. All prices are fictional.
insert into public.manicure_services (name, price_kopecks, duration_minutes) values
 ('Маникюр без покрытия', 120000, 60),
 ('Маникюр с гель-лаком', 200000, 90),
 ('Маникюр с укреплением', 250000, 90)
on conflict (name) do nothing;

-- From tomorrow, 14 days; timezone fixed to Moscow. Reserve the full 90-minute window.
with seed_times as (
  select ((timezone('Europe/Moscow', now())::date + d.day_offset)
    + time '10:00' + (s.slot_number * interval '90 minutes'))
    at time zone 'Europe/Moscow' as start_time
  from generate_series(1,14) as d(day_offset)
  cross join generate_series(0,5) as s(slot_number)
)
insert into public.manicure_slots(starts_at, ends_at)
  select start_time, start_time + interval '90 minutes' from seed_times
  on conflict do nothing;

commit;
