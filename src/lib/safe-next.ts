/** A same-site path to return to after sign-in, or null (blocks //evil.com and the like). */
export function safeNext(next: string | null | undefined): string | null {
  if (!next) return null;
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
}
