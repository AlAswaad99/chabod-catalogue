"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { shiftSongNumbers } from "@/lib/actions/songs";
import { makeRoomPlan, shiftPlan, type NumberedSong, type ShiftPlan } from "@/lib/renumber";
import { useToast } from "@/components/ui/toast";
import { TopBar } from "@/components/ui/top-bar";
import { TextInput } from "@/components/ui/text-input";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StickyFooterAction } from "@/components/ui/sticky-footer-action";

type Mode = "room" | "range";

const pad = (n: number) => String(n).padStart(3, "0");
const toInt = (s: string) => (/^\d+$/.test(s.trim()) ? parseInt(s.trim(), 10) : null);

function NumberBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <TextInput
      label={label}
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
      compact
      className="w-[110px] font-mono"
    />
  );
}

// Moves a run of song numbers in one step: make room for songs to go in the
// middle, or close a gap. The preview is checked here with the same rules the
// database applies, so a clash shows before anything is sent.
export function RenumberTool({ songs }: { songs: NumberedSong[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [mode, setMode] = useState<Mode>("room");
  const [at, setAt] = useState("");
  const [count, setCount] = useState("1");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [by, setBy] = useState("1");
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  let plan: ShiftPlan | null = null;
  if (mode === "room") {
    const a = toInt(at);
    const c = toInt(count);
    if (a !== null && c !== null) plan = makeRoomPlan(songs, a, c);
  } else {
    const f = toInt(from);
    const t = toInt(to);
    const b = toInt(by);
    if (f !== null && t !== null && b !== null) plan = shiftPlan(songs, f, t, direction === "up" ? b : -b);
  }
  const ready = !!plan && !plan.problem && plan.moves.length > 0;

  async function apply() {
    if (!plan || !ready) return;
    setSaving(true);
    setError(null);
    const { data, error: err } = await shiftSongNumbers(plan.from, plan.to, plan.delta);
    setSaving(false);
    if (err || !data) {
      setError(err ?? "Couldn't move the songs.");
      return;
    }
    showToast(`Moved ${data.moved} ${data.moved === 1 ? "song" : "songs"}`);
    setAt("");
    setFrom("");
    setTo("");
    router.refresh();
  }

  return (
    <div className="flex min-h-[calc(100dvh-72px)] flex-col desktop:min-h-dvh">
      <TopBar title="Renumber songs" />
      <div className="w-full flex-1 space-y-6 px-5 py-5 desktop:mx-auto desktop:max-w-[720px]">
        <p className="type-meta">
          Moves a run of song numbers in one go. Each song keeps its lyrics and details; only its number changes.
        </p>

        <SegmentedControl
          aria-label="What to do"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
          options={[
            { value: "room", label: "Make room" },
            { value: "range", label: "Move a range" },
          ]}
        />

        {mode === "room" ? (
          <div className="flex flex-wrap items-end gap-3">
            <NumberBox label="At No." value={at} onChange={setAt} />
            <NumberBox label="For how many songs" value={count} onChange={setCount} />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <NumberBox label="From No." value={from} onChange={setFrom} />
              <NumberBox label="To No." value={to} onChange={setTo} />
              <NumberBox label="By" value={by} onChange={setBy} />
            </div>
            <div className="max-w-[260px]">
              <SegmentedControl
                aria-label="Direction"
                value={direction}
                onChange={setDirection}
                options={[
                  { value: "up", label: "Up (+)" },
                  { value: "down", label: "Down (−)" },
                ]}
              />
            </div>
          </div>
        )}

        <section className="space-y-2" aria-live="polite">
          {!plan ? (
            <p className="type-meta">
              {mode === "room"
                ? "Type the number where new songs will go. That song and every one after it move up."
                : "Type the first and last number to move, and how far."}
            </p>
          ) : plan.problem ? (
            <p className="type-body text-danger">{plan.problem}</p>
          ) : (
            <>
              <p className="type-section-label">
                {plan.moves.length} {plan.moves.length === 1 ? "song moves" : "songs move"}
                {mode === "room" ? ` · Nos. ${plan.from}–${plan.from + plan.delta - 1} become free` : ""}
              </p>
              <ul className="divide-y divide-rule rounded-md border border-rule">
                {plan.moves.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="type-mono shrink-0 text-muted-foreground">{pad(m.from)}</span>
                    <ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-label="becomes" />
                    <span className="type-mono shrink-0 text-brand">{pad(m.to)}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{m.title}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {error && <p className="type-body text-danger">{error}</p>}
        </section>
      </div>

      <StickyFooterAction aboveAdminNav>
        <div className="desktop:mx-auto desktop:max-w-[720px]">
          <Button icon={Check} onClick={apply} disabled={!ready || saving}>
            {saving
              ? "Moving…"
              : ready
                ? `Move ${plan!.moves.length} ${plan!.moves.length === 1 ? "song" : "songs"}`
                : "Move songs"}
          </Button>
        </div>
      </StickyFooterAction>
    </div>
  );
}
