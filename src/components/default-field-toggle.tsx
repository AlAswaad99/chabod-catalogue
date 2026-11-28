// The "Show on every song" switch, used everywhere a field is created or
// edited (Fields page create + edit, song form "New field") so it always
// looks and reads the same.
export function DefaultFieldToggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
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
        <span className="type-body block text-ink">Show on every song</span>
        <span className="type-meta block">
          Its input is always on the add/edit song form and on import drafts. Empty values aren&apos;t saved.
        </span>
      </span>
    </label>
  );
}
