"use client";

import { useRef, useState } from "react";
import { ImagePlus, Save, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { newId } from "@/lib/slides/deck-model";
import { FONT_CHOICES, type DeckStyle } from "@/lib/slides/types";
import { Button } from "@/components/ui/button";
import { Select, TextInput } from "@/components/ui/text-input";
import { SegmentedControl } from "@/components/ui/segmented-control";

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border border-input bg-card px-3 py-2">
      <span className="type-body text-ink">{label}</span>
      <span className="flex items-center gap-2">
        <span className="type-mono text-muted-foreground">{value.toUpperCase()}</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-8 cursor-pointer rounded-sm border border-input bg-transparent" />
      </span>
    </label>
  );
}

// The deck's look: font, sizes, colours, background image, title layout.
// A deck follows the saved house style until "Customize for this deck"; any
// deck's look can be saved as the new house style.
export function LookPanel({
  style,
  custom,
  backgroundUrls,
  onCustomize,
  onUseHouse,
  onChange,
  onBackgroundUploaded,
  onSaveAsHouse,
  savingHouse,
}: {
  style: DeckStyle;
  custom: boolean;
  backgroundUrls: Record<string, string>;
  onCustomize: () => void;
  onUseHouse: () => void;
  onChange: (style: DeckStyle) => void;
  onBackgroundUploaded: (path: string, url: string) => void;
  onSaveAsHouse: () => void;
  savingHouse: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const set = (patch: Partial<DeckStyle>) => onChange({ ...style, ...patch });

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

  const bgUrl = style.backgroundImagePath ? backgroundUrls[style.backgroundImagePath] : null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="type-section-label">Look</p>
        {custom ? (
          <Button variant="text" className="text-muted-foreground" onClick={onUseHouse}>
            Use house style
          </Button>
        ) : (
          <Button variant="text" onClick={onCustomize}>
            Customize for this deck
          </Button>
        )}
      </div>
      <p className="type-meta">
        {custom
          ? "This deck has its own look. Save it as the house style to make it the default for new decks."
          : "Using the house style. Customize to change the look of this deck only."}
      </p>

      <fieldset disabled={!custom} className="space-y-3 disabled:opacity-60">
        <Select label="Font" value={style.fontFace} onChange={(e) => set({ fontFace: e.target.value })} compact>
          {FONT_CHOICES.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
        <p className="type-meta -mt-1">The font must be installed on the computer that shows the slides.</p>

        <div className="grid grid-cols-2 gap-3">
          <TextInput
            type="number"
            label="Lyrics size (pt)"
            min={20}
            max={96}
            value={style.lyricsFontSize}
            onChange={(e) => set({ lyricsFontSize: Math.min(96, Math.max(20, Number(e.target.value) || 54)) })}
            compact
          />
          <TextInput
            type="number"
            label="Title size (pt, 0 = auto)"
            min={0}
            max={110}
            value={style.titleFontSize}
            onChange={(e) => set({ titleFontSize: Math.min(110, Math.max(0, Number(e.target.value) || 0)) })}
            compact
          />
        </div>

        <ColorField label="Text" value={style.textColor} onChange={(v) => set({ textColor: v })} />
        <ColorField label="Background" value={style.backgroundColor} onChange={(v) => set({ backgroundColor: v })} />
        <ColorField label="Accent (divider, date)" value={style.accentColor} onChange={(v) => set({ accentColor: v })} />

        <div className="space-y-2">
          <p className="type-field-label">Background image</p>
          {style.backgroundImagePath ? (
            <div className="flex items-center gap-3">
              <div
                className="aspect-video w-28 shrink-0 rounded-sm bg-cover bg-center ring-1 ring-black/10"
                style={{ backgroundImage: bgUrl ? `url(${JSON.stringify(bgUrl)})` : undefined, backgroundColor: style.backgroundColor }}
              />
              <Button variant="text" icon={X} className="text-danger" onClick={() => set({ backgroundImagePath: null })}>
                Remove image
              </Button>
            </div>
          ) : (
            <Button variant="secondary" icon={ImagePlus} disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? "Uploading…" : "Upload image (16:9 works best)"}
            </Button>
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

        <div className="space-y-1">
          <p className="type-field-label">Lyrics across the slide</p>
          <SegmentedControl
            aria-label="Lyrics alignment"
            value={style.lyricsAlign}
            onChange={(v) => set({ lyricsAlign: v })}
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Centre" },
              { value: "right", label: "Right" },
            ]}
          />
        </div>

        <div className="space-y-1">
          <p className="type-field-label">Lyrics up and down</p>
          <SegmentedControl
            aria-label="Lyrics position"
            value={style.lyricsPosition}
            onChange={(v) => set({ lyricsPosition: v })}
            options={[
              { value: "top", label: "Top" },
              { value: "middle", label: "Middle" },
              { value: "bottom", label: "Bottom" },
            ]}
          />
        </div>

        <div className="space-y-1">
          <p className="type-field-label">Title slides</p>
          <SegmentedControl
            aria-label="Title layout"
            value={style.titleLayout}
            onChange={(v) => set({ titleLayout: v })}
            options={[
              { value: "classic", label: "Left" },
              { value: "centered", label: "Centre" },
              { value: "right", label: "Right" },
            ]}
          />
        </div>
      </fieldset>

      {custom && (
        <Button variant="secondary" icon={Save} disabled={savingHouse} onClick={onSaveAsHouse}>
          {savingHouse ? "Saving…" : "Save as house style"}
        </Button>
      )}
    </section>
  );
}
