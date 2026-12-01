import { ConflictException, Injectable } from '@nestjs/common';
import type { JobStatus } from '@shortlist/db';
import { INTERVIEW_STAGES, PIPELINE_STAGES, type AddApplicationData } from '@shortlist/shared';
import { dedupeHash } from '@shortlist/shared/node';
import { PrismaService } from '../prisma/prisma.service.js';
import { JobQueues } from '../queue/job-queues.js';
import { LIST_SELECT } from './jobs.service.js';

const PIPELINE = PIPELINE_STAGES as readonly JobStatus[];

// The Applications screen (docs/web-design.md §8.4.6): every job the user applied to, with no
// list limit — the stats are only honest over all of them.
@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: JobQueues,
  ) {}

  list(userId: string) {
    return this.prisma.job.findMany({
      where: { userId, status: { in: [...PIPELINE] } },
      select: { ...LIST_SELECT, interviewedAt: true },
      orderBy: [{ appliedAt: { sort: 'desc', nulls: 'last' } }, { discoveredAt: 'desc' }],
    });
  }

  // An application made outside Shortlist. If Shortlist already has the job (same company and
  // title), that job becomes the application instead of a duplicate; if it's already an
  // application, that's a 409 naming it.
  async add(userId: string, input: AddApplicationData) {
    const appliedAt = new Date(`${input.appliedOn}T12:00:00Z`); // midday: the same day in every zone
    const interviewedAt = INTERVIEW_STAGES.includes(input.stage) ? appliedAt : null;
    const hash = dedupeHash(input.company, input.title);
    const existing = await this.prisma.job.findUnique({
      where: { userId_dedupeHash: { userId, dedupeHash: hash } },
      select: { id: true, status: true, isPartial: true },
    });
    if (existing && PIPELINE.includes(existing.status)) {
      throw new ConflictException({ message: 'You already have this application', jobId: existing.id });
    }
    const describe = input.description
      ? { rawJD: input.description, isPartial: false, analysisStatus: 'PENDING' as const, analysisError: null }
      : null;
    const job = existing
      ? await this.prisma.job.update({
          where: { id: existing.id },
          data: {
            status: input.stage,
            appliedAt,
            interviewedAt,
            ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
            // A description fills in a job that only had an alert's summary; a full one stays.
            ...(describe && existing.isPartial ? describe : {}),
          },
          select: { id: true, analysisStatus: true },
        })
      : await this.prisma.job.create({
          data: {
            userId,
            title: input.title,
            company: input.company,
            location: input.location ?? null,
            sourceUrl: input.sourceUrl ?? null,
            source: 'manual',
            dedupeHash: hash,
            status: input.stage,
            appliedAt,
            interviewedAt,
            // No description, nothing to score: NONE keeps it out of the nightly sweep, so it
            // costs nothing. Pasting one later scores it like an alert job.
            ...(describe ?? { rawJD: '', isPartial: true, analysisStatus: 'NONE' as const, analysisError: null }),
          },
          select: { id: true, analysisStatus: true },
        });
    if (describe && job.analysisStatus === 'PENDING') {
      // Best effort: if the queue is down, the nightly sweep scores it.
      await this.queues.enqueueAnalysis(job.id, `application-${Date.now()}`).catch(() => undefined);
    }
    return { id: job.id, merged: Boolean(existing) };
  }
}
