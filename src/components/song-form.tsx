"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash, X } from "lucide-react";
import { DeleteSongDialog } from "@/components/delete-song-dialog";
import NumberFlow from "@number-flow/react";
import { createOrGetMetadataField } from "@/lib/actions/metadata-fields";
import { saveSong, setSongNumber } from "@/lib/actions/songs";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/text-input";
import { Chip } from "@/components/ui/chip";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TopBar } from "@/components/ui/top-bar";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";
import { LyricsEditor, itemsFromSections, itemsToSections } from "@/components/lyrics-editor";
import { LyricsTextEditor } from "@/components/lyrics-text-editor";
import { lyricsToText } from "@/lib/export/song-text";
import { parseLyricsText } from "@/lib/bulk-import/parse";
import { lyricsTextLosses } from "@/lib/bulk-import/lyrics-text";
import { defaultFieldsInOrder, fieldsFor, isEmptyValue } from "@/lib/fields";
import { songLabel, songNumberText } from "@/lib/song-label";
import { DefaultFieldToggle } from "@/components/default-field-toggle";
import type { LyricsItem } from "@/components/lyrics-editor";
import type {
  MetadataFieldDefinition,
  MetadataFieldType,
  Song,
  SongCollection,
  SongMetadata,
} from "@/types/song";

const FIELD_TYPES: { value: MetadataFieldType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "single_select", label: "Single-select" },
  { value: "multi_select", label: "Multi-select" },
];

