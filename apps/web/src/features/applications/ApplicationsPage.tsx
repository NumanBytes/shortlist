import {
  ChevronDown,
  Download,
  Inbox,
  MousePointerClick,
  RotateCw,
  Search,
  SearchX,
  Send,
  WifiOff,
  X,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Outlet, useParams, useSearchParams } from 'react-router';
import { PushLink } from '../../components/PushLink';
import { useToast } from '../../components/Toast';
import { Button, Card, EmptyState, INPUT, SELECTED, Skeleton, buttonStyles } from '../../components/ui';
import { PageHeader } from '../../layout/AppShell';
import { shortDate, sourceName } from '../../lib/format';
import { useApplications, useSetJobStatus } from '../../lib/queries';
import type { ApplicationItem, JobStatus } from '../../lib/types';
import { AddApplicationButton } from './AddApplication';
import { applicationsCsv, downloadCsv } from './csv';
import { STAGES, STAGE_LABEL } from './stages';
import { applicationStats, inStage, percent, weeksWaiting, type Breakdown, type StageFilter } from './stats';

// Applications (docs/web-design.md §8.4.6): every job the user applied to, where each stands, and
// what's working — the interview rate overall, by source and by Shortlist's match. Replaces the
// Applied tab on Jobs. List left and the job right on wide screens, like Jobs.
export function ApplicationsLayout() {
  const { jobId } = useParams();
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-6">
      {/* The list sizes itself by its own width (container queries), not the screen's: beside a
          job on a desktop it's a phone-width column (docs/web-design.md §8.4.7). */}
      <section aria-label="Applications" className={`@container ${jobId ? 'hidden lg:block' : ''}`}>
        <ApplicationsList selectedId={jobId} />
      </section>
      <div className={jobId ? '' : 'hidden lg:block'}>
        <div className="lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:pr-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export function NoApplicationSelected() {
  return (
    <EmptyState icon={<MousePointerClick className="size-8" />} title="Select an application">
      Its job, your resume for it and the stage it's at appear here.
    </EmptyState>
  );
}

const FILTERS: StageFilter[] = ['all', 'waiting', 'progress', 'offer', 'rejected', 'withdrawn'];

