# Feature plan

Ordered, commit-sized steps for the features chosen after the December 2026 review. Each step is committed on its own once its done-check passes. Steps with a migration need it applied to the hosted project by an account that owns it (the CLI here gets 403), so those steps end with "apply, then verify live".

Order: tests first (later steps change the parser and search), then admin tools (they keep the catalogue clean), then member reading, then services, then recordings.

---

## Phase 0 — Groundwork

### Step 1: Automated tests
- **Touches:** `package.json`, new `vitest.config.ts`, new `src/**/*.test.ts`
- Add Vitest. Cover the riskiest pure code:
  - `lib/bulk-import/parse.ts`: today's `songs.txt` / `songs-import*.txt` as fixtures (titles, numbers, section types, bare `አዝ` repeats, indented responses, lone-title lines, Intro/Outro/Bridge).
  - `lib/search/rank.ts` + `geez.ts`: tiers, Ge'ez variant folding, snippets.
  - `lib/slides/deck-model.ts`: split/merge/move lines, looks, refresh snapshot.
- `npm test` script; ignore `design-reference/` in ESLint so `npm run lint` passes too.
- **Done-check:** `npm test` and `npm run lint` both pass; breaking a parser rule on purpose fails a test.

---

## Phase 1 — Admin tools

### Step 2: Edit as text
- **Touches:** `components/song-form.tsx`, `components/lyrics-editor.tsx`, new `lib/bulk-import/serialize.ts`
- A "Sections / Text" switch above the lyrics in Edit song and Add song. Text mode shows the song in import format (`1.` verses, `አዝ` chorus, bare `አዝ` repeats, indented responses, Intro/Bridge/Outro headings) and parses it back with `parseBulkImportText` on every change, with the same live preview as Import.
- New `songToImportText(sections)`; round-trip tests (`parse(serialize(x)) ≈ x`).
- **Done-check:** replacing a whole song's lyrics is one paste and Save; round-trip tests pass for all 28 current songs (exported from the offline API as fixtures).

### Step 3: Smarter import
- **Touches:** `components/bulk-import.tsx`, new `lib/bulk-import/match.ts`, `app/(app)/admin/import/page.tsx`
- Load the catalogue (number, title, first lyric line) with the import page. For each parsed song, look for a match: same folded title, title contained in the other, or same folded first line.
- A matched song shows "Already in the catalogue as No. 18 ድነት" with a choice: **Skip** · **Give it number N** (renumber the existing song) · **Replace its lyrics** · **Import as new**. Default: renumber if the pasted number differs, else skip.
- "Save all" runs the chosen actions; renumbers go through `setSongNumber` (swap rules unchanged).
- **Done-check:** pasting today's `songs.txt` flags ድነት and ወደቅዱሱ መቅደሱ with no manual checking; tests for `match.ts`.

### Step 4: Bulk renumber
- **Touches:** new migration (`shift_song_numbers` RPC), `lib/actions/songs.ts`, new dialog on the catalogue header's admin menu
- RPC `shift_song_numbers(p_from int, p_to int, p_delta int)`, admin-only, one transaction: move the range to negatives, then to final numbers, so the unique constraint never trips; refuses if any target number is taken outside the range.
- Dialog: "Make room at No. __ for __ songs" and "Move Nos. __–__ by __", with a preview list of before → after.
- **Done-check:** making room for 3 at No. 21 moves 21–28 to 24–31 in one step; a clash is refused with the clashing song named. Apply, then verify live.

