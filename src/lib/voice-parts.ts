export const VOICE_PARTS = ["full", "soprano", "alto", "tenor", "bass", "other"] as const;
export type VoicePart = (typeof VOICE_PARTS)[number];

export const PART_LABELS: Record<VoicePart, string> = {
  full: "Full",
  soprano: "Soprano",
  alto: "Alto",
  tenor: "Tenor",
  bass: "Bass",
  other: "Other",
};

export const isVoicePart = (v: unknown): v is VoicePart => VOICE_PARTS.includes(v as VoicePart);

/** Device-local: the part this member listens to, picked first on every song. */
export const PREFERRED_PART_KEY = "chabod-voice-part";

// The member's part first, then Full, then the order they were uploaded in.
export function defaultRecordingIndex(parts: string[], preferred: string | null): number {
  const mine = preferred ? parts.indexOf(preferred) : -1;
  if (mine !== -1) return mine;
  const full = parts.indexOf("full");
  return full !== -1 ? full : 0;
}

// Chip labels: "Alto", or "Alto 1", "Alto 2" when a part has more than one recording.
export function partLabels(parts: string[]): string[] {
  const seen = new Map<string, number>();
  return parts.map((p) => {
    const label = isVoicePart(p) ? PART_LABELS[p] : PART_LABELS.other;
    const total = parts.filter((q) => q === p).length;
    if (total === 1) return label;
    const n = (seen.get(p) ?? 0) + 1;
    seen.set(p, n);
    return `${label} ${n}`;
  });
}

// Recordings in part order (Full, Soprano … Other), keeping upload order within a part.
export function sortByPart<T extends { part: string }>(recordings: T[]): T[] {
  const rank = (p: string) => (isVoicePart(p) ? VOICE_PARTS.indexOf(p) : VOICE_PARTS.length);
  return recordings
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r.part) - rank(b.r.part) || a.i - b.i)
    .map(({ r }) => r);
}

// The preferred part, read without a hydration mismatch (null on the server).
export function readPreferredPart(): string | null {
  try {
    return localStorage.getItem(PREFERRED_PART_KEY);
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

export function subscribePreferredPart(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function setPreferredPart(part: string): void {
  try {
    localStorage.setItem(PREFERRED_PART_KEY, part);
  } catch {}
  listeners.forEach((l) => l());
}
