import { INTERVIEW_STAGES } from '@shortlist/shared';
import { VERDICT_LABEL, sourceName } from '../../lib/format';
import type { ApplicationItem, JobStatus } from '../../lib/types';

// What the Applications screen counts (docs/web-design.md §8.4.6). Pure, so it's tested alone.

export type StageFilter = 'all' | 'waiting' | 'progress' | 'offer' | 'rejected' | 'withdrawn';

export const STAGE_OF: Record<Exclude<StageFilter, 'all'>, JobStatus[]> = {
  waiting: ['APPLIED'],
  progress: ['ASSESSMENT', 'INTERVIEWING'],
  offer: ['OFFER'],
  rejected: ['REJECTED'],
  withdrawn: ['WITHDRAWN'],
};

export const inStage = (a: ApplicationItem, f: StageFilter) => f === 'all' || STAGE_OF[f].includes(a.status);

// Reached an assessment, interview or offer — at any point, so a later rejection still counts.
export const interviewed = (a: ApplicationItem) => a.interviewedAt !== null || INTERVIEW_STAGES.includes(a.status);

// The employer answered: anything but still waiting. A rejection is an answer; withdrawing isn't.
export const responded = (a: ApplicationItem) => interviewed(a) || (a.status !== 'APPLIED' && a.status !== 'WITHDRAWN');

export interface Breakdown {
  key: string;
  applied: number;
  interviews: number;
}

function tally(apps: ApplicationItem[], keyOf: (a: ApplicationItem) => string): Breakdown[] {
  const m = new Map<string, Breakdown>();
  for (const a of apps) {
    const key = keyOf(a);
    const row = m.get(key) ?? { key, applied: 0, interviews: 0 };
    row.applied++;
    if (interviewed(a)) row.interviews++;
    m.set(key, row);
  }
  return [...m.values()].sort((x, y) => y.applied - x.applied || x.key.localeCompare(y.key));
}

export const percent = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0);

export function applicationStats(apps: ApplicationItem[]) {
  const count = (f: Exclude<StageFilter, 'all'>) => apps.filter((a) => inStage(a, f)).length;
  const interviews = apps.filter(interviewed).length;
  return {
    total: apps.length,
    waiting: count('waiting'),
    progress: count('progress'),
    offer: count('offer'),
    rejected: count('rejected'),
    withdrawn: count('withdrawn'),
    interviews,
    interviewRate: percent(interviews, apps.length),
    responseRate: percent(apps.filter(responded).length, apps.length),
    // Where interviews come from: which sources, and whether Shortlist's match score predicts them.
    bySource: tally(apps, (a) => (a.source === 'manual' ? 'Added by you' : sourceName(a))),
    byMatch: tally(apps, (a) => (a.match ? VERDICT_LABEL[a.match.verdict] : 'Not scored')),
  };
}

const DAY = 86_400_000;
// Still waiting after two weeks: worth a polite follow-up. Returns the whole weeks waited.
export function weeksWaiting(a: ApplicationItem, now = Date.now()): number | null {
  if (a.status !== 'APPLIED' || !a.appliedAt) return null;
  const days = (now - new Date(a.appliedAt).getTime()) / DAY;
  return days >= 14 ? Math.floor(days / 7) : null;
}
