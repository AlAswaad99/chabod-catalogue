-- A worship session can be linked from choir songs: each listed song's page
-- points to it (docs/features/worship-sessions.md). Who may change or read it
-- follows the session's own policies.
alter table public.set_lists
  add column linked_song_ids uuid[] not null default '{}'
  constraint set_lists_links_worship_only check (kind = 'worship' or linked_song_ids = '{}');
