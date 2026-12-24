begin;

create table if not exists public.laundry_machines (
  id integer primary key check (id between 1 and 4),
  ends_at timestamptz
);

alter table public.laundry_machines
  add column if not exists occupied_by uuid references auth.users(id) on delete set null;

insert into public.laundry_machines (id)
values (1), (2), (3)
on conflict (id) do nothing;

create table if not exists public.laundry_waitlist (
  position bigint generated always as identity primary key,
  machine_id integer not null references public.laundry_machines(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  unique (machine_id, user_id)
);

alter table public.laundry_waitlist
  add column if not exists joined_at timestamptz not null default clock_timestamp();

alter table public.laundry_machines enable row level security;
alter table public.laundry_waitlist enable row level security;
drop policy if exists "Read laundry status" on public.laundry_machines;
revoke all on public.laundry_machines, public.laundry_waitlist from public, anon, authenticated;
drop function if exists public.set_laundry_machine(integer, integer, timestamptz);

-- Call while holding the machine row lock. Carry the previous deadline
-- forward so expired turns are skipped even if no browser was polling.
create or replace function public.expire_laundry_turns(machine_id integer, checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  available_since timestamptz;
  head public.laundry_waitlist%rowtype;
  deadline timestamptz;
begin
  select m.ends_at into available_since
    from public.laundry_machines m where m.id = machine_id;
  if available_since > checked_at then return; end if;

  loop
    select w.* into head from public.laundry_waitlist w
      where w.machine_id = expire_laundry_turns.machine_id order by w.position limit 1;
    exit when not found;
    deadline := greatest(available_since, head.joined_at) + interval '7 minutes';
    exit when deadline > checked_at;
    delete from public.laundry_waitlist where position = head.position;
    available_since := deadline;
    update public.laundry_machines set ends_at = available_since where id = machine_id;
  end loop;
end;
$$;

revoke all on function public.expire_laundry_turns(integer, timestamptz) from public, anon, authenticated;

create or replace function public.laundry_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  machine_id integer;
  checked_at timestamptz := clock_timestamp();
  result jsonb;
begin
  for machine_id in
    select m.id from public.laundry_machines m
    join lateral (
      select w.joined_at from public.laundry_waitlist w where w.machine_id = m.id
        order by w.position limit 1
    ) head on true
    where greatest(m.ends_at, head.joined_at) + interval '7 minutes' <= checked_at
    order by m.id for update of m
  loop
    perform public.expire_laundry_turns(machine_id, clock_timestamp());
  end loop;

  select jsonb_build_object(
    'server_time', checked_at,
    'machines', jsonb_agg(jsonb_build_object(
      'id', m.id,
      'ends_at', m.ends_at,
      'mine', coalesce(m.occupied_by = auth.uid(), false),
      'occupied_by_name', case when auth.uid() is not null and owner.id is not null
        then coalesce(nullif(btrim(left(owner.raw_user_meta_data->>'display_name', 40)), ''), 'Resident') end,
      'queue_names', case when auth.uid() is null then '[]'::jsonb
        else coalesce(q.names, '[]'::jsonb) end,
      'queue_count', q.size,
      'my_position', q.my_position,
      'claim_until', case when q.size > 0 and (m.ends_at is null or m.ends_at <= checked_at)
        then greatest(m.ends_at, q.head_joined_at) + interval '7 minutes' end
    ) order by m.id)
  ) into result
  from public.laundry_machines m
  left join auth.users owner on owner.id = m.occupied_by
  cross join lateral (
    select count(*) as size,
      min(numbered.place) filter (where numbered.user_id = auth.uid()) as my_position,
      min(numbered.joined_at) filter (where numbered.place = 1) as head_joined_at,
      jsonb_agg(numbered.username order by numbered.place) as names
    from (
      select w.user_id, w.joined_at,
        coalesce(nullif(btrim(left(u.raw_user_meta_data->>'display_name', 40)), ''), 'Resident') as username,
        row_number() over (order by w.position) as place
      from public.laundry_waitlist w
      left join auth.users u on u.id = w.user_id
      where w.machine_id = m.id
    ) numbered
  ) q;
  return result;
end;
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

  perform public.expire_laundry_turns(machine.id, current_time_at_lock);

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
    when 'extend' then
      if machine.occupied_by is distinct from viewer then
        raise exception 'Only the current user can extend this wash.';
      end if;
      if machine.ends_at is null or machine.ends_at <= current_time_at_lock then
        raise exception 'This machine is already free.';
      end if;
      if current_time_at_lock <= machine.ends_at - interval '5 minutes' then
        raise exception 'The extension window has not opened.';
      end if;
      update public.laundry_machines
        set ends_at = machine.ends_at + interval '10 minutes'
        where id = machine.id;
    when 'release' then
      if not busy or machine.occupied_by is distinct from viewer then
        raise exception 'Only the current user can end this wash early.';
      end if;
      update public.laundry_machines set occupied_by = null, ends_at = current_time_at_lock where id = machine.id;
    when 'join' then
      if not busy and next_user is null then raise exception 'This machine is free to use.'; end if;
      if busy and machine.occupied_by = viewer then raise exception 'You are already using this machine.'; end if;
      insert into public.laundry_waitlist (machine_id, user_id)
        values (machine.id, viewer) on conflict on constraint laundry_waitlist_machine_id_user_id_key do nothing;
    when 'leave' then
      delete from public.laundry_waitlist w where w.machine_id = machine.id and w.user_id = viewer;
      if not busy and next_user = viewer then
        update public.laundry_machines set ends_at = current_time_at_lock where id = machine.id;
      end if;
    else raise exception 'Unknown laundry action.';
  end case;
end;
$$;

revoke all on function public.laundry_status() from public, anon, authenticated;
grant execute on function public.laundry_status() to anon, authenticated;
revoke all on function public.laundry_update(integer, text, integer) from public, anon, authenticated;
grant execute on function public.laundry_update(integer, text, integer) to authenticated;

commit;
