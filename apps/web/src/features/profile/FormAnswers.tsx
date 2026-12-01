import { APPLICATION_ANSWER_FIELDS } from '@shortlist/shared';
import { ClipboardList } from 'lucide-react';
import { ApplicationAnswersForm } from '../../components/ApplicationAnswersForm';
import { Group, Row } from '../../components/ListGroup';
import { Sheet } from '../../components/ui';
import { useOpenSheet } from '../../lib/hooks/useOpenSheet';
import { useApplicationAnswers } from '../../lib/queries';

// Answers for application forms (docs/resume.md §13.5): notice period, salary and the like,
// saved once and shown in every job's application kit.
export function FormAnswers() {
  const answers = useApplicationAnswers();
  const [open, setOpen] = useOpenSheet('answers');
  const saved = answers.data ? APPLICATION_ANSWER_FIELDS.filter((f) => answers.data[f.key]).length : null;
  return (
    <Group label="Applying">
      <Row
        icon={<ClipboardList className="size-[18px]" />}
        title="Answers for application forms"
        sub={
          saved === null
            ? undefined
            : `${saved} of ${APPLICATION_ANSWER_FIELDS.length} saved · notice period, salary, right to work`
        }
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title="Answers for application forms">
        {open && answers.data && <ApplicationAnswersForm initial={answers.data} onDone={() => setOpen(false)} />}
      </Sheet>
    </Group>
  );
}
