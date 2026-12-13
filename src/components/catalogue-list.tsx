"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import NumberFlow from "@number-flow/react";
import { searchSongs, defaultMetaLine } from "@/lib/search/rank";
import {
  buildFilterOptions,
  hasFilters,
  matchesFilters,
  readFilters,
  writeFilters,
  type ActiveFilters,
} from "@/lib/search/filters";
import { FilterChips } from "@/components/ui/filter-chips";
import type { SearchableSong } from "@/lib/search/rank";
import type { MemberRole, MetadataFieldDefinition, SongCollection } from "@/types/song";
import { fieldsFor } from "@/lib/fields";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CatalogueHeader } from "@/components/catalogue-header";
import { CommandPalette } from "@/components/command-palette";
import { SearchBar } from "@/components/ui/search-bar";
import { SongRow } from "@/components/ui/song-row";

// The catalogue's header + search + list. Lives in the browse layout, shared
// between /catalogue (full width on phone and desktop) and /songs/[id] (the
// tablet split-view's left column, §4.10), with the open song's row marked
// selected. Search runs here, in the browser, over the list the layout already
// loaded — the URL's ?q= and filters are kept in sync with replaceState (no navigation).
export function CatalogueList({
  songs: allSongs,
  fieldDefs: allFieldDefs,
  role,
  loadError,
}: {
  songs: SearchableSong[];
  fieldDefs: MetadataFieldDefinition[];
  role: MemberRole | null;
  loadError: string | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get("q")?.trim() ?? "");
  const deferredQuery = useDeferredValue(query);
  const activeQuery = deferredQuery.trim();

  const selectedSongId = pathname.startsWith("/songs/") ? pathname.split("/")[2] : undefined;
  const selected = allSongs.find((s) => s.id === selectedSongId);
  // The open song decides the tab; with none open, ?tab= does.
  const [tab, setTab] = useState<SongCollection>(
    () => selected?.collection ?? (searchParams.get("tab") === "worship" ? "worship" : "choir"),
  );
  const songs = useMemo(() => allSongs.filter((s) => (s.collection ?? "choir") === tab), [allSongs, tab]);
  const fieldDefs = useMemo(() => fieldsFor(allFieldDefs, tab), [allFieldDefs, tab]);
  const filterOptions = useMemo(() => buildFilterOptions(songs, fieldDefs), [songs, fieldDefs]);
  const [filters, setFilters] = useState<ActiveFilters>(() => readFilters(searchParams, filterOptions));
  const filtering = hasFilters(filters);

  const [seenSongId, setSeenSongId] = useState(selectedSongId);
  if (seenSongId !== selectedSongId) {
    setSeenSongId(selectedSongId);
    if (selected?.collection && selected.collection !== tab) {
      setTab(selected.collection);
      setFilters({});
    }
  }

  const results = useMemo(() => {
    const matches = searchSongs(songs, fieldDefs, activeQuery);
    return filtering ? matches.filter((r) => matchesFilters(r.song.metadata, filters)) : matches;
  }, [songs, fieldDefs, activeQuery, filters, filtering]);

  function replaceUrl(params: URLSearchParams) {
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }

  function handleQueryChange(next: string) {
    setQuery(next);
    const params = new URLSearchParams(window.location.search);
    if (next.trim()) params.set("q", next.trim());
    else params.delete("q");
    replaceUrl(params);
  }

  // Filters don't carry across: each tab has its own values.
  function handleTabChange(next: SongCollection) {
    const params = writeFilters(new URLSearchParams(window.location.search), filterOptions, {});
    if (next === "worship") params.set("tab", next);
    else params.delete("tab");
    setTab(next);
    setFilters({});
    replaceUrl(params);
  }

  function handleFiltersChange(next: ActiveFilters) {
    setFilters(next);
    replaceUrl(writeFilters(new URLSearchParams(window.location.search), filterOptions, next));
  }

  return (
    <div className="flex min-h-dvh flex-col tablet:min-h-0 tablet:flex-1">
      <CommandPalette songs={allSongs} role={role} />
      <CatalogueHeader hasShell={role === "admin" || role === "leader"} songCount={songs.length} />

      <div className="sticky top-0 z-10 bg-ground px-4 pb-3">
        <div className="pb-2">
          <SegmentedControl
            aria-label="Collection"
            value={tab}
            onChange={handleTabChange}
            options={[
              { value: "choir", label: "Choir" },
              { value: "worship", label: "Worship" },
            ]}
          />
        </div>
        <SearchBar value={query} onChange={handleQueryChange} placeholder="Search title, lyrics, or metadata…" />
        <FilterChips options={filterOptions} active={filters} onChange={handleFiltersChange} />
      </div>

      <p className="type-meta border-b border-rule px-4 pb-2" aria-live="polite">
        {activeQuery ? (
          <>
            <NumberFlow value={results.length} className="tabular-nums" />{" "}
            {results.length === 1 ? "match" : "matches"} in titles, lyrics and fields{filtering ? " · filtered" : ""}
          </>
        ) : filtering ? (
          <>
            <NumberFlow value={results.length} className="tabular-nums" /> {results.length === 1 ? "song" : "songs"} ·
            filtered
          </>
        ) : (
          "All songs · by number"
        )}
      </p>

      {loadError && <p className="px-4 py-6 type-body text-danger">Couldn&apos;t load songs: {loadError}</p>}

      {results.length === 0 ? (
        <div className="flex-1 space-y-1 px-4 py-16 text-center">
          {filtering ? (
            <>
              <p className="type-list-title text-ink">
                No songs match {activeQuery ? <>&ldquo;{activeQuery}&rdquo; with </> : ""}these filters
              </p>
              <button type="button" onClick={() => handleFiltersChange({})} className="type-meta font-semibold text-brand">
                Clear filters
              </button>
            </>
          ) : activeQuery ? (
            <>
              <p className="type-list-title text-ink">Nothing matches &ldquo;{activeQuery}&rdquo;</p>
              <p className="type-meta">Try one word from a line, a key like &ldquo;D♭&rdquo;, or a song number.</p>
            </>
          ) : (
            <p className="type-list-title text-ink">{tab === "worship" ? "No worship songs yet." : "No songs yet."}</p>
          )}
        </div>
      ) : (
        <div className="px-4 tablet:flex-1 tablet:overflow-y-auto">
          {results.map(({ song, titleMatch, matchBadge, snippet, metaLine }) => (
            <SongRow
              key={song.id}
              href={`/songs/${song.id}`}
              collection={song.collection}
              number={song.number}
              title={song.title}
              titleMatch={titleMatch}
              matchBadge={matchBadge}
              snippet={snippet}
              metaLine={metaLine ?? (activeQuery ? undefined : defaultMetaLine(song, fieldDefs))}
              selected={song.id === selectedSongId}
            />
          ))}
        </div>
      )}
    </div>
  );
}
