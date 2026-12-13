import Link from "next/link";
import type { SetListKind } from "@/lib/set-lists";

const TABS: { kind: SetListKind; label: string }[] = [
  { kind: "choir", label: "Choir" },
  { kind: "worship", label: "Worship" },
];

// Choir / Worship switch for the set list pages, kept in the URL.
export function SetListKindTabs({ kind, path }: { kind: SetListKind; path: string }) {
  return (
    <nav aria-label="Collection" className="flex h-11 gap-0.5 rounded-md bg-secondary p-0.5">
      {TABS.map((tab) => (
        <Link
          key={tab.kind}
          href={tab.kind === "worship" ? `${path}?kind=worship` : path}
          replace
          aria-current={tab.kind === kind ? "page" : undefined}
          className={`flex flex-1 items-center justify-center rounded-[5px] px-3 text-[14px] ${
            tab.kind === kind
              ? "bg-card font-semibold text-foreground shadow-sm ring-1 ring-border"
              : "font-medium text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