### Step 5: Song history, restore and edit conflicts
- **Touches:** new migration (`song_revisions` table + trigger), `lib/actions/songs.ts`, new history drawer from the song's "⋯" menu, new "Recently deleted" admin page
- `song_revisions` (song_id, number, title, lyrics, metadata, action `update|delete`, changed_by, changed_at); a trigger on `songs` saves the old row on every update and delete. Admin-only RLS. Keep the last 50 per song.
- History drawer: list of versions with who/when, preview, **Restore** (saves as a new edit, so it's undoable too).
- Recently deleted: restore with the original number if it's free, else the next free one.
- Edit conflicts: Edit song remembers `updated_at` when opened; saving refuses if the song changed meanwhile ("Changed by someone else at 14:02 — reload or overwrite").
- **Done-check:** edit → restore the earlier version → content matches; delete → restore → the song is back with its content and number; two tabs editing the same song get the conflict message. Apply, then verify live.

### Step 6: Find and replace
- **Touches:** new `app/(app)/admin/replace/page.tsx`, new `lib/actions/replace.ts`
- Search all titles and lyrics for a phrase (exact, or ignoring Ge'ez letter variants), list every hit with context, tick which to change, replace. Each changed song is a normal save, so history (Step 5) covers it.
- **Done-check:** replacing "የማይመረመርር" with "የማይመረመር" fixes all four choruses in one go, and each song's history shows the change.

---

## Phase 2 — Member reading

### Step 7: Search in Latin letters
- **Touches:** new `lib/search/translit.ts`, `lib/search/rank.ts`, offline search
- Transliterate each title and lyric line to Latin once (memoised with the list), keeping a map from Latin positions back to the original so highlights and snippets still point at the Ge'ez text.
- Loose matching on both sides: lowercase, doubled letters collapsed, `q/k`, `ph/f`, `ts/tz/s'`, `e/a` and `i/e` treated alike, apostrophes ignored. A Latin query only uses this path; a Ge'ez query is unchanged.
- Test list: ~20 titles and lines spelled the common Amharic-in-Latin ways (e.g. "kabod yihonal", "egziabher", "tichilaleh"), drafted from usual habits and kept in a fixture members' real spellings can be added to later.
- **Done-check:** "kabod", "kebod", "yemaymeremer", "tichilaleh" each find the right song; the whole spelling fixture passes.

### Step 8: Filters
- **Touches:** `components/catalogue-list.tsx`, new `components/ui/filter-chips.tsx`
- A row of chips under search for the default fields (Key, Time signature): tap → pick one or more values that exist in the catalogue. Works together with search; kept in the URL (`?key=G&time=6/8`); a "Clear" chip.
- **Done-check:** filtering by Key = G with a search term shows only G songs matching it; reloading keeps the filter.

### Step 9: Next / previous song
- **Touches:** `components/song-detail-view.tsx`, new `components/ui/song-pager.tsx`, `app/(app)/(browse)/songs/[id]/page.tsx`, offline page
- Previous/next buttons at the foot of the lyrics and swipe left/right on phones (horizontal swipes only, so scrolling isn't hijacked). Order: catalogue number order by default; set-list order when opened from a set list (`?list=<id>`, Step 10).
- Prefetch the neighbours; works offline from the saved catalogue.
- **Done-check:** swiping through 1 → 28 works on a phone; from a set list it follows the set list and stops at its end.

---

## Phase 3 — Services

### Step 10: Shared set lists
- **Touches:** migration (new `set_lists` table, member read policy for shared lists), deck editor, new `app/(app)/admin/sets/` and `app/(app)/(browse)/sets/` pages, nav, offline sync
- `set_lists` (title, service_date, ordered song ids, `deck_id` nullable, `shared`). Two ways to make one:
  - **From a slide deck:** a "Share with members" switch in the deck editor creates the deck's set list and keeps its song order in step with the deck on every save.
  - **Plain list** (e.g. for a rehearsal): "New set list" → title, date, pick and reorder songs, no slides. "Make slides" turns it into a deck with those songs, linked from then on.
- Members get a "Set lists" tab: upcoming first, then past. A set list page shows the songs in order, each opening the live song (`?list=<id>`), so fixes to a song show up there too.
- Shared set lists are saved for offline reading with the catalogue.
- **Done-check:** an admin shares a deck and makes a plain list; a member account sees both, opens song 1 and swipes through each in order; unsharing hides it; "Make slides" on the plain list opens a deck with its songs. Apply, then verify live.

### Step 11: Stage mode
- **Touches:** new `components/stage-view.tsx`, song "⋯" menu, set list page
- One section per screen, text auto-sized to fill the screen, tap right half / swipe / arrow keys to advance, left to go back; screen kept awake (existing wake lock). Long sections split with `chunk-lines.ts`. From a set list, the last section leads into the next song's title.
- **Done-check:** a whole set list can be led from a phone in stage mode without touching anything but taps.

### Step 12: Telegram bot features
- **Touches:** `supabase/functions/telegram-webhook/index.ts`, new `supabase/functions/telegram-notify/`, migration (`telegram_links.announcements`, default on), set list share action
- Commands, only for chats linked to a current member:
  - `/song 22` or `/song ካቦድ` → the lyrics (split to fit Telegram's message limit), with a link to the song.
  - `/set` → the next shared set list with links.
  - `/stop` / `/start` → turn announcements off / back on.
- Announcements: set lists only, on for everyone by default. "Set list for Sunday 14 Dec is ready" when a set list is first shared (not on later edits). Sent by a new `telegram-notify` function the app calls with a shared secret; paced under Telegram's rate limits.
- **Done-check:** from a linked account, `/song 22` returns its lyrics; an unlinked chat gets "link your number first"; sharing a set list messages linked members once. Deploy both functions, then verify live.

---

## Phase 4 — Recordings

### Step 13: Voice-part recordings
- **Touches:** migration (`song_attachments.part`, default `full`), `components/song-attachments-manager.tsx`, `components/ui/docked-player.tsx`
- Parts: Full · Soprano · Alto · Tenor · Bass · Other. Chosen on upload, editable later.
- The player shows the parts a song has as chips; a member's chosen part is remembered on the device and picked first on every song.
- **Done-check:** a song with Full and Alto recordings plays Alto by default for someone who picked Alto last time. Apply, then verify live.

---

## Decisions

1. **Latin spellings (Step 7):** start from drafted common spellings; members' real spellings get added to the fixture as they come up.
2. **Set lists (Step 10):** both shared slide decks and plain lists with no slides; a plain list can be turned into a deck.
3. **Announcements (Step 12):** set lists only, on by default, `/stop` to turn off. No new-song announcements.
4. **History (Step 5):** keep the last 50 versions per song.
