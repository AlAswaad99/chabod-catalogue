"use client";

import { ArrowLeft, ArrowRight, ChevronsDown, ChevronsUp, Combine, Plus, Scissors, Square, Trash } from "lucide-react";
import {
  addFreeSlide,
  canMergeWithNext,
  deleteSlide,
  isFixedSlide,
  mergeWithNext,
  moveFirstLineToPrevious,
  moveLastLineToNext,
  moveSlide,
  setSlideLines,
  setSongTitleSlide,
  splitSlide,
} from "@/lib/slides/deck-model";
import type { DeckDoc } from "@/lib/slides/types";
import { Button } from "@/components/ui/button";
import { TextArea, TextInput } from "@/components/ui/text-input";

// Editor for the selected slide. Lyric edits stay in this deck; they never
// change the song in the catalogue.
export function SlidePanel({
  doc,
  index,
  onChange,
  onSelect,
}: {
  doc: DeckDoc;
  index: number;
  onChange: (doc: DeckDoc) => void;
  onSelect: (index: number) => void;
}) {
  const slide = doc.slides[index];
  if (!slide) return null;
  const songTitle =
    "songKey" in slide ? doc.songs.find((s) => s.key === slide.songKey)?.title : undefined;
  const fixed = isFixedSlide(slide);
  const last = doc.slides.length - 1;

  const kindLabel: Record<typeof slide.kind, string> = {
    "deck-title": "Deck title slide",
    closing: "Closing slide",
    "song-title": "Song title slide",
    lyrics: "Lyrics",
    text: "Custom text slide",
    blank: "Blank slide",
  };

  function apply(next: DeckDoc, nextIndex = index) {
    onChange(next);
    onSelect(Math.max(0, Math.min(nextIndex, next.slides.length - 1)));
  }

  return (
    <div className="space-y-4 rounded-md border border-ring/50 bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="type-section-label">
          Slide {index + 1} · {kindLabel[slide.kind]}
        </p>
        {songTitle && <p className="type-meta truncate">{songTitle}</p>}
      </div>

      {slide.kind === "deck-title" && (
        <div className="grid gap-3 tablet:grid-cols-2">
          <TextInput label="Deck title" value={doc.title} onChange={(e) => onChange({ ...doc, title: e.target.value })} placeholder="e.g. Sunday Service" compact />
          <TextInput type="date" label="Date" value={doc.date} onChange={(e) => onChange({ ...doc, date: e.target.value })} compact />
        </div>
      )}

      {slide.kind === "closing" && (
        <TextInput label="Closing text" value={doc.closingPhrase} onChange={(e) => onChange({ ...doc, closingPhrase: e.target.value })} compact />
      )}

      {slide.kind === "song-title" && (
        <TextInput label="Title on this slide" value={slide.title} onChange={(e) => onChange(setSongTitleSlide(doc, index, e.target.value))} compact />
      )}

      {(slide.kind === "lyrics" || slide.kind === "text") && (
        <>
          <TextArea
            label="One line per row"
            value={slide.lines.join("\n")}
            onChange={(e) => onChange(setSlideLines(doc, index, e.target.value))}
            className="min-h-36 text-[17px]"
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Button variant="text" icon={ChevronsUp} disabled={slide.lines.length < 2} onClick={() => {
                const before = doc.slides.length;
                const next = moveFirstLineToPrevious(doc, index);
                apply(next, index + (next.slides.length > before ? 1 : 0));
              }}>
              First line to previous
            </Button>
            <Button variant="text" icon={ChevronsDown} disabled={slide.lines.length < 2} onClick={() => apply(moveLastLineToNext(doc, index))}>
              Last line to next
            </Button>
            <Button variant="text" icon={Scissors} disabled={slide.lines.length < 2} onClick={() => apply(splitSlide(doc, index))}>
              Split in two
            </Button>
            <Button variant="text" icon={Combine} disabled={!canMergeWithNext(doc, index)} onClick={() => apply(mergeWithNext(doc, index))}>
              Merge with next
            </Button>
          </div>
        </>
      )}

      {slide.kind === "blank" && <p className="type-meta">An empty slide, for a pause or between songs.</p>}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-rule pt-3">
        {!fixed && (
          <>
            <Button variant="text" icon={ArrowLeft} disabled={index <= 1} onClick={() => apply(moveSlide(doc, index, -1), index - 1)}>
              Earlier
            </Button>
            <Button variant="text" icon={ArrowRight} disabled={index >= last - 1} onClick={() => apply(moveSlide(doc, index, 1), index + 1)}>
              Later
            </Button>
          </>
        )}
        {slide.kind !== "closing" && (
          <>
            <Button variant="text" icon={Plus} onClick={() => apply(addFreeSlide(doc, index, "text"), index + 1)}>
              Text slide after
            </Button>
            <Button variant="text" icon={Square} onClick={() => apply(addFreeSlide(doc, index, "blank"), index + 1)}>
              Blank after
            </Button>
          </>
        )}
        {!fixed && (
          <Button variant="text" icon={Trash} className="text-danger" onClick={() => apply(deleteSlide(doc, index), index - 1)}>
            Delete slide
          </Button>
        )}
      </div>
    </div>
  );
}
