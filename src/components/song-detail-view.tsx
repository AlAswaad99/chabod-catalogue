"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, ListMusic, Maximize2, Minimize2, MonitorPlay, Pencil, Share2 } from "lucide-react";
import { useShareLink } from "@/components/use-share-link";
import { songNumberText } from "@/lib/song-label";
import { formatServiceDate } from "@/lib/set-lists";
import { SongPager } from "@/components/ui/song-pager";
import { StageView } from "@/components/stage-view";
import { useFullscreen } from "@/lib/fullscreen";
import { SongAttachmentsManager } from "@/components/song-attachments-manager";
import { SongLyrics } from "@/components/song-lyrics";
import { SongExportMenu, SongMoreMenu } from "@/components/song-export-menu";
import { SongDesktopSidebar } from "@/components/song-desktop-sidebar";
import { ReadingSizeControl } from "@/components/reading-size-control";
import { TopBar } from "@/components/ui/top-bar";
import { MetaGrid } from "@/components/ui/meta-grid";
import { DockedPlayer } from "@/components/ui/docked-player";
import { Button } from "@/components/ui/button";
import type { MetaGridField } from "@/components/ui/meta-grid";
import type { DockedPlayerRecording } from "@/components/ui/docked-player";
import type { AttachmentWithUrl } from "@/components/song-attachments-manager";
import type { Song, SongCollection } from "@/types/song";

export interface NavSong {
  href: string;
  collection?: SongCollection;
  number: number;
  title: string;
}

/** Previous/next song: through the set list it was opened from, else in catalogue order. */
export interface SongNav {
  /** `detail` is the session's key and note for this song. */
  list: { id: string; title: string; index: number; count: number; detail?: string } | null;
  prev: NavSong | null;
  next: NavSong | null;
}

