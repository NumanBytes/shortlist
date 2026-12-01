import {
  APPLICATION_ANSWER_FIELDS,
  ApplicationAnswersSchema,
  type ApplicationAnswerKey,
  type ApplicationAnswers,
} from '@shortlist/shared';
import { useState, type FormEvent } from 'react';
import { useToast } from './Toast';
import { Button, INPUT, TextField } from './ui';
import { useSaveApplicationAnswers } from '../lib/queries';

// The answers most application forms ask for (docs/resume.md §13.5), in the user's own words.
// Used from Profile and from a job's application kit; sends only what changed.
export function ApplicationAnswersForm({ initial, onDone }: { initial: ApplicationAnswers; onDone: () => void }) {
  const save = useSaveApplicationAnswers();
  const toast = useToast();
  const [v, setV] = useState<Record<ApplicationAnswerKey, string>>(
    () =>
      Object.fromEntries(APPLICATION_ANSWER_FIELDS.map((f) => [f.key, initial[f.key] ?? ''])) as Record<
        ApplicationAnswerKey,
        string
      >,
  );
  const [error, setError] = useState<string>();

  function submit(e: FormEvent) {
    e.preventDefault();
    const changed = Object.fromEntries(
      APPLICATION_ANSWER_FIELDS.filter((f) => v[f.key].trim() !== (initial[f.key] ?? '')).map((f) => [f.key, v[f.key]]),
    );
    if (Object.keys(changed).length === 0) return onDone();
    const parsed = ApplicationAnswersSchema.safeParse(changed);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    save.mutate(parsed.data, {
      onSuccess: () => {
        toast({ text: 'Answers saved' });
        onDone();
      },
      onError: (err) => setError(err.message),
    });
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      <p className="text-footnote text-muted">
        Saved once, shown in every job's application kit to copy into forms. Leave any you'd rather not give.
      </p>
      {APPLICATION_ANSWER_FIELDS.map((f) =>
        f.key === 'whyLooking' ? (
          <div key={f.key} className="space-y-1.5">
            <label htmlFor={`ans-${f.key}`} className="block text-footnote font-medium text-muted">
              {f.label}
            </label>
            <textarea
              id={`ans-${f.key}`}
              rows={3}
              value={v[f.key]}
              placeholder={f.placeholder}
              onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
              className={`${INPUT} py-3 leading-snug`}
            />
          </div>
        ) : (
          <TextField
            key={f.key}
            id={`ans-${f.key}`}
            label={f.label}
            value={v[f.key]}
            placeholder={f.placeholder}
            onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
          />
        ),
      )}
      {error && <p className="text-footnote text-danger-fg">{error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
        {save.isPending ? 'Saving…' : 'Save answers'}
      </Button>
    </form>
  );
}
