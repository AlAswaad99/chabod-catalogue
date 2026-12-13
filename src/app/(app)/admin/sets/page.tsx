import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatServiceDate,
  localIsoDate,
  SET_LIST_COLUMNS,
  setListEditHref,
  splitByDate,
  type SetListKind,
  type SetListRow,
} from "@/lib/set-lists";
import { SetListKindTabs } from "@/components/set-list-kind-tabs";
import { TopBar } from "@/components/ui/top-bar";
import { Button } from "@/components/ui/button";

function Row({ list }: { list: SetListRow }) {
  return (
    <Link href={setListEditHref(list)} className="block border-b border-rule py-3 hover:bg-surface">
      <p className="type-list-title truncate text-ink">{list.title}</p>
      <p className="type-meta">
        {formatServiceDate(list.service_date)} · {list.song_ids.length} {list.song_ids.length === 1 ? "song" : "songs"}
        {list.deck_id ? " · from slides" : ""}
        {list.shared ? " · shared" : " · not shared"}
      </p>
    </Link>
  );
}

export default async function AdminSetListsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const kind: SetListKind = (await searchParams).kind === "worship" ? "worship" : "choir";
  const supabase = await createClient();
  const { data } = await supabase.from("set_lists").select(SET_LIST_COLUMNS).eq("kind", kind);
  const { upcoming, past } = splitByDate((data ?? []) as SetListRow[], localIsoDate());

  return (
    <div>
      <TopBar
        title="Set lists"
        right={
          <Button
            icon={Plus}
            href={kind === "worship" ? "/worship/sessions/new" : "/admin/sets/new"}
            variant="secondary"
            fullWidth={false}
            className="h-10 px-3"
          >
            {kind === "worship" ? "New session" : "New set list"}
          </Button>
        }
      />
      <div className="space-y-8 px-5 py-5 desktop:mx-auto desktop:max-w-[720px]">
        <SetListKindTabs kind={kind} path="/admin/sets" />
        <p className="type-meta">
          {kind === "worship"
            ? "Worship sessions, with a key and note per song. Leaders make their own; everyone sees the shared ones."
            : "Share a slide deck from its editor, or make a plain list here (for a rehearsal, say). Members see shared lists under Set lists, upcoming first."}
        </p>
        {upcoming.length === 0 && past.length === 0 && (
          <p className="type-body text-muted-foreground">{kind === "worship" ? "No worship sessions yet." : "No set lists yet."}</p>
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
