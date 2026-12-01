import {
  aboutYears,
  ApplicationAnswersSchema,
  applyRoute,
  buildApplicationKit,
  joinNames,
  LINKEDIN_NOTE_LIMIT,
  type KitInput,
} from './application-kit.js';

const now = new Date('2026-12-01T00:00:00Z');
type Ev = KitInput['skills'][number]['evidence'][number];
const ev = (over: Partial<Ev> = {}): Ev => ({
  isVerified: true,
  context: 'COMMERCIAL',
  depth: 'PRODUCTION',
  whatIDid: 'Built the onboarding flow used by 40k customers',
  workExperienceId: 'r1',
  lastUsed: '2026-10-01',
  ...over,
});

const base = (over: Partial<KitInput> = {}): KitInput => ({
  job: {
    title: 'Frontend Engineer',
    company: 'Acme',
    rawJD: 'Build the web app. Apply on our careers page.',
    sourceUrl: 'https://acme.example/jobs/1',
    appliedAt: null,
    requirements: [
      { skillName: 'React.js', importance: 'REQUIRED', matchedSkillIds: ['react'] },
      { skillName: 'TypeScript', importance: 'REQUIRED', matchedSkillIds: ['ts'] },
      { skillName: 'GraphQL', importance: 'PREFERRED', matchedSkillIds: ['gql'] },
      { skillName: 'Azure', importance: 'BONUS', matchedSkillIds: ['azure'] },
      { skillName: 'Docker', importance: 'BONUS', matchedSkillIds: ['docker'] },
    ],
  },
  profile: {
    name: 'Ayesha Khan',
    email: 'ayesha@example.com',
    phone: null,
    location: 'Lahore, Pakistan',
    linkedinUrl: 'https://linkedin.com/in/ayesha',
    githubUrl: null,
  },
  roles: [
    { id: 'r1', title: 'Software Engineer', company: 'Northwind', startDate: '2024-06-01', endDate: null },
    { id: 'r0', title: 'Intern', company: 'Contoso', startDate: '2023-06-01', endDate: '2023-12-01' },
  ],
  education: [{ degree: 'BS Computer Science', institution: 'FAST', endYear: 2024 }],
  skills: [
    { id: 'react', name: 'React', evidence: [ev()] },
    { id: 'ts', name: 'TypeScript', evidence: [ev({ whatIDid: 'Moved the app to TypeScript' })] },
    { id: 'gql', name: 'GraphQL', evidence: [ev({ context: 'PERSONAL', workExperienceId: null })] },
    { id: 'azure', name: 'Azure', evidence: [ev()] },
    { id: 'docker', name: 'Docker', evidence: [ev({ isVerified: false })] },
  ],
  neverClaims: [{ term: 'Azure', scope: 'ANYWHERE' }],
  answers: null,
  now,
  ...over,
});

