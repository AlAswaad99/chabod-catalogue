# Worship songs and sessions

Congregational worship, led by a few people, mostly singing songs that aren't the choir's own. This plan extends the catalogue and set lists to cover it.

Each step is committed on its own once its done-check passes. Migrations and function deploys to the hosted project need a go-ahead first.

## Decisions

| Topic | Decision |
|---|---|
| Who | Current members plus a few worship leaders added to the phone list. Nothing is public. |
| Roles | New `leader` role: everything a member can do, plus worship songs and their own sessions. Admins can do everything leaders can. |
| Songs | Mostly Amharic, by other singers, at most a few hundred, pasted from Telegram. |
| Catalogue | A separate Worship tab, numbered W1, W2… Choir numbers don't change. |
| Editing | Any leader can edit any worship song. A leader can delete only songs they added. |
| Details | Worship songs have an optional Singer field and recordings. |
| Sessions | Ordered songs, choir or worship, with a key and short note per song. |
| Session rights | Edited by its creator or an admin. Drafts are hidden from everyone else except admins. |
| Visibility | Everyone signed in sees all songs and shared sessions. |
| Slides | Leaders make and edit slides for their own sessions with the existing looks. |
| Telegram | `/song W3` and `/worship`. No automatic announcements. |
| Order | Songs, sessions, slides, Telegram. No deadline. |

Out of scope: moving a worship song into the choir catalogue, sections within a session, medleys, non-song items, public access.

## Data model

- `allowed_users.role` also allows `leader`.
- `songs.collection` (`choir` | `worship`, default `choir`). The unique number becomes unique per collection.
- `metadata_field_definitions.collection` (null = both). Add `Singer` (text, default, worship only).
- `set_lists.kind` (`choir` | `worship`, default `choir`).
- `set_lists.song_extras` (jsonb): `[{ "key": "", "note": "" }]`, aligned with `song_ids`. A table per entry would mean rewriting deck sync, stage, offline and the bot, so the array stays.

## Permissions (RLS)

Every policy that lists `('admin', 'member')` today must include `leader`, or leaders see an empty app: `songs`, `metadata_field_definitions`, `song_attachments`, the `song-audio` bucket and `set_lists`. Add a SQL helper for "signed in with any role" and use it in all of them.

| Table | Leader may write |
|---|---|
| `songs` | insert and update where `collection = 'worship'`; delete where also `created_by = auth.uid()` |
| `song_attachments`, `song-audio` | only for worship songs (the storage path starts with the song id) |
| `set_lists` | `kind = 'worship'` and `created_by = auth.uid()` |
| `slide_decks` | decks they created |
| `app_settings`, `slide-assets` | read only |

`collection` in the update policy's check stops a leader moving a song into the choir.

---

## Phase 1 — Leaders and worship songs

### Step 1: Role, collection and number safety
- **Touches:** new migration, `lib/auth.ts`, `lib/supabase/middleware.ts`, `components/members-manager.tsx`, `lib/actions/members.ts`, `lib/actions/songs.ts`, every query by song number, `supabase/functions/telegram-webhook`, `types/database.ts`
- Migration: role, `songs.collection`, per-collection unique number, the policies for songs, fields, attachments, audio and shared set lists, and `set_song_number` / `shift_song_numbers` limited to one collection (renumber stays choir only).
- `SessionUser` gets `role`. Members page offers Member / Worship leader / Admin.
- Filter by collection wherever a number is looked up or compared: next free number, "number already used", previous/next song, import matching, renumber page, bot `/song 22`.
- **Done-check:** tests and types pass; a leader account reads everything and can't write a choir song; `/song 22` still works. Migrate, then deploy the app and webhook **before** the first worship song is added (the old bot lookup fails on two songs numbered 22).

### Step 2: Worship tab and song editing
- **Touches:** `components/catalogue-list.tsx`, `ui/song-row.tsx`, `ui/song-pager.tsx`, `song-detail-view.tsx`, `command-palette.tsx`, `song-form.tsx`, `song-attachments-manager.tsx`, `lib/search/filters.ts`, new `lib/song-label.ts`, new `app/(app)/worship/songs/` routes, offline API and page
- Migration: `metadata_field_definitions.collection` and the `Singer` field, added with the forms that hide it from choir songs.
- One `songLabel(collection, number)` helper ("022" / "W3") replaces the scattered `padStart(3, "0")`.
- Choir / Worship tabs in the catalogue, kept in the URL. Opening a worship song keeps the list on Worship. Search, filters, previous/next and offline work per tab; the command palette searches both.
- Leader routes live outside `/admin`. Leaders get Add song in their navigation.
- Numbers are assigned automatically; only admins change one.
- Leaders can't create detail fields or new dropdown options.
- The Singer filter needs a higher value limit than the current 40.
- **Done-check:** a leader adds, edits and deletes their own worship song and uploads a recording; another leader can edit it but not delete it; a member sees it read-only; W1 works offline.

