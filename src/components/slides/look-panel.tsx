"use client";

import { useRef, useState } from "react";
import { ImagePlus, RotateCcw, Save, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { applyLook, newId, resetAllLooks, slideGroup, type LookPatch } from "@/lib/slides/deck-model";
import { FONT_CHOICES, slideStyle, type DeckDoc, type DeckStyle } from "@/lib/slides/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/text-input";
import { SegmentedControl } from "@/components/ui/segmented-control";

const MIXED = Symbol("mixed");
type Value<T> = T | typeof MIXED;

/** The single value the slides share for a setting, or MIXED. */
function shared<T>(values: T[]): Value<T> {
  if (values.length === 0) return MIXED;
  return values.every((v) => v === values[0]) ? values[0] : MIXED;
}

function ColorField({ label, value, onChange }: { label: string; value: Value<string>; onChange: (v: string) => void }) {
  const mixed = value === MIXED;
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border border-input bg-card px-3 py-2">
      <span className="type-body text-ink">{label}</span>
      <span className="flex items-center gap-2">
        <span className="type-mono text-muted-foreground">{mixed ? "Mixed" : value.toUpperCase()}</span>
        <input
          type="color"
          value={mixed ? "#888888" : value}
          onChange={(e) => onChange(e.target.value)}
          className="size-8 cursor-pointer rounded-sm border border-input bg-transparent"
        />
      </span>
    </label>
  );
}

// A number box that shows "Mixed" when the slides differ, lets you type freely,
// and applies the value once it's a valid size (or on leaving the box).
function SizeField({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: Value<number>;
  min: number;
  max: number;
  onCommit: (n: number) => void;
}) {
  const shown = value === MIXED ? "" : String(value);
  const [draft, setDraft] = useState(shown);
  const [prevShown, setPrevShown] = useState(shown);
  if (shown !== prevShown) {
    setPrevShown(shown);
    setDraft(shown);
  }

  function commit(raw: string, clamp: boolean) {
    const n = Number(raw);
    if (raw.trim() === "" || Number.isNaN(n)) return;
    if (n >= min && n <= max) onCommit(Math.round(n));
    else if (clamp) onCommit(Math.min(max, Math.max(min, Math.round(n))));
  }

  return (
    <label className="block space-y-1">
      <span className="type-field-label block">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        placeholder={value === MIXED ? "Mixed" : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          commit(e.target.value, false);
        }}
        onBlur={() => {
          commit(draft, true);
          setDraft(shown);
        }}
        className="h-11 w-full rounded-md border border-input bg-card px-3 type-body text-ink shadow-xs placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/25"
      />
    </label>
  );
}

