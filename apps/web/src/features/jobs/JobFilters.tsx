import type { FoundWithin } from '@shortlist/shared';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button, Chip, INPUT, Segmented, Sheet } from '../../components/ui';
import { VERDICT_LABEL } from '../../lib/format';
import type { JobSort } from '../../lib/queries';
import type { Verdict } from '../../lib/types';

// Search, "Filter & sort" and the pills that show what's narrowing the list
// (docs/web-design.md §8.4.5). One search box and one button instead of rows of controls: the
// list stays the first thing on a phone, and every active filter is visible as a pill you can
// remove with one tap.

export type WorkMode = 'REMOTE' | 'HYBRID' | 'ONSITE';

export interface ListFilters {
  q: string;
  workMode?: WorkMode;
  salary?: 'listed';
  found?: FoundWithin;
  // How well the job fits. Filtered in the page, on the list the API returned.
  match?: Verdict;
  sort: JobSort;
}

const VERDICTS: Verdict[] = ['APPLY', 'STRETCH', 'SKIP'];
const DOT = { APPLY: 'apply', STRETCH: 'stretch', SKIP: 'skip' } as const;

export const WORK_MODE_LABEL: Record<WorkMode, string> = { REMOTE: 'Remote', HYBRID: 'Hybrid', ONSITE: 'On-site' };
export const FOUND_LABEL: Record<FoundWithin, string> = {
  '1d': 'Last 24 hours',
  '3d': 'Last 3 days',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
};

// How many filters (not the search, not the sort) are on: the number on the button.
export const activeFilterCount = (f: ListFilters) => [f.match, f.workMode, f.salary, f.found].filter(Boolean).length;

// The search box. It keeps its own text and hands it to the list after a short pause, so the
// URL (and the request) don't change on every keystroke.
export function JobSearch({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const id = useId();
  // The URL changed from outside (a pill's ✕, the back button): follow it. Adjusted while
  // rendering, React's pattern for state derived from a prop, rather than in an effect.
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  useEffect(() => {
    if (text.trim() === value) return;
    const t = setTimeout(() => onChange(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text, value, onChange]);
  return (
    <div className="relative min-w-0 flex-1">
      <label htmlFor={id} className="sr-only">
        Search jobs
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        id={id}
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search jobs"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={100}
        className={`${INPUT} h-11 pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden`}
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setText('');
            onChange('');
          }}
          className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-sm text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export function FilterButton({
  filters,
  onChange,
  onClear,
  matchCounts,
}: {
  filters: ListFilters;
  onChange: (next: Partial<ListFilters>) => void;
  onClear: () => void;
  // Jobs per verdict in the current tab, shown on the Match chips.
  matchCounts?: Record<Verdict, number>;
}) {
  const [open, setOpen] = useState(false);
  const n = activeFilterCount(filters);
  return (
    <>
      <Button
        variant="secondary"
        className={`h-11 shrink-0 px-3.5 ${n ? 'border-accent text-accent-fg' : ''}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={n ? `Filter and sort, ${n} ${n === 1 ? 'filter' : 'filters'} on` : 'Filter and sort'}
      >
        <SlidersHorizontal className="size-4" />
        <span className="hidden sm:inline">Filter &amp; sort</span>
        {n > 0 && (
          <span className="grid size-5 place-items-center rounded-full bg-accent-strong text-caption font-semibold text-on-accent tabular-nums">
            {n}
          </span>
        )}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filter & sort"
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="ghost" onClick={onClear} disabled={n === 0 && filters.sort === 'day'}>
              Clear all
            </Button>
            <Button size="lg" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        }
      >
        {/* Each choice applies at once, behind the sheet: "Done" only closes it. */}
        <div className="space-y-5">
          <Group label="Sort">
            <Segmented<JobSort>
              label="Sort"
              value={filters.sort}
              onChange={(sort) => onChange({ sort })}
              options={[
                { value: 'day', label: 'By day' },
                { value: 'score', label: 'Best match' },
              ]}
            />
          </Group>
          <Group label="Match">
            <ChipRow>
              <Chip pressed={!filters.match} onClick={() => onChange({ match: undefined })}>
                Any
              </Chip>
              {VERDICTS.map((v) => (
                <Chip
                  key={v}
                  pressed={filters.match === v}
                  onClick={() => onChange({ match: v })}
                  dot={DOT[v]}
                  count={matchCounts?.[v]}
                >
                  {VERDICT_LABEL[v]}
                </Chip>
              ))}
            </ChipRow>
          </Group>
          <Group label="Work mode">
            <ChipRow>
              <Chip pressed={!filters.workMode} onClick={() => onChange({ workMode: undefined })}>
                Any
              </Chip>
              {(Object.keys(WORK_MODE_LABEL) as WorkMode[]).map((m) => (
                <Chip key={m} pressed={filters.workMode === m} onClick={() => onChange({ workMode: m })}>
                  {WORK_MODE_LABEL[m]}
                </Chip>
              ))}
            </ChipRow>
          </Group>
          <Group label="Salary">
            <ChipRow>
              <Chip pressed={!filters.salary} onClick={() => onChange({ salary: undefined })}>
                Any
              </Chip>
              <Chip pressed={filters.salary === 'listed'} onClick={() => onChange({ salary: 'listed' })}>
                Salary listed
              </Chip>
            </ChipRow>
          </Group>
          <Group label="Found">
            <ChipRow>
              <Chip pressed={!filters.found} onClick={() => onChange({ found: undefined })}>
                Any time
              </Chip>
              {(Object.keys(FOUND_LABEL) as FoundWithin[]).map((f) => (
                <Chip key={f} pressed={filters.found === f} onClick={() => onChange({ found: f })}>
                  {FOUND_LABEL[f]}
                </Chip>
              ))}
            </ChipRow>
          </Group>
        </div>
      </Sheet>
    </>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h3 id={id} className="text-footnote font-semibold text-muted">
        {label}
      </h3>
      {children}
    </section>
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

// One pill per active filter; ✕ removes just that one.
export function FilterPills({
  filters,
  onChange,
}: {
  filters: ListFilters;
  onChange: (next: Partial<ListFilters>) => void;
}) {
  const pills: { label: string; clear: Partial<ListFilters> }[] = [
    ...(filters.q ? [{ label: `“${filters.q}”`, clear: { q: '' } }] : []),
    ...(filters.match ? [{ label: `${VERDICT_LABEL[filters.match]}es`, clear: { match: undefined } }] : []),
    ...(filters.workMode ? [{ label: WORK_MODE_LABEL[filters.workMode], clear: { workMode: undefined } }] : []),
    ...(filters.salary ? [{ label: 'Salary listed', clear: { salary: undefined } }] : []),
    ...(filters.found
      ? [{ label: `Found: ${FOUND_LABEL[filters.found].toLowerCase()}`, clear: { found: undefined } }]
      : []),
  ];
  if (pills.length === 0) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap gap-1.5">
      {pills.map((p) => (
        <li
          key={p.label}
          className="inline-flex h-8 max-w-full items-center gap-0.5 rounded-full bg-accent-soft pl-3 text-footnote font-medium text-accent-fg"
        >
          <span className="truncate">{p.label}</span>
          <button
            type="button"
            aria-label={`Remove filter ${p.label}`}
            onClick={() => onChange(p.clear)}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
