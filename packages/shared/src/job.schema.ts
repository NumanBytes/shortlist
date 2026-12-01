import { WebUrl } from './common.schema.js';
import { z } from 'zod';

export const JobStatus = z.enum([
  'DISCOVERED',
  'INTERESTED',
  'SKIPPED',
  'APPLIED',
  'ASSESSMENT',
  'INTERVIEWING',
  'REJECTED',
  'OFFER',
  'WITHDRAWN',
]);
export type JobStatus = z.infer<typeof JobStatus>;

// Narrowing the Jobs list (docs/web-design.md §8.4.5). The same filters apply to the tab counts,
// so a tab never shows a number its list can't show.
export const WorkModeFilter = z.enum(['REMOTE', 'HYBRID', 'ONSITE']);
// Rolling windows, not calendar days: "today" would need each user's time zone, and "found in the
// last 24 hours" answers the same question without it.
export const FoundWithin = z.enum(['1d', '3d', '7d', '30d']);
export type FoundWithin = z.infer<typeof FoundWithin>;
export const FOUND_WITHIN_DAYS: Record<FoundWithin, number> = { '1d': 1, '3d': 3, '7d': 7, '30d': 30 };

const JobFilters = {
  // Only jobs from this JobSource ("24 jobs" on the Sources page links here).
  sourceId: z.string().uuid().optional(),
  // Words in the title, company or location.
  q: z.string().trim().max(100).optional(),
  workMode: WorkModeFilter.optional(),
  // "listed": only postings that state a salary.
  salary: z.literal('listed').optional(),
  found: FoundWithin.optional(),
};

export const ListJobsQuerySchema = z
  .object({
    status: JobStatus.optional(),
    // "score": best match first (unscored last); "recent": newest first.
    sort: z.enum(['score', 'recent']).default('score'),
    ...JobFilters,
  })
  .strict();
export type ListJobsQuery = z.infer<typeof ListJobsQuerySchema>;

export const JobCountsQuerySchema = z.object(JobFilters).strict();
export type JobCountsQuery = z.infer<typeof JobCountsQuerySchema>;
export type JobFilters = JobCountsQuery;

// "Hide this company" (docs/discovery.md §9.17): its jobs leave New and Interested, and later
// searches don't add its jobs. The name is the company as a job shows it.
export const HideCompanySchema = z.object({ company: z.string().trim().min(1).max(200) }).strict();
export type HideCompanyInput = z.infer<typeof HideCompanySchema>;

// The user moves a job through their pipeline. Shortlist never applies on its own —
// APPLIED only ever records what the user did (Agents.md §1: the human clicks submit).
export const UpdateJobSchema = z.object({ status: JobStatus }).strict();
export type UpdateJobInput = z.infer<typeof UpdateJobSchema>;

// "Add a job" (docs/discovery.md §11): a posting Shortlist didn't find — a LinkedIn alert, a
// WhatsApp group, a referral. The user types the title and company (no model call to guess
// them) and pastes the whole description; it becomes a regular Job, scored at once.
export const AddJobSchema = z
  .object({
    title: z.string().trim().min(1, 'Add the job title').max(200),
    company: z.string().trim().min(1, 'Add the company').max(200),
    location: z.string().trim().max(200).nullable().optional(),
    sourceUrl: WebUrl.nullable().optional(),
    description: z.string().trim().min(200, 'Paste the whole job description (at least 200 characters)').max(50_000),
  })
  .strict();
export type AddJobInput = z.infer<typeof AddJobSchema>;

export const UpdateJobSourceSchema = z.object({ isEnabled: z.boolean() }).strict();
export type UpdateJobSourceInput = z.infer<typeof UpdateJobSourceSchema>;

// A manual "run now" skips sources that ran more recently than this. Protects the
// aggregators' request limits (Remotive: at most ~4 requests a day).
export const MANUAL_RUN_COOLDOWN_HOURS = 6;

// Display names for attribution. Aggregators must be named and linked back to.
export const PROVIDER_LABELS: Record<string, string> = {
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  smartrecruiters: 'SmartRecruiters',
  workable: 'Workable',
  remoteok: 'Remote OK',
  remotive: 'Remotive',
  arbeitnow: 'Arbeitnow',
  himalayas: 'Himalayas',
  jobicy: 'Jobicy',
  weworkremotely: 'We Work Remotely',
  // Job-alert email portals (docs/email-alerts.md §10) — same ids as the worker's portalFor().
  indeed: 'Indeed',
  linkedin: 'LinkedIn',
  'rozee-pk': 'Rozee.pk',
  wellfound: 'Wellfound',
  arc: 'Arc.dev',
  wttj: 'Welcome to the Jungle',
  glassdoor: 'Glassdoor',
  mustakbil: 'Mustakbil',
  'remote-co': 'remote.co',
};
