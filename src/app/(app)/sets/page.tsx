import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import {
  formatServiceDate,
  localIsoDate,
  SET_LIST_COLUMNS,
  splitByDate,
  type SetListKind,
  type SetListRow,
} from "@/lib/set-lists";
import { TopBar } from "@/components/ui/top-bar";
import { Button } from "@/components/ui/button";
import { SetListKindTabs } from "@/components/set-list-kind-tabs";

function Row({ list }: { list: SetListRow }) {
  return (
    <Link href={`/sets/${list.id}`} className="block border-b border-rule py-3 hover:bg-surface">
      <p className="type-list-title truncate text-ink">{list.title}</p>
      <p className="type-meta">
        {formatServiceDate(list.service_date)} · {list.song_ids.length} {list.song_ids.length === 1 ? "song" : "songs"}
        {list.shared ? "" : " · not shared"}
      </p>
    </Link>
  );
}

// Set lists and worship sessions: upcoming services first, then past ones.
export default async function SetListsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const kind: SetListKind = (await searchParams).kind === "worship" ? "worship" : "choir";
  const supabase = await createClient();
  let query = supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("kind", kind);
  // On the worship side drafts show too; the database only returns them to
  // whoever made them and to admins.
  if (kind === "choir") query = query.eq("shared", true);
  const [user, { data }] = await Promise.all([getSessionUser(), query]);
  const { upcoming, past } = splitByDate((data ?? []) as SetListRow[], localIsoDate());

  const action =
    kind === "choir" ? (
      user?.isAdmin && (
        <Button href="/admin/sets" variant="secondary" fullWidth={false} className="h-10 px-3">
          Manage
        </Button>
      )
    ) : user?.role === "admin" || user?.role === "leader" ? (
      <Button icon={Plus} href="/worship/sessions/new" variant="secondary" fullWidth={false} className="h-10 px-3">
        New session
      </Button>
    ) : null;

  return (
    <div>
      <TopBar title="Set lists" backHref={kind === "worship" ? "/catalogue?tab=worship" : "/catalogue"} right={action || undefined} />
      <div className="space-y-8 px-5 py-5 desktop:mx-auto desktop:max-w-[720px]">
        <SetListKindTabs kind={kind} path="/sets" />
        {upcoming.length === 0 && past.length === 0 && (
          <p className="type-body text-muted-foreground">
            {kind === "worship" ? "No worship sessions yet." : "No set lists have been shared yet."}
          </p>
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
