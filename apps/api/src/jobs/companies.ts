import type { JobStatus, Prisma } from '@shortlist/db';
import { normalizeCompany } from '@shortlist/shared/node';
import type { PrismaService } from '../prisma/prisma.service.js';

// Company-level facts about a user's jobs (docs/discovery.md §9.17). Companies are compared
// by normalizeCompany(), the same key dedupe uses, so "Acme Inc." and "ACME" are one company.

// A hidden company's jobs leave only the lists of jobs still to decide on. Anything the user
// has acted on (applied, skipped, rejected …) stays where they put it.
export const HIDEABLE: JobStatus[] = ['DISCOVERED', 'INTERESTED'];

// Stages that mean "I applied there".
export const PIPELINE: JobStatus[] = ['APPLIED', 'ASSESSMENT', 'INTERVIEWING', 'OFFER', 'REJECTED', 'WITHDRAWN'];

// The exact company strings, among the user's undecided jobs, that belong to a hidden company.
// Matching on the normalized key happens here, in code, because the key isn't stored on Job;
// the result is an exact-match list Postgres can filter on. A user has at most a few hundred
// distinct companies, so this stays one small query.
export async function hiddenCompanyNames(prisma: PrismaService, userId: string): Promise<string[]> {
  const hidden = await prisma.hiddenCompany.findMany({ where: { userId }, select: { key: true } });
  if (hidden.length === 0) return [];
  const keys = new Set(hidden.map((h) => h.key));
  const companies = await prisma.job.findMany({
    where: { userId, status: { in: HIDEABLE } },
    select: { company: true },
    distinct: ['company'],
  });
  return companies.map((c) => c.company).filter((name) => keys.has(normalizeCompany(name)));
}

// Leaves out undecided jobs from hidden companies.
export function notHidden(names: string[]): Prisma.JobWhereInput {
  return names.length ? { NOT: { status: { in: HIDEABLE }, company: { in: names } } } : {};
}

// The user's applications (any pipeline stage), newest first, for "Applied here before".
export async function applications(prisma: PrismaService, userId: string) {
  const jobs = await prisma.job.findMany({
    where: { userId, status: { in: PIPELINE } },
    select: { id: true, title: true, company: true, status: true, appliedAt: true },
    orderBy: [{ appliedAt: { sort: 'desc', nulls: 'last' } }, { discoveredAt: 'desc' }],
  });
  return jobs.map((j) => ({ ...j, key: normalizeCompany(j.company) }));
}
