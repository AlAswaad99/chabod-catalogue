"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, Palette, Redo2, Save, Undo2 } from "lucide-react";
import { addSongs, emptyDeck, newSongEntry, renderSlides, setMaxLines } from "@/lib/slides/deck-model";
import { hasOverride, slideStyle, withStyleDefaults, type DeckDoc, type DeckStyle } from "@/lib/slides/types";
import type { EditorSong } from "@/lib/slides/load";
import type { SetListKind } from "@/lib/set-lists";
import Link from "next/link";
import { saveDeck, saveHouseStyle } from "@/lib/actions/slide-decks";
import { setDeckShared } from "@/lib/actions/set-lists";
import { CheckCard } from "@/components/ui/check-card";
import { useToast } from "@/components/ui/toast";
import { TopBar } from "@/components/ui/top-bar";
import { TextInput } from "@/components/ui/text-input";
import { Button } from "@/components/ui/button";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { SongPicker } from "./song-picker";
import { SongsPanel } from "./songs-panel";
import { SlidePanel } from "./slide-panel";
import { LookPanel } from "./look-panel";
import { SlideThumb } from "./slide-thumb";

const HISTORY_LIMIT = 100;
// Changes closer together than this (typing, dragging a colour) count as one
// undo step.
const COALESCE_MS = 700;

