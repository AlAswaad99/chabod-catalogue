"use client";

import { useState } from "react";
import {
  Download,
  Ellipsis,
  FileText,
  FileType,
  Maximize2,
  MonitorPlay,
  Share2,
  Trash,
} from "lucide-react";
import { songUrl, useShareLink } from "@/components/use-share-link";
import { DeleteSongDialog } from "@/components/delete-song-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { exportFileName, songToText } from "@/lib/export/song-text";
import type { Song } from "@/types/song";

type Details = { name: string; value: string }[];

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

//  • PDF — an A4 lyric sheet generated on the server (/api/songs/:id/pdf).
//  • Text — the plain layout the importer reads back, built right here.
function useSongExports(song: Song, details: Details) {
  const { showToast } = useToast();

  function downloadText() {
    const text = songToText({
      collection: song.collection,
      number: song.number,
      title: song.title,
      lyrics: song.lyrics,
      details,
      link: songUrl(window.location.origin, song.id),
    });
    saveBlob(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
      exportFileName(song, "txt"),
    );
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

  return { downloadPdf, downloadText };
}

function ExportItems({ song, details }: { song: Song; details: Details }) {
  const { downloadPdf, downloadText } = useSongExports(song, details);
  return (
    <>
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
    </>
  );
}

const TRIGGER =
  "flex h-11 items-center gap-2 rounded-md px-2.5 text-foreground hover:bg-secondary";

// Desktop: a labelled "Export" menu (whoever may edit the song).
export function SongExportMenu({
  song,
  details,
}: {
  song: Song;
  details: Details;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Export song"
        className={`${TRIGGER} border border-input bg-card px-3`}
      >
        <Download size={20} strokeWidth={2} aria-hidden />
        <span className="text-[15px] font-medium">Export</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 p-1.5">
        <ExportItems song={song} details={details} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Phone and tablet: one "⋯" menu holding the less-used actions, so the top
// bar keeps just back, text size and edit.
export function SongMoreMenu({
  song,
  details,
  canExport,
  canDelete,
  onFullscreen,
  onStage,
  recordingCount = 0,
}: {
  song: Song;
  details: Details;
  canExport: boolean;
  canDelete: boolean;
  onFullscreen: () => void;
  onStage?: () => void;
  recordingCount?: number;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const share = useShareLink();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="More song actions"
          className={`${TRIGGER} w-11 justify-center px-0`}
        >
          <Ellipsis size={22} strokeWidth={2} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 p-1.5">
          <DropdownMenuItem
            onClick={onFullscreen}
            className="gap-3 px-2.5 py-2.5"
          >
            <Maximize2 aria-hidden />
            <span className="text-sm font-medium">Read fullscreen</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => share(song.title, `/songs/${song.id}`)} className="gap-3 px-2.5 py-2.5">
            <Share2 aria-hidden />
            <span className="text-sm font-medium">Share link</span>
          </DropdownMenuItem>
          {onStage && (
            <DropdownMenuItem onClick={onStage} className="gap-3 px-2.5 py-2.5">
              <MonitorPlay aria-hidden />
              <span className="text-sm font-medium">Stage mode</span>
            </DropdownMenuItem>
          )}
          {canExport && <ExportItems song={song} details={details} />}
          {canDelete && (
            <DropdownMenuItem
              onClick={() => setDeleteOpen(true)}
              variant="destructive"
              className="gap-3 px-2.5 py-2.5"
            >
              <Trash aria-hidden />
              <span className="text-sm font-medium">Delete song</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {canDelete && (
        <DeleteSongDialog
          song={{ id: song.id, collection: song.collection, number: song.number, title: song.title }}
          recordingCount={recordingCount}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      )}
    </>
  );
}
