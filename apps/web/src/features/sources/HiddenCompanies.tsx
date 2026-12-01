import { SectionLabel, Button } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { inSentence } from '../../lib/format';
import { useHiddenCompanies, useUnhideCompany } from '../../lib/queries';

// Companies the user hid from a job (docs/discovery.md §9.17), each with "Show again". Shown
// only once there is one: hiding starts from a job, never from here.
export function HiddenCompanies() {
  const hidden = useHiddenCompanies();
  const unhide = useUnhideCompany();
  const toast = useToast();
  const list = hidden.data ?? [];
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="hidden-companies" className="space-y-2 pt-2">
      <SectionLabel>
        <span id="hidden-companies">
          Hidden companies · <span className="tabular-nums">{list.length}</span>
        </span>
      </SectionLabel>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-medium text-fg">{c.name}</p>
              <p className="text-footnote text-muted">
                {c.hiddenJobs === 0
                  ? 'New searches skip it'
                  : `${c.hiddenJobs} ${c.hiddenJobs === 1 ? 'job' : 'jobs'} kept out of New and Interested`}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={unhide.isPending}
              onClick={() =>
                unhide.mutate(c.id, {
                  onSuccess: () => toast({ text: `Showing ${inSentence(c.name)} again` }),
                  onError: (err) => toast({ text: err.message, tone: 'error' }),
                })
              }
            >
              Show again
            </Button>
          </li>
        ))}
      </ul>
      <p className="px-1 text-footnote text-muted">
        Jobs you already applied to or skipped stay where they are. Showing a company again brings its jobs back.
      </p>
    </section>
  );
}
