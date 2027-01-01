// Response shapes from the API, as they arrive over JSON (dates are ISO strings).
// Request bodies are NOT defined here — they come from the Zod schemas in
// @shortlist/shared, the same ones the API validates against.
import type { EvidenceContext, EvidenceDepth } from '@shortlist/shared';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  headline: string | null;
  targetRole: string | null;
  location: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  emailVerifiedAt: string | null; // null: the app shows "check your inbox" (docs/security.md §8.7)
  role: 'USER' | 'ADMIN';
  timeZone: string; // IANA, the user's clock for the digest and quiet hours
  paperSize: 'LETTER' | 'A4'; // the printed resume's page
  createdAt: string;
}

// One account as an admin sees it (GET /admin/users, docs/product.md §2.1).
export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
  plan: PlanUsage['name'];
  createdAt: string;
  emailVerifiedAt: string | null;
  monthlyBudgetUsd: number;
  monthToDateUsd: number;
}

export interface Education {
  id: string;
  degree: string;
  institution: string;
  location: string | null;
  startYear: number | null;
  endYear: number | null;
}

export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
}

export type SkillCategory = 'LANGUAGE' | 'FRAMEWORK' | 'LIBRARY' | 'DATABASE' | 'TOOL' | 'PLATFORM' | 'CONCEPT';

export interface Evidence {
  id: string;
  skillId: string;
  context: EvidenceContext;
  depth: EvidenceDepth;
  whatIDid: string;
  lastUsed: string;
  workExperienceId: string | null;
  projectId: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
}

export interface Skill {
  id: string;
  name: string;
  category: SkillCategory;
  evidence: Evidence[];
}

export interface WorkExperience {
  id: string;
  company: string;
  title: string;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  location: string | null;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  workExperienceId: string | null;
  liveUrl: string | null;
  repoUrl: string | null;
  isShipped: boolean;
  isPinned: boolean; // always on a tailored resume
  startDate: string | null;
  endDate: string | null;
}

// A device that receives push notifications (docs/notifications.md §19).
export interface PushDevice {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSentAt: string | null;
}

export interface NotificationItem {
  id: string;
  kind: 'DIGEST' | 'STRONG_MATCH' | 'RESUME_READY' | 'PROBLEM' | 'TEST';
  title: string;
  body: string;
  url: string;
  createdAt: string;
  readAt: string | null;
}

export interface Onboarding {
  needed: boolean;
  hasPreferences: boolean;
  hasCareerData: boolean;
  hasSources: boolean;
}

