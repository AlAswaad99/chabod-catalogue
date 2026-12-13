"use client";

import { useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import { TopBar } from "@/components/ui/top-bar";
import { SearchBar } from "@/components/ui/search-bar";
import { Button } from "@/components/ui/button";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";
import type { EditorSong } from "@/lib/slides/load";
import { songLabel } from "@/lib/song-label";

// Full-screen multi-select of catalogue songs to add to the deck.
export function SongPicker({
  songs,
  inDeck,
  addedLabel = "In deck",
  title = "Add songs",
  confirmLabel = (count) => `Add ${count} ${count === 1 ? "song" : "songs"} in this order`,
  emptyLabel = "Select songs to add",
  onCancel,
  onAdd,
}: {
  songs: EditorSong[];
  inDeck: Set<string>;
  addedLabel?: string;
  title?: string;
  confirmLabel?: (count: number) => string;
  emptyLabel?: string;
  onCancel: () => void;
  onAdd: (songs: EditorSong[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const q = search.trim().toLowerCase();
  const rows = useMemo(
    () =>
      songs.filter(
        (s) =>
          !q || s.title.toLowerCase().includes(q) || String(s.number).includes(q) || songLabel(s.collection, s.number).toLowerCase() === q,
      ),
    [songs, q],
  );

  function toggle(id: string) {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={title} onClose={onCancel} />
      <div className="px-5 py-3">
        <SearchBar value={search} onChange={setSearch} placeholder="Search title or number…" autoFocus />
      </div>
      <div className="flex-1 divide-y divide-rule">
        {rows.map((song) => {
          const on = checked.includes(song.id);
          const order = checked.indexOf(song.id) + 1;
          return (
            <button
              key={song.id}
              type="button"
              onClick={() => toggle(song.id)}
              aria-pressed={on}
              className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-secondary/50"
            >
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-sm border text-[11px] font-bold ${
                  on ? "border-primary bg-primary text-primary-foreground" : "border-input"
                }`}
              >
                {on ? order : null}
              </span>
              <span className="type-mono shrink-0 text-muted-foreground">{songLabel(song.collection, song.number)}</span>
              <span className="type-body min-w-0 flex-1 truncate text-ink">{song.title}</span>
              {inDeck.has(song.id) && <span className="type-meta shrink-0 text-label">{addedLabel}</span>}
            </button>
          );
        })}
      </div>
      <StickyFooterAction>
        <Button
          icon={checked.length ? Plus : Check}
          disabled={checked.length === 0}
          onClick={() => onAdd(checked.map((id) => songs.find((s) => s.id === id)!).filter(Boolean))}
        >
          {checked.length === 0 ? emptyLabel : confirmLabel(checked.length)}
        </Button>
      </StickyFooterAction>
    </div>
  );
}
