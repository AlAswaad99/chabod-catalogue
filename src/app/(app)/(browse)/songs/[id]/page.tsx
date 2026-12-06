import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { getFieldDefs } from "@/lib/data";
import { SongDetailView, type ListNav } from "@/components/song-detail-view";
import { positionInList, songInListHref } from "@/lib/set-lists";
import type { Song, SongAttachment } from "@/types/song";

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
  const [user, fieldDefList, { data: songRow, error }, { data: attachments }, listNav] = await Promise.all([
    getSessionUser(),
    getFieldDefs(),
    supabase.from("songs").select("*").eq("id", id).maybeSingle(),
    supabase.from("song_attachments").select("*").eq("song_id", id).order("created_at"),
    listId ? loadListNav(supabase, listId, id, i) : Promise.resolve(null),
  ]);
  const isAdmin = user?.isAdmin ?? false;

  if (error || !songRow) {
    notFound();
  }

  const song = songRow as unknown as Song;

  const metaFields = fieldDefList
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
  const attachmentRows = (attachments ?? []) as unknown as SongAttachment[];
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
    .map((a) => ({ id: a.id, url: a.url, filename: a.filename }));

  return (
    <SongDetailView
      song={song}
      metaFields={metaFields}
      isAdmin={isAdmin}
      playableRecordings={playableRecordings}
      signedAttachments={signedAttachments}
      listNav={listNav}
    />
  );
}

// Previous/next through a set list when the song was opened from one.
async function loadListNav(
  supabase: Awaited<ReturnType<typeof createClient>>,
  listId: string,
  songId: string,
  i: string | undefined,
): Promise<ListNav | null> {
  const { data: list } = await supabase.from("set_lists").select("id, title, song_ids").eq("id", listId).maybeSingle();
  if (!list) return null;
  const hint = i !== undefined && /^\d+$/.test(i) ? Number(i) : null;
  const pos = positionInList(list.song_ids, songId, hint);
  if (!pos) return null;
  const ids = [pos.prev?.id, pos.next?.id].filter((x): x is string => !!x);
  const { data: rows } = ids.length
    ? await supabase.from("songs").select("id, title").in("id", ids)
    : { data: [] as { id: string; title: string }[] };
  const titleOf = new Map((rows ?? []).map((r) => [r.id, r.title]));
  const link = (p: { id: string; index: number } | null) =>
    p ? { href: songInListHref(list.id, p.id, p.index), title: titleOf.get(p.id) ?? "" } : null;
  return { listId: list.id, title: list.title, index: pos.index, count: pos.count, prev: link(pos.prev), next: link(pos.next) };
}
