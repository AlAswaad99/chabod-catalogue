"use client";

import { RecordingRow } from "@/components/ui/recording-row";
import { partLabels, setPreferredPart } from "@/lib/voice-parts";

interface DetailField {
  fieldId: string;
  name: string;
  value: string;
}

// Desktop only (§4.10, 1200px+): DETAILS as plain label/value rows (not the
// phone MetaGrid tiles) and RECORDINGS as a list of independently playable
// rows, replacing the fixed DockedPlayer at this breakpoint entirely.
export function SongDesktopSidebar({
  fields,
  recordings,
}: {
  fields: DetailField[];
  recordings: { id: string; url: string; filename: string; part: string }[];
}) {
  if (fields.length === 0 && recordings.length === 0) return null;
  const labels = partLabels(recordings.map((r) => r.part));

  return (
    <aside className="hidden w-[300px] shrink-0 border-l border-rule px-5 py-6 desktop:block">
      {fields.length > 0 && (
        <div className="space-y-0 pb-6">
          <p className="type-section-label pb-2">Details</p>
          {fields.map((f) => (
            <div key={f.fieldId} className="grid grid-cols-[96px_1fr] border-b border-rule py-2.5">
              <span className="type-field-label text-muted-foreground">{f.name}</span>
              <span className="type-body text-ink">{f.value}</span>
            </div>
          ))}
        </div>
      )}
      {recordings.length > 0 && (
        <div>
          <p className="type-section-label pb-2">Recordings</p>
          <div className="divide-y divide-rule">
            {/* In part order; playing one makes its part the one the phone player picks first. */}
            {recordings.map((r, i) => (
              <RecordingRow
                key={r.id}
                url={r.url}
                filename={r.filename}
                label={recordings.length > 1 || r.part !== "full" ? labels[i] : undefined}
                onPlay={() => setPreferredPart(r.part)}
              />
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
