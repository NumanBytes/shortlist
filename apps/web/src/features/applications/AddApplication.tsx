import { AddApplicationSchema, type PipelineStage } from '@shortlist/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useToast } from '../../components/Toast';
import { Button, INPUT, Sheet, TextField } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { pushNavigate } from '../../lib/navigation';
import { useAddApplication } from '../../lib/queries';
import { STAGES, STAGE_LABEL } from './stages';

// "Add an application" (docs/web-design.md §8.4.6): one made outside Shortlist — a referral, a
// walk-in, a portal it doesn't watch — so the interview rate covers the whole search. The
// description is optional: without it nothing is scored, and nothing is spent.
export function AddApplicationButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="tinted" onClick={() => setOpen(true)}>
        {/* On the narrowest phones the header keeps only the icon (docs/web-design.md §8.4.7). */}
        <Plus className="size-4" /> <span className="max-[359px]:sr-only">Add</span>
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Add an application"
        description="One you made outside Shortlist"
      >
        {open && <AddApplicationForm onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}

type Field = 'title' | 'company' | 'sourceUrl' | 'appliedOn' | 'description';

// Today as YYYY-MM-DD in the user's own time zone (toISOString would give UTC's date).
const today = () => new Date().toLocaleDateString('en-CA');

function AddApplicationForm({ onDone }: { onDone: () => void }) {
  const add = useAddApplication();
  const toast = useToast();
  const navigate = useNavigate();
  const [v, setV] = useState<Record<Field, string>>({
    title: '',
    company: '',
    sourceUrl: '',
    appliedOn: today(),
    description: '',
  });
  const [stage, setStage] = useState<PipelineStage>('APPLIED');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const set = (k: Field) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const open = (id: string) => {
    onDone();
    pushNavigate(navigate, `/applications/${id}`, 'forward');
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = AddApplicationSchema.safeParse({
      title: v.title,
      company: v.company,
      sourceUrl: v.sourceUrl.trim() || null,
      appliedOn: v.appliedOn,
      stage,
      description: v.description.trim() || undefined,
    });
    if (!parsed.success) {
      const by: Partial<Record<Field, string>> = {};
      for (const i of parsed.error.issues) by[i.path[0] as Field] ??= i.message;
      return setErrors(by);
    }
    setErrors({});
    add.mutate(parsed.data, {
      onSuccess: ({ id, merged }) => {
        toast({
          text: merged
            ? 'That job was already in Shortlist — it’s now an application'
            : parsed.data.description
              ? 'Application added — scoring it now'
              : 'Application added',
        });
        open(id);
      },
      onError: (err) => {
        // Already an application: open that one instead of a second copy.
        const jobId = err instanceof ApiError ? (err.body as { jobId?: string } | null)?.jobId : undefined;
        if (jobId) {
          toast({ text: 'You already have this application — opened it' });
          open(jobId);
        }
      },
    });
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      <TextField id="app-title" label="Job title" value={v.title} onChange={set('title')} error={errors.title} />
      <TextField id="app-company" label="Company" value={v.company} onChange={set('company')} error={errors.company} />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          id="app-date"
          label="Applied on"
          type="date"
          max={today()}
          value={v.appliedOn}
          onChange={set('appliedOn')}
          error={errors.appliedOn}
        />
        <div className="space-y-1.5">
          <label htmlFor="app-stage" className="block text-footnote font-medium text-muted">
            Stage now
          </label>
          <select
            id="app-stage"
            value={stage}
            onChange={(e) => setStage(e.target.value as PipelineStage)}
            className={`${INPUT} h-12`}
          >
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <TextField
        id="app-link"
        label="Posting link (optional)"
        inputMode="url"
        placeholder="https://…"
        value={v.sourceUrl}
        onChange={set('sourceUrl')}
        error={errors.sourceUrl}
      />
      <div className="space-y-1.5">
        <label htmlFor="app-description" className="block text-footnote font-medium text-muted">
          Job description (optional)
        </label>
        <textarea
          id="app-description"
          rows={5}
          value={v.description}
          onChange={set('description')}
          placeholder="Paste it to see how well the job fits. Leave it empty to just track the application."
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? 'app-description-error' : 'app-description-hint'}
          className={`${INPUT} py-3 leading-snug`}
        />
        {errors.description ? (
          <p id="app-description-error" className="text-footnote text-danger-fg">
            {errors.description}
          </p>
        ) : (
          <p id="app-description-hint" className="text-caption text-muted">
            With a description it’s scored, using one of your plan’s jobs scored.
          </p>
        )}
      </div>
      {add.isError && !(add.error instanceof ApiError && add.error.status === 409) && (
        <p className="text-footnote text-danger-fg">{add.error.message}</p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={add.isPending}>
        {add.isPending ? 'Adding…' : 'Add application'}
      </Button>
    </form>
  );
}
