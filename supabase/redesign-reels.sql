-- Reels redesign: three states (ready / trial / trash), "published" mark, status date and REF link.
-- Safe to run more than once. Nothing is deleted.

-- 1. New columns on cards.
alter table public.cards add column if not exists published_at timestamptz;
alter table public.cards add column if not exists status_changed_at timestamptz;
alter table public.cards add column if not exists ref_url text;

update public.cards
set status_changed_at = coalesce(archived_at, updated_at, created_at, now())
where status_changed_at is null;

alter table public.cards alter column status_changed_at set default now();

-- The status date updates by itself whenever a card changes status or goes to / leaves the trash.
create or replace function public.cards_touch_status_changed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status_id is distinct from old.status_id or new.is_archived is distinct from old.is_archived then
    new.status_changed_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_cards_status_changed_at on public.cards;
create trigger trg_cards_status_changed_at before update on public.cards
for each row execute function public.cards_touch_status_changed_at();

-- 2. Statuses: only "Готов к публикации" (done) and "Пробный режим" (trial) stay. Trash = is_archived.
insert into public.statuses (title, slug, color, sort_order, is_active, show_on_public)
values ('Пробный режим', 'trial', '#a5713a', 2, true, true)
on conflict (slug) do nothing;

update public.statuses set title = 'Готов к публикации', color = '#4f6a86', sort_order = 1, is_active = true, show_on_public = true where slug = 'done';
update public.statuses set title = 'Пробный режим', color = '#a5713a', sort_order = 2, is_active = true, show_on_public = true where slug = 'trial';

-- 3. Every card with an old status becomes "Готов к публикации".
--    The status date is kept as it was (the trigger is skipped for this one-time move).
alter table public.cards disable trigger trg_cards_status_changed_at;

update public.cards c
set status_id = d.id
from public.statuses d, public.statuses s
where d.slug = 'done'
  and s.id = c.status_id
  and s.slug not in ('done', 'trial', 'archive');

update public.cards c
set archived_from_status_id = d.id
from public.statuses d, public.statuses s
where d.slug = 'done'
  and s.id = c.archived_from_status_id
  and s.slug not in ('done', 'trial', 'archive');

alter table public.cards enable trigger trg_cards_status_changed_at;

-- 4. Old statuses are switched off (kept in the table so history links never break).
update public.statuses
set is_active = false, show_on_public = false
where slug not in ('done', 'trial', 'archive');

create index if not exists idx_cards_published on public.cards (project_key, published_at);
