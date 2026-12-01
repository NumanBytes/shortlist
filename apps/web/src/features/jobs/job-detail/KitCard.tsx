import { applyRoute } from '@shortlist/shared';
import { ChevronRight, Send } from 'lucide-react';
import { PushLink } from '../../../components/PushLink';
import type { JobDetail } from '../../../lib/types';

// The way into a job's application kit (docs/resume.md §13.5), under its resume: how to apply
// at a glance, and everything else one tap away.
export function KitCard({ job }: { job: JobDetail }) {
  const route = applyRoute(job.rawJD, job.sourceUrl);
  return (
    <PushLink
      to={`/jobs/${job.id}/kit`}
      dir="forward"
      className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3.5 hover:bg-surface-2"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-accent-soft text-accent-fg">
        <Send className="size-[18px]" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-fg">Application kit</span>
        <span className="block text-footnote text-muted">
          {route.kind === 'email' ? `Apply by email to ${route.email}. ` : ''}
          Form answers, a cover note and follow-ups, drafted from what you've confirmed.
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
    </PushLink>
  );
}
