"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { annotateSections } from "@/lib/lyrics";
import {
  defaultArrangement,
  moveSong,
  newId,
  refreshSongSnapshot,
  regenerateSong,
  removeSong,
  setArrangement,
} from "@/lib/slides/deck-model";
import type { DeckDoc, DeckSongEntry } from "@/lib/slides/types";
import type { EditorSong } from "@/lib/slides/load";
import { songLabel } from "@/lib/song-label";
import type { LyricsSectionType } from "@/types/song";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

const TYPE_MARK: Partial<Record<LyricsSectionType, string>> = { bridge: "BR", intro: "IN", outro: "OUT", other: "•" };

function sectionMark(type: LyricsSectionType, verseNumber?: number): string {
  if (type === "verse") return String(verseNumber ?? 1).padStart(2, "0");
  if (type === "chorus") return "አዝ";
  return TYPE_MARK[type] ?? "•";
}

function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function Banner({ children, actions }: { children: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="space-y-1 rounded-md border border-label p-3" role="status">
      <p className="type-meta text-ink">{children}</p>
      <div className="flex flex-wrap items-center gap-x-5">{actions}</div>
    </div>
  );
}

// The deck's songs: order, removal, and each song's sung order (which
// sections, repeats included). Also surfaces two decisions: a hand-edited
// song whose arrangement changed, and a song edited in the catalogue since
// it was added.
export function SongsPanel({
  doc,
  catalogue,
  onChange,
  onAddSongs,
}: {
  doc: DeckDoc;
  catalogue: EditorSong[];
  onChange: (doc: DeckDoc) => void;
  onAddSongs: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const bySongId = new Map(catalogue.map((s) => [s.id, s]));

  function setItems(entry: DeckSongEntry, arranged: DeckSongEntry["arranged"]) {
    onChange(setArrangement(doc, entry.key, arranged));
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="type-section-label">Songs · {doc.songs.length}</p>
        <Button variant="text" icon={Plus} onClick={onAddSongs}>
          Add songs
        </Button>
      </div>

      {doc.songs.length === 0 ? (
        <p className="type-meta">No songs yet. Add songs to build the deck.</p>
      ) : (
        <div className="divide-y divide-rule rounded-md border border-rule">
          {doc.songs.map((entry, songIndex) => {
            const open = expanded === entry.key;
            const live = bySongId.get(entry.songId);
            const stale = live && new Date(live.updated_at) > new Date(entry.songUpdatedAt);
            const slideCount = doc.slides.filter((s) => "songKey" in s && s.songKey === entry.key).length;
            const distinct = annotateSections(entry.lyrics).filter((s) => !s.isRepeat);

            return (
              <div key={entry.key} className="space-y-2 p-3">
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : entry.key)}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <span className="type-mono pt-0.5 text-muted-foreground">{songLabel(live?.collection, entry.number)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="type-body block truncate text-ink">{entry.title}</span>
                      <span className="type-meta block">
                        {slideCount} {slideCount === 1 ? "slide" : "slides"}
                        {entry.slidesEdited ? " · edited by hand" : ""} · {open ? "hide sung order" : "sung order"}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <Button variant="icon" icon={ArrowUp} aria-label="Move song up" disabled={songIndex === 0} onClick={() => onChange(moveSong(doc, songIndex, -1))} />
                    <Button
                      variant="icon"
                      icon={ArrowDown}
                      aria-label="Move song down"
                      disabled={songIndex === doc.songs.length - 1}
                      onClick={() => onChange(moveSong(doc, songIndex, 1))}
                    />
                    <Button variant="icon" icon={X} aria-label="Remove song" onClick={() => onChange(removeSong(doc, entry.key))} />
                  </div>
                </div>

                {entry.pendingRegen && (
                  <Banner
                    actions={
                      <>
                        <Button variant="text" onClick={() => onChange(regenerateSong(doc, entry.key))}>
                          Regenerate slides
                        </Button>
                        <Button
                          variant="text"
                          className="text-muted-foreground"
                          onClick={() =>
                            onChange({ ...doc, songs: doc.songs.map((s) => (s.key === entry.key ? { ...s, pendingRegen: false } : s)) })
                          }
                        >
                          Keep my slides
                        </Button>
                      </>
                    }
                  >
                    The sung order or lines per slide changed. Regenerating replaces your hand edits to this song&apos;s slides.
                  </Banner>
                )}

                {stale && live && (
                  <Banner
                    actions={
                      <Button variant="text" onClick={() => onChange(refreshSongSnapshot(doc, entry.key, live))}>
                        Update song
                      </Button>
                    }
                  >
                    This song changed since it was added to the deck. Updating takes the new lyrics and rebuilds its slides
                    (sung order and slide edits reset).
                  </Banner>
                )}

                {open && (
                  <div className="space-y-3 rounded-md bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <p className="type-section-label">Sung order</p>
                      <Button variant="text" onClick={() => setItems(entry, defaultArrangement(entry.lyrics))}>
                        Reset
                      </Button>
                    </div>
                    <div className="divide-y divide-rule border-y border-rule">
                      {entry.arranged.map((item, i) => {
                        const verseIdx = entry.arranged.slice(0, i + 1).filter((a) => a.type === "verse").length;
                        return (
                          <div key={item.id} className="flex items-center gap-2 py-1.5">
                            <span className={item.type === "chorus" ? "w-8 shrink-0 text-[13px] font-bold text-label" : "type-mono w-8 shrink-0 text-brand"}>
                              {sectionMark(item.type, verseIdx)}
                            </span>
                            <p className="type-body min-w-0 flex-1 truncate text-ink">{item.text.split("\n")[0]}</p>
                            <Button variant="icon" icon={ArrowUp} className="size-9" aria-label="Move up" disabled={i === 0} onClick={() => setItems(entry, move(entry.arranged, i, i - 1))} />
                            <Button
                              variant="icon"
                              icon={ArrowDown}
                              className="size-9"
                              aria-label="Move down"
                              disabled={i === entry.arranged.length - 1}
                              onClick={() => setItems(entry, move(entry.arranged, i, i + 1))}
                            />
                            <Button
                              variant="icon"
                              icon={X}
                              className="size-9"
                              aria-label="Remove from sung order"
                              onClick={() => setItems(entry, entry.arranged.filter((_, j) => j !== i))}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <p className="type-field-label">Tap to add to the end</p>
                    <div className="flex flex-wrap gap-2">
                      {distinct.map((s, i) => (
                        <Chip
                          key={i}
                          label={`${sectionMark(s.type, s.verseNumber)} ${s.label ?? (s.type === "chorus" ? "Chorus" : s.type)}`}
                          onClick={() => setItems(entry, [...entry.arranged, { id: newId(), type: s.type, text: s.text }])}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
