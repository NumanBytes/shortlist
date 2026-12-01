import { useAiUsage, useProfile } from '../queries';

// What the user's plan has left, in the plan's own units (docs/ai-scoring.md §12.5). Users pay
// for jobs scored and resumes tailored, so that's what the app shows them; the dollar cost of
// each AI call is the operator's concern and only admins see it (docs/web-design.md §8.4.5).
export function usePlanUnits() {
  const usage = useAiUsage();
  const isAdmin = useProfile().data?.role === 'ADMIN';
  const p = usage.data?.plan;
  const left = (u: { used: number; limit: number } | undefined) => (u ? Math.max(0, u.limit - u.used) : null);
  return { isAdmin, plan: p, resumesLeft: left(p?.tailoredResumes), scoresLeft: left(p?.scoredJobs) };
}
