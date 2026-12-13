"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { stageScreens } from "@/lib/stage";
import { songNumberText } from "@/lib/song-label";
import { useWakeLockWhileMounted } from "@/components/song-lyrics";
import type { LyricsSection, LyricsSectionType, SongCollection } from "@/types/song";

export interface StageSong {
  id: string;
  collection?: SongCollection;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  /** The session's key and note for this song. */
  detail?: string;
}

const SECTION_LABEL: Partial<Record<LyricsSectionType, string>> = {
  chorus: "አዝ",
  intro: "Intro",
  bridge: "Bridge",
  outro: "Outro",
};

const MIN_FONT = 14;
const MAX_FONT = 220;

// Largest font size at which the text still fits its box.
function fitText(box: HTMLElement, text: HTMLElement) {
  let lo = MIN_FONT;
  let hi = MAX_FONT;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    text.style.fontSize = `${mid}px`;
    if (text.scrollHeight <= box.clientHeight && text.scrollWidth <= box.clientWidth) lo = mid;
    else hi = mid;
  }
  text.style.fontSize = `${lo}px`;
}

// Stage mode: one section per screen, sized to fill it, for leading from a
// phone or a projector. Tap the right half (or swipe left, or →/Space) for the
// next screen, the left half (swipe right, ←) to go back, Esc to leave.
export function StageView({ songs, exitHref, onExit }: { songs: StageSong[]; exitHref?: string; onExit?: () => void }) {
  const router = useRouter();
  const screens = useMemo(() => stageScreens(songs), [songs]);
  const [index, setIndex] = useState(0);
  const [viewport, setViewport] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  useWakeLockWhileMounted();

  const screen = screens[Math.min(index, screens.length - 1)];
  const go = useCallback((dir: 1 | -1) => setIndex((i) => Math.max(0, Math.min(screens.length - 1, i + dir))), [screens.length]);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    if (onExit) onExit();
    else if (exitHref) router.push(exitHref);
  }, [exitHref, onExit, router]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        go(1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Escape") {
        exit();
      }
    }
    const onResize = () => setViewport((v) => v + 1);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      root.style.overflow = overflow;
    };
  }, [go, exit]);

  useLayoutEffect(() => {
    if (boxRef.current && textRef.current) fitText(boxRef.current, textRef.current);
  }, [index, viewport]);

  function handleClick(e: React.MouseEvent) {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    go(e.clientX > window.innerWidth / 2 ? 1 : -1);
  }

  const song = screen.kind === "end" ? null : songs[screen.song];
  const isChorus = screen.kind === "lyrics" && screen.type === "chorus";

  return (
    <div
      className={`fixed inset-0 z-[100] flex select-none flex-col ${isChorus ? "bg-band" : "bg-ground"} text-ink`}
      onClick={handleClick}
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = true;
          go(dx < 0 ? 1 : -1);
        }
      }}
      role="region"
      aria-label="Stage mode"
    >
      <div className="flex h-12 shrink-0 items-center gap-3 px-4 text-muted-foreground">
        <p className="type-meta min-w-0 flex-1 truncate">
          {song ? `${songNumberText(song.collection, song.number)} · ${song.title}` : "End"}
          {song?.detail ? ` · ${song.detail}` : ""}
          {songs.length > 1 && song ? ` · song ${(screen as { song: number }).song + 1} of ${songs.length}` : ""}
        </p>
        <span className="type-mono shrink-0">
          {index + 1}/{screens.length}
        </span>
        <button
          type="button"
          aria-label="Leave stage mode"
          className="-mr-2 flex size-11 shrink-0 items-center justify-center text-ink"
          onClick={(e) => {
            e.stopPropagation();
            exit();
          }}
        >
          <X size={24} />
        </button>
      </div>

      <div ref={boxRef} className="mx-4 mb-6 flex min-h-0 flex-1 items-center justify-center overflow-hidden tablet:mx-10">
        <div ref={textRef} className="w-full text-center leading-[1.25]" aria-live="polite">
          {screen.kind === "title" && (
            <>
              <p className="type-mono text-[0.35em] text-brand">{songNumberText(songs[screen.song].collection, screen.number)}</p>
              <p className="font-bold">{screen.title}</p>
              {songs[screen.song].detail && <p className="text-[0.35em] text-muted-foreground">{songs[screen.song].detail}</p>}
            </>
          )}
          {screen.kind === "lyrics" && (
            <>
              {(SECTION_LABEL[screen.type] || screen.parts > 1) && (
                <p className="pb-[0.2em] text-[0.35em] font-bold text-label">
                  {SECTION_LABEL[screen.type] ?? ""}
                  {screen.parts > 1 ? ` ${screen.part}/${screen.parts}` : ""}
                </p>
              )}
              {screen.lines.map((line, i) => (
                <p key={i} className="text-balance">
                  {line.trim()}
                </p>
              ))}
            </>
          )}
          {screen.kind === "end" && (
            <>
              <p className="font-bold">End</p>
              <p className="text-[0.35em] text-muted-foreground">Tap ✕ to leave, or tap left to go back.</p>
            </>
          )}
        </div>
      </div>

      {index === 0 && (
        <p className="type-meta pointer-events-none absolute inset-x-0 bottom-3 text-center text-muted-foreground">
          Tap the right side to go on, the left to go back
        </p>
      )}
    </div>
  );
}
