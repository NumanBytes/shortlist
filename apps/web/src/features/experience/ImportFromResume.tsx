import { FileUp } from 'lucide-react';
import { Group, Row } from '../../components/ListGroup';
import { Sheet } from '../../components/ui';
import { useOpenSheet } from '../../lib/hooks/useOpenSheet';
import { ResumeImport } from './ResumeImport';

// Adding career data from a resume — the onboarding step, kept reachable after it
// (docs/career-data.md §7.6). `?open=import` opens it from anywhere.
export function ImportFromResume() {
  const [open, setOpen] = useOpenSheet('import');
  return (
    <Group label="Add from a resume">
      <Row
        icon={<FileUp className="size-[18px]" />}
        title="Import from my resume"
        sub="Adds roles, projects and skills for you to confirm"
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title="Import from my resume">
        {open && <ResumeImport />}
      </Sheet>
    </Group>
  );
}
