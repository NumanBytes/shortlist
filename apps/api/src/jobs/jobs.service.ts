import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { JobStatus, Prisma } from '@shortlist/db';
import {
  FOUND_WITHIN_DAYS,
  INTERVIEW_STAGES,
  type AddJobInput,
  type JobFilters,
  type ListJobsQuery,
  type UpdateJobInput,
} from '@shortlist/shared';
import { dedupeHash, normalizeCompany } from '@shortlist/shared/node';
import { PrismaService } from '../prisma/prisma.service.js';
import { JobQueues } from '../queue/job-queues.js';
import { HIDEABLE, PIPELINE, applications, hiddenCompanyNames, notHidden } from './companies.js';

// The list omits the description (rawJD can be several KB per job); GET /jobs/:id has it.
export const LIST_SELECT = {
  id: true,
  title: true,
  company: true,
  location: true,
  workMode: true,
  source: true,
  sourceUrl: true,
  status: true,
  postedAt: true,
  discoveredAt: true,
  lastSeenAt: true,
  appliedAt: true,
  jobSource: { select: { id: true, name: true, type: true } },
  analysisStatus: true,
  analysisError: true,
  redFlags: true, // a suspected scam is flagged on the card itself
  isPartial: true, // from an alert email: only a summary until the description is pasted
  salary: true,
  match: { select: { overallScore: true, commercialScore: true, verdict: true } },
} satisfies Prisma.JobSelect;

// Everything the job detail view shows about the analysis.
const DETAIL_SELECT = {
  ...LIST_SELECT,
  rawJD: true,
  seniority: true,
  yearsRequired: true,
  analyzedAt: true,
  requirements: {
    select: {
      skillName: true,
      importance: true,
      isCore: true,
      yearsRequired: true,
      matchedSkillIds: true,
      relatedSkillIds: true,
    },
    orderBy: [{ isCore: 'desc' }, { importance: 'asc' }],
  },
  match: {
    select: {
      overallScore: true,
      commercialScore: true,
      verdict: true,
      strengths: true,
      risks: true,
      computedAt: true,
      gaps: { select: { skillName: true, severity: true, note: true }, orderBy: { severity: 'asc' } },
    },
  },
} satisfies Prisma.JobSelect;

