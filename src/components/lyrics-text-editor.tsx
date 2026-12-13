"use client";

import { annotateSections } from "@/lib/lyrics";
import { LyricSection } from "@/components/ui/lyric-section";
import { TextArea } from "@/components/ui/text-input";
import type { LyricsSection } from "@/types/song";

function fitHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

// Edit song's text mode: the whole song in the import layout, read back into
// sections on every change, with the sections shown below as they'll be saved.
export function LyricsTextEditor({
  text,
  sections,
  losses,
  onChange,
}: {
  text: string;
  sections: LyricsSection[];
  /** Shown until the first edit: what switching to text would change. */
  losses: string[];
  onChange: (text: string) => void;
}) {
  const parts = sections.filter((s) => s.text.trim() !== "");
  return (
    <div className="space-y-3">
      <p className="type-meta">
        Number verses (“1.”), put “አዝ” above the chorus, and “አዝ” on its own to sing the chorus again. Intro, Bridge,
        Outro, Pre-Chorus and “Verse 3 Part 1” go on their own line. Leave a blank line between parts; indent lines for a response.
      </p>
      {losses.length > 0 && (
        <p className="type-meta rounded-md border border-label p-3 text-ink" role="status">
          Text can’t hold everything in this song: {losses.join("; ")}. Nothing changes unless you edit the text.
        </p>
      )}
      <TextArea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        onInput={(e) => fitHeight(e.currentTarget)}
        ref={fitHeight}
        aria-label="Lyrics as text"
        placeholder={"1. First verse…\n\nአዝ\nChorus…\n\n2. Second verse…\n\nአዝ"}
        className="min-h-[40vh] overflow-hidden text-[16px]"
      />
      <div className="space-y-2">
        <p className="type-section-label">
          Preview · {parts.length} {parts.length === 1 ? "part" : "parts"}
        </p>
        <div className="space-y-5 overflow-hidden rounded-md border border-rule px-5 py-4">
          {parts.length === 0 ? (
            <p className="type-meta">The song’s parts show here as you type.</p>
          ) : (
            annotateSections(parts).map((s, i) => (
              <LyricSection key={i} type={s.type} label={s.label} text={s.text} verseNumber={s.verseNumber} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
