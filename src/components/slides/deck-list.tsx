"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Plus, Presentation, Trash } from "lucide-react";
import { deleteDeck, duplicateDeck } from "@/lib/actions/slide-decks";
import { formatDisplayDate } from "@/lib/slides/deck-model";
import { useToast } from "@/components/ui/toast";
import { TopBar } from "@/components/ui/top-bar";
import { Button } from "@/components/ui/button";

interface DeckRow {
  id: string;
  title: string;
  service_date: string | null;
  updated_at: string;
  songCount: number;
}

export function DeckList({ decks: initialDecks, loadError }: { decks: DeckRow[]; loadError: string | null }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [decks, setDecks] = useState(initialDecks);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDuplicate(id: string) {
    startTransition(async () => {
      const { data, error } = await duplicateDeck(id);
      if (error || !data) {
        showToast(error ?? "Couldn't duplicate the deck.");
        return;
      }
      router.push(`/admin/slides/${data.id}`);
    });
  }

  function handleDelete(id: string) {
    if (confirmingId !== id) {
      setConfirmingId(id);
      return;
    }
    setConfirmingId(null);
    startTransition(async () => {
      const { error } = await deleteDeck(id);
      if (error) {
        showToast(error);
        return;
      }
      setDecks((prev) => prev.filter((d) => d.id !== id));
      showToast("Deck deleted");
    });
  }

  return (
    <div className="pb-24">
      <TopBar
        title="Slides"
        right={
          <Button variant="text" icon={Plus} href="/admin/slides/new">
            New deck
          </Button>
        }
      />
      <div className="space-y-4 px-5 py-5 desktop:mx-auto desktop:max-w-[760px]">
        {loadError ? (
          <div className="space-y-2 rounded-md border border-danger p-4">
            <p className="type-body text-ink">Saved decks aren&apos;t available yet.</p>
            <p className="type-meta">
              The database needs the slide decks update (migration 20261129010000_slide_decks.sql). You can still
              build a deck and download it, but you can&apos;t save it until then.
            </p>
            <p className="type-meta text-danger">{loadError}</p>
          </div>
        ) : decks.length === 0 ? (
          <div className="space-y-3 rounded-md border border-rule bg-surface p-6 text-center">
            <Presentation size={28} strokeWidth={1.6} className="mx-auto text-brand" aria-hidden />
            <p className="type-body text-ink">No saved decks yet.</p>
            <p className="type-meta">Build a service deck, edit its slides, and save it to reuse or duplicate next week.</p>
          </div>
        ) : (
          <ul className="divide-y divide-rule rounded-md border border-rule bg-surface">
            {decks.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <Link href={`/admin/slides/${d.id}`} className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-display truncate text-[17px] font-semibold text-ink">{d.title}</p>
                  <p className="type-meta">
                    {d.service_date ? formatDisplayDate(d.service_date) : "No date"} · {d.songCount}{" "}
                    {d.songCount === 1 ? "song" : "songs"}
                  </p>
                </Link>
                <div className="flex items-center gap-1">
                  <Button variant="icon" icon={Copy} aria-label={`Duplicate ${d.title}`} disabled={isPending} onClick={() => handleDuplicate(d.id)} />
                  {confirmingId === d.id ? (
                    <Button
                      variant="danger-confirm"
                      fullWidth={false}
                      className="h-10 px-3"
                      disabled={isPending}
                      onClick={() => handleDelete(d.id)}
                    >
                      Tap again to delete
                    </Button>
                  ) : (
                    <Button
                      variant="icon"
                      icon={Trash}
                      className="text-danger"
                      aria-label={`Delete ${d.title}`}
                      disabled={isPending}
                      onClick={() => handleDelete(d.id)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <Button icon={Plus} href="/admin/slides/new">
          New deck
        </Button>
      </div>
    </div>
  );
}
