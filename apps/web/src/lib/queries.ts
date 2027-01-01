import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ApplicationAnswers,
  ApplicationAnswersInput,
  DeleteAccountInput,
  NotificationSettingsInput,
  DiscoveryPreferencesInput,
  ImportResumeInput,
  CreateEducationInput,
  CreateNeverClaimInput,
  CreateProjectInput,
  CreateWorkExperienceInput,
  UpdateProjectInput,
  UpdateWorkExperienceInput,
  CreateSkillEvidenceInput,
  CreateSkillInput,
  UpdateEducationInput,
  UpdateProfileInput,
  UpdateSkillEvidenceInput,
  PrepareResumeInput,
  AddSourceInput,
  AddJobInput,
  SetAiBudgetInput,
  SetPlanInput,
  AddCatalogEntryInput,
  CatalogQuery,
  UpdateCatalogEntryInput,
  PaidPlan,
  JobFilters,
  AddApplicationInput,
} from '@shortlist/shared';
import { api } from './api';
import type {
  ActiveTailoring,
  BillingInfo,
  AdminCatalogEntry,
  AdminUser,
  CatalogEntry,
  AiUsage,
  DiscoveryStatus,
  DiscoverySource,
  CareerImport,
  Education,
  NeverClaim,
  NotificationItem,
  PushDevice,
  Onboarding,
  PublicUser,
  Evidence,
  JobDetail,
  JobListItem,
  JobStatus,
  Project,
  RunNowResult,
  Skill,
  SkillGapSummary,
  WorkExperience,
  GmailStatus,
  JobResume,
  LegalInfo,
  HiddenCompany,
  ApplicationItem,
} from './types';

export const keys = {
  skills: ['skills'] as const,
  skillGaps: ['skill-gaps'] as const,
  workExperiences: ['work-experiences'] as const,
  projects: ['projects'] as const,
};

export const useSkills = () => useQuery({ queryKey: keys.skills, queryFn: () => api<Skill[]>('/skills') });

export const useSkillGaps = () =>
  useQuery({ queryKey: keys.skillGaps, queryFn: () => api<SkillGapSummary[]>('/skill-gaps') });

export const useWorkExperiences = () =>
  useQuery({ queryKey: keys.workExperiences, queryFn: () => api<WorkExperience[]>('/work-experiences') });

export const useProjects = () => useQuery({ queryKey: keys.projects, queryFn: () => api<Project[]>('/projects') });

// Replaces one evidence row inside the cached skills list.
function patchEvidence(skills: Skill[] | undefined, updated: Evidence): Skill[] | undefined {
  return skills?.map((s) =>
    s.id !== updated.skillId ? s : { ...s, evidence: s.evidence.map((e) => (e.id === updated.id ? updated : e)) },
  );
}

// Every evidence mutation returns the updated row, so the cache is patched with the
// server's answer rather than refetching the whole list. Verification is deliberately
// NOT optimistic: the UI only shows "verified" once the server has recorded it.
// What a change to the user's skills makes out of date besides the skills list: the skills
// their jobs ask for, and a job's "confirmed since it was scored" (docs/web-design.md §8.4.8).
function invalidateSkillViews(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: keys.skillGaps });
  void queryClient.invalidateQueries({ queryKey: jobKeys.all });
}

function useEvidenceMutation<V>(request: (vars: V) => Promise<Evidence>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (updated) => {
      queryClient.setQueryData<Skill[]>(keys.skills, (s) => patchEvidence(s, updated));
      invalidateSkillViews(queryClient);
    },
  });
}

export const useVerifyEvidence = () =>
  useEvidenceMutation((id: string) => api<Evidence>(`/evidence/${id}/verify`, { method: 'POST' }));

export const useUnverifyEvidence = () =>
  useEvidenceMutation((id: string) => api<Evidence>(`/evidence/${id}/unverify`, { method: 'POST' }));