describe('buildApplicationKit', () => {
  it('names only confirmed skills the job asks for, paid work kept apart from own projects', () => {
    const kit = buildApplicationKit(base());
    const cover = kit.messages.find((m) => m.id === 'cover')!.text;
    expect(cover).toContain("In paid work I've used React and TypeScript, which this role asks for.");
    expect(cover).toContain("I've also built with GraphQL in my own projects.");
    expect(cover).not.toMatch(/Docker/); // not confirmed
    expect(cover).not.toMatch(/Azure/); // on the never-claim list, even though confirmed
    expect(kit.skillYears).toEqual([
      { skill: 'React', text: 'About 2.5 years in paid work' },
      { skill: 'TypeScript', text: 'About 2.5 years in paid work' },
      { skill: 'GraphQL', text: 'In my own projects' },
    ]);
  });

  it('quotes one thing the user did in their own words, and says where they work now', () => {
    const cover = buildApplicationKit(base()).messages[0]!.text;
    expect(cover).toContain('One example of my work: Built the onboarding flow used by 40k customers.');
    expect(cover).toContain(
      'I have about 3 years of paid experience, most recently as a Software Engineer at Northwind.',
    );
    expect(cover).toMatch(/^Dear Acme hiring team,/);
    expect(cover).toMatch(/Best regards,\nAyesha Khan\nayesha@example\.com\nhttps:\/\/linkedin\.com\/in\/ayesha$/);
  });

  it('never names a paid-work-only false claim as paid work, nor as a project it was not', () => {
    const kit = buildApplicationKit(base({ neverClaims: [{ term: 'React', scope: 'PAID_WORK' }] }));
    expect(kit.messages[0]!.text).not.toMatch(/React/);
    expect(kit.skillYears.map((s) => s.skill)).not.toContain('React');
  });

  it('lists the form answers, computed first, then the saved ones (missing ones to add)', () => {
    const kit = buildApplicationKit(
      base({
        answers: {
          noticePeriod: 'One month',
          earliestStart: null,
          expectedSalary: 'PKR 350,000 a month',
          currentSalary: null,
          workAuthorization: null,
          relocation: null,
          whyLooking: null,
        },
      }),
    );
    expect(kit.facts.slice(0, 5)).toEqual([
      { label: 'Experience', value: 'About 3 years of paid work' },
      { label: 'Current role', value: 'Software Engineer, Northwind' },
      { label: 'Location', value: 'Lahore, Pakistan' },
      { label: 'Education', value: 'BS Computer Science, FAST (2024)' },
      { label: 'Email', value: 'ayesha@example.com' },
    ]);
    expect(kit.facts.find((f) => f.key === 'noticePeriod')).toMatchObject({ value: 'One month' });
    expect(kit.facts.find((f) => f.key === 'earliestStart')).toMatchObject({ value: null });
    expect(kit.facts.some((f) => f.label === 'Phone')).toBe(false); // not set: left out
  });

  it('keeps the LinkedIn note under its limit and dates the follow-up', () => {
    const long = base();
    long.job.title = 'Senior Frontend Engineer, Payments and Checkout Experience (Remote, Europe time zones)';
    long.job.company = 'An Extremely Long Company Name That Keeps Going International Holdings';
    long.job.appliedAt = '2026-11-20T10:00:00Z';
    const kit = buildApplicationKit(long);
    expect(kit.messages.find((m) => m.id === 'linkedin')!.text.length).toBeLessThanOrEqual(LINKEDIN_NOTE_LIMIT);
    expect(kit.messages.find((m) => m.id === 'follow-up')!.text).toContain('role on 20 November and wanted');
  });

  it('still writes a plain note for someone with nothing confirmed yet', () => {
    const kit = buildApplicationKit(base({ skills: [], roles: [] }));
    expect(kit.messages[0]!.text).toBe(
      "Dear Acme hiring team,\n\nI'm applying for the Frontend Engineer role.\n\nMy resume is attached. I'd welcome the chance to talk.\n\nBest regards,\nAyesha Khan\nayesha@example.com\nhttps://linkedin.com/in/ayesha",
    );
    expect(kit.skillYears).toEqual([]);
  });
});

describe('applyRoute', () => {
  it('applies by email when the posting gives an address, skipping no-reply ones', () => {
    expect(applyRoute('Questions: noreply@acme.com. Send your CV to Jobs@Acme.com.', 'https://x')).toEqual({
      kind: 'email',
      email: 'jobs@acme.com',
      others: [],
    });
  });
  it('otherwise the posting page, or nothing', () => {
    expect(applyRoute('Apply online.', 'https://acme.example/1')).toEqual({
      kind: 'site',
      url: 'https://acme.example/1',
    });
    expect(applyRoute('', null)).toEqual({ kind: 'none' });
  });
});

describe('helpers', () => {
  it('rounds years to halves', () => {
    expect(aboutYears(0.3)).toBe('under a year');
    expect(aboutYears(1.1)).toBe('about 1 year');
    expect(aboutYears(2.4)).toBe('about 2.5 years');
  });
  it('joins names in English', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });
  it('saves answers trimmed, empty text as cleared, and refuses unknown fields', () => {
    expect(ApplicationAnswersSchema.parse({ noticePeriod: '  One month ', relocation: '' })).toEqual({
      noticePeriod: 'One month',
      relocation: null,
    });
    expect(ApplicationAnswersSchema.safeParse({ salary: 'x' }).success).toBe(false);
  });
});
