// Used of a plan's limit, as a labelled bar (Profile's plan card and the top of Sources).
export function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const full = used >= limit;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body text-fg">{label}</span>
        <span className={`text-footnote tabular-nums ${full ? 'font-semibold text-danger-fg' : 'text-muted'}`}>
          {Math.min(used, limit)} of {limit}
        </span>
      </div>
      <progress
        aria-label={label}
        max={limit}
        value={Math.min(used, limit)}
        className={`block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-surface-2 [&::-moz-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-surface-2 [&::-webkit-progress-value]:rounded-full ${
          full
            ? '[&::-moz-progress-bar]:bg-danger [&::-webkit-progress-value]:bg-danger'
            : '[&::-moz-progress-bar]:bg-accent [&::-webkit-progress-value]:bg-accent'
        }`}
      />
    </div>
  );
}