// Adding a skill or evidence refetches the list: new items arrive unverified, and the
// server decides everything else about them.
export function useCreateSkill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSkillInput) => api<Skill>('/skills', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.skills }),
  });
}

export function useCreateEvidence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSkillEvidenceInput) => api<Evidence>('/evidence', { method: 'POST', body }),
    onSuccess: () => {
      invalidateSkillViews(queryClient);
      return queryClient.invalidateQueries({ queryKey: keys.skills });
    },
  });
}

export const useUpdateEvidence = () =>
  useEvidenceMutation(({ id, body }: { id: string; body: UpdateSkillEvidenceInput }) =>
    api<Evidence>(`/evidence/${id}`, { method: 'PATCH', body }),
  );

// ── Jobs & discovery ─────────────────────────────────────────────────────────
export const jobKeys = {
  all: ['jobs'] as const,
  list: (status: JobStatus | undefined, sort: JobSort, filters: JobFilters) =>
    ['jobs', 'list', status ?? 'all', sort, filters] as const,
  hiddenCompanies: ['jobs', 'hidden-companies'] as const,
  // Under 'jobs', so every status change refreshes the Applications screen too.
  applications: ['jobs', 'applications'] as const,
  detail: (id: string) => ['jobs', 'detail', id] as const,
  sources: ['discovery', 'sources'] as const,
  discoveryStatus: ['discovery', 'status'] as const,
  aiUsage: ['ai', 'usage'] as const,
};

// 'day': newest day first, best match within each day (grouped in the page from the API's
// newest-first list). 'score': best match across every day.
export type JobSort = 'day' | 'score';

// The list's filters as query parameters (docs/web-design.md §8.4.5); unset ones are left out.
function filterParams(filters: JobFilters, q = new URLSearchParams()) {
  for (const [k, v] of Object.entries(filters)) if (v) q.set(k, String(v));
  return q;
}

export const useJobs = (status: JobStatus | undefined, sort: JobSort, filters: JobFilters) =>
  useQuery({
    queryKey: jobKeys.list(status, sort, filters),
    queryFn: () => {
      const q = filterParams(filters, new URLSearchParams({ sort: sort === 'day' ? 'recent' : 'score' }));
      if (status) q.set('status', status);
      return api<JobListItem[]>(`/jobs?${q}`);
    },
    // Typing in the search box changes the key on every keystroke; keep showing the last
    // list until the new one arrives instead of flashing the skeleton.
    placeholderData: keepPreviousData,
  });

// Jobs per status, for the tab counts, under the list's filters. Under jobKeys.all, so every
// status change refreshes it.
export const useJobCounts = (filters: JobFilters) =>
  useQuery({
    queryKey: ['jobs', 'counts', filters] as const,
    queryFn: () => {
      const q = filterParams(filters);
      return api<Partial<Record<JobStatus, number>>>(`/jobs/counts${q.size ? `?${q}` : ''}`);
    },
    placeholderData: keepPreviousData,
  });

// The Applications screen (docs/web-design.md §8.4.6): every job applied to, no list limit.
export const useApplications = () =>
  useQuery({ queryKey: jobKeys.applications, queryFn: () => api<ApplicationItem[]>('/applications') });