// The slide deck editor: deck settings, songs and their sung order, every
// slide (tap one to edit its text; tick slides to change their look), the
// Look panel for the selection, undo/redo, and Save / Download.
export function DeckEditor({
  deckId: initialDeckId,
  initialDoc,
  houseStyle: initialHouseStyle,
  songs,
  backgroundUrls: initialBackgroundUrls,
  setList: initialSetList,
  isAdmin,
}: {
  deckId: string | null;
  initialDoc: DeckDoc | null;
  houseStyle: DeckStyle;
  songs: EditorSong[];
  backgroundUrls: Record<string, string>;
  /** The set list made from this deck, if it was ever shared. */
  setList: { id: string; shared: boolean; kind: SetListKind } | null;
  /** Leaders edit their session's deck: no deck list, house style or uploads. */
  isAdmin: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [deckId, setDeckId] = useState(initialDeckId);
  const [doc, setDoc] = useState<DeckDoc>(() => initialDoc ?? emptyDeck());
  const [past, setPast] = useState<DeckDoc[]>([]);
  const [future, setFuture] = useState<DeckDoc[]>([]);
  const lastChangeAt = useRef(0);

  const [houseStyle, setHouseStyle] = useState(initialHouseStyle);
  const [backgroundUrls, setBackgroundUrls] = useState(initialBackgroundUrls);
  const [selected, setSelected] = useState(0);
  // Slides ticked for the Look panel: everything by default.
  const [selection, setSelection] = useState<"all" | string[]>("all");
  const [picking, setPicking] = useState(false);
  // Phones/tablets edit a slide (and the look) in bottom sheets; desktop inline.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingHouse, setSavingHouse] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setList, setSetList] = useState(initialSetList);
  const [sharing, setSharing] = useState(false);

  // Decks saved before a setting existed get its default.
  const style = withStyleDefaults(doc.style ?? houseStyle);
  const worship = !isAdmin || setList?.kind === "worship";
  const rendered = useMemo(() => renderSlides(doc), [doc]);
  const bgUrl = style.backgroundImagePath ? backgroundUrls[style.backgroundImagePath] : null;
  const selectedIndex = Math.min(selected, doc.slides.length - 1);

  // The ticked slides that still exist; "all" when every slide is ticked.
  const liveIds = doc.slides.map((s) => s.id);
  const ticked = selection === "all" ? liveIds : selection.filter((id) => liveIds.includes(id));
  const lookTarget: "all" | string[] = selection === "all" || ticked.length === liveIds.length ? "all" : ticked;
  const isTicked = (id: string) => lookTarget === "all" || ticked.includes(id);

  function toggleTick(id: string) {
    const next = isTicked(id) ? ticked.filter((x) => x !== id) : [...ticked, id];
    setSelection(next.length === liveIds.length ? "all" : next);
  }

  // ── history ──
  function change(next: DeckDoc) {
    const now = Date.now();
    if (now - lastChangeAt.current > COALESCE_MS) setPast((p) => [...p.slice(-(HISTORY_LIMIT - 1)), doc]);
    lastChangeAt.current = now;
    setFuture([]);
    setDoc(next);
    setDirty(true);
    setError(null);
  }

  function undo() {
    if (past.length === 0) return;
    setFuture((f) => [doc, ...f]);
    setDoc(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    lastChangeAt.current = 0;
    setDirty(true);
  }

  function redo() {
    if (future.length === 0) return;
    setPast((p) => [...p, doc]);
    setDoc(future[0]);
    setFuture((f) => f.slice(1));
    lastChangeAt.current = 0;
    setDirty(true);
  }

  // Ctrl/⌘+Z, Ctrl/⌘+Shift+Z (or Ctrl+Y). Inside a text box the browser's own
  // undo for that box wins.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  async function handleSave() {
    setSaving(true);
    setError(null);
    const { data, error: err } = await saveDeck(deckId, doc);
    setSaving(false);
    if (err || !data) {
      setError(err ?? "Couldn't save the deck.");
      return;
    }
    setDirty(false);
    showToast("Deck saved");
    if (!deckId) {
      setDeckId(data.id);
      router.replace(`/admin/slides/${data.id}`);
    }
  }

  async function toggleShare(shared: boolean) {
    if (!deckId) return;
    setSharing(true);
    setError(null);
    const { data, error: err, warning } = await setDeckShared(deckId, doc, shared);
    setSharing(false);
    if (err || !data) {
      setError(err ?? "Couldn't change sharing.");
      return;
    }
    setSetList({ id: data.id, shared, kind: setList?.kind ?? "choir" });
    showToast(warning ?? (shared ? "Shared with members" : "No longer shared"));
  }

  async function handleDownload() {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch("/api/slides/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: doc.title.trim() || "songs", style, slides: rendered }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Couldn't generate the PowerPoint.");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${doc.title.trim() || "songs"}.pptx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  async function handleSaveAsHouse() {
    setSavingHouse(true);
    const { error: err } = await saveHouseStyle(style);
    setSavingHouse(false);
    if (err) {
      setError(err);
      return;
    }
    setHouseStyle(style);
    showToast("House style saved");
  }

  if (picking) {
    return (
      <SongPicker
        songs={songs}
        inDeck={new Set(doc.songs.map((s) => s.songId))}
        onCancel={() => setPicking(false)}
        onAdd={(picked) => {
          change(addSongs(doc, picked.map(newSongEntry)));
          setPicking(false);
        }}
      />
    );
  }

  const lookPanel = (
    <LookPanel
      doc={doc}
      deckStyle={style}
      selection={lookTarget}
      backgroundUrls={backgroundUrls}
      onChange={change}
      onBackgroundUploaded={(path, url) => setBackgroundUrls((prev) => ({ ...prev, [path]: url }))}
      onSaveAsHouse={isAdmin ? handleSaveAsHouse : undefined}
      canUpload={isAdmin}
      savingHouse={savingHouse}
    />
  );

  return (
    <div className="pb-24">
      <TopBar
        title={doc.title.trim() || (deckId ? "Untitled deck" : "New deck")}
        backHref={isAdmin ? "/admin/slides" : setList ? `/worship/sessions/${setList.id}` : "/sets?kind=worship"}
        right={
          <div className="flex items-center gap-1">
            <Button variant="icon" icon={Undo2} aria-label="Undo" disabled={past.length === 0} onClick={undo} />
            <Button variant="icon" icon={Redo2} aria-label="Redo" disabled={future.length === 0} onClick={redo} />
            <span className="type-mono hidden pl-2 text-muted-foreground tablet:inline">
              {doc.slides.length} slides{dirty ? " · unsaved" : ""}
            </span>
          </div>
        }
      />

      <div className="gap-8 px-5 py-5 desktop:grid desktop:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Left: settings, songs, look */}
        <div className="space-y-8">
          <section className="space-y-3">
            <p className="type-section-label">Deck</p>
            <TextInput label="Deck title" value={doc.title} onChange={(e) => change({ ...doc, title: e.target.value })} placeholder="e.g. Sunday Service" compact />
            <div className="grid grid-cols-2 gap-3">
              <TextInput type="date" label="Date" value={doc.date} onChange={(e) => change({ ...doc, date: e.target.value })} compact />
              <TextInput label="Closing slide" value={doc.closingPhrase} onChange={(e) => change({ ...doc, closingPhrase: e.target.value })} compact />
            </div>
            <TextInput
              type="number"
              min={1}
              max={10}
              label="Max lines per lyric slide"
              value={doc.maxLinesPerSlide}
              onChange={(e) => change(setMaxLines(doc, Math.min(10, Math.max(1, Number(e.target.value) || 4))))}
              compact
              className="w-24"
            />
            <CheckCard
              checked={!!setList?.shared}
              onChange={toggleShare}
              disabled={!deckId || sharing}
              label={worship ? "Share the session" : "Share with members as a set list"}
              description={
                !deckId ? (
                  "Save the deck first."
                ) : setList?.shared ? (
                  <>
                    {worship ? "Everyone sees" : "Members see"} these songs, in this order, under Set lists. It follows the deck each time you save.{" "}
                    <Link href={`/sets/${setList.id}`} className="font-semibold text-brand underline-offset-2 hover:underline">
                      Open set list
                    </Link>
                  </>
                ) : worship ? (
                  "Everyone sees these songs, in this order, under Set lists, Worship. No message is sent."
                ) : (
                  "Members see these songs, in this order, under Set lists. Linked members get a Telegram message the first time."
                )
              }
            />
          </section>

          <SongsPanel doc={doc} catalogue={songs} onChange={change} onAddSongs={() => setPicking(true)} />

          <div className="hidden desktop:block">{lookPanel}</div>
        </div>

        {/* Right: slides */}
        <div className="mt-8 space-y-3 desktop:mt-0">
          <p className="type-section-label">Slides · tap to edit · tick to style</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Button variant="text" onClick={() => setSelection("all")} disabled={lookTarget === "all"}>
              All
            </Button>
            <Button variant="text" onClick={() => setSelection([])} disabled={ticked.length === 0}>
              None
            </Button>
            <span className="type-meta">
              {lookTarget === "all" ? `All ${liveIds.length} selected` : `${ticked.length} of ${liveIds.length} selected`}
            </span>
            <Button variant="secondary" icon={Palette} fullWidth={false} className="ml-auto h-10 px-3 desktop:hidden" onClick={() => setLookOpen(true)}>
              Look
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 tablet:grid-cols-3 desktop:grid-cols-3">
            {rendered.map((slide, i) => {
              const active = i === selectedIndex;
              const id = doc.slides[i].id;
              const on = isTicked(id);
              return (
                <div key={id} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(i);
                      if (!window.matchMedia("(min-width: 1200px)").matches) setSheetOpen(true);
                    }}
                    aria-pressed={active}
                    aria-label={`Slide ${i + 1}`}
                    className={`w-full space-y-1 rounded-md p-1 text-left transition-colors ${active ? "bg-primary/15 ring-2 ring-ring" : "hover:bg-secondary"}`}
                  >
                    <div className="relative">
                      <SlideThumb
                        slide={slide}
                        style={slideStyle(style, slide.override)}
                        backgroundUrl={slide.override?.hideBackgroundImage ? null : bgUrl}
                      />
                      {hasOverride(slide.override) && (
                        <span
                          className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-fill ring-2 ring-background"
                          title="This slide has its own look"
                          aria-label="Customized look"
                        />
                      )}
                    </div>
                    <p className="type-mono px-0.5 pl-8 text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</p>
                  </button>
                  {/* Tick for the Look panel — a sibling of the slide button, not inside it. */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={`Select slide ${i + 1} for styling`}
                    onClick={() => toggleTick(id)}
                    className="absolute bottom-0.5 left-1 flex size-7 items-center justify-center"
                  >
                    <span
                      className={`flex size-5 items-center justify-center rounded-sm border ${
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                      }`}
                    >
                      {on && <Check size={13} strokeWidth={3} aria-hidden />}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="hidden desktop:block">
            <SlidePanel doc={doc} index={selectedIndex} onChange={change} onSelect={setSelected} />
          </div>

          {/* Phones/tablets: slide text editor in a sheet. */}
          <Drawer open={sheetOpen} onOpenChange={setSheetOpen} showSwipeHandle>
            <DrawerContent className="desktop:hidden">
              <DrawerHeader className="sr-only">
                <DrawerTitle>Edit slide {selectedIndex + 1}</DrawerTitle>
                <DrawerDescription>Change this slide&apos;s text, move lines, or reorder it.</DrawerDescription>
              </DrawerHeader>
              <div className="max-h-[82dvh] space-y-3 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">
                {rendered[selectedIndex] && (
                  <div className="mx-auto max-w-sm">
                    <SlideThumb
                      slide={rendered[selectedIndex]}
                      style={slideStyle(style, rendered[selectedIndex].override)}
                      backgroundUrl={rendered[selectedIndex].override?.hideBackgroundImage ? null : bgUrl}
                    />
                  </div>
                )}
                <SlidePanel doc={doc} index={selectedIndex} onChange={change} onSelect={setSelected} />
              </div>
            </DrawerContent>
          </Drawer>

          {/* Phones/tablets: the Look panel in a sheet. */}
          <Drawer open={lookOpen} onOpenChange={setLookOpen} showSwipeHandle>
            <DrawerContent className="desktop:hidden">
              <DrawerHeader className="sr-only">
                <DrawerTitle>Look of the selected slides</DrawerTitle>
                <DrawerDescription>Font, size, colours and alignment for the ticked slides.</DrawerDescription>
              </DrawerHeader>
              <div className="max-h-[82dvh] overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">{lookPanel}</div>
            </DrawerContent>
          </Drawer>

          {error && <p className="type-body text-danger">{error}</p>}
        </div>
      </div>

      <StickyFooterAction>
        <div className="flex gap-3 desktop:mx-auto desktop:max-w-[760px]">
          <Button variant="secondary" icon={Save} disabled={saving || (!dirty && deckId !== null)} onClick={handleSave} className="flex-1">
            {saving ? "Saving…" : deckId ? (dirty ? "Save changes" : "Saved") : "Save deck"}
          </Button>
          <Button icon={Download} disabled={downloading || doc.songs.length === 0} onClick={handleDownload} className="flex-1">
            {downloading ? "Generating…" : "Download PowerPoint"}
          </Button>
        </div>
      </StickyFooterAction>
    </div>
  );
}