const LIST_LIMIT = 200;

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
  ) {}

  // The filters the Jobs list and its tab counts share (docs/web-design.md §8.4.5), plus the
  // hidden companies (docs/discovery.md §9.17).
  private async filterWhere(userId: string, f: JobFilters): Promise<Prisma.JobWhereInput> {
    const words = (f.q ?? '').split(/\s+/).filter(Boolean);
    const and: Prisma.JobWhereInput[] = [
      notHidden(await hiddenCompanyNames(this.prisma, userId)),
      // Every word must appear somewhere: "react lahore" finds React jobs in Lahore.
      ...words.map((w) => ({
        OR: (['title', 'company', 'location'] as const).map((field) => ({
          [field]: { contains: w, mode: 'insensitive' as const },
        })),
      })),
      f.salary === 'listed' ? { salary: { not: null }, NOT: { salary: '' } } : {},
      f.found ? { discoveredAt: { gte: new Date(Date.now() - FOUND_WITHIN_DAYS[f.found] * 86_400_000) } } : {},
    ];
    return {
      userId,
      ...(f.sourceId ? { jobSourceId: f.sourceId } : {}),
      ...(f.workMode ? { workMode: f.workMode } : {}),
      AND: and,
    };
  }

  async list(userId: string, query: ListJobsQuery) {
    const where = { ...(await this.filterWhere(userId, query)), ...(query.status ? { status: query.status } : {}) };
    const [jobs, applied] = await Promise.all([this.listJobs(where, query.sort), applications(this.prisma, userId)]);
    // "Applied here before" (docs/discovery.md §9.17): on a job still to decide on, from a
    // company the user has applied to through another job.
    const appliedKeys = new Set(applied.map((a) => a.key));
    return jobs.map((j) => ({
      ...j,
      appliedBefore:
        (HIDEABLE.includes(j.status) || j.status === 'SKIPPED') && appliedKeys.has(normalizeCompany(j.company)),
    }));
  }

  private async listJobs(where: Prisma.JobWhereInput, sort: ListJobsQuery['sort']) {
    if (sort === 'recent') {
      return this.prisma.job.findMany({
        where,
        select: LIST_SELECT,
        orderBy: { discoveredAt: 'desc' },
        take: LIST_LIMIT,
      });
    }
    // Best match first across ALL scored jobs, then unscored ones (newest first) to fill
    // the page. Two queries because Prisma can't order a relation field NULLS LAST, and
    // Postgres puts NULLs first in a DESC sort.
    const scored = await this.prisma.job.findMany({
      where: { ...where, match: { isNot: null } },
      select: LIST_SELECT,
      orderBy: [{ match: { overallScore: 'desc' } }, { discoveredAt: 'desc' }],
      take: LIST_LIMIT,
    });
    const room = LIST_LIMIT - scored.length;
    const unscored =
      room > 0
        ? await this.prisma.job.findMany({
            where: { ...where, match: { is: null } },
            select: LIST_SELECT,
            orderBy: { discoveredAt: 'desc' },
            take: room,
          })
        : [];
    return [...scored, ...unscored];
  }

  // How many jobs are at each status — the counts on the Jobs tabs ("New 41"), under the same
  // filters as the list.
  async counts(userId: string, filters: JobFilters) {
    const rows = await this.prisma.job.groupBy({
      by: ['status'],
      where: await this.filterWhere(userId, filters),
      _count: true,
    });
    return Object.fromEntries(rows.map((r) => [r.status, r._count]));
  }

  // Queue (or re-queue) one job for analysis — e.g. after a failure or a deferral. The
  // worker's budget guard still decides whether it actually runs.
  async analyze(userId: string, id: string) {
    const job = await this.prisma.job.findFirst({
      where: { id, userId },
      select: { analysisStatus: true, analyzedSkillIds: true, rawJD: true },
    });
    if (!job) throw new NotFoundException('Job not found');
    // An application added without a description has nothing to score (and would waste a call).
    if (job.rawJD.trim() === '') throw new ConflictException('Paste the job description first');
    if (job.analysisStatus === 'DONE') {
      // Re-analysis costs money, so it's only allowed when it can change the answer: the
      // user has verified a skill the last analysis never saw.
      if ((await this.unscoredSkillIds(userId, job.analyzedSkillIds)).length === 0) {
        throw new ConflictException('Already scored against everything you have confirmed');
      }
    }
    await this.prisma.job.update({ where: { id }, data: { analysisStatus: 'PENDING', analysisError: null } });
    await this.queues.enqueueAnalysis(id, `manual-${Date.now()}`);
    return { queued: true };
  }

  // "Add a job" (docs/discovery.md §11): a posting Shortlist didn't find becomes a regular Job,
  // marked Interested (the user cared enough to add it) and scored at once. Deduplicated
  // like discovery: the same role already here as an alert summary gets this description
  // (the LinkedIn-alert case); any other match is a 409 carrying its id, so the app opens it.
  async add(userId: string, input: AddJobInput) {
    const hash = dedupeHash(input.company, input.title);
    const existing = await this.prisma.job.findUnique({
      where: { userId_dedupeHash: { userId, dedupeHash: hash } },
      select: { id: true, isPartial: true, status: true },
    });
    if (existing && !existing.isPartial) {
      throw new ConflictException({ message: 'This job is already in Shortlist', jobId: existing.id });
    }
    const scoring = { analysisStatus: 'PENDING' as const, analysisError: null };
    const job = existing
      ? await this.prisma.job.update({
          where: { id: existing.id },
          data: {
            rawJD: input.description,
            isPartial: false,
            ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
            ...(existing.status === 'DISCOVERED' ? { status: 'INTERESTED' as const } : {}),
            ...scoring,
          },
          select: { id: true },
        })
      : await this.prisma.job.create({
          data: {
            userId,
            title: input.title,
            company: input.company,
            location: input.location ?? null,
            sourceUrl: input.sourceUrl ?? null,
            source: 'manual',
            rawJD: input.description,
            dedupeHash: hash,
            status: 'INTERESTED',
            ...scoring,
          },
          select: { id: true },
        });
    // Best effort: if the queue is down, the nightly sweep scores it.
    await this.queues.enqueueAnalysis(job.id, `added-${Date.now()}`).catch(() => undefined);
    return { id: job.id, merged: Boolean(existing) };
  }

  // "Paste full description" (docs/email-alerts.md §10.5): an alert gave only a summary; the user pastes
  // the posting, and the job is scored again from the real text.
  async pasteDescription(userId: string, id: string, description: string) {
    const job = await this.prisma.job.findFirst({ where: { id, userId }, select: { isPartial: true } });
    if (!job) throw new NotFoundException('Job not found');
    if (!job.isPartial) throw new ConflictException('This job already has its full description');
    await this.prisma.job.update({
      where: { id },
      data: {
        rawJD: description,
        isPartial: false,
        analysisStatus: 'PENDING',
        analysisError: 'Description pasted — scoring again',
      },
    });
    // Best effort: if the queue is down, the nightly sweep scores it.
    await this.queues.enqueueAnalysis(id, `pasted-${Date.now()}`).catch(() => undefined);
    return this.get(userId, id);
  }

  // Skills with confirmed evidence that the job's last analysis never saw.
  private async unscoredSkillIds(userId: string, analyzed: string[]): Promise<string[]> {
    const verified = await this.prisma.skill.findMany({
      where: { userId, evidence: { some: { isVerified: true } } },
      select: { id: true },
    });
    const seen = new Set(analyzed);
    return verified.map((s) => s.id).filter((sid) => !seen.has(sid));
  }

  async get(userId: string, id: string) {
    const job = await this.prisma.job.findFirst({
      where: { id, userId },
      select: DETAIL_SELECT,
    });
    if (!job) throw new NotFoundException('Job not found');
    // The latest application to the same company through another job, if any.
    const key = normalizeCompany(job.company);
    const [applied, hidden, scored] = await Promise.all([
      applications(this.prisma, userId),
      this.prisma.hiddenCompany.findUnique({ where: { userId_key: { userId, key } }, select: { id: true } }),
      this.prisma.job.findUniqueOrThrow({ where: { id }, select: { analysisStatus: true, analyzedSkillIds: true } }),
    ]);
    const prior = applied.find((a) => a.id !== id && a.key === key);
    return {
      ...job,
      // Skills confirmed since this job was scored: "Score again" can count them (the same test
      // `analyze()` applies). A gap the user just filled says so (docs/web-design.md §8.4.8).
      unscoredSkillIds:
        scored.analysisStatus === 'DONE' ? await this.unscoredSkillIds(userId, scored.analyzedSkillIds) : [],
      // Set when the user hid this job's company, so the job screen can offer "Show again".
      hiddenCompanyId: hidden?.id ?? null,
      previousApplication: prior
        ? { id: prior.id, title: prior.title, status: prior.status, appliedAt: prior.appliedAt }
        : null,
    };
  }

  async update(userId: string, id: string, input: UpdateJobInput) {
    const cur = await this.prisma.job.findFirst({
      where: { id, userId },
      select: { appliedAt: true, interviewedAt: true },
    });
    if (!cur) throw new NotFoundException('Job not found');
    const s = input.status;
    const before = (stages: JobStatus[]) => stages.includes(s); // moved back before that point: an undo
    await this.prisma.job.update({
      where: { id },
      data: {
        status: s,
        // When the user applied: kept through later stages (a rejection doesn't move it),
        // set on the first stage after applying, cleared if they move it back before applying.
        appliedAt: PIPELINE.includes(s)
          ? (cur.appliedAt ?? new Date())
          : before(['DISCOVERED', 'INTERESTED'])
            ? null
            : undefined,
        // When it first reached an assessment, interview or offer (docs/web-design.md §8.4.6).
        interviewedAt: INTERVIEW_STAGES.includes(s)
          ? (cur.interviewedAt ?? new Date())
          : before(['DISCOVERED', 'INTERESTED', 'APPLIED'])
            ? null
            : undefined,
      },
    });
    return this.prisma.job.findUniqueOrThrow({ where: { id }, select: LIST_SELECT });
  }
}