export function SongDetailView({
  song,
  metaFields,
  canEdit,
  canDelete,
  hasShell,
  playableRecordings,
  signedAttachments,
  nav = null,
  sessions = [],
}: {
  song: Song;
  metaFields: MetaGridField[];
  canEdit: boolean;
  canDelete: boolean;
  /** Admins and leaders have the bottom bar, which the player sits above. */
  hasShell: boolean;
  playableRecordings: DockedPlayerRecording[];
  signedAttachments: AttachmentWithUrl[];
  nav?: SongNav | null;
  /** Worship sessions this song links to. */
  sessions?: { id: string; title: string; service_date: string | null; shared: boolean }[];
}) {
  const { fullscreen, setFullscreen } = useFullscreen();
  const [stage, setStage] = useState(false);
  const share = useShareLink();
  const swipe = useSongSwipe(stage ? null : nav);
  const pager = <SongPager prev={nav?.prev ?? null} next={nav?.next ?? null} label={nav?.list ? "Set list" : undefined} />;
  const stageView = stage && (
    <StageView
      songs={[{ id: song.id, collection: song.collection, number: song.number, title: song.title, lyrics: song.lyrics, detail: nav?.list?.detail }]}
      onExit={() => setStage(false)}
    />
  );

  // Reading focus mode: just the lyrics and the docked player, on an
  // otherwise clean screen — no TopBar, header, metadata, recordings
  // manager, or nav chrome (AdminShell hides itself too, via the same
  // context). A slim floating bar keeps reading-size and the exit control
  // reachable without bringing back everything else.
  if (fullscreen) {
    return (
      <div {...swipe}>
        <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 border-b border-rule bg-ground px-4 py-2">
          <p className="type-topbar-title min-w-0 flex-1 truncate text-ink">{song.title}</p>
          <div className="flex shrink-0 items-center gap-2">
            <ReadingSizeControl />
            <Button
              variant="icon"
              icon={Minimize2}
              onClick={() => setFullscreen(false)}
              aria-label="Exit fullscreen"
            />
          </div>
        </div>

        <div className={`pt-[52px] ${playableRecordings.length > 0 ? "pb-[72px]" : ""}`}>
          <SongLyrics sections={song.lyrics} />
          {pager}
        </div>

        <DockedPlayer recordings={playableRecordings} />
        {stageView}
      </div>
    );
  }

  const listHref = song.collection !== "worship" ? "/catalogue" : canEdit ? "/worship/songs" : "/sets?kind=worship";
  const editHref = song.collection === "worship" ? `/worship/songs/${song.id}/edit` : `/admin/songs/${song.id}/edit`;

  // The tablet split-view's list column is rendered by the (browse) layout
  // (BrowseShell), so this view is just the reading pane.
  return (
    <div className="tablet:flex desktop:block" {...swipe}>
      <div
        className={`tablet:min-w-0 tablet:flex-1 ${playableRecordings.length > 0 ? "pb-[72px] desktop:pb-0" : ""}`}
      >
        <TopBar
          backHref={nav?.list ? `/sets/${nav.list.id}` : listHref}
          noBorder
          right={
            <div className="flex items-center gap-1.5 desktop:gap-2">
              <ReadingSizeControl />
              {/* Phone/tablet: edit stays one tap away; fullscreen and export live in "⋯". */}
              {canEdit && (
                <div className="desktop:hidden">
                  <Button variant="icon" icon={Pencil} href={editHref} aria-label="Edit song" />
                </div>
              )}
              <div className="desktop:hidden">
                <SongMoreMenu
                  song={song}
                  details={metaFields.map((f) => ({ name: f.name, value: f.value }))}
                  canExport={canEdit}
                  canDelete={canDelete}
                  onFullscreen={() => setFullscreen(true)}
                  onStage={() => setStage(true)}
                  recordingCount={signedAttachments.length}
                />
              </div>
              {/* Desktop: room for everything, labelled. */}
              <div className="hidden desktop:block">
                <Button variant="icon" icon={Maximize2} onClick={() => setFullscreen(true)} aria-label="Read fullscreen" />
              </div>
              <div className="hidden desktop:block">
                <Button
                  variant="icon"
                  icon={Share2}
                  onClick={() => share(song.title, `/songs/${song.id}`)}
                  aria-label="Share link"
                />
              </div>
              <div className="hidden desktop:block">
                <Button variant="icon" icon={MonitorPlay} onClick={() => setStage(true)} aria-label="Stage mode" />
              </div>
              {canEdit && (
                <>
                  <div className="hidden desktop:block">
                    <SongExportMenu song={song} details={metaFields.map((f) => ({ name: f.name, value: f.value }))} />
                  </div>
                  <div className="hidden desktop:block">
                    <Button
                      variant="secondary"
                      icon={Pencil}
                      href={editHref}
                      fullWidth={false}
                      className="h-11 px-3"
                    >
                      Edit
                    </Button>
                  </div>
                </>
              )}
            </div>
          }
        />

        {nav?.list && <ListNavBar list={nav.list} prev={nav.prev} next={nav.next} />}

        <div className="desktop:flex">
          <div className="min-w-0 flex-1 desktop:max-w-[600px] desktop:px-14">
            <div className="space-y-1 border-b border-rule px-5 pb-4 desktop:px-0">
              <p className="type-mono text-muted-foreground">{songNumberText(song.collection, song.number)}</p>
              <h1 className="type-song-title text-ink">{song.title}</h1>
              {nav?.list?.detail && <p className="type-body text-brand">{nav.list.detail}</p>}
              {sessions.length > 0 && (
                <ul className="pt-1">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <Link href={`/sets/${s.id}`} className="flex min-h-11 items-center gap-2 text-brand">
                        <ListMusic size={18} className="shrink-0" aria-hidden />
                        <span className="type-body min-w-0 truncate font-semibold">{s.title}</span>
                        <span className="type-meta shrink-0">
                          {formatServiceDate(s.service_date)}
                          {s.shared ? "" : " · not shared"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {metaFields.length > 0 && (
              <div className="desktop:hidden">
                <MetaGrid fields={metaFields} />
              </div>
            )}

            <SongLyrics sections={song.lyrics} />
            {pager}
          </div>

          <SongDesktopSidebar fields={metaFields} recordings={playableRecordings} />
        </div>

        <SongAttachmentsManager
          songId={song.id}
          songTitle={song.title}
          canManage={canEdit}
          initialAttachments={signedAttachments}
        />

        <div className="desktop:hidden">
          <DockedPlayer recordings={playableRecordings} aboveBottomNav={hasShell} spanTabletRightColumn />
        </div>
      </div>
      {stageView}
    </div>
  );
}

function ListNavBar({ list, prev, next }: { list: NonNullable<SongNav["list"]>; prev: NavSong | null; next: NavSong | null }) {
  const step = "flex size-11 shrink-0 items-center justify-center text-ink aria-disabled:pointer-events-none aria-disabled:opacity-30";
  return (
    <nav aria-label="Set list" className="mx-5 mb-3 flex items-center gap-1 rounded-md border border-rule bg-surface desktop:mx-14 desktop:max-w-[600px]">
      {prev ? (
        <Link href={prev.href} className={step} aria-label={`Previous: ${prev.title}`}>
          <ChevronLeft size={22} />
        </Link>
      ) : (
        <span className={step} aria-disabled>
          <ChevronLeft size={22} />
        </span>
      )}
      <Link href={`/sets/${list.id}`} className="min-w-0 flex-1 truncate text-center">
        <span className="type-meta text-ink">{list.title}</span>
        <span className="type-meta text-muted-foreground">
          {" "}
          · {list.index + 1} of {list.count}
        </span>
      </Link>
      {next ? (
        <Link href={next.href} className={step} aria-label={`Next: ${next.title}`}>
          <ChevronRight size={22} />
        </Link>
      ) : (
        <span className={step} aria-disabled>
          <ChevronRight size={22} />
        </span>
      )}
    </nav>
  );
}

// Swipe (horizontal only, so scrolling isn't hijacked) or ←/→ to the previous/next song.
function useSongSwipe(nav: SongNav | null) {
  const router = useRouter();
  const start = useRef<{ x: number; y: number } | null>(null);
  const prev = nav?.prev?.href;
  const next = nav?.next?.href;

  useEffect(() => {
    if (prev) router.prefetch(prev);
    if (next) router.prefetch(next);
  }, [prev, next, router]);

  useEffect(() => {
    if (!prev && !next) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true], [role=menu], [role=dialog]")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft" && prev) router.push(prev);
      if (e.key === "ArrowRight" && next) router.push(next);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next, router]);

  if (!prev && !next) return {};
  return {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) < 70 || Math.abs(dx) <= Math.abs(dy) * 2) return;
      const target = dx < 0 ? next : prev;
      if (target) router.push(target);
    },
  };
}
