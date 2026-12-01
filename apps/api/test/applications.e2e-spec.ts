import { createTestApp, type TestApp, type TestUser } from './helpers.js';

// The Applications screen (docs/web-design.md §8.4.6): every application with no list limit,
// adding one made elsewhere, and when an application first reached an interview.
describe('Applications (e2e)', () => {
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
  const today = new Date().toISOString().slice(0, 10);
  const move = (who: TestUser, id: string, status: string) =>
    t.http().patch(`/api/v1/jobs/${id}`).set(who.auth).send({ status }).expect(200);
  const row = (id: string) =>
    t.prisma.job.findUniqueOrThrow({ where: { id }, select: { appliedAt: true, interviewedAt: true, status: true } });

  it("lists only the caller's applications, newest application first", async () => {
    const me = await t.register();
    const other = await t.register();
    await job(me, { title: 'Older', status: 'APPLIED', appliedAt: new Date('2026-10-01') });
    await job(me, { title: 'Newer', status: 'REJECTED', appliedAt: new Date('2026-11-01') });
    await job(me, { title: 'Not applied', status: 'INTERESTED' });
    await job(other, { title: 'Theirs', status: 'APPLIED' });
    const res = await t.http().get('/api/v1/applications').set(me.auth).expect(200);
    expect(res.body.map((a: { title: string }) => a.title)).toEqual(['Newer', 'Older']);
    expect(res.body[0]).toHaveProperty('interviewedAt', null);
    expect(res.body[0]).not.toHaveProperty('rawJD');
  });

  it('remembers an interview through a rejection, and forgets it on an undo', async () => {
    const me = await t.register();
    const j = await job(me, { status: 'INTERESTED' });
    await move(me, j.id, 'APPLIED');
    const applied = (await row(j.id)).appliedAt;
    expect(applied).not.toBeNull();

    await move(me, j.id, 'INTERVIEWING');
    const interviewed = (await row(j.id)).interviewedAt;
    expect(interviewed).not.toBeNull();
    await move(me, j.id, 'REJECTED');
    // A later stage keeps both dates.
    expect(await row(j.id)).toMatchObject({ status: 'REJECTED', appliedAt: applied, interviewedAt: interviewed });

    // Back before the interview (an undo): the interview date goes, the application date stays.
    await move(me, j.id, 'APPLIED');
    expect(await row(j.id)).toMatchObject({ appliedAt: applied, interviewedAt: null });
    await move(me, j.id, 'INTERESTED');
    expect(await row(j.id)).toMatchObject({ appliedAt: null, interviewedAt: null });
  });

  it('dates an application moved straight to an interview', async () => {
    const me = await t.register();
    const j = await job(me, { status: 'INTERESTED' });
    await move(me, j.id, 'ASSESSMENT');
    const r = await row(j.id);
    expect(r.appliedAt).not.toBeNull();
    expect(r.interviewedAt).not.toBeNull();
  });

  describe('adding one made elsewhere', () => {
    it('without a description: tracked, never scored, nothing queued', async () => {
      const me = await t.register();
      const res = await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ title: 'Platform Engineer', company: 'Gamma', appliedOn: '2026-11-15', stage: 'INTERVIEWING' })
        .expect(201);
      expect(res.body.merged).toBe(false);
      const j = await t.prisma.job.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(j).toMatchObject({
        status: 'INTERVIEWING',
        source: 'manual',
        analysisStatus: 'NONE',
        isPartial: true,
        rawJD: '',
        appliedAt: new Date('2026-11-15T12:00:00Z'),
        interviewedAt: new Date('2026-11-15T12:00:00Z'),
      });
      // Nothing to score: asking for a score is refused, not paid for.
      await t.http().post(`/api/v1/jobs/${j.id}/analyze`).set(me.auth).expect(409);
    });

    it('with a description: scored like any added job', async () => {
      const me = await t.register();
      const res = await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ title: 'Data Engineer', company: 'Delta', appliedOn: today, description: 'x'.repeat(250) })
        .expect(201);
      const j = await t.prisma.job.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(j).toMatchObject({ status: 'APPLIED', analysisStatus: 'PENDING', isPartial: false, interviewedAt: null });
    });

    it('turns a job Shortlist already has into the application, and refuses a second copy', async () => {
      const me = await t.register();
      const existing = await job(me, { title: 'Frontend Engineer', company: 'Acme Inc.', status: 'DISCOVERED' });
      // The same company and title, spelled differently, find the same job (dedupe hash).
      const { dedupeHash } = await import('@shortlist/shared/node');
      await t.prisma.job.update({
        where: { id: existing.id },
        data: { dedupeHash: dedupeHash('Acme Inc.', 'Frontend Engineer') },
      });

      const res = await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ title: 'frontend engineer', company: 'ACME', appliedOn: today })
        .expect(201);
      expect(res.body).toEqual({ id: existing.id, merged: true });
      expect((await row(existing.id)).status).toBe('APPLIED');

      const again = await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ title: 'Frontend Engineer', company: 'Acme', appliedOn: today })
        .expect(409);
      expect(again.body.jobId).toBe(existing.id);
    });

    it('rejects a future date, a short description and unknown fields', async () => {
      const me = await t.register();
      const base = { title: 'Dev', company: 'Epsilon', appliedOn: today };
      await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ ...base, appliedOn: '2099-01-01' })
        .expect(400);
      await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ ...base, description: 'too short' })
        .expect(400);
      await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ ...base, stage: 'DISCOVERED' })
        .expect(400);
      await t
        .http()
        .post('/api/v1/applications')
        .set(me.auth)
        .send({ ...base, userId: me.user.id })
        .expect(400);
      await t.http().get('/api/v1/applications').expect(401);
    });
  });
});
