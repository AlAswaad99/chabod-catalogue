-- Import keeps unknown "Name: value" lines in Notes. Leaders can't create
-- fields, so it has to exist (docs/features/worship-sessions.md, step 3).
insert into public.metadata_field_definitions (name, type)
select 'Notes', 'text'
where not exists (select 1 from public.metadata_field_definitions where lower(name) = 'notes');
