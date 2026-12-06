-- Telegram set-list announcements are on for every linked member by default;
-- /stop in the bot turns them off for that chat and /start turns them on again.

alter table public.telegram_links
  add column announcements boolean not null default true;
