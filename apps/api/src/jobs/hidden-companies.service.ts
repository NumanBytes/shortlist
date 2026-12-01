import { Injectable, NotFoundException } from '@nestjs/common';
import { normalizeCompany } from '@shortlist/shared/node';
import { PrismaService } from '../prisma/prisma.service.js';
import { HIDEABLE } from './companies.js';

// "Hide this company" (docs/discovery.md §9.17). Hiding changes no job: the Jobs list leaves out
// the company's undecided jobs when it reads them, so showing the company again brings them
// straight back. The worker reads the same rows to skip the company's new postings.
@Injectable()
export class HiddenCompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  // Each hidden company, with how many undecided jobs it currently keeps out of the list.
  async list(userId: string) {
    const [hidden, undecided] = await Promise.all([
      this.prisma.hiddenCompany.findMany({
        where: { userId },
        select: { id: true, name: true, key: true, createdAt: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.job.groupBy({ by: ['company'], where: { userId, status: { in: HIDEABLE } }, _count: true }),
    ]);
    const perKey = new Map<string, number>();
    for (const row of undecided) {
      const key = normalizeCompany(row.company);
      perKey.set(key, (perKey.get(key) ?? 0) + row._count);
    }
    return hidden.map(({ key, ...h }) => ({ ...h, hiddenJobs: perKey.get(key) ?? 0 }));
  }

  // Idempotent: hiding a company that's already hidden (under any spelling) returns the row.
  async hide(userId: string, company: string) {
    const key = normalizeCompany(company);
    return this.prisma.hiddenCompany.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, name: company },
      update: {},
      select: { id: true, name: true, createdAt: true },
    });
  }

  async unhide(userId: string, id: string) {
    const { count } = await this.prisma.hiddenCompany.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException('Hidden company not found');
  }
}
