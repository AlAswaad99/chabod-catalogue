"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ListMusic, ListOrdered, Music, Plus, Presentation, Tag, Upload, Users } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import type { SearchableSong } from "@/lib/search/rank";
import { songLabel } from "@/lib/song-label";
import type { MemberRole } from "@/types/song";

const ADMIN_ACTIONS = [
  { href: "/admin/songs/new", icon: Plus, name: "Add song" },
  { href: "/admin/slides", icon: Presentation, name: "Slides" },
  { href: "/admin/sets", icon: ListMusic, name: "Set lists" },
  { href: "/worship/sessions/new", icon: Plus, name: "New worship session" },
  { href: "/worship/songs", icon: Music, name: "Worship songs" },
  { href: "/admin/import", icon: Upload, name: "Import lyrics" },
  { href: "/admin/renumber", icon: ListOrdered, name: "Renumber songs" },
  { href: "/admin/members", icon: Users, name: "Members" },
  { href: "/admin/metadata-fields", icon: Tag, name: "Metadata fields" },
];

const LEADER_ACTIONS = [
  { href: "/worship/songs", icon: Music, name: "Worship songs" },
  { href: "/worship/songs/new", icon: Plus, name: "Add worship song" },
  { href: "/worship/import", icon: Upload, name: "Import worship songs" },
  { href: "/worship/sessions/new", icon: Plus, name: "New worship session" },
  { href: "/sets?kind=worship", icon: ListMusic, name: "Worship sessions" },
];

// Ctrl/⌘K jump menu (cmdk). Type a number or part of a title to open that song
// without touching the list; admins and leaders also get shortcuts. The list
// search stays the place for lyrics/metadata searching.
export function CommandPalette({
  songs,
  role,
}: {
  songs: SearchableSong[];
  role: MemberRole | null;
}) {
  const actions = role === "admin" ? ADMIN_ACTIONS : role === "leader" ? LEADER_ACTIONS : [];
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Jump to"
      description="Search songs by number or title"
    >
      <Command>
        <CommandInput placeholder="Jump to a song by number or title…" />
        <CommandList>
          <CommandEmpty>No song found.</CommandEmpty>
          <CommandGroup heading="Songs">
            {songs.map((song) => (
              <CommandItem
                key={song.id}
                value={`${song.number} ${songLabel(song.collection, song.number)} ${song.title} ${song.id}`}
                onSelect={() => go(`/songs/${song.id}`)}
              >
                <Music aria-hidden />
                <span className="type-mono w-9 shrink-0 text-muted-foreground">
                  {songLabel(song.collection, song.number)}
                </span>
                <span className="truncate">{song.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          {actions.length > 0 && (
            <CommandGroup heading={role === "admin" ? "Admin" : "Worship"}>
              {actions.map((a) => (
                <CommandItem
                  key={a.href}
                  value={`action ${a.name}`}
                  onSelect={() => go(a.href)}
                >
                  <a.icon aria-hidden />
                  {a.name}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
