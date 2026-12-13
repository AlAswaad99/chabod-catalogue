"use client";

import { useEffect, useRef, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Link2, Merge, Plus, Undo2, X } from "lucide-react";
import { parseBulkImportText, type ParsedSongDraft } from "@/lib/bulk-import/parse";
import { createOrGetMetadataField, addOptionToField } from "@/lib/actions/metadata-fields";
import { replaceSongLyrics, saveSong, setSongNumber } from "@/lib/actions/songs";
import {
  allowedChoices,
  defaultChoice,
  findMatch,
  type CatalogueSong,
  type MatchChoice,
  type SongMatch,
} from "@/lib/bulk-import/match";
import { keepToExistingFields } from "@/lib/bulk-import/existing-fields";
import { songNumberText } from "@/lib/song-label";
import { useToast } from "@/components/ui/toast";
import { ImportTemplate } from "@/components/import-template";
import { TopBar } from "@/components/ui/top-bar";
import { TextArea, TextInput, Select } from "@/components/ui/text-input";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";
import {
  LyricsEditor,
  itemsFromSections,
  itemsToSections,
  makeId,
  type LyricsItem,
} from "@/components/lyrics-editor";
import type { MetadataFieldDefinition, MetadataFieldType, SongCollection } from "@/types/song";
import { defaultFieldsInOrder, fieldsFor } from "@/lib/fields";

// ───────────────────────── types ─────────────────────────

interface Detail {
  key: string;
  fieldName: string;
  fieldType: MetadataFieldType;
  value: string;
}

interface DraftState {
  title: string;
  titleIsGuess: boolean;
  items: LyricsItem[];
  details: Detail[];
  /** Blank = "highest number + 1" at save time. */
  numberInput: string;
  /** The number came from a "No. N" line in the paste (not typed). If that
   *  number is taken, the song quietly gets the next free one instead. */
  numberFromPaste: boolean;
}

type EntryStatus =
  | { kind: "pending" }
  /** Done: added, renumbered, lyrics replaced, or left as it is. `message` says which. */
  | { kind: "saved"; id: string; collection: SongCollection; number: number; message: string }
  | { kind: "discarded" };

interface Entry {
  key: string;
  /** The raw pasted block this draft was last read from (blank once built by hand). */
  baseRaw: string;
  draft: DraftState;
  /** True once the user has changed anything in the editor. */
  edited: boolean;
  /** The pasted text for this draft changed after it was edited — waiting for a decision. */
  pendingRaw: ParsedSongDraft | null;
  status: EntryStatus;
  saving: boolean;
  error: string | null;
  /** The catalogue song this paste looks like, found when it was read. */
  match: SongMatch | null;
  /** What to do about the match; null = the default for it. */
  choice: MatchChoice | null;
}

/** What reading a paste depends on. */
interface ImportContext {
  catalogue: CatalogueSong[];
  collection: SongCollection;
  isAdmin: boolean;
  fieldDefs: MetadataFieldDefinition[];
}

interface SongNumber {
  id: string;
  collection: SongCollection;
  number: number;
  title: string;
}

const FIELD_TYPE_OPTIONS: { value: MetadataFieldType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "single_select", label: "Single-select" },
  { value: "multi_select", label: "Multi-select" },
];

const MAX_NUMBER = 9999;

// ───────────────────────── helpers ─────────────────────────

const parsePaste = (text: string, ctx: ImportContext) =>
  parseBulkImportText(
    text,
    ctx.fieldDefs.map((f) => ({ name: f.name, type: f.type })),
  );

// Only admins choose numbers; anyone else's songs take the next free one.
function toDraftState(p: ParsedSongDraft, ctx: ImportContext): DraftState {
  const guesses = ctx.isAdmin ? p.metadataGuesses : keepToExistingFields(p.metadataGuesses, ctx.fieldDefs);
  const pastedNumber = ctx.isAdmin ? p.number : null;
  return {
    title: p.title,
    titleIsGuess: p.titleIsGuess,
    items: itemsFromSections(p.lyrics),
    details: guesses.map((g) => ({
      key: makeId(),
      fieldName: g.fieldName,
      fieldType: g.fieldType,
      value: g.value,
    })),
    numberInput: pastedNumber !== null ? String(pastedNumber) : "",
    numberFromPaste: pastedNumber !== null,
  };
}

function newEntry(p: ParsedSongDraft, ctx: ImportContext, key?: string, status?: EntryStatus): Entry {
  return {
    match: findMatch(p, ctx.catalogue, ctx.collection),
    choice: null,
    key: key ?? makeId(),
    baseRaw: p.rawBlock,
    draft: toDraftState(p, ctx),
    edited: false,
    pendingRaw: null,
    status: status ?? { kind: "pending" },
    saving: false,
    error: null,
  };
}

// Matches freshly parsed drafts to the existing entries by position. Untouched
// drafts follow the pasted text; ones the user has edited are never overwritten
// silently — they get a `pendingRaw` and the editor asks first.
function reconcile(prev: Entry[], parsed: ParsedSongDraft[], ctx: ImportContext): Entry[] {
  const next: Entry[] = [];
  parsed.forEach((p, i) => {
    const e = prev[i];
    if (!e) next.push(newEntry(p, ctx));
    else if (e.status.kind === "saved") next.push(e);
    else if (e.baseRaw === p.rawBlock) next.push(e.pendingRaw ? { ...e, pendingRaw: null } : e);
    else if (!e.edited) next.push(newEntry(p, ctx, e.key, e.status));
    else next.push({ ...e, pendingRaw: p });
  });
  // Text that was deleted from the paste: keep anything saved or hand-edited.
  for (let i = parsed.length; i < prev.length; i++) {
    if (prev[i].status.kind === "saved" || prev[i].edited) next.push(prev[i]);
  }
  return next;
}

