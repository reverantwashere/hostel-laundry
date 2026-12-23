begin;

create table if not exists public.laundry_machines (
  id integer primary key check (id between 1 and 4),
  ends_at timestamptz
);

alter table public.laundry_machines
  add column if not exists occupied_by uuid references auth.users(id) on delete set null;

insert into public.laundry_machines (id)
values (1), (2), (3), (4)
on conflict (id) do nothing;

create table if not exists public.laundry_waitlist (
  position bigint generated always as identity primary key,
  machine_id integer not null references public.laundry_machines(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  unique (machine_id, user_id)
);

alter table public.laundry_machines enable row level security;
alter table public.laundry_waitlist enable row level security;
drop policy if exists "Read laundry status" on public.laundry_machines;
revoke all on public.laundry_machines, public.laundry_waitlist from public, anon, authenticated;
drop function if exists public.set_laundry_machine(integer, integer, timestamptz);

create or replace function public.laundry_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'server_time', now(),
    'machines', jsonb_agg(jsonb_build_object(
      'id', m.id,
      'ends_at', m.ends_at,
      'mine', coalesce(m.occupied_by = auth.uid(), false),
      'queue_count', q.size,
      'my_position', q.my_position
    ) order by m.id)
  )
  from public.laundry_machines m
  cross join lateral (
    select count(*) as size, min(numbered.place) filter (where numbered.user_id = auth.uid()) as my_position
    from (
      select w.user_id, row_number() over (order by w.position) as place
      from public.laundry_waitlist w where w.machine_id = m.id
    ) numbered
  ) q;
$$;

create or replace function public.laundry_update(
  machine_id integer,
  action text,
  duration_minutes integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  machine public.laundry_machines%rowtype;
  next_user uuid;
  current_time_at_lock timestamptz;
  busy boolean;
begin
  if viewer is null then raise exception 'Sign in to update a machine.'; end if;

  select * into strict machine
    from public.laundry_machines m where m.id = laundry_update.machine_id for update;

  current_time_at_lock := clock_timestamp();
  busy := coalesce(machine.ends_at > current_time_at_lock, false);

  select w.user_id into next_user
    from public.laundry_waitlist w
    where w.machine_id = machine.id order by w.position limit 1;

  case action
    when 'start' then
      if duration_minutes is null or duration_minutes not in (15, 30, 45) then
        raise exception 'Choose 15, 30, or 45 minutes.';
      end if;
      if busy then raise exception 'This machine is already occupied.'; end if;
      if next_user is not null and next_user <> viewer then
        raise exception 'The next person on the waitlist has priority.';
      end if;
      update public.laundry_machines
        set occupied_by = viewer, ends_at = current_time_at_lock + make_interval(mins => duration_minutes)
        where id = machine.id;
      delete from public.laundry_waitlist w where w.machine_id = machine.id and w.user_id = viewer;
    when 'release' then
      if not busy or machine.occupied_by is distinct from viewer then
        raise exception 'Only the current user can end this wash early.';
      end if;
      update public.laundry_machines set occupied_by = null, ends_at = null where id = machine.id;
    when 'join' then
      if not busy and next_user is null then raise exception 'This machine is free to use.'; end if;
      if busy and machine.occupied_by = viewer then raise exception 'You are already using this machine.'; end if;
      insert into public.laundry_waitlist (machine_id, user_id)
        values (machine.id, viewer) on conflict on constraint laundry_waitlist_machine_id_user_id_key do nothing;
    when 'leave' then
      delete from public.laundry_waitlist w where w.machine_id = machine.id and w.user_id = viewer;
    else raise exception 'Unknown laundry action.';
  end case;
end;
$$;

revoke all on function public.laundry_status() from public, anon, authenticated;
grant execute on function public.laundry_status() to anon, authenticated;
revoke all on function public.laundry_update(integer, text, integer) from public, anon, authenticated;
grant execute on function public.laundry_update(integer, text, integer) to authenticated;

commit;
