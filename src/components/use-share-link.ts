"use client";

import { useToast } from "@/components/ui/toast";

/** The song's address on this site, e.g. https://chabod-catalogue.vercel.app/songs/<id>. */
export const songUrl = (origin: string, songId: string) => `${origin}/songs/${songId}`;

// The phone's share sheet where there is one (Telegram, WhatsApp…), otherwise
// the link is copied. Members who aren't signed in land on the song after signing in.
export function useShareLink() {
  const { showToast } = useToast();

  return async function share(title: string, path: string) {
    const url = `${window.location.origin}${path}`;
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied");
    } catch {
      showToast(url);
    }
  };
}