// One "import from my resume" run. The text itself is never sent back.
export interface CareerImport {
  id: string;
  status: 'PENDING' | 'DONE' | 'DEFERRED' | 'FAILED';
  created: { roles: number; projects: number; skills: number; evidence: number } | null;
  dropped: { what: string; reason: string }[] | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

// A term tailoring must never put on the resume (docs/resume.md §13.8).
export interface NeverClaim {
  id: string;
  term: string;
  scope: 'ANYWHERE' | 'PAID_WORK';
  note: string | null;
}

export type JobStatus =
  | 'DISCOVERED'
  | 'INTERESTED'
  | 'SKIPPED'
  | 'APPLIED'
  | 'ASSESSMENT'
  | 'INTERVIEWING'
  | 'REJECTED'
  | 'OFFER'
  | 'WITHDRAWN';

export interface JobListItem {
  id: string;
  title: string;
  company: string;
  location: string | null;
  workMode: 'REMOTE' | 'HYBRID' | 'ONSITE' | null;
  source: string | null;
  sourceUrl: string | null;
  status: JobStatus;
  postedAt: string | null;
  discoveredAt: string;
  lastSeenAt: string;
  appliedAt: string | null;
  jobSource: { id: string; name: string; type: 'ATS_BOARD' | 'AGGREGATOR_API' | 'EMAIL_INBOX' | 'MANUAL' } | null;
  analysisStatus: AnalysisStatus;
  analysisError: string | null;
  redFlags: string[];
  isPartial: boolean; // from an alert email: only a summary until the description is pasted
  salary: string | null;
  match: { overallScore: number; commercialScore: number; verdict: Verdict } | null;
  // Still to decide on, from a company the user has applied to through another job.
  appliedBefore: boolean;
}

// A row on the Applications screen (docs/web-design.md §8.4.6).
export interface ApplicationItem extends JobListItem {
  // When it first reached an assessment, interview or offer; kept through a later rejection.
  interviewedAt: string | null;
}

// The latest application to the same company through another job (docs/discovery.md §9.17).
export interface PreviousApplication {
  id: string;
  title: string;
  status: JobStatus;
  appliedAt: string | null;
}

export interface HiddenCompany {
  id: string;
  name: string;
  createdAt: string;
  hiddenJobs: number; // undecided jobs it currently keeps out of the list
}

// NONE: nothing to score, an application added without a description.
export type AnalysisStatus = 'PENDING' | 'DONE' | 'DEFERRED' | 'FAILED' | 'NONE';
export type Verdict = 'APPLY' | 'STRETCH' | 'SKIP';
export type GapSeverity = 'BLOCKING' | 'MODERATE' | 'MINOR';

export interface JobDetail extends Omit<JobListItem, 'match' | 'appliedBefore'> {
  previousApplication: PreviousApplication | null;
  hiddenCompanyId: string | null;
  // Skills confirmed since the job was scored: "Score again" would count them.
  unscoredSkillIds: string[];
  rawJD: string;
  seniority: string | null;
  yearsRequired: number | null;
  analyzedAt: string | null;
  requirements: {
    skillName: string;
    importance: 'REQUIRED' | 'PREFERRED' | 'BONUS';
    isCore: boolean;
    yearsRequired: number | null;
    matchedSkillIds: string[];
    relatedSkillIds: string[];
  }[];
  match: {
    overallScore: number;
    commercialScore: number;
    verdict: Verdict;
    strengths: string[];
    risks: string[];
    computedAt: string;
    gaps: { skillName: string; severity: GapSeverity; note: string | null }[];
  } | null;
}

export interface AiUsage {
  settings: { maxAnalysesPerDay: number; monthlyBudgetUsd: number; resumeReuseMinOverlap: number };
  plan: PlanUsage;
  monthToDateUsd: number;
  callsThisMonth: number;
  analysesLast24h: number;
  last24hUsd: number; // every AI call in the last 24h — the "Today" tile
  jobs: { pending: number; done: number; deferred: number; failed: number };
}

// The user's plan and what they've used of it (docs/ai-scoring.md §12.5).
export interface PlanUsage {
  name: 'FREE' | 'STARTER' | 'PRO';
  label: string;
  priceUsdPerMonth: number;
  period: 'trial' | 'month';
  resetsAt: string | null; // null: a trial, which never resets
  runNow: boolean;
  discoveryEveryDays: number;
  scoredJobs: { used: number; limit: number };
  tailoredResumes: { used: number; limit: number };
}

export type RunStatus = 'RUNNING' | 'SUCCESS' | 'FAILED' | 'EMPTY';

export interface DiscoverySource {
  id: string;
  key: string;
  name: string;
  type: 'ATS_BOARD' | 'AGGREGATOR_API' | 'EMAIL_INBOX' | 'MANUAL';
  provider: string;
  supported: boolean;
  board: string | null; // a company board's name, editable via "Edit URL"; null for aggregators
  link: string | null; // a page-based company source's link (careers page, JazzHR, …), also editable
  fromCatalog: boolean; // followed from the shared catalog: an admin keeps its address up to date
  isEnabled: boolean;
  lastRunAt: string | null;
  lastRunStatus: RunStatus | null;
  jobCount: number;
  lastRun: {
    status: RunStatus;
    startedAt: string;
    finishedAt: string | null;
    jobsFound: number;
    jobsMatched: number;
    jobsNew: number;
    errorMessage: string | null;
  } | null;
}

export interface RunNowResult {
  queued: string[];
  skipped: string[];
  cooldownHours: number;
  emailQueued: boolean;
}

// How fresh the job list is, and what "Find new jobs" can do right now.
export interface DiscoveryStatus {
  enabledSources: number;
  lastCheckedAt: string | null;
  running: number;
  availableAt: string | null; // null: a manual run would queue something now
  nextNightlyAt: string | null;
  workerOnline: boolean | null; // null: Redis didn't answer
  cooldownHours: number;
  jobsThisWeek: number;
  canRunNow: boolean; // "Find new jobs" is in the user's plan (Pro)
}

// A resume the worker is tailoring (or waiting to) — shown on every page.
export interface ActiveTailoring {
  jobId: string;
  title: string;
  company: string;
  queuedAt: string;
}

// ── Resumes (docs/resume.md §13) ──────────────────────────────────────────────────
export interface ResumeBullet {
  label: string | null;
  text: string;
  evidenceIds: string[];
}

export interface ResumeContent {
  experience: {
    workExperienceId: string;
    title: string;
    company: string;
    location: string | null;
    startDate: string;
    endDate: string | null;
    isCurrent: boolean;
    bullets: ResumeBullet[];
  }[];
  projects: { projectId: string; name: string; bullets: ResumeBullet[] }[];
  skillGroups: { label: string; skills: { id: string; name: string }[] }[];
  dropped: { where: string; text: string; reason: string }[];
}

export interface JobResume {
  status: 'NONE' | 'PENDING' | 'READY' | 'DEFERRED' | 'FAILED';
  error: string | null;
  queuedAt: string | null; // while PENDING
  workerOnline: boolean | null; // while PENDING; null when unknown
  reused: boolean;
  overlap: number | null;
  canTailor: boolean;
  needsDescription: boolean; // alert-only job: paste the full description before tailoring
  variant: {
    id: string;
    status: 'DRAFT' | 'APPROVED';
    model: string;
    generatedAt: string;
    approvedAt: string | null;
    stale: string[];
    content: ResumeContent;
  } | null;
  sources: Record<
    string,
    {
      skillName: string;
      whatIDid: string;
      isVerified: boolean;
      context: EvidenceContext;
      depth: EvidenceDepth;
      lastUsed: string;
    }
  >;
  reuse: { variantId: string; overlap: number; approvedAt: string | null; usedFor: string[] }[];
}

// ── Gmail job alerts (docs/email-alerts.md §10) ─────────────────────────────────────────
export interface GmailStatus {
  configured: boolean;
  connection: {
    emailAddress: string;
    labelName: string;
    status: 'ACTIVE' | 'NEEDS_RECONNECT';
    lastError: string | null;
    connectedAt: string;
    lastCheckedAt: string | null;
    lastCheckStatus: RunStatus | null;
    lastCheckFound: number | null;
  } | null;
  last30Days: {
    alerts: number;
    notAlerts: number;
    deferred: number;
    failed: number;
    portals: {
      portal: string;
      sourceId: string | null; // its JobSource, for the "View jobs" link
      label: string;
      emails: number;
      jobsFound: number;
      parserWarnings: number;
      lastRun: { status: RunStatus; jobsNew: number; finishedAt: string | null } | null;
    }[];
  };
}

// A shared catalog entry as any user browses it (GET /discovery/catalog, docs/discovery.md §9.16).
export interface CatalogEntry {
  id: string;
  name: string;
  type: DiscoverySource['type'];
  provider: string;
  regions: string[];
  following: boolean; // followed and switched on
}

// The same entry as an admin manages it (GET /admin/catalog).
export interface AdminCatalogEntry {
  id: string;
  key: string;
  name: string;
  type: DiscoverySource['type'];
  provider: string;
  link: string | null; // a page-based source's address; null for boards and aggregators
  regions: string[];
  isListed: boolean;
  followers: number;
  createdAt: string;
  updatedAt: string;
}

// Payments (GET /billing, docs/billing.md §20).
export interface BillingInfo {
  enabled: boolean; // false: this server has no payment provider; an admin assigns plans
  client: { environment: 'sandbox' | 'production'; token: string } | null; // for Paddle.js
  plan: PlanUsage['name'];
  subscription: {
    plan: 'STARTER' | 'PRO';
    status: 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'PAUSED' | 'CANCELED';
    currentPeriodEndsAt: string | null;
    cancelsAt: string | null; // a scheduled cancellation
  } | null;
}

// GET /legal — who runs this server, for the public policy pages (docs/security.md §8.9).
// `operator` is null until the server's LEGAL_* settings are made.
export interface LegalInfo {
  operator: { name: string; address: string; email: string; jurisdiction: string } | null;
  refundWindowDays: number;
  payments: boolean; // this server takes payments (Paddle)
  gmail: boolean; // this server can connect Gmail
  email: boolean; // this server sends account emails
}

// A skill missing from the user's open jobs (GET /skill-gaps), joined to their own skill.
export interface SkillGapSummary {
  name: string;
  jobCount: number;
  blocking: number;
  jobs: { id: string; title: string; company: string }[];
  skillId: string | null;
  confirmed: number;
  unconfirmed: number;
}
