import { ChevronDown, ChevronUp, FileUp, Plus, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { normalizeSkillName } from '@shortlist/shared';
import { useAuth } from '../auth/AuthProvider';
import { PageHeader } from '../../layout/AppShell';
import { EvidenceSheet, type EvidenceSheetMode } from '../../components/AddEvidence';
import { EvidenceItem } from '../../components/EvidenceItem';
import { EducationList, Projects, Roles } from './CareerLists';
import { ImportFromResume } from './ImportFromResume';
import { NeverClaimList } from './NeverClaimList';
import { AdminCode, AdminNote } from '../../components/AdminNote';
import { Badge, Button, Card, EmptyState, SectionLabel, Skeleton } from '../../components/ui';
import { useProjects, useSkillGaps, useSkills, useWorkExperiences } from '../../lib/queries';
import type { Evidence, Skill, SkillGapSummary } from '../../lib/types';

// Experience (docs/web-design.md §8.4.8): everything resumes and scores are built from, in one
// place — what you did with each skill (the old Evidence tab), the skills your jobs ask for,
// then roles, projects, education, the resume import and the never-claim list (the old
// Profile → Career). Only confirmed items are used to score jobs or write a resume (docs/product.md §6).
export function ExperiencePage() {
  const email = useEmail();
  const skills = useSkills();
  const gaps = useSkillGaps();
  const work = useWorkExperiences();
  const projects = useProjects();
  const [sheet, setSheet] = useState<EvidenceSheetMode | null>(null);
  // Which groups are open. Until the user toggles one, the first group with something to
  // confirm opens by itself — the queue leads.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // `?edit=<evidenceId>` (a resume bullet's "Edit this", UI audit R4) opens that item's group
  // and edit sheet once the skills are loaded — once per id (state adjusted during render,
  // React's pattern for reacting to a changed input); closing clears it.
  const [params, setParams] = useSearchParams();
  const editId = params.get('edit');
  const [handledEdit, setHandledEdit] = useState<string | null>(null);
  if (editId && skills.data && handledEdit !== editId) {
    setHandledEdit(editId);
    const skill = skills.data.find((s) => s.evidence.some((e) => e.id === editId));
    const evidence = skill?.evidence.find((e) => e.id === editId);
    if (skill && evidence) {
      setOpen((o) => ({ ...o, [skill.id]: true }));
      setSheet({ kind: 'edit', evidence, skillName: skill.name });
    }
  }
  const closeSheet = () => {
    setSheet(null);
    if (editId)
      setParams(
        (p) => {
          p.delete('edit');
          return p;
        },
        { replace: true },
      );
  };

  const list = skills.data ?? [];
  const all = list.flatMap((s) => s.evidence);
  const confirmed = all.filter((e) => e.isVerified).length;
  const toConfirm = all.length - confirmed;
  const firstToConfirm = list.find((s) => s.evidence.some((e) => !e.isVerified))?.id;
  const isOpen = (id: string) => open[id] ?? id === firstToConfirm;
  const jobsFor = useMemo(() => new Map((gaps.data ?? []).map((g) => [g.skillId, g.jobCount])), [gaps.data]);

  // Evidence stores only IDs for its role/project; resolve them to display names.
  const sourceName = useMemo(() => {
    const names = new Map<string, string>();
    for (const w of work.data ?? []) names.set(w.id, `${w.title}, ${w.company}`);
    for (const p of projects.data ?? []) names.set(p.id, p.name);
    return (e: Evidence) => names.get(e.workExperienceId ?? e.projectId ?? '');
  }, [work.data, projects.data]);

  // Skills with something to confirm come first (the queue leads); the rest keep the API's
  // alphabetical order.
  const pendingOf = (s: Skill) => s.evidence.some((e) => !e.isVerified);
  const shown = list.filter((s) => s.evidence.length > 0).sort((a, b) => Number(pendingOf(b)) - Number(pendingOf(a)));

  // A gap's action: confirm what's there, or add what you did (to the skill, or a new one).
  const review = (skillId: string) => {
    setOpen((o) => ({ ...o, [skillId]: true }));
    requestAnimationFrame(() =>
      document.getElementById(`skill-${skillId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };
  const add = (g: SkillGapSummary) =>
    setSheet(g.skillId ? { kind: 'add', skill: { id: g.skillId, name: g.name } } : { kind: 'new-skill', name: g.name });

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <PageHeader title="Experience" />

      {all.length > 0 && (
        <Card className="space-y-2.5 px-4 py-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-body font-semibold text-fg">
              {toConfirm > 0 ? (
                <>
                  <span className="tabular-nums">{toConfirm}</span> to confirm
                </>
              ) : (
                'All confirmed'
              )}
            </p>
            <p className="text-caption text-muted tabular-nums">
              {confirmed} of {all.length} confirmed
            </p>
          </div>
          <progress
            aria-label="Confirmed items"
            max={all.length}
            value={confirmed}
            className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-surface-2 [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-surface-2 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-accent"
          />
          <p className="text-caption text-muted">
            Shortlist scores jobs and writes resumes only from what you've confirmed. Confirm an item only if it's true
            as worded.
          </p>
        </Card>
      )}

      <AskedFor gaps={gaps.data ?? []} onReview={review} onAdd={add} />

      <section aria-label="Skills" className="space-y-2 pt-2">
        {/* Inline, not the old floating button: on a phone it covered the first item's Confirm
            (docs/web-design.md §8.4.8). */}
        <div className="flex items-center justify-between gap-3">
          <SectionLabel>What you did, by skill</SectionLabel>
          <Button size="sm" variant="tinted" onClick={() => setSheet({ kind: 'new-skill' })}>
            <Plus className="size-4" /> Add skill
          </Button>
        </div>
        {skills.isPending && (
          <div className="space-y-2.5" aria-busy="true">
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
          </div>
        )}
        {skills.isError && <p className="text-danger-fg">Couldn't load your skills: {skills.error.message}</p>}
        {skills.isSuccess && all.length === 0 && (
          <EmptyState icon={<FileUp className="size-6" />} title="Nothing here yet">
            <p>
              Import your resume to start, or add a skill yourself. Everything starts unconfirmed until you check it.
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button
                onClick={() =>
                  setParams(
                    (p) => {
                      p.set('open', 'import');
                      return p;
                    },
                    { replace: true },
                  )
                }
              >
                Import resume
              </Button>
              <Button variant="secondary" onClick={() => setSheet({ kind: 'new-skill' })}>
                Add skill
              </Button>
            </div>
            <AdminNote className="mt-3 text-left">
              <p>Load career data from the repo's seed instead:</p>
              <AdminCode>{`SEED_USER_EMAIL=${email ?? 'you@example.com'} pnpm --filter @shortlist/db db:seed:career`}</AdminCode>
            </AdminNote>
          </EmptyState>
        )}
        <div className="space-y-2.5">
          {shown.map((skill) => (
            <SkillGroup
              key={skill.id}
              skill={skill}
              jobs={jobsFor.get(skill.id) ?? 0}
              open={isOpen(skill.id)}
              onToggle={() => setOpen((o) => ({ ...o, [skill.id]: !isOpen(skill.id) }))}
              sourceName={sourceName}
              onEdit={(evidence) => setSheet({ kind: 'edit', evidence, skillName: skill.name })}
              onAdd={() => setSheet({ kind: 'add', skill })}
            />
          ))}
        </div>
      </section>

      <Roles />
      <Projects />
      <EducationList />
      <ImportFromResume />
      <NeverClaimList />

      <EvidenceSheet mode={sheet} onClose={closeSheet} onSaved={closeSheet} />
    </div>
  );
}

const SHOWN_GAPS = 4;

// "Skills your jobs ask for" (docs/web-design.md §8.4.8): what's missing from the open jobs,
// most-asked first, each with the one thing to do about it. Skills already confirmed are left
// out — they count once their jobs are scored again.
function AskedFor({
  gaps,
  onReview,
  onAdd,
}: {
  gaps: SkillGapSummary[];
  onReview: (skillId: string) => void;
  onAdd: (g: SkillGapSummary) => void;
}) {
  const [all, setAll] = useState(false);
  const open = gaps.filter((g) => g.confirmed === 0);
  if (open.length === 0) return null;
  const shown = all ? open : open.slice(0, SHOWN_GAPS);
  return (
    <section aria-label="Skills your jobs ask for" className="space-y-2 pt-2">
      <SectionLabel>Skills your jobs ask for</SectionLabel>
      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        <p className="flex gap-2 px-4 py-3 text-footnote text-muted">
          <Target className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          Missing from your New and Interested jobs. If you've done one, say what — it can lift those jobs' scores.
        </p>
        {shown.map((g) => (
          <GapRow key={normalizeSkillName(g.name)} gap={g} onReview={onReview} onAdd={onAdd} />
        ))}
        {open.length > SHOWN_GAPS && (
          <button
            type="button"
            onClick={() => setAll((a) => !a)}
            aria-expanded={all}
            className="flex min-h-12 w-full items-center justify-center gap-1 text-footnote font-medium text-muted"
          >
            {all ? 'Show fewer' : `Show all ${open.length}`}
            {all ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        )}
      </div>
    </section>
  );
}

function GapRow({
  gap: g,
  onReview,
  onAdd,
}: {
  gap: SkillGapSummary;
  onReview: (skillId: string) => void;
  onAdd: (g: SkillGapSummary) => void;
}) {
  const [jobsOpen, setJobsOpen] = useState(false);
  const more = g.jobCount - g.jobs.length;
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-semibold text-fg">{g.name}</p>
          <button
            type="button"
            onClick={() => setJobsOpen((o) => !o)}
            aria-expanded={jobsOpen}
            className="-my-1 inline-flex min-h-8 items-center gap-0.5 text-footnote text-muted hover:text-fg"
          >
            Asked for by {g.jobCount} {g.jobCount === 1 ? 'job' : 'jobs'}
            {g.blocking > 0 && <span className="text-danger-fg">&nbsp;· a must in {g.blocking}</span>}
            <ChevronDown className={`size-3.5 transition ${jobsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </div>
        {g.unconfirmed > 0 && g.skillId ? (
          <Button size="sm" variant="tinted" onClick={() => onReview(g.skillId!)}>
            Confirm {g.unconfirmed}
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => onAdd(g)}>
            <Plus className="size-4" /> Add
          </Button>
        )}
      </div>
      {jobsOpen && (
        <ul className="mt-1.5 space-y-1 border-l-2 border-border pl-3">
          {g.jobs.map((j) => (
            <li key={j.id}>
              <Link to={`/jobs/${j.id}`} className="text-footnote text-accent-fg hover:underline">
                {j.title} · {j.company}
              </Link>
            </li>
          ))}
          {more > 0 && <li className="text-footnote text-muted">and {more} more</li>}
        </ul>
      )}
    </div>
  );
}

// A skill's evidence, collapsible. Collapsed, it says how many items wait to be confirmed and,
// when its jobs ask for it, how many jobs confirming would help.
function SkillGroup({
  skill,
  jobs,
  open,
  onToggle,
  sourceName,
  onEdit,
  onAdd,
}: {
  skill: Skill;
  jobs: number;
  open: boolean;
  onToggle: () => void;
  sourceName: (e: Evidence) => string | undefined;
  onEdit: (e: Evidence) => void;
  onAdd: () => void;
}) {
  const confirmed = skill.evidence.filter((e) => e.isVerified).length;
  const pending = skill.evidence.length - confirmed;
  const learning = skill.evidence.every((e) => e.depth === 'EXPOSURE');
  return (
    <section
      id={`skill-${skill.id}`}
      aria-label={`${skill.name}: what you did`}
      className="scroll-mt-20 overflow-hidden rounded-lg border border-border bg-surface"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-13 w-full items-center gap-2.5 py-2 pr-2 pl-4 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-fg">
            {skill.name}
            {learning && <span className="text-caption font-medium text-muted"> · learning</span>}
          </span>
          {pending > 0 && confirmed === 0 && jobs > 0 && (
            <span className="block text-caption text-stretch-fg">Asked for by {jobs} of your jobs</span>
          )}
        </span>
        {open || pending === 0 ? (
          <span className="shrink-0 text-caption text-muted tabular-nums">
            {confirmed} of {skill.evidence.length} confirmed
          </span>
        ) : (
          <Badge tone="stretch">
            <span className="tabular-nums">{pending}</span> to confirm
          </Badge>
        )}
        <span className="grid size-8 shrink-0 place-items-center text-muted" aria-hidden="true">
          {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </span>
      </button>
      {open && (
        <>
          <ul>
            {skill.evidence.map((e) => (
              <EvidenceItem key={e.id} evidence={e} source={sourceName(e)} onEdit={() => onEdit(e)} />
            ))}
          </ul>
          <div className="border-t border-border px-2 py-1">
            <Button variant="ghost" size="sm" className="text-accent-fg" onClick={onAdd}>
              <Plus className="size-4" /> Add more for {skill.name}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

// The signed-in user's email, for the admin's seed hint.
function useEmail() {
  const { state } = useAuth();
  return state.status === 'signedIn' ? state.user.email : null;
}