export function SongForm({
  initialSong,
  initialFieldDefs,
  closeHref,
  songNumbers,
  recordingCount = 0,
  initialCollection = "choir",
  isAdmin = false,
  canDelete = false,
}: {
  initialSong?: Song;
  initialFieldDefs: MetadataFieldDefinition[];
  closeHref: string;
  /** Every song's id/collection/number/title: gives the next number and names number clashes. */
  songNumbers: { id: string; collection: SongCollection; number: number; title: string }[];
  /** Edit mode: how many recordings the song has (named in the delete confirmation). */
  recordingCount?: number;
  /** New songs: where they go. Admins can switch it; editing keeps the song's own. */
  initialCollection?: SongCollection;
  /** Admins pick the collection and number, and create new detail fields. */
  isAdmin?: boolean;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [collection, setCollection] = useState<SongCollection>(initialSong?.collection ?? initialCollection);
  const [title, setTitle] = useState(initialSong?.title ?? "");
  const [numberInput, setNumberInput] = useState(initialSong ? String(initialSong.number) : "");
  const [items, setItems] = useState<LyricsItem[]>(() => itemsFromSections(initialSong?.lyrics ?? []));
  const [lyricsMode, setLyricsMode] = useState<"sections" | "text">("sections");
  const [lyricsText, setLyricsText] = useState("");
  const [textLosses, setTextLosses] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<SongMetadata>(initialSong?.metadata ?? {});
  const [assignedFieldIds, setAssignedFieldIds] = useState<string[]>(() =>
    Object.keys(initialSong?.metadata ?? {}),
  );
  const [fieldDefs, setFieldDefs] = useState<MetadataFieldDefinition[]>(initialFieldDefs);

  const [dirty, setDirty] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showAddField, setShowAddField] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createType, setCreateType] = useState<MetadataFieldType>("text");
  const [createOptions, setCreateOptions] = useState<string[]>([]);
  const [createOptionInput, setCreateOptionInput] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createDefault, setCreateDefault] = useState(false);

  const collectionFields = fieldsFor(fieldDefs, collection);
  const fieldDefMap = new Map(collectionFields.map((f) => [f.id, f]));
  // Default fields always show with their input (in their chosen order); any
  // other field this song uses follows. The rest are one-tap chips above
  // "Add field", which itself is only for creating a brand-new field.
  const defaultFields = defaultFieldsInOrder(collectionFields);
  const defaultIds = defaultFields.map((f) => f.id);
  const shownFieldIds = [...defaultIds, ...assignedFieldIds.filter((id) => !defaultIds.includes(id))];
  const chipFields = collectionFields
    .filter((f) => !f.is_default && !assignedFieldIds.includes(f.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  function markDirty() {
    if (!dirty) setDirty(true);
  }

  function setMetadataValue(fieldId: string, value: string | number | string[]) {
    markDirty();
    setMetadata((prev) => ({ ...prev, [fieldId]: value }));
  }

  function toggleMultiSelectValue(fieldId: string, option: string) {
    const current = (metadata[fieldId] as string[] | undefined) ?? [];
    const next = current.includes(option) ? current.filter((o) => o !== option) : [...current, option];
    setMetadataValue(fieldId, next);
  }

  function assignField(fieldId: string) {
    markDirty();
    const def = fieldDefMap.get(fieldId);
    setAssignedFieldIds((prev) => (prev.includes(fieldId) ? prev : [...prev, fieldId]));
    setMetadata((prev) => (fieldId in prev ? prev : { ...prev, [fieldId]: def?.type === "multi_select" ? [] : "" }));
    setShowAddField(false);
  }

  function removeField(fieldId: string) {
    markDirty();
    setAssignedFieldIds((prev) => prev.filter((id) => id !== fieldId));
    setMetadata((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
  }

  function openAddField() {
    setShowAddField(true);
    setCreateName("");
    setCreateType("text");
    setCreateOptions([]);
    setCreateOptionInput("");
    setCreateError(null);
    setCreateDefault(false);
  }

  function addCreateOption() {
    const value = createOptionInput.trim();
    if (!value || createOptions.includes(value)) return;
    setCreateOptions((prev) => [...prev, value]);
    setCreateOptionInput("");
  }

  async function handleCreateField() {
    const name = createName.trim();
    if (!name) {
      setCreateError("Field name is required.");
      return;
    }
    if (fieldDefs.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      setCreateError(`A field named "${name}" already exists.`);
      return;
    }
    if ((createType === "single_select" || createType === "multi_select") && createOptions.length === 0) {
      setCreateError("Add at least one option.");
      return;
    }

    const { data, error: createErr } = await createOrGetMetadataField({
      name,
      type: createType,
      options: createOptions,
      isDefault: createDefault,
    });
    if (createErr || !data) {
      setCreateError(createErr ?? "Couldn't create field.");
      return;
    }
    setFieldDefs((prev) => (prev.some((f) => f.id === data.id) ? prev : [...prev, data]));
    assignField(data.id);
  }

  // Switching to text writes the sections out; nothing is replaced until the
  // text is edited, so looking at the text and switching back loses nothing.
  function switchLyricsMode(next: "sections" | "text") {
    if (next === lyricsMode) return;
    if (next === "text") {
      const sections = itemsToSections(items);
      setLyricsText(lyricsToText(sections));
      setTextLosses(lyricsTextLosses(sections));
    }
    setLyricsMode(next);
  }

  function handleLyricsTextChange(next: string) {
    markDirty();
    setLyricsText(next);
    setTextLosses([]);
    setItems(itemsFromSections(parseLyricsText(next)));
  }

  function handleCloseClick() {
    if (dirty) setShowDiscardConfirm(true);
    else router.push(closeHref);
  }

  // Song number. Editing: moving to a number another song holds swaps the two.
  // Creating: leave it blank for highest + 1, or type one — a number that's
  // already used is rejected, and the song holding it is named here first.
  const parsedNumber = /^\d+$/.test(numberInput.trim()) ? parseInt(numberInput.trim(), 10) : null;
  const isBlank = numberInput.trim() === "";
  const outOfRange = parsedNumber === null || parsedNumber < 1 || parsedNumber > 9999;
  const numberChanged = !!initialSong && parsedNumber !== null && parsedNumber !== initialSong.number;
  const numberInvalid = initialSong ? outOfRange : !isBlank && outOfRange;
  const sameCollection = songNumbers.filter((s) => s.collection === collection);
  const holder =
    parsedNumber !== null && !numberInvalid
      ? sameCollection.find((s) => s.number === parsedNumber && s.id !== initialSong?.id)
      : undefined;
  const swapTarget = initialSong && numberChanged ? holder : undefined;
  // A new song can't swap, so a taken number blocks saving until it's changed.
  const numberClash = !initialSong ? holder : undefined;
  const nextNumber = Math.max(0, ...sameCollection.map((s) => s.number)) + 1;

  const hasLyrics = items.some((it) => it.text.trim().length > 0);
  const canSave = title.trim().length > 0 && hasLyrics && !numberInvalid && !numberClash;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) {
      setError(
        !title.trim()
          ? "Title is required."
          : numberInvalid
            ? "Song number must be a whole number between 1 and 9999."
            : numberClash
              ? `No. ${parsedNumber} is already used by “${numberClash.title}”. Pick another number, or leave it blank.`
              : "Add at least one section with lyrics.",
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // Number first: if it fails (or someone else grabbed it), nothing else
      // has been saved yet and the form is untouched.
      let numberToast: string | null = null;
      if (initialSong && numberChanged && parsedNumber !== null) {
        const { data: numberData, error: numberErr } = await setSongNumber(initialSong.id, parsedNumber);
        if (numberErr || !numberData) {
          setError(numberErr ?? "Couldn't change the song number.");
          return;
        }
        numberToast = numberData.swapped
          ? `${songNumberText(collection, numberData.number)} · “${numberData.swapped.title}” moved to ${songNumberText(collection, numberData.swapped.number)}`
          : `Renumbered to ${songNumberText(collection, numberData.number)}`;
      }

      const { data, error: saveErr } = await saveSong({
        id: initialSong?.id,
        title: title.trim(),
        lyrics: itemsToSections(items),
        collection,
        // A new song may have been switched between collections after filling in a field only one has.
        metadata: Object.fromEntries(
          Object.entries(metadata).filter(([id, v]) => !isEmptyValue(v) && (initialSong || fieldDefMap.has(id))),
        ),
        number: !initialSong && parsedNumber !== null ? parsedNumber : undefined,
      });
      if (saveErr || !data) {
        setError(saveErr ?? "Couldn't save song.");
        return;
      }
      showToast(numberToast ?? (initialSong ? "Song saved" : `Song added as ${songNumberText(collection, data.number)}`));
      router.push(`/songs/${data.id}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  // The label previews the number as it's typed (digits roll over).
  const displayNumber =
    parsedNumber !== null && !numberInvalid ? parsedNumber : initialSong ? initialSong.number : nextNumber;

  return (
    <form onSubmit={handleSubmit} className="pb-24">
      <TopBar
        title={initialSong ? "Edit song" : "New song"}
        onClose={handleCloseClick}
        right={
          <span className="type-mono text-muted-foreground">
            {collection === "worship" ? "W" : "No. "}
            <NumberFlow
              value={displayNumber}
              format={{ minimumIntegerDigits: collection === "worship" ? 1 : 3, useGrouping: false }}
            />
          </span>
        }
      />

      {showDiscardConfirm && (
        <div className="flex items-center justify-between gap-3 border-b border-danger bg-surface px-5 py-3">
          <p className="type-body text-ink">Discard unsaved changes?</p>
          <div className="flex items-center gap-2">
            <Button variant="text" onClick={() => setShowDiscardConfirm(false)}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant="danger"
              fullWidth={false}
              className="h-11 px-3"
              onClick={() => router.push(closeHref)}
            >
              Discard
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-8 px-5 py-5 desktop:mx-auto desktop:max-w-[720px]">
        {isAdmin && !initialSong && (
          <div className="max-w-[260px]">
            <SegmentedControl
              aria-label="Collection"
              value={collection}
              onChange={(next) => {
                setCollection(next);
                setNumberInput("");
              }}
              options={[
                { value: "choir", label: "Choir" },
                { value: "worship", label: "Worship" },
              ]}
            />
          </div>
        )}

        <TextInput
          value={title}
          onChange={(e) => {
            markDirty();
            setTitle(e.target.value);
          }}
          placeholder="Song title"
          className="h-14 text-[21px] font-bold"
          aria-label="Title"
          autoFocus={!initialSong}
        />

        {isAdmin && (
        <section className="space-y-2">
          <TextInput
            label="Song number"
            inputMode="numeric"
            value={numberInput}
            onChange={(e) => {
              markDirty();
              setNumberInput(e.target.value.replace(/[^\d]/g, "").slice(0, 4));
            }}
            placeholder={initialSong ? undefined : String(nextNumber)}
            compact
            className="w-[140px] font-mono"
            aria-describedby="song-number-hint"
            aria-invalid={numberInvalid || !!numberClash}
          />
          <p
            id="song-number-hint"
            className={`type-meta ${numberInvalid || numberClash ? "text-danger" : swapTarget ? "text-brand" : ""}`}
            aria-live="polite"
          >
            {numberInvalid
              ? "Enter a whole number from 1 to 9999."
              : numberClash
                ? `No. ${parsedNumber} is already used by “${numberClash.title}”. Pick another number, or leave it blank for ${songLabel(collection, nextNumber)}.`
                : swapTarget
                  ? `No. ${parsedNumber} is “${swapTarget.title}”. Saving swaps them: it becomes No. ${initialSong?.number}.`
                  : initialSong
                    ? numberChanged
                      ? `No. ${parsedNumber} is free. This song will move there.`
                      : "Shown in the catalogue and on slides. Choosing a number another song has swaps the two."
                    : parsedNumber !== null
                      ? `No. ${parsedNumber} is free.`
                      : `Leave blank to use ${songNumberText(collection, nextNumber)} (the highest number plus one).`}
          </p>
        </section>
        )}

        <section className="space-y-3">
          <p className="type-section-label">Details</p>

          {shownFieldIds.length > 0 && (
            <div className="space-y-3">
              {shownFieldIds.map((fieldId) => {
                const def = fieldDefMap.get(fieldId);
                if (!def) return null;
                return (
                  <div key={fieldId} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="type-field-label text-muted-foreground">
                        {def.name} <span className="text-muted-foreground">· {FIELD_TYPES.find((t) => t.value === def.type)?.label}</span>
                      </p>
                      {!def.is_default && (
                        <Button
                          type="button"
                          variant="icon"
                          icon={X}
                          aria-label={`Remove ${def.name}`}
                          onClick={() => removeField(fieldId)}
                        />
                      )}
                    </div>

                    {def.type === "text" && (
                      <TextInput
                        value={(metadata[fieldId] as string) ?? ""}
                        onChange={(e) => setMetadataValue(fieldId, e.target.value)}
                        compact
                      />
                    )}
                    {def.type === "number" && (
                      <TextInput
                        type="number"
                        value={(metadata[fieldId] as string) ?? ""}
                        onChange={(e) => setMetadataValue(fieldId, e.target.value)}
                        compact
                        className="w-[140px]"
                      />
                    )}
                    {def.type === "single_select" && (
                      <div className="flex flex-wrap gap-2">
                        {def.options.map((o) => (
                          <Chip
                            key={o}
                            label={o}
                            selected={metadata[fieldId] === o}
                            onClick={() => setMetadataValue(fieldId, metadata[fieldId] === o ? "" : o)}
                          />
                        ))}
                      </div>
                    )}
                    {def.type === "multi_select" && (
                      <div className="flex flex-wrap gap-2">
                        {def.options.map((o) => (
                          <Chip
                            key={o}
                            label={o}
                            selected={((metadata[fieldId] as string[]) ?? []).includes(o)}
                            onClick={() => toggleMultiSelectValue(fieldId, o)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {chipFields.length > 0 && (
            <div className="space-y-1.5">
              <p className="type-field-label">Other fields</p>
              <div className="flex flex-wrap gap-2">
                {chipFields.map((f) => (
                  <Chip key={f.id} label={`+ ${f.name}`} onClick={() => assignField(f.id)} />
                ))}
              </div>
            </div>
          )}

          {!isAdmin ? null : !showAddField ? (
            <Button type="button" variant="secondary" icon={Plus} onClick={openAddField}>
              Add field
            </Button>
          ) : (
            <div className="space-y-3 rounded-md border border-ring/60 p-4">
                <>
                  <p className="type-section-label">New field</p>
                  <TextInput
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="Field name, e.g. Key"
                    label="Name"
                    compact
                    autoFocus
                  />
                  <div className="space-y-1">
                    <p className="type-field-label text-muted-foreground">Type</p>
                    <SegmentedControl
                      aria-label="Field type"
                      grid
                      value={createType}
                      onChange={setCreateType}
                      options={FIELD_TYPES}
                    />
                  </div>
                  {(createType === "single_select" || createType === "multi_select") && (
                    <div className="space-y-2">
                      <p className="type-field-label text-muted-foreground">Options</p>
                      <div className="flex flex-wrap gap-2">
                        {createOptions.map((o) => (
                          <Chip
                            key={o}
                            label={o}
                            onRemove={() => setCreateOptions((prev) => prev.filter((x) => x !== o))}
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <TextInput
                          value={createOptionInput}
                          onChange={(e) => setCreateOptionInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addCreateOption();
                            }
                          }}
                          placeholder="New option"
                          compact
                          className="flex-1"
                        />
                        <Button type="button" variant="secondary" fullWidth={false} onClick={addCreateOption}>
                          Add
                        </Button>
                      </div>
                    </div>
                  )}
                  <DefaultFieldToggle checked={createDefault} onChange={setCreateDefault} />
                  {createError && <p className="type-meta text-danger">{createError}</p>}
                  <Button type="button" onClick={handleCreateField}>
                    Add field to song
                  </Button>
                  <Button type="button" variant="text" className="text-muted-foreground" onClick={() => setShowAddField(false)}>
                    Cancel
                  </Button>
                </>
            </div>
          )}
        </section>

        <div className="space-y-4">
          <div className="max-w-[260px]">
            <SegmentedControl
              aria-label="Edit lyrics as"
              value={lyricsMode}
              onChange={switchLyricsMode}
              options={[
                { value: "sections", label: "Sections" },
                { value: "text", label: "Text" },
              ]}
            />
          </div>
          {lyricsMode === "sections" ? (
            <LyricsEditor
              items={items}
              onChange={(next) => {
                markDirty();
                setItems(next);
              }}
            />
          ) : (
            <LyricsTextEditor
              text={lyricsText}
              sections={itemsToSections(items)}
              losses={textLosses}
              onChange={handleLyricsTextChange}
            />
          )}
        </div>

        {error && <p className="type-body text-danger">{error}</p>}

        {initialSong && canDelete && (
          <section className="space-y-2 border-t border-rule pt-6">
            <Button type="button" variant="danger" icon={Trash} onClick={() => setDeleteOpen(true)}>
              Delete song
            </Button>
            <DeleteSongDialog
              song={{ id: initialSong.id, collection, number: initialSong.number, title: initialSong.title }}
              recordingCount={recordingCount}
              open={deleteOpen}
              onOpenChange={setDeleteOpen}
            />
          </section>
        )}
      </div>

      <StickyFooterAction>
        <div className="desktop:mx-auto desktop:max-w-[720px]">
          <Button type="submit" icon={Check} disabled={saving}>
            {saving ? "Saving…" : "Save song"}
          </Button>
        </div>
      </StickyFooterAction>
    </form>
  );
}