export function useAddApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AddApplicationInput) =>
      api<{ id: string; merged: boolean }>('/applications', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

// "Hide this company" (docs/discovery.md §9.17). Under jobKeys.all: hiding changes every list.
export const useHiddenCompanies = () =>
  useQuery({ queryKey: jobKeys.hiddenCompanies, queryFn: () => api<HiddenCompany[]>('/hidden-companies') });

export function useHideCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (company: string) =>
      api<Omit<HiddenCompany, 'hiddenJobs'>>('/hidden-companies', { method: 'POST', body: { company } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

export function useUnhideCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/hidden-companies/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

export function useAnalyzeJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/jobs/${id}/analyze`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jobKeys.all });
      void queryClient.invalidateQueries({ queryKey: jobKeys.aiUsage });
    },
  });
}

export const useAiUsage = () => useQuery({ queryKey: jobKeys.aiUsage, queryFn: () => api<AiUsage>('/ai/usage') });

export function useUpdateAiSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<AiUsage['settings']>) => api('/ai/settings', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: jobKeys.aiUsage }),
  });
}

export const useJobDetail = (id: string, enabled: boolean) =>
  useQuery({ queryKey: jobKeys.detail(id), queryFn: () => api<JobDetail>(`/jobs/${id}`), enabled });

export function useSetJobStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: JobStatus }) =>
      api<JobListItem>(`/jobs/${id}`, { method: 'PATCH', body: { status } }),
    // A status change moves the job between filtered lists; refetch them all.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

export const useSources = () =>
  useQuery({ queryKey: jobKeys.sources, queryFn: () => api<DiscoverySource[]>('/discovery/sources') });

export function useRunDiscovery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<RunNowResult>('/discovery/run', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
      void queryClient.invalidateQueries({ queryKey: jobKeys.discoveryStatus });
    },
  });
}

// `watch`: poll every 5s — just after "Find new jobs", before the worker has picked
// anything up. While a run is in progress it polls too. Otherwise a slow 60s refresh
// keeps "Last checked 2h ago" honest without hammering the API.
export const useDiscoveryStatus = (watch = false) =>
  useQuery({
    queryKey: jobKeys.discoveryStatus,
    queryFn: () => api<DiscoveryStatus>('/discovery/status'),
    refetchInterval: (q) => (watch || (q.state.data?.running ?? 0) > 0 ? 5000 : 60_000),
  });

// "Retry" on one failed or empty source (same cooldown as run-now; 409 says when).
export function useRunSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/discovery/sources/${id}/run`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
      void queryClient.invalidateQueries({ queryKey: jobKeys.discoveryStatus });
    },
  });
}

// "Edit URL": a new link (or name) for a company board that moved.
export function useSetSourceAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, address }: { id: string; address: string }) =>
      api(`/discovery/sources/${id}/address`, { method: 'PATCH', body: { address } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
      void queryClient.invalidateQueries({ queryKey: jobKeys.discoveryStatus });
    },
  });
}

// "Cancel" a tailoring run that hasn't started (409 if the worker is already writing it).
export function useCancelTailoring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => api<JobResume>(`/jobs/${jobId}/resume/cancel`, { method: 'POST' }),
    onSuccess: (data, jobId) => {
      queryClient.setQueryData(resumeKeys.job(jobId), data);
      void queryClient.invalidateQueries({ queryKey: resumesActiveKey });
    },
  });
}

// "Add a source" (docs/discovery.md §9.15): the API detects the platform from the link and
// queues the first run.
export function useAddSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AddSourceInput) =>
      api<{ id: string; name: string }>('/discovery/sources', { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
      void queryClient.invalidateQueries({ queryKey: jobKeys.discoveryStatus });
    },
  });
}

export function useRemoveSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/discovery/sources/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: jobKeys.sources }),
  });
}

export function useSetSourceEnabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) =>
      api(`/discovery/sources/${id}`, { method: 'PATCH', body: { isEnabled } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: jobKeys.sources }),
  });
}

// ── Roles and projects (career truth, docs/product.md §6) ───────────────────────────
// A change to what a role or project claims un-verifies its linked evidence on the
// server, so the skills list is refetched too.
function useCareerMutation<V>(request: (vars: V) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.workExperiences });
      void queryClient.invalidateQueries({ queryKey: keys.projects });
      void queryClient.invalidateQueries({ queryKey: keys.skills });
    },
  });
}

export const useSaveRole = () =>
  useCareerMutation(({ id, body }: { id?: string; body: CreateWorkExperienceInput | UpdateWorkExperienceInput }) =>
    id ? api(`/work-experiences/${id}`, { method: 'PATCH', body }) : api('/work-experiences', { method: 'POST', body }),
  );