// The Look panel edits the selected slides. With every slide selected (the
// default) it edits the deck's look; with some selected, it gives just those
// slides their own look. Settings the selected slides disagree on show "Mixed".
export function LookPanel({
  doc,
  deckStyle,
  selection,
  backgroundUrls,
  onChange,
  onBackgroundUploaded,
  onSaveAsHouse,
  canUpload,
  savingHouse,
}: {
  doc: DeckDoc;
  deckStyle: DeckStyle;
  /** "all", or the ids of the selected slides. */
  selection: "all" | string[];
  backgroundUrls: Record<string, string>;
  onChange: (doc: DeckDoc) => void;
  onBackgroundUploaded: (path: string, url: string) => void;
  /** Omitted when the house style can't be changed. */
  onSaveAsHouse?: () => void;
  canUpload: boolean;
  savingHouse: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const all = selection === "all";
  const ids = all ? null : new Set(selection);
  const slides = all ? doc.slides : doc.slides.filter((s) => ids!.has(s.id));
  const lyricSlides = slides.filter((s) => slideGroup(s) === "lyrics");
  const titleSlides = slides.filter((s) => slideGroup(s) === "title");
  const textSlides = slides.filter((s) => slideGroup(s) !== "blank");
  const eff = (s: (typeof slides)[number]) => slideStyle(deckStyle, s.override);

  const set = (patch: LookPatch) => onChange(applyLook(doc, deckStyle, all ? "all" : selection, patch));
  const pick = <T,>(v: Value<T>): T => (v === MIXED ? ("" as T) : v);

  const font = shared(textSlides.map((s) => eff(s).fontFace));
  const textColor = shared(textSlides.map((s) => eff(s).textColor));
  const background = shared(slides.map((s) => eff(s).backgroundColor));
  const lyricSize = shared(lyricSlides.map((s) => eff(s).lyricsFontSize));
  const across = shared(lyricSlides.map((s) => eff(s).lyricsAlign));
  const upDown = shared(lyricSlides.map((s) => eff(s).lyricsPosition));
  const titleSize = shared(titleSlides.map((s) => eff(s).titleFontSize));
  const titleLayout = shared(titleSlides.map((s) => eff(s).titleLayout));
  const accent = shared(titleSlides.map((s) => eff(s).accentColor));
  const hidden = shared(slides.map((s) => !!s.override?.hideBackgroundImage));

  async function handleFile(file: File) {
    setUploadError(null);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setUploadError("Use a PNG, JPEG or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("The image must be 5 MB or smaller.");
      return;
    }
    setUploading(true);
    const supabase = createClient();
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `backgrounds/${newId()}.${ext}`;
    const { error } = await supabase.storage.from("slide-assets").upload(path, file, { contentType: file.type });
    if (error) {
      setUploading(false);
      setUploadError(error.message);
      return;
    }
    const { data } = await supabase.storage.from("slide-assets").createSignedUrl(path, 60 * 60 * 6);
    setUploading(false);
    onBackgroundUploaded(path, data?.signedUrl ?? "");
    set({ backgroundImagePath: path });
  }

  const bgUrl = deckStyle.backgroundImagePath ? backgroundUrls[deckStyle.backgroundImagePath] : null;

  if (slides.length === 0) {
    return (
      <section className="space-y-2">
        <p className="type-section-label">Look</p>
        <p className="type-meta">No slides selected. Tick slides (or “All”) to change how they look.</p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="space-y-0.5">
        <p className="type-section-label">Look</p>
        <p className="type-meta">
          {all
            ? `All ${doc.slides.length} slides. Changes apply to the whole deck.`
            : `${slides.length} of ${doc.slides.length} slides selected. Changes apply to these slides only.`}
        </p>
      </div>

      {textSlides.length > 0 && (
        <div className="space-y-3">
          <Select
            label="Font"
            value={font === MIXED ? "__mixed__" : font}
            onChange={(e) => e.target.value !== "__mixed__" && set({ fontFace: e.target.value })}
            compact
          >
            {font === MIXED && (
              <option value="__mixed__" disabled>
                Mixed
              </option>
            )}
            {FONT_CHOICES.map((f) => (
              <option key={f.value || "default"} value={f.value}>
                {f.label}
              </option>
            ))}
          </Select>
          <p className="type-meta -mt-2">The font must be installed on the computer that shows the slides.</p>
          <ColorField label="Text" value={textColor} onChange={(v) => set({ textColor: v })} />
        </div>
      )}
      <ColorField label="Background" value={background} onChange={(v) => set({ backgroundColor: v })} />

      {all ? (
        <div className="space-y-2">
          <p className="type-field-label">Background image</p>
          {deckStyle.backgroundImagePath ? (
            <div className="flex items-center gap-3">
              <div
                className="aspect-video w-28 shrink-0 rounded-sm bg-cover bg-center ring-1 ring-black/10"
                style={{ backgroundImage: bgUrl ? `url(${JSON.stringify(bgUrl)})` : undefined, backgroundColor: deckStyle.backgroundColor }}
              />
              <Button variant="text" icon={X} className="text-danger" onClick={() => set({ backgroundImagePath: null })}>
                Remove image
              </Button>
            </div>
          ) : canUpload ? (
            <Button variant="secondary" icon={ImagePlus} disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? "Uploading…" : "Upload image (16:9 works best)"}
            </Button>
          ) : (
            <p className="type-meta">None.</p>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void handleFile(f);
            }}
          />
          {uploadError && <p className="type-meta text-danger">{uploadError}</p>}
        </div>
      ) : (
        deckStyle.backgroundImagePath && (
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={hidden === true}
              ref={(el) => {
                if (el) el.indeterminate = hidden === MIXED;
              }}
              onChange={(e) => set({ hideBackgroundImage: e.target.checked })}
              className="size-5 accent-[var(--primary)]"
            />
            <span className="type-body text-ink">Hide the background image on these slides</span>
          </label>
        )
      )}

      {lyricSlides.length > 0 && (
        <div className="space-y-3 rounded-md border border-rule p-3">
          <p className="type-field-label">Lyric slides ({lyricSlides.length})</p>
          <SizeField label="Text size (pt)" value={lyricSize} min={20} max={96} onCommit={(n) => set({ lyricsFontSize: n })} />
          <div className="space-y-1">
            <p className="type-field-label">Across</p>
            <SegmentedControl
              aria-label="Lyrics alignment"
              value={pick(across)}
              onChange={(v) => set({ lyricsAlign: v })}
              options={[
                { value: "left", label: "Left" },
                { value: "center", label: "Centre" },
                { value: "right", label: "Right" },
              ]}
            />
          </div>
          <div className="space-y-1">
            <p className="type-field-label">Up and down</p>
            <SegmentedControl
              aria-label="Lyrics position"
              value={pick(upDown)}
              onChange={(v) => set({ lyricsPosition: v })}
              options={[
                { value: "top", label: "Top" },
                { value: "middle", label: "Middle" },
                { value: "bottom", label: "Bottom" },
              ]}
            />
          </div>
        </div>
      )}

      {titleSlides.length > 0 && (
        <div className="space-y-3 rounded-md border border-rule p-3">
          <p className="type-field-label">Title slides ({titleSlides.length})</p>
          <SizeField label="Title size (pt, 0 = auto)" value={titleSize} min={0} max={110} onCommit={(n) => set({ titleFontSize: n })} />
          <div className="space-y-1">
            <p className="type-field-label">Layout</p>
            <SegmentedControl
              aria-label="Title layout"
              value={pick(titleLayout)}
              onChange={(v) => set({ titleLayout: v })}
              options={[
                { value: "classic", label: "Left" },
                { value: "centered", label: "Centre" },
                { value: "right", label: "Right" },
              ]}
            />
          </div>
          <ColorField label="Accent (divider, date)" value={accent} onChange={(v) => set({ accentColor: v })} />
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-rule pt-3">
        {onSaveAsHouse && (
          <Button variant="secondary" icon={Save} disabled={savingHouse} onClick={onSaveAsHouse}>
            {savingHouse ? "Saving…" : "Save deck look as house style"}
          </Button>
        )}
        <Button variant="text" icon={RotateCcw} className="text-muted-foreground" onClick={() => onChange(resetAllLooks(doc))}>
          Reset all looks to house style
        </Button>
      </div>
    </section>
  );
}
