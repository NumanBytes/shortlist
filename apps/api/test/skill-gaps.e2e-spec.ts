import { createTestApp, type TestApp, type TestUser } from './helpers.js';

// "Skills your jobs ask for" (docs/web-design.md §8.4.8): gaps across the caller's open jobs,
// most-asked first, joined to the caller's own skill whatever its spelling.
describe('Skill gaps (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  const job = (
    who: TestUser,
    title: string,
    score: number,
    gaps: [string, 'BLOCKING' | 'MODERATE' | 'MINOR'][],
    over = {},
  ) =>
    t.prisma.job.create({
      data: {
        userId: who.user.id,
        title,
        company: `${title} Co`,
        rawJD: 'x',
        dedupeHash: crypto.randomUUID(),
        ...over,
        match: {
          create: {
            overallScore: score,
            commercialScore: score,
            verdict: 'STRETCH',
            gaps: { create: gaps.map(([skillName, severity]) => ({ skillName, severity })) },
          },
        },
      },
    });

  it('counts open jobs per missing skill, best match first, and finds the skill however it is spelled', async () => {
    const me = await t.register();
    const other = await t.register();
    await job(me, 'A', 60, [
      ['Node.js', 'BLOCKING'],
      ['GraphQL', 'MINOR'],
    ]);
    await job(me, 'B', 80, [['NodeJS', 'MODERATE']], { status: 'INTERESTED' });
    await job(me, 'C', 70, [['node.js', 'MODERATE']]);
    await job(me, 'Applied', 90, [['Docker', 'MODERATE']], { status: 'APPLIED' }); // not open
    await job(other, 'Theirs', 99, [['Kubernetes', 'BLOCKING']]);
    const skill = await t.prisma.skill.create({ data: { userId: me.user.id, name: 'Node JS', category: 'FRAMEWORK' } });
    await t.prisma.skillEvidence.create({
      data: {
        skillId: skill.id,
        whatIDid: 'Wrote an API.',
        context: 'COMMERCIAL',
        depth: 'WORKING',
        lastUsed: new Date(),
      },
    });

    const res = await t.http().get('/api/v1/skill-gaps').set(me.auth).expect(200);
    expect(res.body).toEqual([
      {
        name: 'Node JS',
        jobCount: 3,
        blocking: 1,
        jobs: [
          expect.objectContaining({ title: 'B' }),
          expect.objectContaining({ title: 'C' }),
          expect.objectContaining({ title: 'A' }),
        ],
        skillId: skill.id,
        confirmed: 0,
        unconfirmed: 1,
      },
      {
        name: 'GraphQL',
        jobCount: 1,
        blocking: 0,
        jobs: [expect.objectContaining({ title: 'A' })],
        skillId: null,
        confirmed: 0,
        unconfirmed: 0,
      },
    ]);
  });

  it('leaves out hidden companies', async () => {
    const me = await t.register();
    await job(me, 'Hidden', 60, [['Rust', 'MODERATE']]);
    await t.http().post('/api/v1/hidden-companies').set(me.auth).send({ company: 'Hidden Co' }).expect(201);
    const res = await t.http().get('/api/v1/skill-gaps').set(me.auth).expect(200);
    expect(res.body).toEqual([]);
    await t.http().get('/api/v1/skill-gaps').expect(401);
  });

  // A gap the user just filled: the job's page offers "Score again" (docs/web-design.md §8.4.8).
  it('names on a job the skills confirmed since it was scored', async () => {
    const me = await t.register();
    const skill = (name: string, isVerified: boolean) =>
      t.prisma.skill.create({
        data: {
          userId: me.user.id,
          name,
          category: 'TOOL',
          evidence: {
            create: { whatIDid: 'Used it.', context: 'COMMERCIAL', depth: 'WORKING', lastUsed: new Date(), isVerified },
          },
        },
      });
    const seen = await skill('React', true);
    const fresh = await skill('GraphQL', true);
    await skill('Docker', false); // unconfirmed: can't count
    const j = await job(me, 'Scored', 60, [['GraphQL', 'MODERATE']], {
      analysisStatus: 'DONE',
      analyzedSkillIds: [seen.id],
    });
    const res = await t.http().get(`/api/v1/jobs/${j.id}`).set(me.auth).expect(200);
    expect(res.body.unscoredSkillIds).toEqual([fresh.id]);
  });
});
