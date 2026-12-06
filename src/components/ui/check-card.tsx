import type { ReactNode } from "react";

// A checkbox with a label and a line of explanation, in a bordered row.
export function CheckCard({
  checked,
  onChange,
  disabled,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label: string;
  description?: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-rule p-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]"
      />
      <span className="space-y-0.5">
        <span className="type-body block text-ink">{label}</span>
        {description && <span className="type-meta block">{description}</span>}
      </span>
    </label>
  );
}
