-- Detail fields can belong to one collection (null = both). Worship songs get
-- a Singer field (docs/features/worship-sessions.md, step 2).
alter table public.metadata_field_definitions
  add column collection text check (collection in ('choir', 'worship'));

-- An existing "Singer" field is left as it is.
insert into public.metadata_field_definitions (name, type, is_default, sort_order, collection)
select 'Singer', 'text', true,
  coalesce((select max(sort_order) from public.metadata_field_definitions), 0) + 1, 'worship'
where not exists (select 1 from public.metadata_field_definitions where lower(name) = 'singer');
