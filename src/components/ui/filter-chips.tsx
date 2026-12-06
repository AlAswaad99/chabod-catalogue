"use client";

import { ChevronDown, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { hasFilters, type ActiveFilters, type FilterOption } from "@/lib/search/filters";

const CHIP = "inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-sm transition-colors";
const OFF = "border-input bg-card font-medium text-ink hover:bg-secondary";
const ON = "border-primary bg-primary font-semibold text-primary-foreground";

// A chip per field under the search bar; tap one to pick values. Shows the
// picked values on the chip, plus a Clear chip while any filter is on.
export function FilterChips({
  options,
  active,
  onChange,
}: {
  options: FilterOption[];
  active: ActiveFilters;
  onChange: (next: ActiveFilters) => void;
}) {
  if (options.length === 0) return null;

  function toggle(fieldId: string, value: string, on: boolean) {
    const current = active[fieldId] ?? [];
    const nextValues = on ? [...current, value] : current.filter((v) => v !== value);
    const next = { ...active, [fieldId]: nextValues };
    if (nextValues.length === 0) delete next[fieldId];
    onChange(next);
  }

  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-2" role="group" aria-label="Filters">
      {options.map((o) => {
        const picked = active[o.fieldId] ?? [];
        return (
          <DropdownMenu key={o.fieldId}>
            <DropdownMenuTrigger className={`${CHIP} ${picked.length ? ON : OFF}`} aria-label={`Filter by ${o.name}`}>
              <span className="max-w-[180px] truncate">
                {picked.length ? `${o.name}: ${picked.join(", ")}` : o.name}
              </span>
              <ChevronDown size={14} aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[60dvh] w-56 overflow-y-auto p-1.5">
              {o.values.map((v) => (
                <DropdownMenuCheckboxItem
                  key={v.value}
                  checked={picked.includes(v.value)}
                  onCheckedChange={(on) => toggle(o.fieldId, v.value, on)}
                  className="gap-3 px-2.5 py-2"
                >
                  <span className="min-w-0 flex-1 truncate">{v.value}</span>
                  <span className="type-meta shrink-0 tabular-nums">{v.count}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      })}
      {hasFilters(active) && (
        <button type="button" onClick={() => onChange({})} className={`${CHIP} ${OFF}`}>
          <X size={14} aria-hidden />
          Clear
        </button>
      )}
    </div>
  );
}
