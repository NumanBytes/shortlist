import { Check, ChevronDown, ExternalLink, Send, Star, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../../../components/Toast';
import { Button, Sheet, buttonStyles } from '../../../components/ui';
import { useSetJobStatus } from '../../../lib/queries';
import type { JobDetail, JobStatus } from '../../../lib/types';

const STATUS_LABEL: Record<JobStatus, string> = {
  DISCOVERED: 'New',
  INTERESTED: 'Interested',
  SKIPPED: 'Skipped',
  APPLIED: 'Applied',
  ASSESSMENT: 'Assessment',
  INTERVIEWING: 'Interviewing',
  OFFER: 'Offer',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
};

const PIPELINE: JobStatus[] = ['APPLIED', 'ASSESSMENT', 'INTERVIEWING', 'OFFER', 'REJECTED', 'WITHDRAWN'];

// The job's bottom bar (docs/web-design.md §8.4.5): the next step for where the job is, then
// "Open posting". The left button always says what it does ("Mark interested"), never the
// status the job is in: a button reading "☆ New" looked like it did "New". Shortlist never
// submits; the user applies on the original posting.
export function ActionBar({ job }: { job: JobDetail }) {
  const [open, setOpen] = useState(false);
  const setStatus = useSetJobStatus();
  const toast = useToast();
  const quick = (status: JobStatus, text: string) =>
    setStatus.mutate(
      { id: job.id, status },
      {
        onSuccess: () =>
          toast({
            text,
            action: { label: 'Undo', onClick: () => setStatus.mutate({ id: job.id, status: job.status }) },
          }),
        onError: (err) => toast({ text: err.message, tone: 'error' }),
      },
    );
  // Labels must fit a 360px phone without an ellipsis (docs/web-design.md §8.4.7): below 420px
  // the leading icon goes, and at 320px a label wraps to two lines rather than being cut.
  const next =
    job.status === 'DISCOVERED'
      ? {
          label: 'Mark interested',
          icon: <Star className="size-5" />,
          run: () => quick('INTERESTED', 'Marked interested'),
        }
      : job.status === 'INTERESTED'
        ? {
            label: 'Mark as applied',
            icon: <Send className="size-5" />,
            run: () => quick('APPLIED', 'Marked as applied'),
          }
        : job.status === 'SKIPPED'
          ? {
              label: 'Move to New',
              icon: <Undo2 className="size-5" />,
              run: () => quick('DISCOVERED', 'Moved back to New'),
            }
          : null;
  const label = 'min-w-0 text-center leading-tight whitespace-normal';
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        size="lg"
        variant="secondary"
        // No posting link: this button takes the whole bar (UI audit D1).
        className={`px-3! ${job.sourceUrl ? '' : 'col-span-2'}`}
        onClick={next ? next.run : () => setOpen(true)}
        disabled={setStatus.isPending}
        aria-haspopup={next ? undefined : 'dialog'}
        aria-label={next ? undefined : `Stage: ${STATUS_LABEL[job.status]}`}
      >
        {next ? (
          <>
            <span className="max-[419px]:hidden">{next.icon}</span>
            <span className={label}>{next.label}</span>
          </>
        ) : (
          // Applied and later: the stage itself is what changes next, so the button names it.
          <>
            <span className={label}>
              <span className="max-[419px]:sr-only">Stage: </span>
              {STATUS_LABEL[job.status]}
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted" />
          </>
        )}
      </Button>
      {job.sourceUrl ? (
        // rel="noopener" but not "noreferrer": aggregators ask for referral traffic.
        <a href={job.sourceUrl} target="_blank" rel="noopener" className={`${buttonStyles('primary', 'lg')} px-3!`}>
          <span className={label}>Open posting</span> <ExternalLink className="size-4 shrink-0" />
        </a>
      ) : null}
      <StatusSheet job={job} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

// Where the job is, said once, with the one way to move it anywhere (skip it, mark a later
// stage, move it back): under the job's title, not on a button.
export function StatusLine({ job }: { job: JobDetail }) {
  const [open, setOpen] = useState(false);
  return (
    <p className="flex items-center gap-1.5 text-footnote text-muted">
      <span>
        Status: <span className="font-medium text-fg">{STATUS_LABEL[job.status]}</span>
        {job.appliedAt && PIPELINE.includes(job.status) && (
          <> · applied {new Date(job.appliedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</>
        )}
      </span>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="-my-2 py-2 font-semibold text-accent-fg hover:underline focus-visible:outline-2 focus-visible:outline-accent"
      >
        Change
      </button>
      <StatusSheet job={job} open={open} onClose={() => setOpen(false)} />
    </p>
  );
}

const GROUPS: { label: string; statuses: JobStatus[] }[] = [
  { label: 'Shortlist', statuses: ['INTERESTED'] },
  { label: 'Pipeline', statuses: ['APPLIED', 'ASSESSMENT', 'INTERVIEWING', 'OFFER'] },
  { label: 'Closed', statuses: ['REJECTED', 'WITHDRAWN', 'SKIPPED'] },
];

// Where the job is in your search. Every change shows a toast with Undo. "Applied" only
// records what you did — Shortlist never applies for you (docs/product.md §1.2).
function StatusSheet({ job, open, onClose }: { job: JobDetail; open: boolean; onClose: () => void }) {
  const setStatus = useSetJobStatus();
  const toast = useToast();
  const LABEL: Partial<Record<JobStatus, string>> = {
    INTERESTED: 'Marked interested',
    APPLIED: 'Marked as applied',
    SKIPPED: 'Skipped',
    DISCOVERED: 'Moved back to New',
  };
  const move = (status: JobStatus) => {
    if (status === job.status) return onClose();
    setStatus.mutate(
      { id: job.id, status },
      {
        onSuccess: () => {
          onClose();
          toast({
            text: LABEL[status] ?? `Stage: ${STATUS_LABEL[status]}`,
            action: { label: 'Undo', onClick: () => setStatus.mutate({ id: job.id, status: job.status }) },
          });
        },
      },
    );
  };
  const hint = (st: JobStatus) =>
    st === 'APPLIED'
      ? job.appliedAt
        ? `Applied ${new Date(job.appliedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
        : "Logs today's date"
      : null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Set status"
      description={
        <span className="block truncate">
          {job.company} · {job.title}
        </span>
      }
      footer={
        job.status !== 'DISCOVERED' && (
          <Button
            size="lg"
            variant="ghost"
            className="w-full"
            onClick={() => move('DISCOVERED')}
            disabled={setStatus.isPending}
          >
            Move to New
          </Button>
        )
      }
    >
      {GROUPS.map((g) => (
        <fieldset key={g.label} className="mt-3 border-0 p-0">
          <legend className="mb-1 px-1 text-caption font-semibold tracking-[0.06em] text-muted uppercase">
            {g.label}
          </legend>
          {g.statuses.map((st) => {
            const on = st === job.status;
            return (
              <button
                key={st}
                type="button"
                aria-pressed={on}
                onClick={() => move(st)}
                disabled={setStatus.isPending}
                className={`flex min-h-12 w-full items-center gap-3 rounded-md px-2 text-left text-body ${on ? 'bg-accent-soft font-medium text-fg' : 'text-fg hover:bg-surface-2'}`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-[22px] shrink-0 place-items-center rounded-full ${on ? 'bg-accent text-on-accent' : 'border-[1.5px] border-input-border'}`}
                >
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="flex-1">{STATUS_LABEL[st]}</span>
                {hint(st) && <span className="text-caption text-muted">{hint(st)}</span>}
              </button>
            );
          })}
        </fieldset>
      ))}
      {setStatus.isError && <p className="mt-2 text-footnote text-danger-fg">{setStatus.error.message}</p>}
    </Sheet>
  );
}