function ApplicationsList({ selectedId }: { selectedId?: string }) {
  const apps = useApplications();
  const [params, setParams] = useSearchParams();
  const requested = params.get('stage') as StageFilter | null;
  const filter: StageFilter = requested && FILTERS.includes(requested) ? requested : 'all';
  const q = params.get('q') ?? '';
  const setParam = (key: string, value: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const all = apps.data ?? [];
  const stats = applicationStats(all);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all
    .filter((a) => inStage(a, filter))
    .filter((a) => words.every((w) => `${a.title} ${a.company}`.toLowerCase().includes(w)));

  return (
    <div className="space-y-3">
      <PageHeader title="Applications">
        <AddApplicationButton />
      </PageHeader>

      {apps.isPending && <Skeleton className="h-64 w-full rounded-lg" />}
      {apps.isError && (
        <EmptyState icon={<WifiOff className="size-6 text-danger" />} title="Couldn't load your applications">
          The server didn't respond. Nothing was lost.
          <div className="mt-4">
            <Button variant="secondary" size="sm" onClick={() => void apps.refetch()}>
              <RotateCw className="size-4" /> Try again
            </Button>
          </div>
        </EmptyState>
      )}

      {apps.isSuccess && all.length === 0 && (
        <EmptyState icon={<Send className="size-6" />} title="No applications yet">
          When you apply to a job, mark it applied on its page, or add one you made elsewhere. Your interview rate
          appears here once you have a few.
        </EmptyState>
      )}

      {all.length > 0 && (
        <>
          <Tiles stats={stats} filter={filter} onFilter={(f) => setParam('stage', f === 'all' ? '' : f)} />
          <Insights stats={stats} />
          <SearchBox value={q} onChange={(v) => setParam('q', v)} />
          {shown.length === 0 ? (
            <EmptyState icon={q ? <SearchX className="size-6" /> : <Inbox className="size-6" />} title="Nothing here">
              {q ? 'No application matches your search.' : 'No applications at this stage.'}
            </EmptyState>
          ) : (
            <ul className="space-y-2.5">
              {shown.map((a) => (
                <ApplicationRow key={a.id} app={a} selected={a.id === selectedId} />
              ))}
            </ul>
          )}
          {/* A rare action, so it sits after the list rather than crowding the header on a
              phone (docs/web-design.md §8.4.7). */}
          <div className="flex justify-center pt-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                downloadCsv(
                  applicationsCsv(all),
                  `shortlist-applications-${new Date().toLocaleDateString('en-CA')}.csv`,
                )
              }
              title="Opens in Excel or Google Sheets"
            >
              <Download className="size-4" /> Export to CSV
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

// Stage counts that double as filters, and the two rates that say whether the search works.
function Tiles({
  stats,
  filter,
  onFilter,
}: {
  stats: ReturnType<typeof applicationStats>;
  filter: StageFilter;
  onFilter: (f: StageFilter) => void;
}) {
  const tiles: { f: StageFilter; label: string; n: number; dot: string }[] = [
    { f: 'all', label: 'Applied', n: stats.total, dot: 'bg-accent' },
    { f: 'waiting', label: 'Waiting', n: stats.waiting, dot: 'bg-skip' },
    { f: 'progress', label: 'Interviewing', n: stats.progress, dot: 'bg-stretch' },
    { f: 'offer', label: 'Offers', n: stats.offer, dot: 'bg-apply' },
    { f: 'rejected', label: 'Rejected', n: stats.rejected, dot: 'bg-danger' },
    ...(stats.withdrawn ? [{ f: 'withdrawn' as const, label: 'Withdrawn', n: stats.withdrawn, dot: 'bg-skip' }] : []),
  ];
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2.5">
        <Rate label="Interview rate" value={stats.interviewRate} hint={`${stats.interviews} of ${stats.total}`} />
        <Rate label="Response rate" value={stats.responseRate} hint="Any answer, a no included" />
      </div>
      <fieldset
        className={`m-0 grid min-w-0 gap-2 border-0 p-0 ${tiles.length > 5 ? 'grid-cols-3' : 'grid-cols-3 @lg:grid-cols-5'}`}
      >
        <legend className="sr-only">Show applications at a stage</legend>
        {tiles.map((t) => (
          <button
            key={t.f}
            type="button"
            aria-pressed={filter === t.f}
            onClick={() => onFilter(filter === t.f ? 'all' : t.f)}
            className={`flex flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-accent ${
              filter === t.f ? `border-accent ${SELECTED}` : 'border-border bg-surface hover:bg-surface-2'
            }`}
          >
            <span className="text-headline font-bold text-fg tabular-nums">{t.n}</span>
            <span className="flex items-center gap-1.5 text-caption text-muted">
              <span aria-hidden="true" className={`size-2 rounded-full ${t.dot}`} />
              {t.label}
            </span>
          </button>
        ))}
      </fieldset>
    </div>
  );
}

function Rate({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <Card className="space-y-1 px-4 py-3">
      <p className="text-footnote text-muted">{label}</p>
      <p className="text-title font-bold tracking-[-0.03em] text-fg tabular-nums">{value}%</p>
      <p className="text-caption text-muted tabular-nums">{hint}</p>
    </Card>
  );
}

// "Where your interviews come from": interviews out of applications, by source and by match.
function Insights({ stats }: { stats: ReturnType<typeof applicationStats> }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <Card>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-body font-semibold text-fg"
      >
        Where your interviews come from
        <ChevronDown className={`size-4 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={id} className="space-y-4 border-t border-border px-4 pt-3 pb-4">
          <BreakdownList title="By source" rows={stats.bySource} />
          <BreakdownList title="By Shortlist's match" rows={stats.byMatch} />
          <p className="text-caption text-muted">
            Interviews include assessments and offers, and still count after a rejection.
          </p>
        </div>
      )}
    </Card>
  );
}

function BreakdownList({ title, rows }: { title: string; rows: Breakdown[] }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-footnote font-semibold text-muted">{title}</h3>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] items-center gap-3 text-footnote">
            <span className="truncate text-fg">{r.key}</span>
            <progress
              aria-label={`${r.key}: interview rate`}
              max={100}
              value={percent(r.interviews, r.applied)}
              className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-surface-2 [&::-moz-progress-bar]:bg-apply [&::-webkit-progress-bar]:bg-surface-2 [&::-webkit-progress-value]:bg-apply"
            />
            <span className="text-muted tabular-nums">
              {r.interviews} of {r.applied}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <label htmlFor="app-search" className="sr-only">
        Search applications
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        id="app-search"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search applications"
        autoComplete="off"
        className={`${INPUT} h-11 pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden`}
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-sm text-muted hover:text-fg"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

const EDGE: Partial<Record<JobStatus, string>> = {
  ASSESSMENT: 'border-l-stretch',
  INTERVIEWING: 'border-l-stretch',
  OFFER: 'border-l-apply',
  REJECTED: 'border-l-danger',
  WITHDRAWN: 'border-l-skip',
};

function ApplicationRow({ app, selected }: { app: ApplicationItem; selected: boolean }) {
  const setStatus = useSetJobStatus();
  const toast = useToast();
  const [params] = useSearchParams();
  const weeks = weeksWaiting(app);
  const change = (status: JobStatus) =>
    setStatus.mutate(
      { id: app.id, status },
      {
        onSuccess: () =>
          toast({
            text: `${app.company}: ${STAGE_LABEL[status]}`,
            action: { label: 'Undo', onClick: () => setStatus.mutate({ id: app.id, status: app.status }) },
          }),
        onError: (err) => toast({ text: err.message, tone: 'error' }),
      },
    );
  return (
    <li
      className={`rounded-lg border border-l-4 bg-surface shadow-card ${EDGE[app.status] ?? 'border-l-border'} ${
        selected ? 'border-accent ring-1 ring-accent' : 'border-border'
      }`}
    >
      <PushLink
        to={`/applications/${app.id}${params.size ? `?${params}` : ''}`}
        dir="forward"
        aria-current={selected ? 'page' : undefined}
        className="block rounded-t-lg px-3.5 pt-3 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <p className="truncate text-headline font-semibold text-fg">{app.company}</p>
        <p className="truncate text-footnote text-muted">{app.title}</p>
      </PushLink>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 pt-2 pb-3">
        <p className="min-w-0 flex-1 basis-full text-caption text-muted @md:basis-0">
          {app.appliedAt ? `Applied ${shortDate(app.appliedAt)}` : 'Applied (date not recorded)'} · via{' '}
          {app.source === 'manual' ? 'you' : sourceName(app)}
          {weeks !== null && (
            <span className="block font-medium text-stretch-fg">
              No reply in {weeks} weeks — worth a polite follow-up
            </span>
          )}
        </p>
        <label className="sr-only" htmlFor={`stage-${app.id}`}>
          Stage of {app.company}
        </label>
        <select
          id={`stage-${app.id}`}
          value={app.status}
          onChange={(e) => change(e.target.value as JobStatus)}
          disabled={setStatus.isPending}
          // INPUT without its full width: the picker sits beside the date, sized to its text.
          className={`${INPUT.replace('block w-full', 'inline-block w-auto')} h-10 py-0 pr-8 font-medium`}
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </select>
        {app.sourceUrl && (
          // rel="noopener" but not "noreferrer": aggregators ask for referral traffic.
          <a
            href={app.sourceUrl}
            target="_blank"
            rel="noopener"
            className={`${buttonStyles('ghost', 'sm')} px-2!`}
            aria-label={`Open the ${app.company} posting`}
            title="Open posting"
          >
            Posting
          </a>
        )}
      </div>
    </li>
  );
}
