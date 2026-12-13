"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash } from "lucide-react";
import { deleteSong } from "@/lib/actions/songs";
import { songNumberText } from "@/lib/song-label";
import type { SongCollection } from "@/types/song";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Confirms and deletes a song (with its recordings), then goes back to the
// catalogue. Used from Edit song and the song page's "⋯" menu.
export function DeleteSongDialog({
  song,
  recordingCount,
  open,
  onOpenChange,
}: {
  song: { id: string; collection: SongCollection; number: number; title: string };
  recordingCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = `${songNumberText(song.collection, song.number)} ${song.title}`;

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    const { error: err } = await deleteSong(song.id);
    setDeleting(false);
    if (err) {
      setError(err);
      return;
    }
    onOpenChange(false);
    showToast(`Deleted ${label}`);
    router.push(song.collection === "worship" ? "/catalogue?tab=worship" : "/catalogue");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !deleting && onOpenChange(o)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-lg">Delete this song?</DialogTitle>
          <DialogDescription className="type-body">
            <span className="font-semibold text-ink">{label}</span>
            {recordingCount > 0
              ? ` and its ${recordingCount} ${recordingCount === 1 ? "recording" : "recordings"} will be deleted.`
              : " will be deleted."}{" "}
            This can&apos;t be undone. Saved slide decks keep their own copy.
          </DialogDescription>
        </DialogHeader>
        {error && <p className="type-meta text-danger">{error}</p>}
        <div className="flex flex-col gap-2">
          <Button variant="danger-confirm" icon={Trash} onClick={handleDelete} disabled={deleting}>
            {deleting ? "Deleting…" : "Delete song"}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={deleting}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
