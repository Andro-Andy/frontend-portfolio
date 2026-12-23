-- Run only against a disposable test DB with schema.sql installed.
-- Simulates JWT claims using SET ROLE, never requires access to real accounts.
-- All fixture data is rolled back; the assertions abort on failure.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','client1@example.invalid'),
 ('10000000-0000-4000-8000-000000000002','client2@example.invalid'),
 ('10000000-0000-4000-8000-000000000003','admin@example.invalid');
insert into public.manicure_admin_users(user_id) values ('10000000-0000-4000-8000-000000000003');
insert into public.manicure_services(id,name,price_kopecks,duration_minutes) values
 ('20000000-0000-4000-8000-000000000001','Тестовая услуга',100000,90),
 ('20000000-0000-4000-8000-000000000002','Неактивная тестовая услуга',100000,60);
update public.manicure_services set is_active=false where id='20000000-0000-4000-8000-000000000002';
insert into public.manicure_slots(id,starts_at,ends_at,is_open) values
 ('30000000-0000-4000-8000-000000000001','2099-01-01T10:00:00Z','2099-01-01T11:30:00Z',true),
 ('30000000-0000-4000-8000-000000000002','2099-01-01T11:30:00Z','2099-01-01T13:00:00Z',false),
 ('30000000-0000-4000-8000-000000000003','2000-01-01T10:00:00Z','2000-01-01T11:30:00Z',true);

-- Anonymous clients have neither direct SELECT access nor RPC execution.
set local role anon;
do $$ begin
  begin perform * from public.manicure_bookings; raise exception 'anon booking read was allowed';
  exception when insufficient_privilege then null; end;
  begin perform * from public.manicure_available_slots(); raise exception 'anon availability RPC was allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.manicure_is_admin(); raise exception 'anon admin RPC was allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Authenticated client #1 can view metadata and book only through the RPC.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","email":"client1@example.invalid","role":"authenticated"}',true);
