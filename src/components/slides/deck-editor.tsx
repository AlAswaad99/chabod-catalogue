"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Save } from "lucide-react";
import { addSongs, emptyDeck, newSongEntry, renderSlides, setMaxLines } from "@/lib/slides/deck-model";
import { withStyleDefaults, type DeckDoc, type DeckStyle } from "@/lib/slides/types";
import type { EditorSong } from "@/lib/slides/load";
import { saveDeck, saveHouseStyle } from "@/lib/actions/slide-decks";
import { useToast } from "@/components/ui/toast";
import { TopBar } from "@/components/ui/top-bar";
import { TextInput } from "@/components/ui/text-input";
import { Button } from "@/components/ui/button";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";
import { SongPicker } from "./song-picker";
import { SongsPanel } from "./songs-panel";
import { SlidePanel } from "./slide-panel";
import { LookPanel } from "./look-panel";
import { SlideThumb } from "./slide-thumb";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

// The slide deck editor: deck settings, songs and their sung order, a strip
// of every slide (tap one to edit it), the look, and Save / Download.
export function DeckEditor({
  deckId: initialDeckId,
  initialDoc,
  houseStyle: initialHouseStyle,
  songs,
  backgroundUrls: initialBackgroundUrls,
}: {
  deckId: string | null;
  initialDoc: DeckDoc | null;
  houseStyle: DeckStyle;
  songs: EditorSong[];
  backgroundUrls: Record<string, string>;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [deckId, setDeckId] = useState(initialDeckId);
  const [doc, setDoc] = useState<DeckDoc>(() => initialDoc ?? emptyDeck());
  const [houseStyle, setHouseStyle] = useState(initialHouseStyle);
  const [backgroundUrls, setBackgroundUrls] = useState(initialBackgroundUrls);
  const [selected, setSelected] = useState(0);
  const [picking, setPicking] = useState(false);
  // Phones/tablets edit a slide in a bottom sheet right where it was tapped;
  // desktop keeps the editor inline under the slide grid.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingHouse, setSavingHouse] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Decks saved before a setting existed get its default.
  const style = withStyleDefaults(doc.style ?? houseStyle);
  const rendered = useMemo(() => renderSlides(doc), [doc]);
  const bgUrl = style.backgroundImagePath ? backgroundUrls[style.backgroundImagePath] : null;
  const selectedIndex = Math.min(selected, doc.slides.length - 1);

  function change(next: DeckDoc) {
    setDoc(next);
    setDirty(true);
    setError(null);
  }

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

  return (
    <div className="pb-24">
      <TopBar
        title={doc.title.trim() || (deckId ? "Untitled deck" : "New deck")}
        backHref="/admin/slides"
        right={
          <span className="type-mono text-muted-foreground">
            {doc.slides.length} slides{dirty ? " · unsaved" : ""}
          </span>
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
          </section>

          <SongsPanel doc={doc} catalogue={songs} onChange={change} onAddSongs={() => setPicking(true)} />

          <div className="hidden desktop:block">
            <LookPanel
              style={style}
              custom={doc.style !== null}
              backgroundUrls={backgroundUrls}
              onCustomize={() => change({ ...doc, style: { ...houseStyle } })}
              onUseHouse={() => change({ ...doc, style: null })}
              onChange={(s) => change({ ...doc, style: s })}
              onBackgroundUploaded={(path, url) => setBackgroundUrls((prev) => ({ ...prev, [path]: url }))}
              onSaveAsHouse={handleSaveAsHouse}
              savingHouse={savingHouse}
            />
          </div>
        </div>

        {/* Right: slides */}
        <div className="mt-8 space-y-4 desktop:mt-0">
          <p className="type-section-label">Slides · tap one to edit</p>
          <div className="grid grid-cols-2 gap-3 tablet:grid-cols-3 desktop:grid-cols-3">
            {rendered.map((slide, i) => {
              const active = i === selectedIndex;
              return (
                <button
                  key={doc.slides[i].id}
                  type="button"
                  onClick={() => {
                    setSelected(i);
                    if (!window.matchMedia("(min-width: 1200px)").matches) setSheetOpen(true);
                  }}
                  aria-pressed={active}
                  aria-label={`Slide ${i + 1}`}
                  className={`space-y-1 rounded-md p-1 text-left transition-colors ${active ? "bg-primary/15 ring-2 ring-ring" : "hover:bg-secondary"}`}
                >
                  <SlideThumb slide={slide} style={style} backgroundUrl={bgUrl} />
                  <p className="type-mono px-0.5 text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</p>
                </button>
              );
            })}
          </div>

          <div className="hidden desktop:block">
            <SlidePanel doc={doc} index={selectedIndex} onChange={change} onSelect={setSelected} />
          </div>

          <Drawer open={sheetOpen} onOpenChange={setSheetOpen} showSwipeHandle>
            <DrawerContent className="desktop:hidden">
              <DrawerHeader className="sr-only">
                <DrawerTitle>Edit slide {selectedIndex + 1}</DrawerTitle>
                <DrawerDescription>Change this slide&apos;s text, move lines, or reorder it.</DrawerDescription>
              </DrawerHeader>
              <div className="max-h-[82dvh] space-y-3 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2">
                {rendered[selectedIndex] && (
                  <div className="mx-auto max-w-sm">
                    <SlideThumb slide={rendered[selectedIndex]} style={style} backgroundUrl={bgUrl} />
                  </div>
                )}
                <SlidePanel doc={doc} index={selectedIndex} onChange={change} onSelect={setSelected} />
              </div>
            </DrawerContent>
          </Drawer>

          <div className="desktop:hidden">
            <LookPanel
              style={style}
              custom={doc.style !== null}
              backgroundUrls={backgroundUrls}
              onCustomize={() => change({ ...doc, style: { ...houseStyle } })}
              onUseHouse={() => change({ ...doc, style: null })}
              onChange={(s) => change({ ...doc, style: s })}
              onBackgroundUploaded={(path, url) => setBackgroundUrls((prev) => ({ ...prev, [path]: url }))}
              onSaveAsHouse={handleSaveAsHouse}
              savingHouse={savingHouse}
            />
          </div>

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
