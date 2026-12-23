create table if not exists public.laundry_machines (
  id integer primary key check (id between 1 and 4),
  ends_at timestamptz
);

insert into public.laundry_machines (id)
values (1), (2), (3), (4)
on conflict (id) do nothing;

alter table public.laundry_machines enable row level security;
revoke all on public.laundry_machines from anon, authenticated;
grant select on public.laundry_machines to anon, authenticated;

drop policy if exists "Read laundry status" on public.laundry_machines;
create policy "Read laundry status" on public.laundry_machines
  for select to anon, authenticated using (true);

create or replace function public.set_laundry_machine(
  machine_id integer,
  duration_minutes integer,
  expected_end timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_end timestamptz;
  updated_end timestamptz;
  changed boolean;
begin
  if machine_id is null or machine_id not between 1 and 4
     or duration_minutes is null or duration_minutes not in (0, 15, 30, 45) then
    raise exception 'Invalid machine or duration';
  end if;

  select ends_at into strict current_end
    from public.laundry_machines where id = machine_id for update;

  changed := current_end is not distinct from expected_end
    and (duration_minutes = 0 or current_end is null or current_end <= now());

  if changed then
    updated_end := case when duration_minutes > 0
      then now() + make_interval(mins => duration_minutes)
      else null end;
    update public.laundry_machines set ends_at = updated_end where id = machine_id;
  else
    updated_end := current_end;
  end if;

  return jsonb_build_object('changed', changed, 'ends_at', updated_end);
end;
$$;

revoke all on function public.set_laundry_machine(integer, integer, timestamptz) from public;
grant execute on function public.set_laundry_machine(integer, integer, timestamptz) to anon, authenticated;
