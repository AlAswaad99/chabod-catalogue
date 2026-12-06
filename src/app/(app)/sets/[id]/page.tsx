import Link from "next/link";
import { notFound } from "next/navigation";
import { MonitorPlay, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { formatServiceDate, SET_LIST_COLUMNS, songInListHref, type SetListRow } from "@/lib/set-lists";
import { TopBar } from "@/components/ui/top-bar";
import { Button } from "@/components/ui/button";

const pad = (n: number) => String(n).padStart(3, "0");

// One set list: its songs in order, each opening the live song with
// previous/next through the list.
export default async function SetListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [user, { data }] = await Promise.all([
    getSessionUser(),
    supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("id", id).maybeSingle(),
  ]);
  if (!data) notFound();
  const list = data as SetListRow;

  const { data: songRows } = list.song_ids.length
    ? await supabase.from("songs").select("id, number, title").in("id", list.song_ids)
    : { data: [] as { id: string; number: number; title: string }[] };
  const byId = new Map((songRows ?? []).map((s) => [s.id, s]));
  const items = list.song_ids.map((songId, index) => ({ index, song: byId.get(songId) }));

  return (
    <div>
      <TopBar
        backHref="/sets"
        right={
          user?.isAdmin ? (
            <Button variant="icon" icon={Pencil} href={`/admin/sets/${list.id}`} aria-label="Edit set list" />
          ) : undefined
        }
      />
      <div className="space-y-5 px-5 pb-10 desktop:mx-auto desktop:max-w-[720px]">
        <div className="space-y-1">
          <p className="type-mono text-muted-foreground">{formatServiceDate(list.service_date)}</p>
          <h1 className="type-song-title text-ink">{list.title}</h1>
          {!list.shared && <p className="type-meta text-brand">Not shared with members yet.</p>}
        </div>

        {items.length > 0 && (
          <Button icon={MonitorPlay} href={`/sets/${list.id}/stage`} variant="secondary">
            Stage mode
          </Button>
        )}

        <ol className="border-t border-rule">
          {items.map(({ index, song }) =>
            song ? (
              <li key={index}>
                <Link
                  href={songInListHref(list.id, song.id, index)}
                  className="grid grid-cols-[28px_52px_1fr] items-baseline gap-2 border-b border-rule py-3 hover:bg-surface"
                >
                  <span className="type-mono text-muted-foreground">{index + 1}</span>
                  <span className="type-mono text-brand">{pad(song.number)}</span>
                  <span className="type-list-title truncate text-ink">{song.title}</span>
                </Link>
              </li>
            ) : null,
          )}
        </ol>
        {items.length === 0 && <p className="type-body text-muted-foreground">No songs in this set list yet.</p>}
      </div>
    </div>
  );
}
