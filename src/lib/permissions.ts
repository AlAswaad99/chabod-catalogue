import type { MemberRole, SongCollection } from "@/types/song";

// What the app offers; the database policies are what enforce it.

/** Edit a song, manage its recordings and export it. */
export const canEditSong = (role: MemberRole | null, collection: SongCollection) =>
  role === "admin" || (role === "leader" && collection === "worship");

export const canDeleteSong = (
  user: { role: MemberRole | null; id: string } | null,
  song: { collection: SongCollection; created_by: string | null },
) =>
  user?.role === "admin" || (user?.role === "leader" && song.collection === "worship" && song.created_by === user.id);