function numberOf(input: string): number | null {
  const t = input.trim();
  return /^\d+$/.test(t) ? parseInt(t, 10) : null;
}

function firstLine(text: string): string {
  return (text.split("\n").find((l) => l.trim() !== "") ?? "").trim();
}

// Creates/reuses each detail's field, then saves the song. Sequential so a
// field created for one draft is reused by the next.
async function commitDraft(
  draft: DraftState,
  number: number | undefined,
  { collection, isAdmin }: ImportContext,
): Promise<{ id: string | null; number: number | null; error: string | null }> {
  const metadata: Record<string, string | string[]> = {};

  for (const detail of draft.details) {
    const value = detail.value.trim();
    if (!value) continue;

    const isSelect = detail.fieldType === "single_select" || detail.fieldType === "multi_select";
    const { data: field, error } = await createOrGetMetadataField({
      name: detail.fieldName,
      type: detail.fieldType,
      options: isSelect ? [value] : [],
    });
    if (error || !field) {
      return { id: null, number: null, error: error ?? `Couldn't create field "${detail.fieldName}".` };
    }

    if (field.collection && field.collection !== collection) {
      return { id: null, number: null, error: `“${field.name}” is only for ${field.collection} songs; clear it on this one.` };
    }

    // The field may already exist with a different type than the guess.
    if (isAdmin && (field.type === "single_select" || field.type === "multi_select")) {
      if (!field.options.some((o) => o.toLowerCase() === value.toLowerCase())) {
        const { error: optionError } = await addOptionToField(field.id, value);
        if (optionError) return { id: null, number: null, error: optionError };
      }
    }
    metadata[field.id] = field.type === "multi_select" ? [value] : value;
  }

  const { data, error } = await saveSong({
    collection,
    title: draft.title.trim(),
    lyrics: itemsToSections(draft.items),
    metadata,
    number,
  });
  if (error || !data) return { id: null, number: null, error: error ?? "Couldn't save song." };
  return { id: data.id, number: data.number, error: null };
}

// ───────────────────────── details editor ─────────────────────────