export const useDeleteRole = () =>
  useCareerMutation((id: string) => api(`/work-experiences/${id}`, { method: 'DELETE' }));
export const useSaveProject = () =>
  useCareerMutation(({ id, body }: { id?: string; body: CreateProjectInput | UpdateProjectInput }) =>
    id ? api(`/projects/${id}`, { method: 'PATCH', body }) : api('/projects', { method: 'POST', body }),
  );
export const useDeleteProject = () => useCareerMutation((id: string) => api(`/projects/${id}`, { method: 'DELETE' }));

// ── Profile & education (the resume header) ─────────────────────────────────
export const profileKeys = {
  profile: ['profile'] as const,
  education: ['education'] as const,
  answers: ['application-answers'] as const,
};

// Answers for application forms (docs/resume.md §13.5), shown in every job's kit.
export const useApplicationAnswers = () =>
  useQuery({ queryKey: profileKeys.answers, queryFn: () => api<ApplicationAnswers>('/application-answers') });

export function useSaveApplicationAnswers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ApplicationAnswersInput) =>
      api<ApplicationAnswers>('/application-answers', { method: 'PUT', body }),
    onSuccess: (saved) => queryClient.setQueryData(profileKeys.answers, saved),
  });
}

export const useProfile = () => useQuery({ queryKey: profileKeys.profile, queryFn: () => api<PublicUser>('/profile') });

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProfileInput) => api<PublicUser>('/profile', { method: 'PATCH', body }),
    onSuccess: (user) => queryClient.setQueryData(profileKeys.profile, user),
  });
}

export const useEducation = () =>
  useQuery({ queryKey: profileKeys.education, queryFn: () => api<Education[]>('/education') });

export function useSaveEducation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: CreateEducationInput | UpdateEducationInput }) =>
      id
        ? api<Education>(`/education/${id}`, { method: 'PATCH', body })
        : api<Education>('/education', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKeys.education }),
  });
}

export function useDeleteEducation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/education/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKeys.education }),
  });
}

// ── Never-claim list (docs/resume.md §13.8) ─────────────────────────────────────
export const neverClaimKey = ['never-claim'] as const;

export const useNeverClaims = () =>
  useQuery({ queryKey: neverClaimKey, queryFn: () => api<NeverClaim[]>('/never-claim') });

export function useAddNeverClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateNeverClaimInput) => api<NeverClaim>('/never-claim', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: neverClaimKey }),
  });
}

export function useRemoveNeverClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/never-claim/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: neverClaimKey }),
  });
}

// ── Onboarding, search settings and resume import (docs/discovery.md §9.13, docs/career-data.md §7.6) ──
export const onboardingKeys = {
  status: ['onboarding'] as const,
  preferences: ['discovery', 'preferences'] as const,
  import: ['career-import'] as const,
};

export const useOnboarding = () =>
  useQuery({ queryKey: onboardingKeys.status, queryFn: () => api<Onboarding>('/onboarding') });

export const usePreferences = () =>
  useQuery({
    queryKey: onboardingKeys.preferences,
    queryFn: () => api<{ preferences: DiscoveryPreferencesInput; isDefault: boolean }>('/discovery/preferences'),
  });

export function useSavePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: DiscoveryPreferencesInput) =>
      api<{ preferences: DiscoveryPreferencesInput; isDefault: boolean }>('/discovery/preferences', {
        method: 'PUT',
        body,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(onboardingKeys.preferences, data);
      void queryClient.invalidateQueries({ queryKey: onboardingKeys.status });
    },
  });
}

export function useAddRemoteBoards() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ added: number }>('/discovery/sources/remote-boards', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
      void queryClient.invalidateQueries({ queryKey: onboardingKeys.status });
    },
  });
}

// Polled every few seconds while an import is running; the worker takes a minute or so.
export const useLatestImport = () =>
  useQuery({
    queryKey: onboardingKeys.import,
    queryFn: () => api<CareerImport | null>('/career-import/latest'),
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' ? 3000 : false),
  });

