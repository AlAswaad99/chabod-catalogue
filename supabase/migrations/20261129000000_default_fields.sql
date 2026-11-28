-- "Default" metadata fields: shown with their input on every add/edit song
-- form (and pre-shown on every import draft), in an order admins choose.
-- Other fields stay opt-in per song.

alter table public.metadata_field_definitions
  add column is_default boolean not null default false,
  add column sort_order integer;

-- Start with Key and Time Signature as defaults, if they exist.
with picked as (
  select id, row_number() over (order by case lower(name) when 'key' then 1 else 2 end, name) as rn
  from public.metadata_field_definitions
  where lower(name) in ('key', 'time signature')
)
update public.metadata_field_definitions f
set is_default = true, sort_order = picked.rn
from picked
where f.id = picked.id;
