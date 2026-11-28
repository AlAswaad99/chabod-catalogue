"use client";

import { Download, FileText, FileType } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { exportFileName, songToText } from "@/lib/export/song-text";
import type { Song } from "@/types/song";

// Admin-only "Export" menu on the song page:
//  • PDF — an A4 lyric sheet generated on the server (/api/songs/:id/pdf).
//  • Text — the plain layout the importer reads back, built right here.
export function SongExportMenu({
  song,
  details,
}: {
  song: Song;
  /** Every populated field, name + display value, for the text export. */
  details: { name: string; value: string }[];
}) {
  const { showToast } = useToast();

  function saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadText() {
    const text = songToText({ number: song.number, title: song.title, lyrics: song.lyrics, details });
    saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), exportFileName(song, "txt"));
  }

  async function downloadPdf() {
    showToast("Preparing PDF…");
    try {
      const res = await fetch(`/api/songs/${song.id}/pdf`);
      if (!res.ok) throw new Error(String(res.status));
      saveBlob(await res.blob(), exportFileName(song, "pdf"));
    } catch {
      showToast("Couldn't create the PDF. Try again.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Export song"
        className="flex h-11 items-center gap-2 rounded-md px-2.5 text-foreground hover:bg-secondary desktop:border desktop:border-input desktop:bg-card desktop:px-3"
      >
        <Download size={20} strokeWidth={2} aria-hidden />
        <span className="hidden text-[15px] font-medium desktop:inline">Export</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 p-1.5">
        <DropdownMenuItem onClick={downloadPdf} className="gap-3 px-2.5 py-2">
          <FileType aria-hidden />
          <span className="space-y-0.5">
            <span className="block text-sm font-medium">PDF lyric sheet</span>
            <span className="type-meta block">A4, ready to print or send</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={downloadText} className="gap-3 px-2.5 py-2">
          <FileText aria-hidden />
          <span className="space-y-0.5">
            <span className="block text-sm font-medium">Plain text</span>
            <span className="type-meta block">Re-imports as the same song</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
