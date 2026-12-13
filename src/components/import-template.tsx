"use client";

import { useState } from "react";
import { ChevronDown, Copy, Download, FileInput } from "lucide-react";
import { importTemplateLines, importTemplateText } from "@/lib/bulk-import/template";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";

// The layout the importer reads, shown line by line with what each line does,
// and ready to copy, download (to fill in elsewhere) or start from in the box.
export function ImportTemplate({
  nextNumber,
  singer,
  hasText,
  onUse,
}: {
  /** Null when numbers are only automatic. */
  nextNumber: number | null;
  singer: boolean;
  hasText: boolean;
  onUse: (template: string) => void;
}) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const lines = importTemplateLines(nextNumber, { singer });
  const text = importTemplateText(nextNumber, { singer });

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Template copied");
    } catch {
      showToast("Couldn't copy. Use “Start from template” instead.");
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "song-import-template.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="rounded-md border border-rule bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
      >
        <span className="type-section-label flex-1">Template</span>
        <span className="type-meta">{open ? "Hide" : "Show how to lay songs out"}</span>
        <ChevronDown size={16} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="space-y-3 border-t border-rule px-3 pb-3 pt-2">
          <ol className="max-h-[40vh] overflow-y-auto" aria-label="Template, line by line">
            {lines.map((l, i) => (
              <li key={i} className="flex min-h-5 flex-wrap items-baseline gap-x-3">
                <span className="type-mono whitespace-pre text-ink">{l.text || " "}</span>
                {l.note && <span className="type-meta text-label">← {l.note}</span>}
              </li>
            ))}
          </ol>
          <p className="type-meta">
            Write the lyrics in Ge&apos;ez as usual; only the layout matters. Anything the importer can&apos;t place is
            flagged for a look before saving.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Button type="button" variant="text" icon={FileInput} onClick={() => onUse(text)}>
              {hasText ? "Add template below" : "Start from template"}
            </Button>
            <Button type="button" variant="text" icon={Copy} onClick={copy}>
              Copy
            </Button>
            <Button type="button" variant="text" icon={Download} onClick={download}>
              Download .txt
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