### Step 3: Import for worship songs
- **Touches:** `components/bulk-import.tsx`, `components/import-template.tsx`, `lib/bulk-import/match.ts`, new `app/(app)/worship/import/page.tsx`
- Migration: a `Notes` field, if there isn't one, since leaders can't create it.
- Same Telegram paste and template, saving into Worship. Admins pick the collection; leaders only get Worship.
- Duplicate matching looks at both collections. A match with a choir song offers only Skip or Import as new.
- Unknown "Name: value" lines go to Notes for leaders instead of creating a field.
- **Done-check:** pasting three Telegram messages gives W-numbered songs; pasting one that's already a choir song is flagged.

---

## Phase 2 — Sessions

### Step 4: Worship sessions
- **Touches:** new migration (`kind`, `song_extras`, `set_lists` policies), `lib/set-lists.ts`, `lib/actions/set-lists.ts`, `set-list-editor.tsx`, `slides/song-picker.tsx`, `app/(app)/sets/`, `stage-view.tsx`, `telegram-notify`, offline API
- Set lists page gets a Choir / Worship switch. Leaders create sessions under Worship.
- The picker searches both collections.
- Each entry has an optional key (prefilled from the song's Key) and note, shown on the session page, in stage mode, offline and on the song when opened from the session.
- Sharing a worship session sends no announcement, in the app and in `telegram-notify`.
- A pure function realigns `song_extras` when songs are moved or removed, with tests.
- **Done-check:** a leader builds a session mixing choir and worship songs, shares it, and a member reads it; another leader's draft is invisible; reordering keeps each key and note with its song. Apply, then verify live.

---

## Phase 3 — Slides

### Step 5: Slides for leaders
- **Touches:** new migration (`slide_decks`, `app_settings`, `slide-assets` policies), `slides/deck-editor.tsx`, `slides/look-panel.tsx`, `lib/actions/slide-decks.ts`, `app/api/slides/generate/route.ts`, new `app/(app)/worship/slides/[id]`
- Slides an admin makes for a leader's session belong to the leader, so both can edit them.
- "Make slides" on a leader's own session. Leaders reach only their deck editor; no deck list, no "save as default look", no background upload.
- Deck reorder or removal realigns `song_extras` by song.
- **Done-check:** a leader makes, edits and downloads slides for their session, and can't open an admin's deck. Apply, then verify live.

---

## Phase 4 — Telegram

### Step 6: Bot commands
- **Touches:** `supabase/functions/telegram-webhook`, `_shared/telegram.ts`
- `/song W3` returns a worship song; a text search covers both and labels results. `/worship` returns the next shared session with keys. `/set` stays choir only.
- **Done-check:** from a linked account, `/song W3`, `/worship` and `/set` each return the right thing. Deploy, then verify live.

---

## Shipping

Steps 1–6 go out together, in this order:

1. Apply the migrations (`npx supabase db push --linked`).
2. Push the app.
3. Deploy `telegram-webhook` and `telegram-notify`.

Add the first worship song or session only after all three.

---

## Changes after first use

These replace the decisions above where they differ.

- **Worship songs are hidden.** No catalogue tab; they're also left out of catalogue search, the jump-to menu, the offline song list and the bot's word search. Members reach them through shared sessions. Leaders and admins manage them on `/worship/songs`. This is only about discovery: the database still lets any listed person read them.
- **Choir songs can link to sessions.** A session lists the choir songs that point to it (`set_lists.linked_song_ids`), set in the session editor. The link shows on the song page, the offline copy and the bot's `/song` reply, once the session is shared.
- **Paste from Telegram inside a session.** The songs are imported and added to it. A strong match (shared lyric line) adds the saved song instead of a copy; a title-only match still imports as new unless you choose otherwise.
- **Telegram.** The sign-in code copies on tap and has a copy button. Other messages are formatted, not copiable. `/worship` lists each song with a command that sends its lyrics.

Ship order: apply the migration, push, then deploy `telegram-send-sms`, `telegram-webhook` and `telegram-notify`. Then request one sign-in code to confirm sign-in still works.

---

## Choices made while planning

These weren't discussed; change any that are wrong.

1. Only admins change a W number.
2. Leaders can export worship songs as PDF or text (export is admin-only today).
3. Singer shows only on worship songs.
4. Leaders' imports ignore pasted numbers, and a new dropdown value goes to Notes.
