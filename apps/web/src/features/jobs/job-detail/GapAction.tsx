import { normalizeSkillName } from '@shortlist/shared';
import { Plus, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { EvidenceSheet, type EvidenceSheetMode } from '../../../components/AddEvidence';
import { EvidenceItem } from '../../../components/EvidenceItem';
import { useToast } from '../../../components/Toast';
import { Button, Sheet } from '../../../components/ui';
import { useAnalyzeJob, useSkills } from '../../../lib/queries';
import type { JobDetail, Skill } from '../../../lib/types';

// What a gap on a job lets you do about it (docs/web-design.md §8.4.8), in order:
// - you've never said what you did with the skill → "Add what you did" (prefilled sheet);
// - you have, but haven't confirmed it → "Confirm what you have" (the items, with Confirm);
// - you confirmed it since the job was scored → "Score again" (one of the plan's jobs scored);
// - you'd confirmed it already and it still didn't cover the job → "Add more".
// Adding always saves unconfirmed (docs/product.md §6.3), so saving opens the confirm sheet next.
export function GapAction({ job, skillName }: { job: JobDetail; skillName: string }) {
  const skills = useSkills();
  const analyze = useAnalyzeJob();
  const toast = useToast();
  const [sheet, setSheet] = useState<EvidenceSheetMode | null>(null);
  const [confirming, setConfirming] = useState(false);
  const skill = (skills.data ?? []).find((s) => normalizeSkillName(s.name) === normalizeSkillName(skillName));
  const confirmed = skill?.evidence.filter((e) => e.isVerified).length ?? 0;
  const unconfirmed = (skill?.evidence.length ?? 0) - confirmed;
  if (skills.isPending) return null;

  const addSheet: EvidenceSheetMode = skill
    ? { kind: 'add', skill: { id: skill.id, name: skill.name } }
    : { kind: 'new-skill', name: skillName };
  const action =
    confirmed > 0 && skill && job.unscoredSkillIds.includes(skill.id) ? (
      <>
        <p className="flex-1 text-footnote text-muted">Confirmed since this job was scored.</p>
        <Button
          size="sm"
          variant="tinted"
          disabled={analyze.isPending || job.analysisStatus === 'PENDING'}
          title="Uses one of your plan's jobs scored"
          onClick={() =>
            analyze.mutate(job.id, {
              onSuccess: () => toast({ text: 'Scoring again with your confirmed skills' }),
              onError: (err) => toast({ text: err.message, tone: 'error' }),
            })
          }
        >
          <RotateCw className="size-4" /> Score again
        </Button>
      </>
    ) : unconfirmed > 0 && confirmed === 0 ? (
      <Button size="sm" variant="tinted" onClick={() => setConfirming(true)}>
        Confirm what you have ({unconfirmed})
      </Button>
    ) : (
      <Button size="sm" variant="ghost" className="-ml-3 text-accent-fg" onClick={() => setSheet(addSheet)}>
        <Plus className="size-4" /> {confirmed > 0 ? 'Add more about it' : 'Add what you did'}
      </Button>
    );

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {action}
      <EvidenceSheet
        mode={sheet}
        onClose={() => setSheet(null)}
        onSaved={() => {
          setSheet(null);
          setConfirming(true);
        }}
      />
      {skill && (
        <ConfirmSheet
          skill={skill}
          open={confirming}
          onClose={() => setConfirming(false)}
          onEdit={(evidence) => {
            setConfirming(false);
            setSheet({ kind: 'edit', evidence, skillName: skill.name });
          }}
        />
      )}
    </div>
  );
}

// The skill's items, each with Confirm and Edit, without leaving the job.
function ConfirmSheet({
  skill,
  open,
  onClose,
  onEdit,
}: {
  skill: Skill;
  open: boolean;
  onClose: () => void;
  onEdit: (e: Skill['evidence'][number]) => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`What you did with ${skill.name}`}
      description="Confirm an item only if it's true as worded. Only confirmed items count."
    >
      <ul className="-mx-4 -mb-1.5">
        {skill.evidence.map((e) => (
          <EvidenceItem key={e.id} evidence={e} onEdit={() => onEdit(e)} />
        ))}
      </ul>
    </Sheet>
  );
}
