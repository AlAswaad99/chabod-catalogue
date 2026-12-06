-- Voice-part recordings: each recording is the full choir or one part, so a
-- member can practise their own line. Existing recordings become "full".
alter table public.song_attachments
  add column part text not null default 'full'
  check (part in ('full', 'soprano', 'alto', 'tenor', 'bass', 'other'));
