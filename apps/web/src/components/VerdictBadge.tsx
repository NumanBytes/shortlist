import { VERDICT_LABEL } from '../lib/format';
import type { Verdict } from '../lib/types';
import { Badge, type Tone } from './ui';

const TONE: Record<Verdict, Tone> = { APPLY: 'apply', STRETCH: 'stretch', SKIP: 'skip' };

// The verdict as a tag ("Strong match"), same on list and detail. Named for the fit, not an
// action, so it never reads like the Skip button or the Skipped tab (docs/web-design.md §8.4.5).
export function VerdictBadge({ verdict, score }: { verdict: Verdict; score?: number }) {
  return (
    <Badge tone={TONE[verdict]} className="font-semibold">
      {score !== undefined && <span className="tabular-nums">{score} · </span>}
      {VERDICT_LABEL[verdict]}
    </Badge>
  );
}
