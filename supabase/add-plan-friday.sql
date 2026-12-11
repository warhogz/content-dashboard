-- Friday in the Plan: days are Monday–Friday now.
-- Safe to run more than once. Nothing is deleted.

do $$
declare
  item record;
begin
  -- Drop the old «monday–thursday» check, whatever its name.
  for item in
    select conname
    from pg_constraint
    where conrelid = 'public.plan_entries'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%day_key%'
  loop
    execute format('alter table public.plan_entries drop constraint %I', item.conname);
  end loop;
end $$;

alter table public.plan_entries
  add constraint plan_entries_day_key_check
  check (day_key in ('monday', 'tuesday', 'wednesday', 'thursday', 'friday'));

notify pgrst, 'reload schema';
