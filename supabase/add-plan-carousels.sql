-- System Carousels in the Plan.
-- A plan entry now points either to a card (Рилс, YouTube, «Карусель или пост») or to a System Carousel.
-- Safe to run more than once. Nothing is deleted.

alter table public.plan_entries alter column card_id drop not null;

alter table public.plan_entries
  add column if not exists carousel_id uuid references public.carousels(id) on delete cascade;

-- Exactly one of the two in every entry.
alter table public.plan_entries drop constraint if exists plan_entries_one_item;
alter table public.plan_entries
  add constraint plan_entries_one_item check (num_nonnulls(card_id, carousel_id) = 1);

-- One carousel once per week, like a card.
create unique index if not exists plan_entries_unique_carousel_per_week
  on public.plan_entries (plan_week_id, carousel_id)
  where carousel_id is not null;

create index if not exists plan_entries_carousel_idx
  on public.plan_entries (carousel_id);

-- Let the API see the new column right away.
notify pgrst, 'reload schema';