export function useStartImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ImportResumeInput) => api<CareerImport>('/career-import', { method: 'POST', body }),
    onSuccess: (row) => queryClient.setQueryData(onboardingKeys.import, row),
  });
}

export function useRetryImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<CareerImport>(`/career-import/${id}/retry`, { method: 'POST' }),
    onSuccess: (row) => queryClient.setQueryData(onboardingKeys.import, row),
  });
}

// ── Notifications (docs/notifications.md §19) ──────────────────────────────────────
export const notificationKeys = {
  config: ['notifications', 'config'] as const,
  settings: ['notifications', 'settings'] as const,
  devices: ['notifications', 'devices'] as const,
  recent: ['notifications', 'recent'] as const,
};

export const useNotificationConfig = () =>
  useQuery({
    queryKey: notificationKeys.config,
    queryFn: () => api<{ configured: boolean; publicKey: string | null }>('/notifications/config'),
    staleTime: Infinity,
  });

export const useNotificationSettings = () =>
  useQuery({
    queryKey: notificationKeys.settings,
    queryFn: () => api<NotificationSettingsInput>('/notifications/settings'),
  });

export function useSaveNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NotificationSettingsInput) =>
      api<NotificationSettingsInput>('/notifications/settings', { method: 'PUT', body }),
    onSuccess: (data) => queryClient.setQueryData(notificationKeys.settings, data),
  });
}

export const usePushDevices = () =>
  useQuery({ queryKey: notificationKeys.devices, queryFn: () => api<PushDevice[]>('/notifications/devices') });

export const useRecentNotifications = () =>
  useQuery({ queryKey: notificationKeys.recent, queryFn: () => api<NotificationItem[]>('/notifications') });

export const useSendTestNotification = () =>
  useMutation({ mutationFn: () => api('/notifications/test', { method: 'POST' }) });

// ── Resumes ──────────────────────────────────────────────────────────────────
export const resumeKeys = { job: (jobId: string) => ['jobs', 'resume', jobId] as const };

// While the worker is tailoring, poll — but not forever (docs/resume.md §13.1). A real run takes
// well under two minutes, so: every 3s at first, every 10s after a minute, every 15s
// while no worker is running (to notice it starting), and not at all once it has waited
// TAILOR_POLL_LIMIT_MS — the card then says so and offers "Check again".
export const TAILOR_POLL_LIMIT_MS = 15 * 60 * 1000;

export function tailorPollInterval(resume: JobResume | undefined, now = Date.now()): number | false {
  if (resume?.status !== 'PENDING') return false;
  const waited = resume.queuedAt ? now - new Date(resume.queuedAt).getTime() : 0;
  if (waited > TAILOR_POLL_LIMIT_MS) return false;
  if (resume.workerOnline === false) return 15_000;
  return waited < 60_000 ? 3000 : 10_000;
}

export const useJobResume = (jobId: string, enabled: boolean) =>
  useQuery({
    queryKey: resumeKeys.job(jobId),
    queryFn: () => api<JobResume>(`/jobs/${jobId}/resume`),
    enabled,
    refetchInterval: (q) => tailorPollInterval(q.state.data),
  });

// Resumes being tailored anywhere — the app-wide "Tailoring…" pill. Polled only while
// there are some; starting one refreshes it (usePrepareResume).
export const resumesActiveKey = ['resumes', 'active'] as const;
export const useActiveTailoring = () =>
  useQuery({
    queryKey: resumesActiveKey,
    queryFn: () => api<ActiveTailoring[]>('/resumes/active'),
    refetchInterval: (q) => (q.state.data?.length ? 10_000 : false),
  });

