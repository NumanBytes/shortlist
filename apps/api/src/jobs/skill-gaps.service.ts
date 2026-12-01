import { Injectable } from '@nestjs/common';
import { normalizeSkillName } from '@shortlist/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { HIDEABLE, hiddenCompanyNames, notHidden } from './companies.js';

// How many jobs each row names; the count covers all of them.
const JOBS_SHOWN = 5;

export interface SkillGapSummary {
  name: string;
  jobCount: number;
  blocking: number;
  jobs: { id: string; title: string; company: string }[];
  skillId: string | null;
  confirmed: number;
  unconfirmed: number;
}

// "Skills your jobs ask for" (docs/web-design.md §8.4.8): the skills missing from the user's
// open jobs (New and Interested, hidden companies left out), most-asked first, each joined to
// the user's own skill of that name, if any, with how much of its evidence is confirmed. It
// answers "what would one more line of evidence get me?". Names match by `normalizeSkillName()`, so
// "Node.js" in a job finds "NodeJS" in the user's skills.
@Injectable()
export class SkillGapsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<SkillGapSummary[]> {
    const hidden = await hiddenCompanyNames(this.prisma, userId);
    const [gaps, skills] = await Promise.all([
      this.prisma.skillGap.findMany({
        where: { jobMatch: { job: { userId, status: { in: HIDEABLE }, ...notHidden(hidden) } } },
        select: {
          skillName: true,
          severity: true,
          jobMatch: { select: { overallScore: true, job: { select: { id: true, title: true, company: true } } } },
        },
      }),
      this.prisma.skill.findMany({
        where: { userId },
        select: { id: true, name: true, evidence: { select: { isVerified: true } } },
      }),
    ]);

    const byKey = new Map<
      string,
      {
        names: Map<string, number>;
        blocking: Set<string>;
        jobs: Map<string, { score: number; job: SkillGapSummary['jobs'][number] }>;
      }
    >();
    for (const g of gaps) {
      const key = normalizeSkillName(g.skillName);
      if (!key) continue;
      const row = byKey.get(key) ?? { names: new Map(), blocking: new Set(), jobs: new Map() };
      byKey.set(key, row);
      row.names.set(g.skillName, (row.names.get(g.skillName) ?? 0) + 1);
      const { job, overallScore } = g.jobMatch;
      row.jobs.set(job.id, { score: overallScore, job });
      if (g.severity === 'BLOCKING') row.blocking.add(job.id);
    }

    const mine = new Map(skills.map((s) => [normalizeSkillName(s.name), s]));
    return [...byKey.entries()]
      .map(([key, row]) => {
        const skill = mine.get(key);
        const confirmed = skill?.evidence.filter((e) => e.isVerified).length ?? 0;
        return {
          // The spelling most jobs use, or the user's own when they have the skill.
          name: skill?.name ?? [...row.names.entries()].sort((a, b) => b[1] - a[1])[0]![0],
          jobCount: row.jobs.size,
          blocking: row.blocking.size,
          jobs: [...row.jobs.values()]
            .sort((a, b) => b.score - a.score)
            .slice(0, JOBS_SHOWN)
            .map((j) => j.job),
          skillId: skill?.id ?? null,
          confirmed,
          unconfirmed: (skill?.evidence.length ?? 0) - confirmed,
        };
      })
      .sort((a, b) => b.jobCount - a.jobCount || b.blocking - a.blocking || a.name.localeCompare(b.name));
  }
}
