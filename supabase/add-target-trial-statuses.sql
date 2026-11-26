-- Two new card statuses: "Таргет" and "Пробный режим".
-- They go after every status that already exists, so the current order stays as it is.
insert into public.statuses (title, slug, color, sort_order, is_active, show_on_public)
select v.title, v.slug, v.color, coalesce((select max(sort_order) from public.statuses), 0) + v.offset_order, true, true
from (values
  ('Таргет', 'target', '#db2777', 1),
  ('Пробный режим', 'trial', '#0d9488', 2)
) as v(title, slug, color, offset_order)
on conflict (slug) do nothing;
