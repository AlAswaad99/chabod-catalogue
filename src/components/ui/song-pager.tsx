import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { songLabel } from "@/lib/song-label";
import type { SongCollection } from "@/types/song";

export interface PagerSong {
  collection?: SongCollection;
  number: number;
  title: string;
  /** A link, or a handler for pages that switch songs in place (offline). */
  href?: string;
  onSelect?: () => void;
}

// Previous / next song at the foot of the lyrics.
export function SongPager({ prev, next, label }: { prev: PagerSong | null; next: PagerSong | null; label?: string }) {
  if (!prev && !next) return null;
  return (
    <nav aria-label={label ?? "Previous and next song"} className="grid grid-cols-2 gap-3 px-5 pb-8">
      {prev ? <PagerCard song={prev} dir="prev" /> : <span />}
      {next ? <PagerCard song={next} dir="next" /> : <span />}
    </nav>
  );
}

function PagerCard({ song, dir }: { song: PagerSong; dir: "prev" | "next" }) {
  const isNext = dir === "next";
  const body = (
    <>
      {!isNext && <ChevronLeft size={20} className="shrink-0 text-muted-foreground" aria-hidden />}
      <span className={`min-w-0 flex-1 ${isNext ? "text-right" : ""}`}>
        <span className="type-meta block">
          {isNext ? "Next" : "Previous"} · {songLabel(song.collection, song.number)}
        </span>
        <span className="type-list-title block truncate text-ink">{song.title}</span>
      </span>
      {isNext && <ChevronRight size={20} className="shrink-0 text-muted-foreground" aria-hidden />}
    </>
  );
  const className = `flex min-h-14 items-center gap-2 rounded-md border border-rule bg-surface px-3 py-2 text-left hover:bg-secondary ${
    isNext ? "col-start-2" : ""
  }`;
  return song.href ? (
    <Link href={song.href} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={song.onSelect} className={className}>
      {body}
    </button>
  );
}
