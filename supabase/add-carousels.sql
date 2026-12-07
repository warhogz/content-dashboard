-- Carousels section: Instagram carousels from idea to publication.
-- Adds three new tables and touches nothing that already exists. Safe to run more than once.

-- 1. Statuses of a carousel. Rename, recolor, reorder or add them on the site (Carousels -> "Статусы").
create table if not exists public.carousel_statuses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  color text not null default '#94a3b8',
  sort_order integer not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. The carousels themselves.
create table if not exists public.carousels (
  id uuid primary key default gen_random_uuid(),
  project_key text not null default 'main' check (project_key in ('main', 'mena')),
  number integer not null check (number > 0),
  title text not null,
  project text,
  cover_url text,
  preview_url text,
  slides_count integer check (slides_count is null or slides_count >= 0),
  videos_count integer check (videos_count is null or videos_count >= 0),
  status_id uuid not null references public.carousel_statuses(id) on delete restrict,
  status_changed_at timestamptz not null default now(),
  flags text[] not null default '{}',
  dropbox_url text,
  figma_url text,
  texts_url text,
  instagram_url text,
  designer text,
  copywriter text,
  created_on date not null default current_date,
  ready_at date,
  publish_on date,
  published_at date,
  notes text,
  is_hidden boolean not null default false,
  is_archived boolean not null default false,
  feed_card_id uuid references public.cards(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_key, number)
);

create index if not exists idx_carousels_status on public.carousels (status_id);
create index if not exists idx_carousels_number on public.carousels (project_key, number);

-- 3. Status history: one row per status change.
create table if not exists public.carousel_status_events (
  id uuid primary key default gen_random_uuid(),
  carousel_id uuid not null references public.carousels(id) on delete cascade,
  status_id uuid references public.carousel_statuses(id) on delete set null,
  status_title text not null,
  changed_at timestamptz not null default now()
);

create index if not exists idx_carousel_status_events_carousel on public.carousel_status_events (carousel_id, changed_at desc);

-- updated_at triggers (the function already exists from schema.sql).
drop trigger if exists trg_carousel_statuses_updated_at on public.carousel_statuses;
create trigger trg_carousel_statuses_updated_at before update on public.carousel_statuses
for each row execute function public.set_updated_at();

drop trigger if exists trg_carousels_updated_at on public.carousels;
create trigger trg_carousels_updated_at before update on public.carousels
for each row execute function public.set_updated_at();

-- Access: everyone can read, only signed-in users can change.
alter table public.carousel_statuses enable row level security;
alter table public.carousels enable row level security;
alter table public.carousel_status_events enable row level security;

drop policy if exists "public read carousel statuses" on public.carousel_statuses;
create policy "public read carousel statuses" on public.carousel_statuses for select using (true);
drop policy if exists "authenticated write carousel statuses" on public.carousel_statuses;
create policy "authenticated write carousel statuses" on public.carousel_statuses for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "public read carousels" on public.carousels;
create policy "public read carousels" on public.carousels for select using (true);
drop policy if exists "authenticated write carousels" on public.carousels;
create policy "authenticated write carousels" on public.carousels for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "public read carousel status events" on public.carousel_status_events;
create policy "public read carousel status events" on public.carousel_status_events for select using (true);
drop policy if exists "authenticated write carousel status events" on public.carousel_status_events;
create policy "authenticated write carousel status events" on public.carousel_status_events for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Starting statuses. The slugs ready / published / idea are used by the site's logic, keep them.
insert into public.carousel_statuses (title, slug, color, sort_order)
values
  ('Идея', 'idea', '#94a3b8', 1),
  ('Сбор материалов', 'materials', '#0ea5e9', 2),
  ('Дизайн', 'design', '#8b5cf6', 3),
  ('Нужны тексты', 'texts', '#f59e0b', 4),
  ('На проверке', 'review', '#d946ef', 5),
  ('Правки', 'revisions', '#ef4444', 6),
  ('Готово', 'ready', '#22c55e', 7),
  ('Опубликовано', 'published', '#6366f1', 8)
on conflict (slug) do nothing;

-- Starting carousels (LA). Statuses are approximate, links and covers are left empty on purpose.
insert into public.carousels (project_key, number, title, project, slides_count, videos_count, status_id)
select 'main', v.number, v.title, v.project, v.slides, v.videos, s.id
from (values
  (3, 'Kitchen Verde Alpi', null, 13, 0, 'ready'),
  (4, 'Kitchen Traonyx', null, 12, 0, 'ready'),
  (5, 'Kitchen Warm Timber', null, 9, 0, 'ready'),
  (6, 'The Wave', null, 16, 0, 'ready'),
  (7, 'Gym', null, 12, 0, 'ready'),
  (8, 'Fireplaces', null, 12, 0, 'ready'),
  (9, 'Lounge Violet Stone', 'Florence', 12, 1, 'ready'),
  (10, 'Staircases', null, 11, 0, 'ready'),
  (11, 'Fire Lounge', 'Dona Rosa', 11, 2, 'ready'),
  (12, 'Brass Living Room', null, 12, 2, 'ready'),
  (13, 'White Yacht', null, 11, 1, 'ready'),
  (14, 'Private Cinema', null, 12, 2, 'ready'),
  (15, 'Office Facade', 'Golovinski', 14, 2, 'ready'),
  (16, 'Family Room', 'Dona Rosa', 12, 1, 'review'),
  (17, 'Sunken Lounge', 'Mulholland', 11, 0, 'review'),
  (18, 'Soft Forms', 'Club Villa', 11, 1, 'review')
) as v(number, title, project, slides, videos, status_slug)
join public.carousel_statuses s on s.slug = v.status_slug
on conflict (project_key, number) do nothing;

-- First history entry for the starting carousels.
insert into public.carousel_status_events (carousel_id, status_id, status_title, changed_at)
select c.id, c.status_id, s.title, c.status_changed_at
from public.carousels c
join public.carousel_statuses s on s.id = c.status_id
where not exists (select 1 from public.carousel_status_events e where e.carousel_id = c.id);