export function usePrepareResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, body }: { jobId: string; body: PrepareResumeInput }) =>
      api<JobResume>(`/jobs/${jobId}/resume`, { method: 'POST', body }),
    onSuccess: (data, { jobId }) => {
      queryClient.setQueryData(resumeKeys.job(jobId), data);
      void queryClient.invalidateQueries({ queryKey: jobKeys.aiUsage });
      void queryClient.invalidateQueries({ queryKey: resumesActiveKey });
    },
  });
}

// Never optimistic: "Approved" shows only after the server confirms.
export function useApproveResume() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId }: { variantId: string; jobId: string }) =>
      api(`/resumes/${variantId}/approve`, { method: 'POST' }),
    onSuccess: (_, { jobId }) => queryClient.invalidateQueries({ queryKey: resumeKeys.job(jobId) }),
  });
}

// ── Gmail job alerts ─────────────────────────────────────────────────────────
export const gmailKeys = { status: ['gmail'] as const };

// Polls every 4s until the query has fetched `pollUntilCount` times — set after "Check now"
// or connecting, so the check's result appears by itself and polling then stops.
export const useGmail = (pollUntilCount = 0) =>
  useQuery({
    queryKey: gmailKeys.status,
    queryFn: () => api<GmailStatus>('/gmail'),
    refetchInterval: (q) => (q.state.dataUpdateCount < pollUntilCount ? 4000 : false),
  });

// Returns Google's consent URL; the caller navigates there (a full-page redirect, not a popup).
export const useConnectGmail = () =>
  useMutation({ mutationFn: () => api<{ url: string }>('/gmail/connect', { method: 'POST' }) });

export function useCheckGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api('/gmail/check', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: gmailKeys.status }),
  });
}

export function useDisconnectGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api('/gmail', { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: gmailKeys.status }),
  });
}

// "Paste full description" (docs/email-alerts.md §10.5): completes an alert-only job; it's scored again.
// "Add a job" (docs/discovery.md §11). A 409 carries the existing job's id (ApiError.body).
export function useAddJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AddJobInput) => api<{ id: string; merged: boolean }>('/jobs', { method: 'POST', body }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: jobKeys.all }),
  });
}

export function usePasteDescription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, description }: { id: string; description: string }) =>
      api<JobDetail>(`/jobs/${id}/description`, { method: 'POST', body: { description } }),
    onSuccess: (job) => {
      queryClient.setQueryData(jobKeys.detail(job.id), job);
      void queryClient.invalidateQueries({ queryKey: jobKeys.all });
    },
  });
}

// ── Account (docs/security.md §8.7) ──

// What the server can do before anyone signs in: whether account emails work.
export const useAuthOptions = () =>
  useQuery({
    queryKey: ['auth', 'options'],
    queryFn: () => api<{ emailEnabled: boolean }>('/auth/options'),
    staleTime: Infinity,
  });

// ── Admin (hosted Shortlist, docs/product.md §2.1) ─────────────────────────────────
// The API answers 404 to anyone else, so these run only for an admin.
export const adminKeys = { users: ['admin', 'users'] as const };

export const useAdminUsers = (enabled: boolean) =>
  useQuery({ queryKey: adminKeys.users, queryFn: () => api<AdminUser[]>('/admin/users'), enabled });

export function useSetUserPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, plan }: { id: string; plan: SetPlanInput['plan'] }) =>
      api(`/admin/users/${id}/plan`, { method: 'PUT', body: { plan } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.users }),
  });
}

export function useSetUserBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: SetAiBudgetInput }) =>
      api(`/admin/users/${id}/ai-budget`, { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.users }),
  });
}

// ── The shared source catalog (docs/discovery.md §9.16) ──────────────────────
export const catalogKeys = {
  browse: (q: CatalogQuery) => ['catalog', q] as const,
  all: ['catalog'] as const,
  admin: ['admin', 'catalog'] as const,
};

export const useCatalog = (query: CatalogQuery, enabled = true) =>
  useQuery({
    queryKey: catalogKeys.browse(query),
    queryFn: () => {
      const params = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]));
      return api<CatalogEntry[]>(`/discovery/catalog${params.size ? `?${params}` : ''}`);
    },
    enabled,
  });

