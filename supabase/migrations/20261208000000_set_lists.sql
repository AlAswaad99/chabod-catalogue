-- Set lists: an ordered list of songs for a service or rehearsal that admins
-- can share with members. Either made from a slide deck (deck_id set; the
-- song order follows the deck on every deck save) or made by hand (deck_id
-- null until "Make slides" creates a deck for it).
--
-- Members read only shared lists; songs are referenced by id, so a member
-- always reads the current version of each song. announced_at records the
-- first time a list was shared, so the Telegram announcement goes out once.

create table public.set_lists (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Set list',
  service_date date,
  song_ids uuid[] not null default '{}',
  deck_id uuid unique references public.slide_decks (id) on delete set null,
  shared boolean not null default false,
  announced_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index set_lists_service_date_idx on public.set_lists (service_date);

create trigger set_lists_set_updated_at
  before update on public.set_lists
  for each row execute function public.set_updated_at();

alter table public.set_lists enable row level security;

create policy set_lists_admin_all on public.set_lists
  for all to authenticated
  using (public.jwt_role() = 'admin')
  with check (public.jwt_role() = 'admin');

create policy set_lists_member_select on public.set_lists
  for select to authenticated
  using (shared and public.jwt_role() = 'member');
