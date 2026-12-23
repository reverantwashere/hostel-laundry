-- Administrative reset for the Hostel Laundry project.
-- Run this in the Supabase SQL Editor (or with a service-role connection).
-- It clears the waitlist and resets every machine to free.

begin;

-- Reset all washing machines to free.
update public.laundry_machines
   set ends_at = null,
       occupied_by = null;

-- Clear any leftover waitlist entries.
delete from public.laundry_waitlist;

commit;
