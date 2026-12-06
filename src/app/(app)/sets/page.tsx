import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { formatServiceDate, localIsoDate, SET_LIST_COLUMNS, splitByDate, type SetListRow } from "@/lib/set-lists";
import { TopBar } from "@/components/ui/top-bar";
import { Button } from "@/components/ui/button";

function Row({ list }: { list: SetListRow }) {
  return (
    <Link href={`/sets/${list.id}`} className="block border-b border-rule py-3 hover:bg-surface">
      <p className="type-list-title truncate text-ink">{list.title}</p>
      <p className="type-meta">
        {formatServiceDate(list.service_date)} · {list.song_ids.length} {list.song_ids.length === 1 ? "song" : "songs"}
      </p>
    </Link>
  );
}

// Shared set lists for members: upcoming services first, then past ones.
export default async function SetListsPage() {
  const supabase = await createClient();
  const [user, { data }] = await Promise.all([
    getSessionUser(),
    supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("shared", true),
  ]);
  const { upcoming, past } = splitByDate((data ?? []) as SetListRow[], localIsoDate());

  return (
    <div>
      <TopBar
        title="Set lists"
        backHref="/catalogue"
        right={
          user?.isAdmin ? (
            <Button href="/admin/sets" variant="secondary" fullWidth={false} className="h-10 px-3">
              Manage
            </Button>
          ) : undefined
        }
      />
      <div className="space-y-8 px-5 py-5 desktop:mx-auto desktop:max-w-[720px]">
        {upcoming.length === 0 && past.length === 0 && (
          <p className="type-body text-muted-foreground">No set lists have been shared yet.</p>
        )}
        {upcoming.length > 0 && (
          <section>
            <p className="type-section-label pb-1">Upcoming</p>
            {upcoming.map((l) => (
              <Row key={l.id} list={l} />
            ))}
          </section>
        )}
        {past.length > 0 && (
          <section>
            <p className="type-section-label pb-1">Past</p>
            {past.map((l) => (
              <Row key={l.id} list={l} />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
