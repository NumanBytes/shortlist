import { createTestApp, type TestApp } from './helpers.js';

// Saved answers for application forms (docs/resume.md §13.5): the user's own words, one row
// each, kept between saves field by field.
describe('Application answers (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it('starts empty, saves field by field, clears with empty text, and stays the caller’s own', async () => {
    const me = await t.register();
    const other = await t.register();
    const empty = await t.http().get('/api/v1/application-answers').set(me.auth).expect(200);
    expect(empty.body).toEqual({
      noticePeriod: null,
      earliestStart: null,
      expectedSalary: null,
      currentSalary: null,
      workAuthorization: null,
      relocation: null,
      whyLooking: null,
    });

    await t
      .http()
      .put('/api/v1/application-answers')
      .set(me.auth)
      .send({ noticePeriod: ' One month ', expectedSalary: 'PKR 350,000' })
      .expect(200);
    const saved = await t
      .http()
      .put('/api/v1/application-answers')
      .set(me.auth)
      .send({ expectedSalary: '', relocation: 'Open to Karachi' })
      .expect(200);
    expect(saved.body).toMatchObject({
      noticePeriod: 'One month',
      expectedSalary: null,
      relocation: 'Open to Karachi',
    });

    const theirs = await t.http().get('/api/v1/application-answers').set(other.auth).expect(200);
    expect(theirs.body.noticePeriod).toBeNull();

    const exported = await t.http().get('/api/v1/account/export').set(me.auth).expect(200);
    expect(exported.body.account.applicationAnswers).toMatchObject({ noticePeriod: 'One month' });
  });

  it('refuses unknown fields, over-long answers and anonymous calls', async () => {
    const me = await t.register();
    await t.http().put('/api/v1/application-answers').set(me.auth).send({ userId: me.user.id }).expect(400);
    await t
      .http()
      .put('/api/v1/application-answers')
      .set(me.auth)
      .send({ whyLooking: 'x'.repeat(501) })
      .expect(400);
    await t.http().get('/api/v1/application-answers').expect(401);
  });
});
