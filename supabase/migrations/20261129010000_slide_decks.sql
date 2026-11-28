-- Saved slide decks, the slide "house style", and background images.
--
-- slide_decks: one row per saved deck. The whole editor state (settings,
-- songs with a snapshot of their lyrics, the hand-edited slide list, style
-- overrides) lives in `doc`, so the deck you presented never changes when a
-- song is corrected later; the editor offers to update instead.
--
-- app_settings: small key/value store; "slide_house_style" is the default
-- look every new deck starts from.
--
-- slide-assets: private bucket for slide background images.
--
-- All of it is admin-only, using the same jwt_role() check as songs.

create table public.slide_decks (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled deck',
  service_date date,
  doc jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index slide_decks_updated_idx on public.slide_decks (updated_at desc);

create trigger slide_decks_set_updated_at
  before update on public.slide_decks
  for each row execute function public.set_updated_at();

alter table public.slide_decks enable row level security;

create policy slide_decks_admin_all on public.slide_decks
  for all to authenticated
  using (public.jwt_role() = 'admin')
  with check (public.jwt_role() = 'admin');

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;

create policy app_settings_admin_all on public.app_settings
  for all to authenticated
  using (public.jwt_role() = 'admin')
  with check (public.jwt_role() = 'admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slide-assets', 'slide-assets', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy slide_assets_admin_select on storage.objects
  for select to authenticated
  using (bucket_id = 'slide-assets' and public.jwt_role() = 'admin');

create policy slide_assets_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'slide-assets' and public.jwt_role() = 'admin');

create policy slide_assets_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'slide-assets' and public.jwt_role() = 'admin');
