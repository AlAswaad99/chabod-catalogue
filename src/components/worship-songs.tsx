"use client";

import { useMemo, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { searchSongs, defaultMetaLine, type SearchableSong } from "@/lib/search/rank";
import { fieldsFor } from "@/lib/fields";
import { TopBar } from "@/components/ui/top-bar";
import { SearchBar } from "@/components/ui/search-bar";
import { SongRow } from "@/components/ui/song-row";
import { Button } from "@/components/ui/button";
import type { MetadataFieldDefinition } from "@/types/song";

export function WorshipSongs({
  songs,
  fieldDefs: allFieldDefs,
  addHref,
  loadError,
}: {
  songs: SearchableSong[];
  fieldDefs: MetadataFieldDefinition[];
  addHref: string;
  loadError: string | null;
}) {
  const [query, setQuery] = useState("");
  const fieldDefs = useMemo(() => fieldsFor(allFieldDefs, "worship"), [allFieldDefs]);
  const results = useMemo(() => searchSongs(songs, fieldDefs, query.trim()), [songs, fieldDefs, query]);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Worship songs" backHref="/catalogue" />
      <div className="w-full flex-1 px-4 py-4 desktop:mx-auto desktop:max-w-[720px]">
        <p className="type-meta pb-3">
          These don&apos;t show in the catalogue. People reach them through a worship session.
        </p>
        <div className="flex flex-wrap items-center gap-x-5 pb-3">
          <Button variant="text" icon={Plus} href={addHref}>
            Add song
          </Button>
          <Button variant="text" icon={Upload} href="/worship/import">
            Paste from Telegram
          </Button>
        </div>
        <SearchBar value={query} onChange={setQuery} placeholder="Search title, lyrics, or metadata…" />

        {loadError && <p className="py-6 type-body text-danger">Couldn&apos;t load songs: {loadError}</p>}
        {results.length === 0 ? (
          <p className="type-list-title py-16 text-center text-ink">
            {query.trim() ? <>Nothing matches &ldquo;{query.trim()}&rdquo;</> : "No worship songs yet."}
          </p>
        ) : (
          <div className="pt-2">
            {results.map(({ song, titleMatch, matchBadge, snippet, metaLine }) => (
              <SongRow
                key={song.id}
                href={`/songs/${song.id}`}
                collection="worship"
                number={song.number}
                title={song.title}
                titleMatch={titleMatch}
                matchBadge={matchBadge}
                snippet={snippet}
                metaLine={metaLine ?? (query.trim() ? undefined : defaultMetaLine(song, fieldDefs))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