function useCatalogFollowMutation<T, R>(fn: (arg: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: catalogKeys.all });
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
      void queryClient.invalidateQueries({ queryKey: jobKeys.discoveryStatus });
      void queryClient.invalidateQueries({ queryKey: onboardingKeys.status });
    },
  });
}

export const useFollowCatalogEntry = () =>
  useCatalogFollowMutation((id: string) =>
    api<{ status: 'followed' | 'resumed' | 'already'; name: string }>(`/discovery/catalog/${id}/follow`, {
      method: 'POST',
    }),
  );

export const useFollowPlaces = () =>
  useCatalogFollowMutation((regions: string[]) =>
    api<{ followed: number }>('/discovery/catalog/follow-places', { method: 'POST', body: { regions } }),
  );

export const useAdminCatalog = (enabled: boolean) =>
  useQuery({ queryKey: catalogKeys.admin, queryFn: () => api<AdminCatalogEntry[]>('/admin/catalog'), enabled });

function useAdminCatalogMutation<T, R>(fn: (arg: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: catalogKeys.admin });
      void queryClient.invalidateQueries({ queryKey: catalogKeys.all });
      void queryClient.invalidateQueries({ queryKey: jobKeys.sources });
    },
  });
}

export const useAddCatalogEntry = () =>
  useAdminCatalogMutation((body: AddCatalogEntryInput) =>
    api<AdminCatalogEntry>('/admin/catalog', { method: 'POST', body }),
  );

export const useUpdateCatalogEntry = () =>
  useAdminCatalogMutation(({ id, body }: { id: string; body: UpdateCatalogEntryInput }) =>
    api(`/admin/catalog/${id}`, { method: 'PATCH', body }),
  );

export const useRemoveCatalogEntry = () =>
  useAdminCatalogMutation((id: string) => api(`/admin/catalog/${id}`, { method: 'DELETE' }));

// ── Payments (docs/billing.md §20) ───────────────────────────────────────────
export const billingKeys = { info: ['billing'] as const };

// `expecting`: the plan a payment's webhook should bring. Polls until the subscription shows it,
// so the new plan appears by itself (docs/billing.md §20.4).
export const useBilling = (expecting: 'STARTER' | 'PRO' | null = null) =>
  useQuery({
    queryKey: billingKeys.info,
    queryFn: () => api<BillingInfo>('/billing'),
    refetchInterval: (query) => {
      const sub = query.state.data?.subscription;
      const arrived = sub && sub.status !== 'CANCELED' && sub.plan === expecting;
      return expecting && !arrived ? 3000 : false;
    },
  });

export const useStartCheckout = () =>
  useMutation({
    mutationFn: (plan: PaidPlan) =>
      api<{ checkoutId: string }>('/billing/checkout', { method: 'POST', body: { plan } }),
  });

export function useChangePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (plan: PaidPlan) => api('/billing/change-plan', { method: 'POST', body: { plan } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: billingKeys.info }),
  });
}

export const useBillingPortal = () =>
  useMutation({
    mutationFn: () => api<{ overview: string; cancel: string | null }>('/billing/portal', { method: 'POST' }),
  });

// ── Your data and the policy pages (docs/security.md §8.8, §8.9) ──

export const useLegal = () =>
  useQuery({ queryKey: ['legal'], queryFn: () => api<LegalInfo>('/legal'), staleTime: Infinity });

// Fetched with the session like any request, then handed to the browser as a file — the
// export is never stored anywhere but the user's download.
export const useExportAccount = () =>
  useMutation({
    mutationFn: async () => {
      const data = await api<unknown>('/account/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `shortlist-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });

export const useDeleteAccount = () =>
  useMutation({
    mutationFn: (input: DeleteAccountInput) => api<void>('/account', { method: 'DELETE', body: input }),
  });
