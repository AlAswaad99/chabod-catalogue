"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, ClipboardPaste, Eye, Link2, Plus, Presentation, Trash, X } from "lucide-react";
import { deleteSetList, makeSlidesForSetList, saveSetList } from "@/lib/actions/set-lists";
import { alignedExtras, localIsoDate, type SetListKind, type SetListRow, type SongExtra } from "@/lib/set-lists";
import { songLabel } from "@/lib/song-label";
import { makeId } from "@/components/lyrics-editor";
import type { EditorSong } from "@/lib/slides/load";
import { SongPicker } from "@/components/slides/song-picker";
import { BulkImport, type ImportedSong } from "@/components/bulk-import";
import type { CatalogueSong } from "@/lib/bulk-import/match";
import type { MetadataFieldDefinition } from "@/types/song";
import { useToast } from "@/components/ui/toast";
import { TopBar } from "@/components/ui/top-bar";
import { TextInput } from "@/components/ui/text-input";
import { Button } from "@/components/ui/button";
import { CheckCard } from "@/components/ui/check-card";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";

interface Entry extends SongExtra {
  uid: string;
  songId: string;
}

// Create or edit a set list, or a worship session (a list with a key and note
// per song). A list made from a slide deck takes its songs from the deck, so
// only the rest is edited here.
export function SetListEditor({
  setList,
  kind,
  catalogue,
  deckTitle,
  slidesPath,
  importData,
}: {
  setList: SetListRow | null;
  kind: SetListKind;
  catalogue: EditorSong[];
  deckTitle: string | null;
  /** Where this person edits slide decks. */
  slidesPath: "/admin/slides" | "/worship/slides";
  /** Sessions only: what pasting songs from Telegram needs. */
  importData?: { fieldDefs: MetadataFieldDefinition[]; catalogue: CatalogueSong[]; isAdmin: boolean };
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [title, setTitle] = useState(setList?.title ?? "");
  const [date, setDate] = useState(setList?.service_date ?? localIsoDate());
  const [shared, setShared] = useState(setList?.shared ?? false);
  const [entries, setEntries] = useState<Entry[]>(() => {
    const ids = setList?.song_ids ?? [];
    return alignedExtras(setList?.song_extras, ids.length).map((extra, i) => ({ ...extra, uid: makeId(), songId: ids[i] }));
  });
  const [picking, setPicking] = useState<null | "songs" | "links">(null);
  const [linked, setLinked] = useState<string[]>(setList?.linked_song_ids ?? []);
  const [pasting, setPasting] = useState(false);
  // Songs just pasted, in case the reloaded catalogue isn't here yet.
  const [pasted, setPasted] = useState<ImportedSong[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "slides" | "delete">(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromDeck = !!setList?.deck_id;
  const worship = kind === "worship";
  const noun = worship ? "session" : "set list";
  const listsHref = worship ? "/sets?kind=worship" : "/admin/sets";
  const byId = new Map<string, Pick<EditorSong, "collection" | "number" | "title" | "key">>([
    ...pasted.map((s) => [s.id, s] as const),
    ...catalogue.map((s) => [s.id, s] as const),
  ]);
  const songIds = entries.map((e) => e.songId);

  function touch<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setDirty(true);
      setError(null);
    };
  }

  function move(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= entries.length) return;
    const next = [...entries];
    [next[index], next[to]] = [next[to], next[index]];
    touch(setEntries)(next);
  }

  function setExtra(uid: string, patch: Partial<SongExtra>) {
    touch(setEntries)(entries.map((e) => (e.uid === uid ? { ...e, ...patch } : e)));
  }

  async function save(): Promise<string | null> {
    setError(null);
    const { data, error: err, warning } = await saveSetList({
      id: setList?.id ?? null,
      kind,
      title,
      serviceDate: date,
      songIds,
      extras: entries.map(({ key, note }) => ({ key, note })),
      linkedSongIds: linked,
      shared,
    });
    if (err || !data) {
      setError(err ?? `Couldn't save the ${noun}.`);
      return null;
    }
    setDirty(false);
    showToast(warning ?? (shared && !setList?.shared ? "Saved and shared" : `${worship ? "Session" : "Set list"} saved`));
    return data.id;
  }

  async function handleSave() {
    setBusy("save");
    const id = await save();
    setBusy(null);
    if (!id) return;
    if (!setList) router.replace(worship ? `/worship/sessions/${id}` : `/admin/sets/${id}`);
    else router.refresh();
  }

  async function handleMakeSlides() {
    setBusy("slides");
    const id = dirty || !setList ? await save() : setList.id;
    if (!id) {
      setBusy(null);
      return;
    }
    const { data, error: err } = await makeSlidesForSetList(id);
    if (err || !data) {
      setBusy(null);
      setError(err ?? "Couldn't make the slides.");
      return;
    }
    router.push(`${slidesPath}/${data.deckId}`);
  }

  async function handleDelete() {
    if (!setList) return;
    setBusy("delete");
    const { error: err } = await deleteSetList(setList.id);
    setBusy(null);
    if (err) {
      setError(err);
      return;
    }
    showToast(worship ? "Session deleted" : "Set list deleted");
    router.push(listsHref);
  }

  function addPasted(songs: ImportedSong[]) {
    setPasting(false);
    const added = songs
      .filter((s) => !songIds.includes(s.id))
      .map((s) => ({ uid: makeId(), songId: s.id, key: s.key || (byId.get(s.id)?.key ?? ""), note: "" }));
    if (added.length === 0) return;
    setPasted([...pasted, ...songs]);
    touch(setEntries)([...entries, ...added]);
  }

  if (pasting && importData) {
    return <BulkImport {...importData} initialCollection="worship" session={{ onDone: addPasted }} />;
  }

  if (picking === "links") {
    return (
      <SongPicker
        songs={catalogue.filter((s) => (s.collection ?? "choir") === "choir" && !linked.includes(s.id))}
        inDeck={new Set()}
        title="Link from choir songs"
        emptyLabel="Select choir songs"
        confirmLabel={(n) => `Link ${n} ${n === 1 ? "song" : "songs"}`}
        onCancel={() => setPicking(null)}
        onAdd={(picked) => {
          touch(setLinked)([...linked, ...picked.map((s) => s.id)]);
          setPicking(null);
        }}
      />
    );
  }

  if (picking) {
    return (
      <SongPicker
        songs={catalogue}
        inDeck={new Set(songIds)}
        addedLabel="Added"
        onCancel={() => setPicking(null)}
        onAdd={(picked) => {
          const added = picked.map((s) => ({ uid: makeId(), songId: s.id, key: worship ? (s.key ?? "") : "", note: "" }));
          touch(setEntries)([...entries, ...added]);
          setPicking(null);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={setList ? title.trim() || `Edit ${noun}` : `New ${noun}`} backHref={listsHref} />

      <div className="w-full flex-1 space-y-8 px-5 py-5 desktop:mx-auto desktop:max-w-[720px]">
        <section className="space-y-3">
          <TextInput label="Title" value={title} onChange={(e) => touch(setTitle)(e.target.value)} placeholder={worship ? "e.g. Sunday Worship" : "e.g. Sunday Service"} compact />
          <TextInput type="date" label="Date" value={date} onChange={(e) => touch(setDate)(e.target.value)} compact className="w-[180px]" />
          <CheckCard
            checked={shared}
            onChange={touch(setShared)}
            label="Share with members"
            description={
              worship
                ? "Everyone sees it under Set lists, Worship. No message is sent."
                : setList?.announced_at
                  ? "Members see it under Set lists."
                  : "Members see it under Set lists. Linked members get a Telegram message when it's first shared."
            }
          />
        </section>

        <section className="space-y-3">
          <p className="type-section-label">
            Songs · {entries.length}
          </p>
          {fromDeck && (
            <p className="type-meta">
              These follow the slide deck{deckTitle ? ` “${deckTitle}”` : ""}: change the songs or their order there and save
              the deck.
            </p>
          )}
          {entries.length === 0 && <p className="type-body text-muted-foreground">No songs yet.</p>}
          <ol className="divide-y divide-rule rounded-md border border-rule empty:hidden">
            {entries.map((entry, index) => {
              const song = byId.get(entry.songId);
              return (
                <li key={entry.uid} className="space-y-2 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="type-mono w-6 shrink-0 text-muted-foreground">{index + 1}</span>
                    <span className="type-mono shrink-0 text-brand">{song ? songLabel(song.collection, song.number) : "—"}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{song?.title ?? "Deleted song"}</span>
                    {!fromDeck && (
                      <span className="flex shrink-0 items-center">
                        <Button variant="icon" icon={ArrowUp} className="size-9" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)} />
                        <Button
                          variant="icon"
                          icon={ArrowDown}
                          className="size-9"
                          aria-label="Move down"
                          disabled={index === entries.length - 1}
                          onClick={() => move(index, 1)}
                        />
                        <Button
                          variant="icon"
                          icon={X}
                          className="size-9"
                          aria-label="Remove"
                          onClick={() => touch(setEntries)(entries.filter((e) => e.uid !== entry.uid))}
                        />
                      </span>
                    )}
                  </div>
                  {worship && (
                    <div className="flex gap-2 pl-8">
                      <div className="w-20 shrink-0">
                        <TextInput
                          aria-label={`Key for ${song?.title ?? "this song"}`}
                          placeholder="Key"
                          value={entry.key}
                          maxLength={20}
                          onChange={(e) => setExtra(entry.uid, { key: e.target.value })}
                          compact
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <TextInput
                          aria-label={`Note for ${song?.title ?? "this song"}`}
                          placeholder="Note"
                          value={entry.note}
                          maxLength={200}
                          onChange={(e) => setExtra(entry.uid, { note: e.target.value })}
                          compact
                        />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {fromDeck ? (
            <Button variant="secondary" icon={Presentation} href={`${slidesPath}/${setList!.deck_id}`}>
              Open the slides
            </Button>
          ) : (
            <>
              <Button variant="secondary" icon={Plus} onClick={() => setPicking("songs")}>
                Add songs
              </Button>
              {importData && (
                <Button variant="secondary" icon={ClipboardPaste} onClick={() => setPasting(true)}>
                  Paste from Telegram
                </Button>
              )}
            </>
          )}
        </section>

        {worship && (
          <section className="space-y-3">
            <p className="type-section-label">Linked choir songs · {linked.length}</p>
            <p className="type-meta">Optional. Each of these songs&apos; pages gets a link to this session.</p>
            <ul className="divide-y divide-rule rounded-md border border-rule empty:hidden">
              {linked.map((songId) => {
                const song = byId.get(songId);
                return (
                  <li key={songId} className="flex items-center gap-2 px-3 py-1">
                    <span className="type-mono shrink-0 text-brand">{song ? songLabel(song.collection, song.number) : "—"}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{song?.title ?? "Deleted song"}</span>
                    <Button
                      variant="icon"
                      icon={X}
                      className="size-9"
                      aria-label={`Unlink ${song?.title ?? "this song"}`}
                      onClick={() => touch(setLinked)(linked.filter((id) => id !== songId))}
                    />
                  </li>
                );
              })}
            </ul>
            <Button variant="secondary" icon={Link2} onClick={() => setPicking("links")}>
              Link a choir song
            </Button>
          </section>
        )}

        <section className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-4">
          {!fromDeck && (
            <Button variant="text" icon={Presentation} onClick={handleMakeSlides} disabled={!!busy || entries.length === 0}>
              {busy === "slides" ? "Making slides…" : "Make slides"}
            </Button>
          )}
          {setList && (
            <Button variant="text" icon={Eye} href={`/sets/${setList.id}`}>
              View as a member
            </Button>
          )}
          {setList &&
            (confirmDelete ? (
              <span className="flex items-center gap-3">
                <span className="type-meta">Delete this {noun}?</span>
                <Button variant="text" className="text-danger" onClick={handleDelete} disabled={!!busy}>
                  Delete
                </Button>
                <Button variant="text" className="text-muted-foreground" onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
              </span>
            ) : (
              <Button variant="text" icon={Trash} className="text-danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            ))}
        </section>

        {error && <p className="type-body text-danger">{error}</p>}
      </div>

      <StickyFooterAction>
        <div className="desktop:mx-auto desktop:max-w-[720px]">
          <Button icon={Check} onClick={handleSave} disabled={!!busy}>
            {busy === "save" ? "Saving…" : setList ? `Save ${noun}` : `Create ${noun}`}
          </Button>
        </div>
      </StickyFooterAction>
    </div>
  );
}