do $$
declare booking_id uuid;
begin
  if public.manicure_is_admin() then raise exception 'client became admin'; end if;
  if not exists(select 1 from public.manicure_available_slots() where id='30000000-0000-4000-8000-000000000001') then raise exception 'free slot missing'; end if;
  if exists(select 1 from public.manicure_available_slots() where id in ('30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003')) then raise exception 'closed or expired slot advertised'; end if;
  -- No direct write or admin elevation, even on purportedly own data.
  begin insert into public.manicure_bookings(user_id,service_id,slot_id,customer_email) values ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','fake@example.invalid'); raise exception 'direct INSERT allowed';
  exception when insufficient_privilege then null; end;
  begin insert into public.manicure_admin_users(user_id) values ('10000000-0000-4000-8000-000000000001'); raise exception 'self promotion allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.manicure_admin_add_slot('2099-01-02T10:00:00Z','2099-01-02T11:30:00Z'); raise exception 'non-admin created slot';
  exception when insufficient_privilege then null; end;
  begin perform public.manicure_admin_set_slot_open('30000000-0000-4000-8000-000000000002',true); raise exception 'non-admin opened slot';
  exception when insufficient_privilege then null; end;
  begin perform public.manicure_book('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002'); raise exception 'closed-slot booking allowed';
  exception when invalid_parameter_value then null; end;
  begin perform public.manicure_book('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003'); raise exception 'past-slot booking allowed';
  exception when invalid_parameter_value then null; end;
  begin perform public.manicure_book('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001'); raise exception 'inactive-service booking allowed';
  exception when invalid_parameter_value then null; end;
  booking_id := public.manicure_book('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
  perform set_config('manicure_test.first_booking',booking_id::text,true);
  if not exists(select 1 from public.manicure_bookings b where b.id=booking_id and b.user_id=auth.uid() and b.customer_email='client1@example.invalid') then raise exception 'own booking not visible or user/email incorrect'; end if;
  if exists(select 1 from public.manicure_available_slots() where id='30000000-0000-4000-8000-000000000001') then raise exception 'booked slot advertised'; end if;
  begin update public.manicure_bookings set cancelled_at=now() where id=booking_id; raise exception 'direct UPDATE allowed';
  exception when insufficient_privilege then null; end;
  begin delete from public.manicure_bookings where id=booking_id; raise exception 'direct DELETE allowed';
  exception when insufficient_privilege then null; end;
end $$;

-- Client #2 cannot see or cancel client #1's booking, nor book the same slot.
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","email":"client2@example.invalid","role":"authenticated"}',true);
do $$
declare first_id uuid := current_setting('manicure_test.first_booking')::uuid;
begin
  if exists(select 1 from public.manicure_bookings where id=first_id) then raise exception 'RLS exposed other client'; end if;
  if public.manicure_cancel(first_id) then raise exception 'cross-client cancellation allowed'; end if;
  begin perform public.manicure_book('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'); raise exception 'duplicate booking allowed';
  exception when unique_violation then null; end;
end $$;

-- Admin can see a booking but cannot close the occupied slot or create overlapping windows.
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","email":"admin@example.invalid","role":"authenticated"}',true);
do $$
begin
  if not public.manicure_is_admin() then raise exception 'admin permission missing'; end if;
  if not exists(select 1 from public.manicure_bookings where id=current_setting('manicure_test.first_booking')::uuid) then raise exception 'admin cannot see booking'; end if;
  begin perform public.manicure_admin_set_slot_open('30000000-0000-4000-8000-000000000001',false); raise exception 'occupied slot was closed';
  exception when invalid_parameter_value then null; end;
  begin perform public.manicure_admin_add_slot('2099-01-01T10:30:00Z','2099-01-01T12:00:00Z'); raise exception 'overlap allowed';
  exception when exclusion_violation then null; end;
  begin perform public.manicure_admin_add_slot('2099-01-02T10:00:00Z','2099-01-02T11:00:00Z'); raise exception 'invalid window length allowed';
  exception when invalid_parameter_value then null; end;
  if not public.manicure_admin_set_slot_open('30000000-0000-4000-8000-000000000002',true) then raise exception 'admin failed to open slot'; end if;
  perform public.manicure_admin_add_slot('2099-01-02T10:00:00Z','2099-01-02T11:30:00Z');
end $$;

-- Owner cancellation releases the slot; historical record remains private.
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","email":"client1@example.invalid","role":"authenticated"}',true);
do $$ begin
  if not public.manicure_cancel(current_setting('manicure_test.first_booking')::uuid) then raise exception 'owner cancel failed'; end if;
  if public.manicure_cancel(current_setting('manicure_test.first_booking')::uuid) then raise exception 'second cancellation should be false'; end if;
  if not exists(select 1 from public.manicure_available_slots() where id='30000000-0000-4000-8000-000000000001') then raise exception 'cancellation did not release slot'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","email":"client2@example.invalid","role":"authenticated"}',true);
do $$
declare second_id uuid;
begin
  second_id := public.manicure_book('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001');
  perform set_config('manicure_test.second_booking',second_id::text,true);
  if not exists(select 1 from public.manicure_bookings where id=second_id and cancelled_at is null) then raise exception 'rebook failed'; end if;
  if exists(select 1 from public.manicure_bookings where id=current_setting('manicure_test.first_booking')::uuid) then raise exception 'RLS exposed canceled historical booking'; end if;
end $$;

select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003","email":"admin@example.invalid","role":"authenticated"}',true);
do $$ begin
  if not public.manicure_cancel(current_setting('manicure_test.second_booking')::uuid) then raise exception 'admin cancellation failed'; end if;
  if not public.manicure_admin_set_slot_open('30000000-0000-4000-8000-000000000001',false) then raise exception 'admin closing failed'; end if;
  if exists(select 1 from public.manicure_available_slots() where id='30000000-0000-4000-8000-000000000001') then raise exception 'closed slot still advertised'; end if;
end $$;
reset role;
-- Ensure constraints still protect rows independently of RPC.
do $$ begin
  if not exists(select 1 from pg_indexes where schemaname='public' and indexname='manicure_one_active_booking_per_slot' and indexdef ilike '%unique%where%cancelled_at is null%') then raise exception 'partial unique index missing'; end if;
  if not exists(select 1 from pg_constraint where conname='manicure_slots_no_overlap' and contype='x') then raise exception 'exclusion constraint missing'; end if;
end $$;
rollback;
