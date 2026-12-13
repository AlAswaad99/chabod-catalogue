"use client";

import { clearOfflineData } from "@/lib/offline";
import { ListMusic, LogOut, Moon, Sun } from "lucide-react";
import NumberFlow from "@number-flow/react";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme";

// Members have no bottom bar or More sheet (§4.2), so their theme toggle and
// sign-out live here instead. Admins and leaders already get both from
// AdminShell (BottomNav/MoreSheet/DesktopRail), so this header stays
// wordmark + count for them.
export function CatalogueHeader({ hasShell, songCount }: { hasShell: boolean; songCount: number }) {
  const [theme, setTheme] = useTheme();

  return (
    <header className="flex h-14 items-center justify-between px-4">
      <Wordmark size={22} />
      <div className="flex items-center gap-1">
        <span className="type-meta tabular-nums">
          <NumberFlow value={songCount} /> {songCount === 1 ? "song" : "songs"}
        </span>
        <Button variant="icon" icon={ListMusic} href="/sets" aria-label="Set lists" />
        {!hasShell && (
          <>
            <Button
              variant="icon"
              icon={theme === "dark" ? Sun : Moon}
              aria-label="Toggle theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            />
            <form action="/api/auth/sign-out" method="post" onSubmit={() => void clearOfflineData()}>
              <Button variant="icon" icon={LogOut} type="submit" aria-label="Sign out" />
            </form>
          </>
        )}
      </div>
    </header>
  );
}