function DetailsEditor({
  details,
  fieldDefs,
  isAdmin,
  onChange,
}: {
  details: Detail[];
  fieldDefs: MetadataFieldDefinition[];
  isAdmin: boolean;
  onChange: (details: Detail[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<MetadataFieldType>("text");
  const [addError, setAddError] = useState<string | null>(null);

  const defByName = (name: string) => fieldDefs.find((f) => f.name.toLowerCase() === name.trim().toLowerCase());
  const matched = defByName(newName);

  // Default fields are always listed first (empty until filled; empty values
  // aren't saved). A detail guessed from the paste fills its default row.
  const defaults = defaultFieldsInOrder(fieldDefs);
  const defaultNames = new Set(defaults.map((f) => f.name.toLowerCase()));
  const rows: (Detail & { isDefault: boolean })[] = [
    ...defaults.map((def) => {
      const existing = details.find((d) => d.fieldName.toLowerCase() === def.name.toLowerCase());
      return existing
        ? { ...existing, isDefault: true }
        : { key: `default-${def.id}`, fieldName: def.name, fieldType: def.type, value: "", isDefault: true };
    }),
    ...details.filter((d) => !defaultNames.has(d.fieldName.toLowerCase())).map((d) => ({ ...d, isDefault: false })),
  ];

  function addDetail() {
    const name = newName.trim();
    if (!name) {
      setAddError("Enter a field name.");
      return;
    }
    if (!isAdmin && !matched) {
      setAddError("Pick an existing field. Only an admin can create one.");
      return;
    }
    if (rows.some((d) => d.fieldName.toLowerCase() === name.toLowerCase())) {
      setAddError(`“${name}” is already on this song.`);
      return;
    }
    onChange([...details, { key: makeId(), fieldName: matched?.name ?? name, fieldType: matched?.type ?? newType, value: "" }]);
    setAdding(false);
    setNewName("");
    setAddError(null);
  }

  return (
    <section className="space-y-3">
      <p className="type-section-label">Details</p>

      {rows.length === 0 && !adding && (
        <p className="type-meta">No details detected. Lines like “Key: G” under the title add them.</p>
      )}

      {rows.map((d) => {
        const def = defByName(d.fieldName);
        const type = def?.type ?? d.fieldType;
        const isSelect = type === "single_select" || type === "multi_select";
        const options = def ? def.options : [];
        const choices = options.includes(d.value) || d.value === "" ? options : [...options, d.value];
        const setValue = (value: string) =>
          details.some((x) => x.key === d.key)
            ? onChange(details.map((x) => (x.key === d.key ? { ...x, value } : x)))
            : onChange([...details, { key: makeId(), fieldName: d.fieldName, fieldType: d.fieldType, value }]);

        return (
          <div key={d.key} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="type-field-label">
                {d.fieldName}
                {!def && <span className="text-label"> · new field</span>}
              </p>
              {!d.isDefault && (
                <Button
                  type="button"
                  variant="icon"
                  icon={X}
                  className="h-9 w-9"
                  aria-label={`Remove ${d.fieldName}`}
                  onClick={() => onChange(details.filter((x) => x.key !== d.key))}
                />
              )}
            </div>
            {isSelect && def ? (
              <Select value={d.value} onChange={(e) => setValue(e.target.value)} compact aria-label={d.fieldName}>
                <option value="">—</option>
                {choices.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            ) : (
              <TextInput
                value={d.value}
                onChange={(e) => setValue(e.target.value)}
                type={type === "number" ? "number" : "text"}
                compact
                aria-label={d.fieldName}
              />
            )}
          </div>
        );
      })}

      {adding ? (
        <div className="space-y-3 rounded-md border border-ring/60 p-3">
          <TextInput
            label="Field name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            list="import-field-names"
            placeholder={isAdmin ? "Pick an existing field or type a new one" : "Pick an existing field"}
            compact
            autoFocus
          />
          <datalist id="import-field-names">
            {fieldDefs.map((f) => (
              <option key={f.id} value={f.name} />
            ))}
          </datalist>
          {isAdmin && newName.trim() && !matched && (
            <Select label="Type of the new field" value={newType} onChange={(e) => setNewType(e.target.value as MetadataFieldType)} compact>
              {FIELD_TYPE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
          {addError && <p className="type-meta text-danger">{addError}</p>}
          <div className="flex items-center justify-between gap-4">
            <Button type="button" variant="text" onClick={addDetail}>
              Add detail
            </Button>
            <Button type="button" variant="text" className="text-muted-foreground" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="secondary" icon={Plus} onClick={() => setAdding(true)}>
          Add detail
        </Button>
      )}
    </section>
  );
}

// ───────────────────────── main component ─────────────────────────

/** A song saved or picked while pasting into a session. */
export interface ImportedSong {
  id: string;
  collection: SongCollection;
  number: number;
  title: string;
  /** The pasted "Key:" line, if any. */
  key: string;
}

export function BulkImport({
  fieldDefs: allFieldDefs,
  catalogue,
  initialCollection,
  isAdmin,
  session,
}: {
  fieldDefs: MetadataFieldDefinition[];
  /** Both collections. */
  catalogue: CatalogueSong[];
  initialCollection: SongCollection;
  /** Admins pick the collection and numbers, and create fields. */
  isAdmin: boolean;
  /** Pasting from inside a session: hands the songs back instead of leaving. */
  session?: { onDone: (songs: ImportedSong[]) => void };
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [rawText, setRawText] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState(0);
  const [pane, setPane] = useState<"paste" | "songs">("paste");
  // True after drafts were split/merged by hand: the pasted text no longer
  // lines up with them, so editing it asks before re-reading everything.
  const [detached, setDetached] = useState(false);
  const [rawStale, setRawStale] = useState(false);
  const [collection, setCollection] = useState<SongCollection>(initialCollection);
  const fieldDefs = fieldsFor(allFieldDefs, collection);
  const ctx: ImportContext = { catalogue, collection, isAdmin, fieldDefs };
  const catalogueHref = collection === "worship" ? "/worship/songs" : "/catalogue";
  // Every song's number and title, kept current as songs are added or renumbered here.
  const [songNumbers, setSongNumbers] = useState<SongNumber[]>(() =>
    catalogue.map((s) => ({ id: s.id, collection: s.collection ?? "choir", number: s.number, title: s.title })),
  );
  // Numbers only clash within a collection.
  const inCollection = (songs: SongNumber[]) => songs.filter((s) => s.collection === collection);
  const nextNumberIn = (songs: SongNumber[]) => Math.max(0, ...inCollection(songs).map((s) => s.number)) + 1;

  // Kept in a ref: Save all finishes several drafts between renders.
  const savedRef = useRef(new Map<string, ImportedSong>());
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  });
  // Save all runs saves back to back; a renumber can swap two songs, so the
  // next save must see the numbers as they are now, not as last rendered.
  const songNumbersRef = useRef(songNumbers);
  function updateSongNumbers(fn: (prev: SongNumber[]) => SongNumber[]) {
    songNumbersRef.current = fn(songNumbersRef.current);
    setSongNumbers(songNumbersRef.current);
  }

  const hasText = rawText.trim().length > 0;
  const current = entries[Math.min(selected, entries.length - 1)] as Entry | undefined;
  const currentIndex = current ? entries.indexOf(current) : -1;

  // ── pasted text ──

  function handleRawChange(next: string) {
    setRawText(next);
    if (detached) {
      setRawStale(true);
      return;
    }
    const parsed = parsePaste(next, ctx);
    // Non-urgent: keeps typing in the textarea responsive on long pastes.
    startTransition(() => {
      setEntries((prev) => reconcile(prev, parsed, ctx));
    });
  }

  // Untouched drafts are read again for the new collection; edited ones keep
  // their text and are only matched again.
  function switchCollection(next: SongCollection) {
    if (next === collection || entries.some((e) => e.saving)) return;
    const nextCtx: ImportContext = { ...ctx, collection: next, fieldDefs: fieldsFor(allFieldDefs, next) };
    const parsed = detached ? [] : parsePaste(rawText, nextCtx);
    setCollection(next);
    setEntries((prev) =>
      prev.map((e, i) => {
        if (e.status.kind === "saved") return e;
        const p = parsed[i];
        if (!e.edited && p && p.rawBlock === e.baseRaw) return newEntry(p, nextCtx, e.key, e.status);
        const match = findMatch({ title: e.draft.title, lyrics: itemsToSections(e.draft.items) }, catalogue, next);
        return { ...e, match, choice: null, error: null };
      }),
    );
  }

  function rereadPastedText() {
    const parsed = parsePaste(rawText, ctx);
    setEntries((prev) => {
      const saved = prev.filter((e) => e.status.kind === "saved");
      const used = new Set<string>();
      return parsed.map((p) => {
        const match = saved.find((s) => !used.has(s.key) && s.baseRaw === p.rawBlock);
        if (match) {
          used.add(match.key);
          return match;
        }
        return newEntry(p, ctx);
      });
    });
    setSelected(0);
    setDetached(false);
    setRawStale(false);
  }

  // ── entry mutations ──

  function patchEntry(key: string, patch: Partial<Entry>) {
    setEntries((prev) => prev.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  }

  function patchDraft(key: string, patch: Partial<DraftState>) {
    setEntries((prev) =>
      prev.map((e) => (e.key === key ? { ...e, edited: true, error: null, draft: { ...e.draft, ...patch } } : e)),
    );
  }

  function mergeWithNext(index: number) {
    setEntries((prev) => {
      const a = prev[index];
      const b = prev[index + 1];
      if (!a || !b || b.status.kind !== "pending") return prev;
      const names = new Set(a.draft.details.map((d) => d.fieldName.toLowerCase()));
      const merged: Entry = {
        ...a,
        edited: true,
        pendingRaw: null,
        draft: {
          ...a.draft,
          items: [...a.draft.items, ...b.draft.items],
          details: [...a.draft.details, ...b.draft.details.filter((d) => !names.has(d.fieldName.toLowerCase()))],
        },
      };
      const out = [...prev];
      out.splice(index, 2, merged);
      return out;
    });
    setDetached(true);
  }

  function splitAt(index: number, itemIndex: number) {
    setEntries((prev) => {
      const e = prev[index];
      if (!e) return prev;
      const before = e.draft.items.slice(0, itemIndex);
      const after = e.draft.items.slice(itemIndex);
      const title = firstLine(after[0]?.text ?? "").slice(0, 60) || "Untitled song";
      const fresh: Entry = {
        key: makeId(),
        baseRaw: "",
        edited: true,
        pendingRaw: null,
        status: { kind: "pending" },
        saving: false,
        error: null,
        match: null,
        choice: null,
        draft: { title, titleIsGuess: true, items: after, details: [], numberInput: "", numberFromPaste: false },
      };
      const out = [...prev];
      out.splice(index, 1, { ...e, edited: true, pendingRaw: null, draft: { ...e.draft, items: before } }, fresh);
      return out;
    });
    setSelected(index + 1);
    setDetached(true);
  }

  // ── matches ──

  const matchedSong = (entry: Entry, songs = songNumbers) =>
    entry.match ? songs.find((s) => s.id === entry.match!.songId) : undefined;

  function choiceFor(entry: Entry, songs = songNumbers): MatchChoice {
    const song = matchedSong(entry, songs);
    if (!entry.match || !song) return "new";
    const same = song.collection === collection;
    if (entry.choice && allowedChoices(same, isAdmin).includes(entry.choice)) return entry.choice;
    // For a session a saved song is used as it is, never renumbered unasked.
    return defaultChoice(entry.match, session ? null : numberOf(entry.draft.numberInput), song.number, same);
  }

  // ── numbering ──

  // Numbers already used by saved songs plus the ones typed on other pending drafts.
  function clashFor(entry: Entry, songs = songNumbers, all = entries): string | null {
    const n = numberOf(entry.draft.numberInput);
    if (n === null) return null;
    const holder = inCollection(songs).find((s) => s.number === n);
    if (holder && entry.draft.numberFromPaste) return null;
    if (holder) return `${songNumberText(collection, n)} is already used by “${holder.title}”.`;
    const other = all.find(
      (e) =>
        e.key !== entry.key &&
        e.status.kind === "pending" &&
        choiceFor(e, songs) === "new" &&
        numberOf(e.draft.numberInput) === n,
    );
    if (other) return `${songNumberText(collection, n)} is also typed on “${other.draft.title || "another draft"}”.`;
    return null;
  }

  // "No. 14" came from the paste but No. 14 is taken: say so, save as blank.
  function pastedNumberNote(entry: Entry, songs = songNumbers): string | null {
    if (!entry.draft.numberFromPaste) return null;
    const n = numberOf(entry.draft.numberInput);
    const holder = n === null ? undefined : inCollection(songs).find((s) => s.number === n);
    return n !== null && holder
      ? `${songNumberText(collection, n)} from the pasted text is already used by “${holder.title}”, so this song gets the next free number.`
      : null;
  }

  function problemFor(entry: Entry, songs = songNumbers, all = entries): string | null {
    const d = entry.draft;
    const choice = choiceFor(entry, songs);
    if (choice === "skip") return null;
    if (choice === "renumber" || choice === "replace") {
      const raw = d.numberInput.trim();
      const n = numberOf(raw);
      if (choice === "renumber" && raw === "") return "Type the number to give it.";
      if (raw !== "" && (n === null || n < 1 || n > MAX_NUMBER)) return `Song number must be a whole number between 1 and ${MAX_NUMBER}.`;
      if (choice === "replace" && itemsToSections(d.items).length === 0) return "Add at least one section with lyrics.";
      return null;
    }
    if (!d.title.trim()) return "Add a title.";
    if (itemsToSections(d.items).length === 0) return "Add at least one section with lyrics.";
    const raw = d.numberInput.trim();
    if (raw !== "") {
      const n = numberOf(raw);
      if (n === null || n < 1 || n > MAX_NUMBER) return `Song number must be a whole number between 1 and ${MAX_NUMBER}.`;
    }
    return clashFor(entry, songs, all);
  }

  // ── saving ──

  async function saveEntry(key: string): Promise<boolean> {
    const entry = entriesRef.current.find((e) => e.key === key);
    if (!entry || entry.status.kind !== "pending") return false;

    const songs = songNumbersRef.current;
    const problem = problemFor(entry, songs, entriesRef.current);
    if (problem) {
      patchEntry(key, { error: problem });
      return false;
    }

    const choice = choiceFor(entry, songs);
    if (choice !== "new") return actOnMatch(entry, choice);

    patchEntry(key, { saving: true, error: null });
    const typed = pastedNumberNote(entry, songs) ? null : numberOf(entry.draft.numberInput);
    const { id, number, error } = await commitDraft(entry.draft, typed ?? undefined, ctx);
    if (error || id === null || number === null) {
      patchEntry(key, { saving: false, error: error ?? "Couldn't save song." });
      return false;
    }

    updateSongNumbers((prev) => [...prev, { id, collection, number, title: entry.draft.title.trim() }]);
    const label = songNumberText(collection, number);
    finish(
      entry,
      { kind: "saved", id, collection, number, message: `“${entry.draft.title.trim()}” saved as ${label}.` },
      `Saved as ${label}`,
    );
    return true;
  }

  // Skip, renumber or replace the lyrics of the catalogue song this paste matched.
  async function actOnMatch(entry: Entry, choice: Exclude<MatchChoice, "new">): Promise<boolean> {
    const song = matchedSong(entry, songNumbersRef.current)!;
    const name = `“${song.title}”`;
    const label = (n: number) => songNumberText(song.collection, n);
    const saved = { kind: "saved", id: song.id, collection: song.collection } as const;
    const target = isAdmin && song.collection === collection ? numberOf(entry.draft.numberInput) : null;
    if (choice === "skip") {
      finish(entry, { ...saved, number: song.number, message: `${name} is ${label(song.number)}; left as it is.` }, null);
      return true;
    }

    patchEntry(entry.key, { saving: true, error: null });
    let number = song.number;
    let moved = "";
    if (target !== null && target !== song.number) {
      const { data, error } = await setSongNumber(song.id, target);
      if (error || !data) {
        patchEntry(entry.key, { saving: false, error: error ?? "Couldn't change the song number." });
        return false;
      }
      number = data.number;
      const swapped = data.swapped;
      updateSongNumbers((prev) =>
        prev.map((s) =>
          s.id === song.id ? { ...s, number: data.number } : swapped && s.id === swapped.id ? { ...s, number: swapped.number } : s,
        ),
      );
      moved = swapped ? ` “${swapped.title}” moved to ${label(swapped.number)}.` : "";
    }

    if (choice === "replace") {
      const { error } = await replaceSongLyrics(song.id, itemsToSections(entry.draft.items));
      if (error) {
        // A renumber that already went through stays; say so with the error.
        const note = number !== song.number ? ` (It is now ${label(number)}.)` : "";
        patchEntry(entry.key, { saving: false, error: `${error}${note}` });
        return false;
      }
    }

    const message =
      choice === "replace"
        ? `${name} has the pasted lyrics${number !== song.number ? ` and is now ${label(number)}` : ""}.${moved}`
        : number !== song.number
          ? `${name} is now ${label(number)}.${moved}`
          : `${name} is already ${label(number)}; left as it is.`;
    const toast = choice === "replace" ? "Lyrics replaced" : number !== song.number ? `Renumbered to ${label(number)}` : null;
    finish(entry, { ...saved, number, message }, toast);
    return true;
  }

  // In the order they were pasted.
  function savedSongs(): ImportedSong[] {
    const order = entriesRef.current.map((e) => e.key);
    const at = (key: string) => (order.indexOf(key) + 1 || order.length + 1);
    return [...savedRef.current].sort(([a], [b]) => at(a) - at(b)).map(([, song]) => song);
  }

  function finish(entry: Entry, status: Extract<EntryStatus, { kind: "saved" }>, toast: string | null) {
    const key = entry.key;
    const id = status.id;
    patchEntry(key, { saving: false, status });
    if (toast) showToast(toast);

    if (session) {
      const existing = songNumbersRef.current.find((s) => s.id === id);
      const detail = entry.draft.details.find((d) => d.fieldName.toLowerCase() === "key");
      savedRef.current.set(key, {
        id,
        collection: status.collection,
        number: status.number,
        title: existing?.title ?? entry.draft.title.trim(),
        key: detail?.value.trim() ?? "",
      });
      // Back to the session once nothing is left to do.
      const left = entriesRef.current.filter((e) => e.status.kind === "pending" && !savedRef.current.has(e.key));
      if (left.length === 0) return session.onDone(savedSongs());
    }

    // A single-song import is done — go read it. Otherwise move to the next draft.
    const remainingPending = entriesRef.current.filter((e) => e.key !== key && e.status.kind === "pending");
    if (!session && entriesRef.current.length === 1) {
      router.push(`/songs/${id}`);
    } else if (remainingPending.length > 0) {
      const nextIndex = entriesRef.current.findIndex((e) => e.key === remainingPending[0].key);
      setSelected(nextIndex);
    }
  }

  async function handleSaveAll() {
    // Sequential on purpose: each save can create/reuse metadata fields (and
    // take "highest + 1") that the next draft depends on.
    const keys = entriesRef.current.filter((e) => e.status.kind === "pending").map((e) => e.key);
    for (const key of keys) {
      await saveEntry(key);
    }
  }

  const pending = entries.filter((e) => e.status.kind === "pending");
  const needsALook = pending.filter((e) => (e.draft.titleIsGuess && !e.match) || e.pendingRaw || (e.match && !e.match.strong)).length;
  const alreadyHere = pending.filter((e) => e.match && e.match.strong).length;

  // ───────────────── render ─────────────────

  const pasteNode = (
    <div className="flex h-full flex-col gap-3">
      {isAdmin && !session && (
        <SegmentedControl
          aria-label="Save into"
          value={collection}
          onChange={switchCollection}
          options={[
            { value: "choir", label: "Choir" },
            { value: "worship", label: "Worship" },
          ]}
        />
      )}
      <p className="type-meta">
        Paste one or more songs laid out like the template, or copied straight from a Telegram chat. The editor updates as you type. Songs already in the
        catalogue are marked, {session ? "and the saved one goes into the session instead of a copy." : `so you can skip them${isAdmin ? ", renumber them" : ""} or replace their lyrics.`}
      </p>
      <ImportTemplate
        nextNumber={isAdmin ? nextNumberIn(songNumbers) : null}
        singer={collection === "worship"}
        hasText={rawText.trim() !== ""}
        onUse={(template) => handleRawChange(rawText.trim() ? `${rawText.trimEnd()}\n\n---\n\n${template}` : template)}
      />
      {/* TextArea wraps itself in a div; this makes that wrapper and the textarea fill the pane. */}
      <div className="flex min-h-0 flex-1 flex-col [&>div]:flex [&>div]:flex-1 [&>div]:flex-col">
        <TextArea
          value={rawText}
          onChange={(e) => handleRawChange(e.target.value)}
          placeholder="Paste raw lyrics here…"
          aria-label="Pasted lyrics"
          className="type-lyrics min-h-[55vh] flex-1 text-[16px] tablet:min-h-0 tablet:resize-none"
        />
      </div>
      {detached && (
        <div className="space-y-2 rounded-md border border-label p-3" role="status">
          <p className="type-body text-ink">
            {rawStale
              ? "You split or merged drafts by hand, so this text no longer updates them. Re-read it to start the drafts again from the text (saved songs stay saved, but may be listed again)."
              : "You split or merged drafts by hand, so editing this text won't change them until you re-read it."}
          </p>
          {rawStale && (
            <div className="flex items-center justify-between gap-4">
              <Button type="button" variant="text" onClick={rereadPastedText}>
                Re-read pasted text
              </Button>
              <Button type="button" variant="text" className="text-muted-foreground" onClick={() => setRawStale(false)}>
                Keep my drafts
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const editorNode = (
    <div className="space-y-4">
      {entries.length > 0 && (
        <div className="space-y-2">
          <p className="type-meta">
            {entries.length} {entries.length === 1 ? "song" : "songs"} found
            {alreadyHere > 0 ? ` · ${alreadyHere} already in the catalogue` : ""}
            {needsALook > 0 ? ` · ${needsALook} need${needsALook === 1 ? "s" : ""} a look` : ""}
          </p>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 tablet:mx-0 tablet:px-0" role="tablist" aria-label="Songs found">
            {entries.map((e, i) => {
              const active = i === currentIndex;
              const label = e.draft.title.trim() || "Untitled";
              return (
                <button
                  key={e.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelected(i)}
                  className={`flex h-10 max-w-[11rem] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors ${
                    active ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-input bg-card text-ink hover:bg-secondary"
                  } ${e.status.kind === "discarded" ? "line-through opacity-60" : ""}`}
                >
                  {e.status.kind === "saved" ? (
                    <Check size={14} strokeWidth={2.6} aria-hidden />
                  ) : e.status.kind === "pending" && e.match?.strong && !e.pendingRaw ? (
                    <Link2 size={14} strokeWidth={2.4} className="shrink-0" aria-label="Already in the catalogue" />
                  ) : e.pendingRaw || (e.status.kind === "pending" && (e.match ? !e.match.strong : e.draft.titleIsGuess)) ? (
                    <span className="size-1.5 shrink-0 rounded-full bg-fill" aria-label="Needs a look" />
                  ) : null}
                  <span className="type-mono shrink-0">{i + 1}</span>
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!current ? (
        <p className="type-meta py-10 text-center">Paste lyrics on the left to see the songs found here.</p>
      ) : current.status.kind === "saved" ? (
        <div className="space-y-3 rounded-md border border-rule bg-surface p-4">
          <p className="type-body text-ink">
            <Check size={16} strokeWidth={2.4} className="mr-1.5 inline text-label" aria-hidden />
            {current.status.message}
          </p>
          {/* Leaving would lose the session being edited. */}
          <div className={session ? "hidden" : "flex items-center gap-5"}>
            <Button href={`/songs/${current.status.id}`} variant="text">
              Open song
            </Button>
            {(isAdmin || current.status.collection === "worship") && (
              <Button
                href={`/${current.status.collection === "worship" ? "worship" : "admin"}/songs/${current.status.id}/edit`}
                variant="text"
              >
                Edit
              </Button>
            )}
          </div>
        </div>
      ) : current.status.kind === "discarded" ? (
        <div className="flex items-center gap-3 rounded-md border border-rule bg-surface p-4">
          <X size={18} strokeWidth={2} className="shrink-0 text-muted-foreground" aria-hidden />
          <p className="type-body min-w-0 flex-1 truncate text-muted-foreground line-through">{current.draft.title}</p>
          <Button variant="text" icon={Undo2} onClick={() => patchEntry(current.key, { status: { kind: "pending" } })}>
            Undo
          </Button>
        </div>
      ) : (
        <DraftEditor
          key={current.key}
          entry={current}
          index={currentIndex}
          count={entries.length}
          fieldDefs={fieldDefs}
          collection={collection}
          isAdmin={isAdmin}
          clash={clashFor(current)}
          pastedNote={pastedNumberNote(current)}
          matched={matchedSong(current) ?? null}
          songNumbers={inCollection(songNumbers)}
          choice={choiceFor(current)}
          onChoice={(choice) => patchEntry(current.key, { choice, error: null })}
          forSession={!!session}
          nextNumber={nextNumberIn(songNumbers)}
          canMergeNext={currentIndex < entries.length - 1 && entries[currentIndex + 1].status.kind === "pending"}
          onPatch={(patch) => patchDraft(current.key, patch)}
          onSave={() => saveEntry(current.key)}
          onMergeNext={() => mergeWithNext(currentIndex)}
          onSplitAt={(itemIndex) => splitAt(currentIndex, itemIndex)}
          onDiscard={() => patchEntry(current.key, { status: { kind: "discarded" } })}
          onUsePasted={() => {
            if (!current.pendingRaw) return;
            setEntries((prev) =>
              prev.map((e) => (e.key === current.key ? newEntry(current.pendingRaw!, ctx, e.key, e.status) : e)),
            );
          }}
          onKeepEdits={() =>
            patchEntry(current.key, { baseRaw: current.pendingRaw?.rawBlock ?? current.baseRaw, pendingRaw: null })
          }
        />
      )}
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      {session ? (
        <TopBar title="Paste songs" onBack={() => session.onDone(savedSongs())} />
      ) : (
        <TopBar title={collection === "worship" ? "Import worship songs" : "Import lyrics"} backHref={catalogueHref} />
      )}

      {hasText && (
        <div className="px-5 pb-3 pt-3 tablet:hidden">
          <SegmentedControl
            aria-label="View"
            value={pane}
            onChange={setPane}
            options={[
              { value: "paste", label: "Pasted text" },
              { value: "songs", label: `Songs (${entries.length})` },
            ]}
          />
        </div>
      )}

      <div
        className={`flex-1 gap-6 px-5 py-4 ${hasText ? "tablet:grid tablet:grid-cols-2" : ""} desktop:mx-auto desktop:w-full desktop:max-w-[1200px]`}
      >
        <div className={`${hasText && pane === "songs" ? "hidden tablet:block" : ""} tablet:sticky tablet:top-4 tablet:h-[calc(100dvh-60px-8rem)]`}>
          {pasteNode}
        </div>
        {hasText && <div className={`${pane === "paste" ? "hidden tablet:block" : ""} min-w-0 pb-24`}>{editorNode}</div>}
      </div>

      <StickyFooterAction>
        {!hasText ? (
          <Button icon={ArrowRight} disabled>
            Paste lyrics to begin
          </Button>
        ) : pending.length > 0 ? (
          <Button icon={Check} onClick={handleSaveAll} disabled={entries.some((e) => e.saving)}>
            {session
              ? pending.length === 1
                ? "Add the song to the session"
                : `Add all ${pending.length} to the session`
              : pending.length === 1
                ? "Save the song"
                : `Save all ${pending.length} remaining`}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => (session ? session.onDone(savedSongs()) : router.push(catalogueHref))}>
            {session ? "Done · back to the session" : collection === "worship" ? "Done · back to worship songs" : "Done · back to catalogue"}
          </Button>
        )}
      </StickyFooterAction>
    </div>
  );
}

// ───────────────────────── one draft's editor ─────────────────────────

const MATCH_REASON: Record<SongMatch["reason"], string> = {
  "same-title-and-lyrics": "same title and lyrics",
  "same-lyrics": "same lyrics, different title",
  "same-title": "same title, but the lyrics differ: it may be a different song",
  "similar-title": "similar title, but the lyrics differ: it may be a different song",
};

// What a pasted song that's already in the catalogue should do.
function MatchPanel({
  match,
  song,
  pastedNumber,
  choice,
  into,
  isAdmin,
  forSession,
  onChoice,
}: {
  forSession: boolean;
  match: SongMatch;
  song: SongNumber;
  pastedNumber: number | null;
  /** The collection being imported into. */
  into: SongCollection;
  isAdmin: boolean;
  choice: MatchChoice;
  onChoice: (choice: MatchChoice) => void;
}) {
  const same = song.collection === into;
  const otherNumber = same && pastedNumber !== null && pastedNumber !== song.number;
  const labels: Record<MatchChoice, string> = {
    skip: forSession ? "Use that one" : "Skip",
    renumber: otherNumber ? `Give it ${songNumberText(into, pastedNumber!)}` : "Give it a number",
    replace: "Replace its lyrics",
    new: "Import as new",
  };
  const options = allowedChoices(same, isAdmin).map((value) => ({ value, label: labels[value] }));
  const explain: Record<MatchChoice, string> = {
    skip: forSession ? "Adds the saved song to the session, unchanged." : "Leaves the catalogue song as it is.",
    renumber: "Moves the catalogue song to the number below. Its title, details and lyrics stay.",
    replace: `Puts the lyrics below into the catalogue song${otherNumber ? ` and gives it ${songNumberText(into, pastedNumber!)}` : ""}. Its title and details stay.`,
    new: same ? "Adds this as a separate song." : `Adds a separate ${into} song; the ${song.collection} song stays as it is.`,
  };
  return (
    <div className={`space-y-3 rounded-md border p-3 ${match.strong ? "border-rule bg-surface" : "border-label"}`} role="status">
      <p className="type-body text-ink">
        <Link2 size={16} strokeWidth={2.4} className="mr-1.5 inline text-label" aria-hidden />
        {same ? "Already in the catalogue as" : `Already a ${song.collection} song:`}{" "}
        <a href={`/songs/${song.id}`} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
          {songNumberText(song.collection, song.number)} {song.title}
        </a>{" "}
        <span className="text-muted-foreground">({MATCH_REASON[match.reason]})</span>
      </p>
      <SegmentedControl aria-label="What to do with this song" grid={options.length > 2} value={choice} onChange={onChoice} options={options} />
      <p className="type-meta">{explain[choice]}</p>
    </div>
  );
}

function DraftEditor({
  entry,
  index,
  count,
  fieldDefs,
  collection,
  isAdmin,
  clash,
  pastedNote,
  nextNumber,
  canMergeNext,
  matched,
  songNumbers,
  choice,
  onChoice,
  onPatch,
  onSave,
  onMergeNext,
  onSplitAt,
  onDiscard,
  onUsePasted,
  onKeepEdits,
  forSession,
}: {
  forSession: boolean;
  entry: Entry;
  index: number;
  count: number;
  fieldDefs: MetadataFieldDefinition[];
  collection: SongCollection;
  isAdmin: boolean;
  clash: string | null;
  pastedNote: string | null;
  nextNumber: number;
  canMergeNext: boolean;
  /** The catalogue song this paste matched, if any. */
  matched: SongNumber | null;
  /** The songs of the collection being imported into. */
  songNumbers: SongNumber[];
  choice: MatchChoice;
  onChoice: (choice: MatchChoice) => void;
  onPatch: (patch: Partial<DraftState>) => void;
  onSave: () => void;
  onMergeNext: () => void;
  onSplitAt: (itemIndex: number) => void;
  onDiscard: () => void;
  onUsePasted: () => void;
  onKeepEdits: () => void;
}) {
  const { draft, saving, error } = entry;
  const n = numberOf(draft.numberInput);
  const outOfRange = draft.numberInput.trim() !== "" && (n === null || n < 1 || n > MAX_NUMBER);
  const onExisting = !!matched && (choice === "renumber" || choice === "replace");
  const holder = onExisting && n !== null ? songNumbers.find((s) => s.number === n && s.id !== matched.id) : undefined;

  const numberHint = outOfRange
    ? `Enter a whole number from 1 to ${MAX_NUMBER}.`
    : onExisting
      ? n === null
        ? choice === "renumber"
          ? "Type the number to give it."
          : `Leave blank to keep ${songNumberText(collection, matched.number)}.`
        : n === matched.number
          ? `It's already ${songNumberText(collection, n)}.`
          : holder
            ? `${songNumberText(collection, n)} is “${holder.title}”. They swap: “${holder.title}” moves to ${songNumberText(collection, matched.number)}.`
            : `${songNumberText(collection, n)} is free.`
      : clash
        ? `${clash} Pick another number, or leave it blank.`
        : pastedNote
          ? pastedNote
          : n !== null
            ? `${songNumberText(collection, n)} is free.`
            : `Leave blank to use the next free number (currently ${songNumberText(collection, nextNumber)}).`;

  const saveLabel = saving
    ? "Saving…"
    : choice === "skip"
      ? forSession
        ? "Add to the session"
        : "Leave it as it is"
      : choice === "renumber"
        ? "Renumber"
        : choice === "replace"
          ? "Replace lyrics"
          : count === 1
            ? "Save song"
            : `Save song ${index + 1}`;

  return (
    <div className="space-y-6">
      {entry.pendingRaw && (
        <div className="space-y-2 rounded-md border border-label p-3" role="status">
          <p className="type-body text-ink">
            The pasted text for song {index + 1} changed. Using it replaces your edits to this song.
          </p>
          <div className="flex items-center justify-between gap-4">
            <Button type="button" variant="text" onClick={onUsePasted}>
              Use pasted text
            </Button>
            <Button type="button" variant="text" className="text-muted-foreground" onClick={onKeepEdits}>
              Keep my edits
            </Button>
          </div>
        </div>
      )}

      {entry.match && matched && (
        <MatchPanel
          match={entry.match}
          song={matched}
          pastedNumber={n}
          forSession={forSession}
          into={collection}
          isAdmin={isAdmin}
          choice={choice}
          onChoice={onChoice}
        />
      )}

      {choice === "new" && (
        <div className="space-y-1.5">
          <TextInput
            value={draft.title}
            onChange={(e) => onPatch({ title: e.target.value, titleIsGuess: false })}
            aria-label="Song title"
            label={draft.titleIsGuess ? "Title (guessed from the first line, check it)" : "Title"}
            className="text-[19px] font-semibold"
          />
        </div>
      )}

      {isAdmin && choice !== "skip" && (
        <div className="space-y-2">
          <TextInput
            label={onExisting ? "Give it number" : "Song number"}
            inputMode="numeric"
            value={draft.numberInput}
            onChange={(e) => onPatch({ numberInput: e.target.value.replace(/[^\d]/g, "").slice(0, 4), numberFromPaste: false })}
            placeholder={onExisting ? String(matched.number) : String(nextNumber)}
            compact
            className="w-[140px] font-mono"
            aria-invalid={outOfRange || (!onExisting && !!clash)}
            aria-describedby="import-number-hint"
          />
          <p
            id="import-number-hint"
            className={`type-meta ${outOfRange || (!onExisting && clash) ? "text-danger" : holder ? "text-brand" : ""}`}
            aria-live="polite"
          >
            {numberHint}
          </p>
        </div>
      )}

      {choice === "new" && (
        <DetailsEditor
          details={draft.details}
          fieldDefs={fieldDefs}
          isAdmin={isAdmin}
          onChange={(details) => onPatch({ details })}
        />
      )}

      {(choice === "new" || choice === "replace") && (
        <LyricsEditor
          items={draft.items}
          onChange={(items) => onPatch({ items })}
          onSplitAt={choice === "new" ? onSplitAt : undefined}
        />
      )}

      {error && <p className="type-body text-danger">{error}</p>}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-rule pt-4">
        <Button type="button" fullWidth={false} className="px-6" icon={Check} onClick={onSave} disabled={saving}>
          {saveLabel}
        </Button>
        {choice === "new" && (
          <Button type="button" variant="text" icon={Merge} onClick={onMergeNext} disabled={!canMergeNext}>
            Merge with next
          </Button>
        )}
        <Button type="button" variant="text" className="text-danger" onClick={onDiscard}>
          Discard
        </Button>
      </div>
    </div>
  );
}
