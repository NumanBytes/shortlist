import { createTestApp, type TestApp, type TestUser } from './helpers.js';

// Finding jobs faster (docs/web-design.md §8.4.5, docs/discovery.md §9.17): search and filters
// on the list and its counts, hidden companies, and "applied here before".
describe('Search, filters and hidden companies (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  const job = (who: TestUser, over: Record<string, unknown> = {}) =>
    t.prisma.job.create({
      data: {
        userId: who.user.id,
        title: 'Frontend Engineer',
        company: 'Acme',
        rawJD: 'Build things in React.',
        dedupeHash: crypto.randomUUID(),
        ...over,
      },
    });
  const titles = async (who: TestUser, query = '') => {
    const res = await t.http().get(`/api/v1/jobs?sort=recent${query}`).set(who.auth).expect(200);
    return (res.body as { title: string }[]).map((j) => j.title).sort();
  };

  describe('search and filters', () => {
    let me: TestUser;
    beforeAll(async () => {
      me = await t.register();
      await job(me, { title: 'React Developer', company: 'Acme', location: 'Lahore', workMode: 'ONSITE' });
      await job(me, {
        title: 'Node Engineer',
        company: 'Beta Labs',
        location: 'Remote',
        workMode: 'REMOTE',
        salary: '$4,000 a month',
      });
      await job(me, {
        title: 'Old Remote Role',
        company: 'Gamma',
        workMode: 'REMOTE',
        salary: '',
        discoveredAt: new Date(Date.now() - 10 * 86_400_000),
      });
    });

    it('searches title, company and location, every word', async () => {
      expect(await titles(me, '&q=react')).toEqual(['React Developer']);
      expect(await titles(me, '&q=BETA')).toEqual(['Node Engineer']);
      expect(await titles(me, '&q=lahore%20react')).toEqual(['React Developer']);
      expect(await titles(me, '&q=lahore%20node')).toEqual([]);
    });

    it('filters by work mode, listed salary and when the job was found', async () => {
      expect(await titles(me, '&workMode=REMOTE')).toEqual(['Node Engineer', 'Old Remote Role']);
      // An empty salary string is not a listed salary.
      expect(await titles(me, '&salary=listed')).toEqual(['Node Engineer']);
      expect(await titles(me, '&found=7d')).toEqual(['Node Engineer', 'React Developer']);
      expect(await titles(me, '&workMode=REMOTE&found=7d')).toEqual(['Node Engineer']);
    });

    it('applies the same filters to the tab counts', async () => {
      const all = await t.http().get('/api/v1/jobs/counts').set(me.auth).expect(200);
      expect(all.body).toEqual({ DISCOVERED: 3 });
      const remote = await t.http().get('/api/v1/jobs/counts?workMode=REMOTE&q=node').set(me.auth).expect(200);
      expect(remote.body).toEqual({ DISCOVERED: 1 });
    });

    it('rejects unknown values and fields', async () => {
      await t.http().get('/api/v1/jobs?workMode=MARS').set(me.auth).expect(400);
      await t.http().get('/api/v1/jobs?found=2d').set(me.auth).expect(400);
      await t.http().get('/api/v1/jobs/counts?colour=red').set(me.auth).expect(400);
      await t
        .http()
        .get(`/api/v1/jobs?q=${'x'.repeat(101)}`)
        .set(me.auth)
        .expect(400);
    });
  });

  describe('hidden companies', () => {
    it('keeps undecided jobs from a hidden company out of the lists, and brings them back', async () => {
      const me = await t.register();
      await job(me, { title: 'New at Acme', company: 'Acme Inc.' });
      await job(me, { title: 'Starred at Acme', company: 'ACME', status: 'INTERESTED' });
      await job(me, { title: 'Applied at Acme', company: 'Acme', status: 'APPLIED' });
      await job(me, { title: 'Elsewhere', company: 'Beta' });

      const hidden = await t.http().post('/api/v1/hidden-companies').set(me.auth).send({ company: 'acme' }).expect(201);
      // Hiding it again, under another spelling, is the same row.
      const again = await t
        .http()
        .post('/api/v1/hidden-companies')
        .set(me.auth)
        .send({ company: 'Acme Inc.' })
        .expect(201);
      expect(again.body.id).toBe(hidden.body.id);

      expect(await titles(me)).toEqual(['Applied at Acme', 'Elsewhere']);
      const counts = await t.http().get('/api/v1/jobs/counts').set(me.auth).expect(200);
      expect(counts.body).toEqual({ DISCOVERED: 1, APPLIED: 1 });

      const list = await t.http().get('/api/v1/hidden-companies').set(me.auth).expect(200);
      expect(list.body).toEqual([expect.objectContaining({ id: hidden.body.id, name: 'acme', hiddenJobs: 2 })]);

      await t.http().delete(`/api/v1/hidden-companies/${hidden.body.id}`).set(me.auth).expect(204);
      expect(await titles(me)).toEqual(['Applied at Acme', 'Elsewhere', 'New at Acme', 'Starred at Acme']);
    });

    it("says on the job itself that its company is hidden, and never touches another user's", async () => {
      const me = await t.register();
      const other = await t.register();
      const mine = await job(me, { company: 'Acme' });
      const theirs = await job(other, { company: 'Acme', title: 'Theirs' });
      const hidden = await t.http().post('/api/v1/hidden-companies').set(me.auth).send({ company: 'Acme' }).expect(201);

      const detail = await t.http().get(`/api/v1/jobs/${mine.id}`).set(me.auth).expect(200);
      expect(detail.body.hiddenCompanyId).toBe(hidden.body.id);
      expect(await titles(other)).toEqual(['Theirs']);
      expect((await t.http().get(`/api/v1/jobs/${theirs.id}`).set(other.auth).expect(200)).body.hiddenCompanyId).toBe(
        null,
      );
      // Another user's hidden company is a 404, never a 403.
      await t.http().delete(`/api/v1/hidden-companies/${hidden.body.id}`).set(other.auth).expect(404);
      await t.http().post('/api/v1/hidden-companies').set(me.auth).send({ company: '' }).expect(400);
      await t
        .http()
        .post('/api/v1/hidden-companies')
        .set(me.auth)
        .send({ company: 'Acme', userId: other.user.id })
        .expect(400);
    });
  });

  describe('applied here before', () => {
    it('flags undecided jobs from a company the user applied to, and names that application', async () => {
      const me = await t.register();
      const applied = await job(me, {
        title: 'Backend Engineer',
        company: 'Acme Ltd',
        status: 'REJECTED',
        appliedAt: new Date('2026-11-02'),
      });
      const fresh = await job(me, { title: 'Frontend Engineer', company: 'ACME' });
      await job(me, { title: 'Unrelated', company: 'Beta' });

      const res = await t.http().get('/api/v1/jobs?sort=recent').set(me.auth).expect(200);
      const flag = Object.fromEntries(
        (res.body as { title: string; appliedBefore: boolean }[]).map((j) => [j.title, j.appliedBefore]),
      );
      // The application itself isn't "applied before": it is the application.
      expect(flag).toEqual({ 'Backend Engineer': false, 'Frontend Engineer': true, Unrelated: false });

      const detail = await t.http().get(`/api/v1/jobs/${fresh.id}`).set(me.auth).expect(200);
      expect(detail.body.previousApplication).toEqual({
        id: applied.id,
        title: 'Backend Engineer',
        status: 'REJECTED',
        appliedAt: '2026-11-02T00:00:00.000Z',
      });
      const own = await t.http().get(`/api/v1/jobs/${applied.id}`).set(me.auth).expect(200);
      expect(own.body.previousApplication).toBeNull();
    });
  });
});
