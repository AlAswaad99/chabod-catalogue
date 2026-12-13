"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ListMusic, WifiOff } from "lucide-react";
import { readOfflineSongs, type OfflinePayload } from "@/lib/offline";
import { formatServiceDate } from "@/lib/set-lists";
import { searchSongs } from "@/lib/search/rank";
import { SongLyrics } from "@/components/song-lyrics";
import { ReadingSizeControl } from "@/components/reading-size-control";
import { SearchBar } from "@/components/ui/search-bar";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { SongPager, type PagerSong } from "@/components/ui/song-pager";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { songLabel, songNumberText } from "@/lib/song-label";
import type { SongCollection } from "@/types/song";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function viewFromUrl(): { songId: string | null; listId: string | null } {
  const q = new URLSearchParams(window.location.search);
  return { songId: q.get("song"), listId: q.get("list") };
}

// "Saved songs": the catalogue as last saved on this device, readable with no
// connection. Opening a song swaps the view in place (history.pushState), so
// nothing here ever needs the network.
export function OfflineSongs() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [data, setData] = useState<OfflinePayload | null | undefined>(undefined);
  const [songId, setSongId] = useState<string | null>(null);
  const [listId, setListId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<SongCollection>("choir");

  useEffect(() => {
    let alive = true;
    readOfflineSongs().then((d) => {
      if (alive) setData(d);
    });
    const fromUrl = viewFromUrl();
    // The URL is only known in the browser; read it once after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSongId(fromUrl.songId);
    setListId(fromUrl.listId);
    const onPop = () => {
      const v = viewFromUrl();
      setSongId(v.songId);
      setListId(v.listId);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      alive = false;
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  const songs = useMemo(() => data?.songs ?? [], [data]);
  const hasWorship = useMemo(() => songs.some((s) => s.collection === "worship"), [songs]);
  const tabSongs = useMemo(() => songs.filter((s) => (s.collection ?? "choir") === tab), [songs, tab]);
  const results = useMemo(
    () =>
      searchSongs(
        tabSongs.map((s) => ({ ...s, metadata: {} })),
        [],
        query,
      ),
    [tabSongs, query],
  );
  const song = songId ? songs.find((s) => s.id === songId) : undefined;
  const setLists = data?.setLists ?? [];
  const setList = listId ? setLists.find((l) => l.id === listId) : undefined;
  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  // Neighbours: in set-list order when the song was opened from one, else by
  // number within the song's collection.
  const collection = song?.collection ?? "choir";
  const order = setList
    ? setList.songIds.filter((id) => songById.has(id))
    : songs
        .filter((s) => (s.collection ?? "choir") === collection)
        .sort((a, b) => a.number - b.number)
        .map((s) => s.id);

  function open(id: string | null, list: string | null = null) {
    setSongId(id);
    setListId(list);
    const q = new URLSearchParams();
    if (id) q.set("song", id);
    if (list) q.set("list", list);
    window.history.pushState(null, "", q.size ? `/offline?${q}` : "/offline");
    window.scrollTo(0, 0);
  }

  // A song can be in a session twice, with a different key the second time.
  const sessionLine =
    song && setList
      ? [...new Set(setList.songIds.flatMap((id, i) => (id === song.id && setList.lines?.[i] ? [setList.lines[i]] : [])))].join(" / ")
      : "";

  function neighbour(step: 1 | -1): PagerSong | null {
    const at = song ? order.indexOf(song.id) : -1;
    if (at === -1) return null;
    const s = songById.get(order[at + step]);
    return s ? { collection: s.collection, number: s.number, title: s.title, onSelect: () => open(s.id, setList?.id ?? null) } : null;
  }

  const banner = (
    <div className="flex items-center gap-2 border-b border-rule bg-surface px-4 py-2" role="status">
      <WifiOff size={16} className="shrink-0 text-brand" aria-hidden />
      <p className="type-meta min-w-0 flex-1">
        {online ? "You're back online." : "You're offline."}{" "}
        {data?.generatedAt
          ? `Songs saved ${new Date(data.generatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`
          : ""}
      </p>
      {online && (
        <a href="/catalogue" className="type-meta shrink-0 font-semibold text-brand">
          Open catalogue
        </a>
      )}
    </div>
  );

  if (data === undefined) return <div className="min-h-dvh" />;

  if (!data) {
    return (
      <div className="min-h-dvh">
        {banner}
        <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-6 text-center">
          <WifiOff size={32} strokeWidth={1.6} className="text-brand" aria-hidden />
          <p className="type-heading text-ink">No songs saved yet</p>
          <p className="type-body text-muted-foreground">
            Open the catalogue once while connected and the songs are saved on this phone automatically.
          </p>
        </div>
      </div>
    );
  }

  if (song) {
    return (
      <div className="min-h-dvh pb-10">
        {banner}
        <header className="flex h-[60px] items-center gap-2 px-4">
          <Button
            variant="icon"
            icon={ArrowLeft}
            aria-label={setList ? "Back to the set list" : "Back to saved songs"}
            onClick={() => open(null, setList ? setList.id : null)}
          />
          <div className="flex-1" />
          <ReadingSizeControl />
        </header>
        <div className="space-y-1 border-b border-rule px-5 pb-4">
          <p className="type-mono text-muted-foreground">{songNumberText(song.collection, song.number)}</p>
          <h1 className="type-song-title text-ink">{song.title}</h1>
          {sessionLine && <p className="type-body text-brand">{sessionLine}</p>}
          {song.details.length > 0 && (
            <p className="type-meta pt-1">{song.details.map((d) => `${d.name}: ${d.value}`).join(" · ")}</p>
          )}
        </div>
        <SongLyrics sections={song.lyrics} />
        <SongPager prev={neighbour(-1)} next={neighbour(1)} label={setList ? "Set list" : undefined} />
      </div>
    );
  }

  if (setList) {
    return (
      <div className="min-h-dvh pb-10">
        {banner}
        <header className="flex h-[60px] items-center gap-2 px-4">
          <Button variant="icon" icon={ArrowLeft} aria-label="Back to saved songs" onClick={() => open(null)} />
        </header>
        <div className="space-y-1 border-b border-rule px-5 pb-4">
          <p className="type-mono text-muted-foreground">{formatServiceDate(setList.serviceDate)}</p>
          <h1 className="type-song-title text-ink">{setList.title}</h1>
        </div>
        <ol className="px-4">
          {setList.songIds.map((id, i) => {
            const s = songById.get(id);
            return s ? (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => open(s.id, setList.id)}
                  className="grid w-full grid-cols-[28px_52px_1fr] items-start gap-2 border-b border-rule py-3 text-left"
                >
                  <span className="type-mono pt-0.5 text-muted-foreground">{i + 1}</span>
                  <span className="type-mono pt-0.5 text-brand">{songLabel(s.collection, s.number)}</span>
                  <span className="min-w-0">
                    <span className="type-list-title block truncate text-ink">{s.title}</span>
                    {setList.lines?.[i] && <span className="type-meta block">{setList.lines[i]}</span>}
                  </span>
                </button>
              </li>
            ) : null;
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-10">
      {banner}
      <header className="flex h-14 items-center justify-between px-4">
        <Wordmark size={22} />
        <span className="type-meta">{songs.length} saved songs</span>
      </header>
      <div className="sticky top-0 z-10 bg-ground px-4 pb-3">
        {hasWorship && (
          <div className="pb-2">
            <SegmentedControl
              aria-label="Collection"
              value={tab}
              onChange={setTab}
              options={[
                { value: "choir", label: "Choir" },
                { value: "worship", label: "Worship" },
              ]}
            />
          </div>
        )}
        <SearchBar value={query} onChange={setQuery} placeholder="Search title or lyrics…" />
      </div>
      {setLists.length > 0 && query.trim() === "" && (
        <div className="px-4 pb-4">
          <p className="type-section-label pb-1">Set lists</p>
          {setLists.slice(0, 4).map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => open(null, l.id)}
              className="flex w-full items-center gap-3 border-b border-rule py-3 text-left"
            >
              <ListMusic size={18} className="shrink-0 text-brand" aria-hidden />
              <span className="type-list-title min-w-0 flex-1 truncate text-ink">{l.title}</span>
              <span className="type-meta shrink-0">
                {l.kind === "worship" ? "Worship · " : ""}
                {formatServiceDate(l.serviceDate)}
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="px-4">
        {results.map(({ song: s }) => (
          <button
            key={s.id}
            type="button"
            onClick={() => open(s.id)}
            className="grid w-full grid-cols-[52px_1fr] items-start gap-2 border-b border-rule py-3 text-left"
          >
            <span className="type-mono pt-0.5 text-muted-foreground">{songLabel(s.collection, s.number)}</span>
            <span className="type-list-title truncate text-ink">{s.title}</span>
          </button>
        ))}
        {results.length === 0 && <p className="type-meta py-10 text-center">No saved song matches “{query.trim()}”.</p>}
      </div>
    </div>
  );
}
