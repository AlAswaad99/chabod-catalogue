export type LyricsSectionType = "verse" | "chorus" | "bridge" | "intro" | "outro" | "other";

export interface LyricsSection {
  type: LyricsSectionType;
  label?: string;
  text: string;
}

export type MetadataFieldType = "text" | "number" | "single_select" | "multi_select";

export interface MetadataFieldDefinition {
  id: string;
  name: string;
  type: MetadataFieldType;
  options: string[];
  /** Shown with its input on every add/edit song form. Optional until the 20261129 migration is applied. */
  is_default?: boolean;
  /** Position among default fields on the form (lower first). */
  sort_order?: number | null;
  /** Set when only one collection's songs have this field. */
  collection?: SongCollection | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// Keyed by MetadataFieldDefinition.id. text/number are scalars,
// single_select is a string, multi_select is a string array.
export type SongMetadata = Record<string, string | number | string[]>;

export interface Song {
  id: string;
  collection: SongCollection;
  number: number;
  title: string;
  lyrics: LyricsSection[];
  metadata: SongMetadata;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SongAttachment {
  id: string;
  song_id: string;
  storage_path: string;
  filename: string;
  mime_type: string | null;
  /** full | soprano | alto | tenor | bass | other (src/lib/voice-parts.ts). */
  part: string;
  uploaded_by: string | null;
  created_at: string;
}

export type MemberRole = "admin" | "member" | "leader";

/** Each collection numbers its songs from 1. */
export type SongCollection = "choir" | "worship";

export interface AllowedUser {
  id: string;
  phone_number: string;
  role: MemberRole;
  display_name: string | null;
  created_at: string;
  updated_at: string;
}
