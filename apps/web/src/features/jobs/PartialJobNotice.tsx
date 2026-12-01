import { PasteDescriptionSchema } from '@shortlist/shared';
import { ClipboardPaste, Mail } from 'lucide-react';
import { useState } from 'react';
import { providerLabel } from '../../lib/format';
import { usePasteDescription } from '../../lib/queries';
import type { JobDetail } from '../../lib/types';
import { Button, Card, INPUT } from '../../components/ui';

// A job read from an alert email has only the alert's summary (docs/email-alerts.md §10.5). Shortlist
// can't fetch the posting — the portals forbid scraping — so the user pastes it, once, and
// only for jobs worth it: the paste form appears once the job is marked Interested.
export function PartialJobNotice({ job }: { job: JobDetail }) {
  const portal = providerLabel(job.source);
  const canPaste = job.status !== 'DISCOVERED' && job.status !== 'SKIPPED';
  // An application the user added without a description (docs/web-design.md §8.4.6).
  const mine = job.source === 'manual';
  return (
    <Card className="p-4 text-body">
      <div className="flex gap-3">
        {mine ? (
          <ClipboardPaste className="mt-0.5 size-4.5 shrink-0 text-accent" />
        ) : (
          <Mail className="mt-0.5 size-4.5 shrink-0 text-accent" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-medium text-fg">
            {mine ? 'Added by you — no description yet' : `From your ${portal} alert — only a summary so far`}
          </p>
          <p className="mt-1 text-muted">
            {mine
              ? 'Paste it to see how well the job fits, and to tailor a resume to it.'
              : job.match
                ? "The score above comes from the alert's few lines, so treat it as rough. "
                : "It hasn't been scored yet. "}
            {mine
              ? null
              : canPaste
                ? 'Paste the full description from the posting to score it properly and tailor a resume.'
                : 'Mark it interested to paste the full description.'}
          </p>
          {canPaste && <PasteForm job={job} />}
        </div>
      </div>
    </Card>
  );
}

function PasteForm({ job }: { job: JobDetail }) {
  const paste = usePasteDescription();
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const submit = () => {
    const parsed = PasteDescriptionSchema.safeParse({ description: text });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    paste.mutate({ id: job.id, description: parsed.data.description });
  };
  return (
    <div className="mt-3 space-y-2">
      <label htmlFor="paste-jd" className="block text-caption font-medium text-fg">
        Full job description
      </label>
      <textarea
        id="paste-jd"
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Open the posting${job.sourceUrl ? ' (Open posting, above)' : ''}, select the whole description, copy, and paste it here.`}
        aria-invalid={error ? true : undefined}
        className={`${INPUT} py-3 leading-snug`}
      />
      {(error || paste.isError) && <p className="text-caption text-danger-fg">{error ?? paste.error?.message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={submit} disabled={paste.isPending || text.trim().length === 0}>
          <ClipboardPaste className="size-4" />{' '}
          {paste.isPending ? 'Saving…' : job.match ? 'Save and score again' : 'Save and score'}
        </Button>
        <span className="text-caption text-subtle">Uses one of your plan's jobs scored</span>
      </div>
    </div>
  );
}
