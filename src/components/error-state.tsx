"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

// Shared by the error boundaries: a calm message, "Try again", and a way
// back. Offline gets its own wording and a link to the songs saved on this
// phone.
export function ErrorState({ retry, title }: { retry?: () => void; title?: string }) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;

  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-6 text-center" role="alert">
      {offline ? (
        <WifiOff size={32} strokeWidth={1.6} className="text-brand" aria-hidden />
      ) : (
        <RefreshCw size={32} strokeWidth={1.6} className="text-brand" aria-hidden />
      )}
      <div className="space-y-1">
        <p className="type-heading text-ink">{offline ? "You're offline" : (title ?? "Something went wrong")}</p>
        <p className="type-body text-muted-foreground">
          {offline
            ? "This page isn't saved on your phone. Saved songs are still available."
            : "The page couldn't load, usually because of a weak connection. Try again in a moment."}
        </p>
      </div>
      <div className="flex w-full max-w-xs flex-col gap-2">
        {retry && (
          <Button icon={RefreshCw} onClick={retry}>
            Try again
          </Button>
        )}
        <Button variant="secondary" href={offline ? "/offline" : "/catalogue"}>
          {offline ? "Open saved songs" : "Back to the catalogue"}
        </Button>
      </div>
    </div>
  );
}
