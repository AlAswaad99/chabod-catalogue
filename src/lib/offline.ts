// Shared names for the offline copy of the catalogue (see public/sw.js and
// components/offline/*). Client-only helpers.

import type { LyricsSection, SongCollection } from "@/types/song";

export const OFFLINE_DATA_CACHE = "chabod-offline-data";
export const OFFLINE_DATA_URL = "/api/offline/songs";
export const OFFLINE_SYNCED_AT_KEY = "chabod-offline-synced-at";

export interface OfflineSong {
  id: string;
  /** Missing (choir) in copies saved before worship songs existed. */
  collection?: SongCollection;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  details: { name: string; value: string }[];
}

export interface OfflineSetList {
  id: string;
  /** Both missing in copies saved before worship sessions existed. */
  kind?: "choir" | "worship";
  /** Key and note per song, aligned with songIds. */
  lines?: string[];
  title: string;
  serviceDate: string | null;
  songIds: string[];
  /** Choir songs that link to this session. */
  linkedSongIds?: string[];
}

export interface OfflinePayload {
  generatedAt: string;
  songs: OfflineSong[];
  /** Shared set lists, newest service first. Missing in copies saved before set lists existed. */
  setLists?: OfflineSetList[];
}

export async function readOfflineSongs(): Promise<OfflinePayload | null> {
  if (typeof caches === "undefined") return null;
  try {
    const res = await caches.match(OFFLINE_DATA_URL);
    return res ? ((await res.json()) as OfflinePayload) : null;
  } catch {
    return null;
  }
}

/** Removes everything saved for offline use (on sign-out / at the login screen). */
export async function clearOfflineData(): Promise<void> {
  try {
    localStorage.removeItem(OFFLINE_SYNCED_AT_KEY);
  } catch {}
  if (typeof caches === "undefined") return;
  try {
    for (const key of await caches.keys()) {
      if (key.startsWith("chabod-pages") || key === OFFLINE_DATA_CACHE) await caches.delete(key);
    }
  } catch {}
}
