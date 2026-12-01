import type { FoundWithin } from '@shortlist/shared';
import { ChevronDown, Filter, Inbox, MousePointerClick, RotateCw, SearchX, WifiOff, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Outlet, useParams, useSearchParams } from 'react-router';
import { groupByDay } from './by-day';
import { AddJobButton } from './AddJob';
import { FindNewJobs } from './FindNewJobs';
import { FilterButton, FilterPills, JobSearch, activeFilterCount, type ListFilters, type WorkMode } from './JobFilters';
import { JobRow } from './JobRow';
import { Button, Chip, EmptyState, IconButton, Segmented, Skeleton } from '../../components/ui';
import { useJobCounts, useJobs } from '../../lib/queries';
import { PageHeader } from '../../layout/AppShell';
import type { JobListItem, JobStatus, Verdict } from '../../lib/types';

type Tab = 'new' | 'interested' | 'applied' | 'skipped' | 'all';
type VerdictFilter = 'all' | Verdict;

const TAB_STATUS: Record<Tab, JobStatus | undefined> = {
  new: 'DISCOVERED',
  interested: 'INTERESTED',
  applied: undefined, // several later stages — filtered client-side
  skipped: 'SKIPPED',
  all: undefined, // offered when viewing one source's jobs (from the Sources page)
};
const PIPELINE: JobStatus[] = ['APPLIED', 'ASSESSMENT', 'INTERVIEWING', 'OFFER', 'REJECTED', 'WITHDRAWN'];

// List state lives in the URL (?tab=&verdict=&sort=&source=&q=&mode=&salary=&found=), so
// opening a job and coming back — or the phone's back gesture — returns to exactly the same list.
const WORK_MODES: WorkMode[] = ['REMOTE', 'HYBRID', 'ONSITE'];
const FOUND: FoundWithin[] = ['1d', '3d', '7d', '30d'];
const URL_KEY: Record<keyof ListFilters, string> = {
  q: 'q',
  workMode: 'mode',
  salary: 'salary',
  found: 'found',
  sort: 'sort',
};

