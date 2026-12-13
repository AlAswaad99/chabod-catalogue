import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { SongDetailView, type SongNav } from "@/components/song-detail-view";
import { alignedExtras, extraLine, positionInList, songInListHref } from "@/lib/set-lists";
import { sortByPart } from "@/lib/voice-parts";
import { fieldsFor } from "@/lib/fields";
import { canDeleteSong, canEditSong } from "@/lib/permissions";
import type { Song, SongAttachment, SongCollection } from "@/types/song";

function formatMetadataValue(value: unknown): string {
  return Array.isArray(value) ? value.join(", ") : String(value);
}

export default async function SongDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ list?: string; i?: string }>;
}) {
  const { id } = await params;
  const { list: listId, i } = await searchParams;
  const supabase = await createClient();

  // Everything the page needs is requested at once — the session claims are
  // local (no network), so the three queries below are the only round trips.
  const [user, fieldDefList, { data: songRow, error }, { data: attachments }, listNav, { data: linkedSessions }] = await Promise.all([
    getSessionUser(),
    getFieldDefs(),
    supabase.from("songs").select("*").eq("id", id).maybeSingle(),
    supabase.from("song_attachments").select("*").eq("song_id", id).order("created_at"),
    listId ? loadListNav(supabase, listId, id, i) : Promise.resolve(null),
    // Members only get the shared ones (RLS).
    supabase
      .from("set_lists")
      .select("id, title, service_date, shared")
      .eq("kind", "worship")
      .contains("linked_song_ids", [id])
      .order("service_date", { ascending: false, nullsFirst: true }),
  ]);
  // Only people who manage worship songs can page through them.
  const browsable = songRow && (songRow.collection !== "worship" || canEditSong(user?.role ?? null, "worship"));
  const nav =
    listNav ?? (browsable ? await loadCatalogueNav(supabase, songRow.collection as SongCollection, songRow.number) : null);
  if (error || !songRow) {
    notFound();
  }

  const song = songRow as unknown as Song;

  const metaFields = fieldsFor(fieldDefList, song.collection)
    .map((def) => {
      const raw = song.metadata?.[def.id];
      if (raw === undefined || raw === null || raw === "") return null;
      return {
        fieldId: def.id,
        name: def.name,
        value: formatMetadataValue(raw),
        isKey: def.name.toLowerCase() === "key",
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);

  // One storage call for all recordings instead of one per file.
  const attachmentRows = sortByPart((attachments ?? []) as unknown as SongAttachment[]);
  const urlByPath = new Map<string, string>();
  if (attachmentRows.length > 0) {
    const { data: signed } = await supabase.storage
      .from("song-audio")
      .createSignedUrls(
        attachmentRows.map((a) => a.storage_path),
        60 * 60,
      );
    for (const entry of signed ?? []) {
      if (entry.path && entry.signedUrl) urlByPath.set(entry.path, entry.signedUrl);
    }
  }
  const signedAttachments = attachmentRows.map((a) => ({ ...a, url: urlByPath.get(a.storage_path) ?? null }));
  const playableRecordings = signedAttachments
    .filter((a): a is typeof a & { url: string } => a.url !== null)
    .map((a) => ({ id: a.id, url: a.url, filename: a.filename, part: a.part }));

  return (
    <SongDetailView
      song={song}
      metaFields={metaFields}
      canEdit={canEditSong(user?.role ?? null, song.collection)}
      canDelete={canDeleteSong(user, song)}
      hasShell={user?.role === "admin" || user?.role === "leader"}
      playableRecordings={playableRecordings}
      signedAttachments={signedAttachments}
      nav={nav}
      sessions={linkedSessions ?? []}
    />
  );
}

// Previous/next through a set list when the song was opened from one.
async function loadListNav(
  supabase: Awaited<ReturnType<typeof createClient>>,
  listId: string,
  songId: string,
  i: string | undefined,
): Promise<SongNav | null> {
  const { data: list } = await supabase.from("set_lists").select("id, title, song_ids, song_extras").eq("id", listId).maybeSingle();
  if (!list) return null;
  const hint = i !== undefined && /^\d+$/.test(i) ? Number(i) : null;
  const pos = positionInList(list.song_ids, songId, hint);
  if (!pos) return null;
  const ids = [pos.prev?.id, pos.next?.id].filter((x): x is string => !!x);
  const { data: rows } = ids.length
    ? await supabase.from("songs").select("id, collection, number, title").in("id", ids)
    : { data: [] as { id: string; collection: string; number: number; title: string }[] };
  const byId = new Map((rows ?? []).map((r) => [r.id, r]));
  const link = (p: { id: string; index: number } | null) => {
    const s = p && byId.get(p.id);
    return p && s
      ? {
          href: songInListHref(list.id, p.id, p.index),
          collection: s.collection as SongCollection,
          number: s.number,
          title: s.title,
        }
      : null;
  };
  return {
    list: {
      id: list.id,
      title: list.title,
      index: pos.index,
      count: pos.count,
      detail: extraLine(alignedExtras(list.song_extras, list.song_ids.length)[pos.index]),
    },
    prev: link(pos.prev),
    next: link(pos.next),
  };
}

// The songs either side in number order, within the song's own collection.
async function loadCatalogueNav(
  supabase: Awaited<ReturnType<typeof createClient>>,
  collection: SongCollection,
  number: number,
): Promise<SongNav> {
  const songs = () => supabase.from("songs").select("id, number, title").eq("collection", collection);
  const [{ data: before }, { data: after }] = await Promise.all([
    songs().lt("number", number).order("number", { ascending: false }).limit(1),
    songs().gt("number", number).order("number").limit(1),
  ]);
  const link = (s: { id: string; number: number; title: string } | undefined) =>
    s ? { href: `/songs/${s.id}`, collection, number: s.number, title: s.title } : null;
  return { list: null, prev: link(before?.[0]), next: link(after?.[0]) };
}