function useListState() {
  const [params, setParams] = useSearchParams();
  const source = params.get('source') ?? undefined;
  const requested = (params.get('tab') as Tab | null) ?? 'new';
  const tab = requested === 'all' && !source ? 'new' : requested;
  const verdict = (params.get('verdict') as VerdictFilter | null) ?? 'all';
  const mode = params.get('mode') as WorkMode | null;
  const found = params.get('found') as FoundWithin | null;
  const filters: ListFilters = {
    q: params.get('q') ?? '',
    workMode: mode && WORK_MODES.includes(mode) ? mode : undefined,
    salary: params.get('salary') === 'listed' ? 'listed' : undefined,
    found: found && FOUND.includes(found) ? found : undefined,
    // Newest day first unless the user picked best match (an old ?sort=recent link lands here too).
    sort: params.get('sort') === 'score' ? 'score' : 'day',
  };
  const update = useCallback(
    (changes: Record<string, string | undefined>) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const setFilters = useCallback(
    (changes: Partial<ListFilters>) =>
      update(
        Object.fromEntries(
          Object.entries(changes).map(([k, v]) => [
            URL_KEY[k as keyof ListFilters],
            // The defaults stay out of the URL.
            k === 'sort' && v === 'day' ? undefined : (v as string | undefined),
          ]),
        ),
      ),
    [update],
  );
  return {
    tab,
    verdict,
    source,
    filters,
    // What the API filters on: everything but the sort and the verdict (verdict is filtered here).
    apiFilters: {
      sourceId: source,
      q: filters.q || undefined,
      workMode: filters.workMode,
      salary: filters.salary,
      found: filters.found,
    },
    setFilters,
    clearFilters: () => update({ q: undefined, mode: undefined, salary: undefined, found: undefined, sort: undefined }),
    setSearch: useCallback((q: string) => update({ q: q || undefined }), [update]),
    clearSource: () => update({ source: undefined, ...(params.get('tab') === 'all' ? { tab: undefined } : {}) }),
    setTab: (v: Tab) => update({ tab: v === 'new' ? undefined : v }),
    setVerdict: (v: VerdictFilter) => update({ verdict: v === 'all' ? undefined : v }),
  };
}

export function JobsLayout() {
  const { jobId } = useParams();
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-6">
      <section aria-label="Jobs" className={jobId ? 'hidden lg:block' : ''}>
        <JobsList selectedId={jobId} />
      </section>
      <div className={jobId ? '' : 'hidden lg:block'}>
        <div className="lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:pr-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function NoJobSelected() {
  return (
    <EmptyState icon={<MousePointerClick className="size-8" />} title="Select a job">
      Its match breakdown — what fits, what's missing — appears here.
    </EmptyState>
  );
}

function JobsList({ selectedId }: { selectedId?: string }) {
  const s = useListState();
  const jobs = useJobs(TAB_STATUS[s.tab], s.filters.sort, s.apiFilters);
  const counts = useJobCounts(s.apiFilters);
  const filtered = activeFilterCount(s.filters) > 0 || !!s.filters.q;
  const [showWeaker, setShowWeaker] = useState(false);

  const all = (jobs.data ?? []).filter((j) => s.tab !== 'applied' || PIPELINE.includes(j.status));
  const count = (v: Verdict) => all.filter((j) => j.match?.verdict === v).length;
  const visible = s.verdict === 'all' ? all : all.filter((j) => j.match?.verdict === s.verdict);
  // With no verdict filter, SKIPs fold away so the list leads with what's worth your time.
  // Nothing is hidden for good — one tap shows them.
  const fold = s.verdict === 'all';
  const main = fold ? visible.filter((j) => j.match?.verdict !== 'SKIP') : visible;
  const weaker = fold ? visible.filter((j) => j.match?.verdict === 'SKIP') : [];
  const days = s.filters.sort === 'day' ? groupByDay(main) : null;

  const c = counts.data;
  const tabCount = (t: Tab) =>
    !c
      ? undefined
      : t === 'applied'
        ? PIPELINE.reduce((n, st) => n + (c[st] ?? 0), 0)
        : t === 'all'
          ? Object.values(c).reduce((a, b) => a + (b ?? 0), 0)
          : (c[TAB_STATUS[t]!] ?? 0);
  const interested = tabCount('interested') ?? 0;

  return (
    <div className="space-y-3">
      <PageHeader title="Jobs">
        <AddJobButton />
      </PageHeader>

      <div className="flex gap-2">
        <JobSearch value={s.filters.q} onChange={s.setSearch} />
        <FilterButton filters={s.filters} onChange={s.setFilters} onClear={s.clearFilters} />
      </div>
      <FilterPills filters={s.filters} onChange={s.setFilters} />

      {s.source && (
        <div className="flex items-center gap-2 rounded-md bg-surface-2 py-1 pr-1 pl-3.5 text-footnote text-muted">
          <Filter className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            Only jobs from <span className="font-medium text-fg">{all[0]?.jobSource?.name ?? 'one source'}</span>
          </span>
          <IconButton label="Show jobs from every source" onClick={s.clearSource}>
            <X className="size-4" />
          </IconButton>
        </div>
      )}

      <Segmented
        label="Pipeline"
        value={s.tab}
        onChange={s.setTab}
        options={[
          ...(s.source ? [{ value: 'all' as const, label: 'All', count: tabCount('all') }] : []),
          { value: 'new', label: 'New', count: tabCount('new') },
          { value: 'interested', label: 'Interested', count: tabCount('interested') },
          { value: 'applied', label: 'Applied', count: tabCount('applied') },
          { value: 'skipped', label: 'Skipped', count: tabCount('skipped') },
        ]}
      />

      {s.tab === 'new' && !s.source && <FindNewJobs />}

      {jobs.isSuccess && all.length > 0 && (
        <>
          {/* Phones scroll the chips sideways, with a fade at the edge saying there's more;
              wider screens wrap them so none is cut off (UI audit J5). */}
          <fieldset className="-mx-4 flex min-w-0 gap-2 overflow-x-auto border-0 py-0 pr-10 pl-4 [mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:[mask-image:none]">
            <legend className="sr-only">Filter by verdict</legend>
            <Chip pressed={s.verdict === 'all'} onClick={() => s.setVerdict('all')} count={all.length}>
              All
            </Chip>
            <Chip
              pressed={s.verdict === 'APPLY'}
              onClick={() => s.setVerdict('APPLY')}
              count={count('APPLY')}
              dot="apply"
            >
              Apply
            </Chip>
            <Chip
              pressed={s.verdict === 'STRETCH'}
              onClick={() => s.setVerdict('STRETCH')}
              count={count('STRETCH')}
              dot="stretch"
            >
              Stretch
            </Chip>
            <Chip pressed={s.verdict === 'SKIP'} onClick={() => s.setVerdict('SKIP')} count={count('SKIP')} dot="skip">
              Skip
            </Chip>
          </fieldset>
          <p className="px-1 text-caption text-muted tabular-nums">
            {visible.length} {visible.length === 1 ? 'match' : 'matches'}
            {s.filters.sort === 'score' ? ', best match first' : ''}
          </p>
        </>
      )}

      {jobs.isPending && <ListSkeleton />}
      {jobs.isError && (
        <EmptyState icon={<WifiOff className="size-6 text-danger" />} title="Couldn't load your jobs">
          The server didn't respond. Nothing was lost — your jobs and resumes are saved.
          <div className="mt-4">
            <Button variant="secondary" size="sm" onClick={() => void jobs.refetch()}>
              <RotateCw className="size-4" /> Try again
            </Button>
          </div>
        </EmptyState>
      )}
      {jobs.isSuccess && visible.length === 0 && filtered && (
        <EmptyState icon={<SearchX className="size-6" />} title="No jobs match">
          Nothing in this tab matches your search and filters.
          <div className="mt-4">
            <Button variant="secondary" size="sm" onClick={s.clearFilters}>
              Clear search and filters
            </Button>
          </div>
        </EmptyState>
      )}
      {jobs.isSuccess && visible.length === 0 && !filtered && (
        <EmptyState icon={<Inbox className="size-6" />} title={s.tab === 'new' ? 'No new jobs' : 'Nothing here yet'}>
          {s.tab === 'new' && !s.source ? (
            <>
              You're all caught up. New jobs are checked every night, or tap “Check for new jobs”.
              {interested > 0 && (
                <div className="mt-4">
                  <Button variant="secondary" size="sm" onClick={() => s.setTab('interested')}>
                    See Interested ({interested})
                  </Button>
                </div>
              )}
            </>
          ) : null}
        </EmptyState>
      )}

      {days ? (
        days.map((d) => (
          <section key={d.key} aria-labelledby={`day-${d.key}`} className="space-y-2.5">
            <h2
              id={`day-${d.key}`}
              className="flex items-baseline justify-between px-1 pt-1 text-body font-semibold text-fg"
            >
              {d.label}
              <span className="text-caption font-normal text-muted tabular-nums">{d.jobs.length}</span>
            </h2>
            <ul className="space-y-2.5">
              {d.jobs.map((j) => (
                <JobRow key={j.id} job={j} selected={j.id === selectedId} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <ul className="space-y-2.5">
          {main.map((j) => (
            <JobRow key={j.id} job={j} selected={j.id === selectedId} />
          ))}
        </ul>
      )}

      {/* Weaker matches from every day, folded together and labelled so (UI audit J6), at
          full contrast: dimming them dropped secondary text below 4.5:1 (J2). */}
      {weaker.length > 0 && (
        <section aria-labelledby="weaker" className="space-y-2.5">
          <h2 id="weaker" className="flex items-baseline justify-between px-1 pt-1 text-body font-semibold text-fg">
            Weaker matches, all days
            <span className="text-caption font-normal text-muted tabular-nums">{weaker.length}</span>
          </h2>
          <Button
            variant="ghost"
            aria-expanded={showWeaker}
            onClick={() => setShowWeaker((v) => !v)}
            className="w-full font-medium"
          >
            <span className="tabular-nums">
              {`${showWeaker ? 'Hide' : 'Show'} ${weaker.length} weaker ${weaker.length === 1 ? 'match' : 'matches'}`}
            </span>
            <ChevronDown className={`size-4 transition ${showWeaker ? 'rotate-180' : ''}`} />
          </Button>
          {showWeaker && (
            <ul className="space-y-2.5">
              {weaker.map((j: JobListItem) => (
                <JobRow key={j.id} job={j} selected={j.id === selectedId} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <ul className="space-y-2.5" aria-busy="true" aria-label="Loading jobs">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex gap-3 rounded-lg border border-border bg-surface p-3.5">
          <Skeleton className="size-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <div className="flex gap-1.5">
              <Skeleton className="h-[22px] w-14" />
              <Skeleton className="h-[22px] w-14" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
