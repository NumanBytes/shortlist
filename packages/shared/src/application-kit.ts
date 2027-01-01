import { z } from 'zod';
import { mentionsTerm } from './resume.js';
import { commercialYears, normalizeSkillName } from './scoring.js';

// The application kit (docs/resume.md §13.5): per job, everything the user needs to apply
// themselves — how to apply, the answers application forms ask for, and drafted messages.
// Built by code from the user's own confirmed data, never by a model, so it is free and can't
// claim anything the user hasn't confirmed. Shortlist prepares; the user sends (docs/product.md §1.2).

// ── Saved answers ────────────────────────────────────────────────────────────
// Written once by the user, copied into each form. Empty text clears a field.
const answer = z
  .string()
  .trim()
  .max(500, 'Keep it under 500 characters')
  .transform((s) => (s === '' ? null : s))
  .nullable()
  .optional();

export const APPLICATION_ANSWER_FIELDS = [
  { key: 'noticePeriod', label: 'Notice period', placeholder: 'e.g. One month' },
  { key: 'earliestStart', label: 'Earliest start', placeholder: 'e.g. Two weeks after an offer' },
  { key: 'expectedSalary', label: 'Expected salary', placeholder: 'e.g. 60,000 a year, negotiable' },
  { key: 'currentSalary', label: 'Current salary', placeholder: 'Leave empty if you prefer not to say' },
  { key: 'workAuthorization', label: 'Right to work', placeholder: 'e.g. Citizen; no visa needed' },
  { key: 'relocation', label: 'Relocation', placeholder: 'e.g. Open to relocating' },
  { key: 'whyLooking', label: 'Why I’m looking', placeholder: 'In a sentence or two, in your own words' },
] as const;

export type ApplicationAnswerKey = (typeof APPLICATION_ANSWER_FIELDS)[number]['key'];

export const ApplicationAnswersSchema = z
  .object({
    noticePeriod: answer,
    earliestStart: answer,
    expectedSalary: answer,
    currentSalary: answer,
    workAuthorization: answer,
    relocation: answer,
    whyLooking: answer,
  })
  .strict();
export type ApplicationAnswersInput = z.input<typeof ApplicationAnswersSchema>;
export type ApplicationAnswers = Record<ApplicationAnswerKey, string | null>;

// ── Inputs ───────────────────────────────────────────────────────────────────
export interface KitInput {
  job: {
    title: string;
    company: string;
    rawJD: string;
    sourceUrl: string | null;
    appliedAt: string | Date | null;
    requirements: { skillName: string; importance: 'REQUIRED' | 'PREFERRED' | 'BONUS'; matchedSkillIds: string[] }[];
  };
  profile: {
    name: string;
    email: string;
    phone: string | null;
    location: string | null;
    linkedinUrl: string | null;
    githubUrl: string | null;
  };
  roles: { id: string; title: string; company: string; startDate: string | Date; endDate: string | Date | null }[];
  education: { degree: string; institution: string; endYear: number | null }[];
  skills: {
    id: string;
    name: string;
    evidence: {
      isVerified: boolean;
      context: 'COMMERCIAL' | 'PERSONAL' | 'ACADEMIC';
      depth: 'EXPOSURE' | 'WORKING' | 'PRODUCTION' | 'MAINTENANCE';
      whatIDid: string;
      workExperienceId: string | null;
      lastUsed: string | Date;
    }[];
  }[];
  neverClaims: { term: string; scope: 'ANYWHERE' | 'PAID_WORK' }[];
  answers: ApplicationAnswers | null;
  now?: Date;
}

export type ApplyRoute =
  { kind: 'email'; email: string; others: string[] } | { kind: 'site'; url: string } | { kind: 'none' };

export interface KitFact {
  label: string;
  value: string | null; // null: the user hasn't said (an answer to add)
  key?: ApplicationAnswerKey;
}

export interface KitMessage {
  id: 'cover' | 'follow-up' | 'linkedin';
  title: string;
  hint: string;
  subject?: string;
  text: string;
}

export interface ApplicationKit {
  route: ApplyRoute;
  facts: KitFact[];
  skillYears: { skill: string; text: string }[];
  messages: KitMessage[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const toDate = (d: string | Date) => (d instanceof Date ? d : new Date(d));

// "About 2.5 years", in half years; under six months is "under a year".
export function aboutYears(years: number): string {
  if (years < 0.5) return 'under a year';
  const half = Math.round(years * 2) / 2;
  return `about ${half % 1 === 0 ? half.toFixed(0) : half.toFixed(1)} ${half === 1 ? 'year' : 'years'}`;
}

// "React, TypeScript and Node.js"
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const NOT_FOR_CVS = /^(no-?reply|donotreply|privacy|support|abuse|unsubscribe)@/i;

// A posting that says "send your CV to jobs@acme.com" is applied to by email: the first
// address it gives (not a no-reply or privacy one). Otherwise the posting's own page.
export function applyRoute(rawJD: string, sourceUrl: string | null): ApplyRoute {
  const emails = [...new Set((rawJD.match(EMAIL) ?? []).map((e) => e.replace(/\.$/, '').toLowerCase()))].filter(
    (e) => !NOT_FOR_CVS.test(e),
  );
  if (emails.length > 0) return { kind: 'email', email: emails[0]!, others: emails.slice(1) };
  if (sourceUrl) return { kind: 'site', url: sourceUrl };
  return { kind: 'none' };
}

// ── The kit ──────────────────────────────────────────────────────────────────
export function buildApplicationKit(input: KitInput): ApplicationKit {
  const now = input.now ?? new Date();
  const { job, profile, answers } = input;
  const roleById = new Map(input.roles.map((r) => [r.id, r]));
  const neverAnywhere = input.neverClaims.filter((n) => n.scope === 'ANYWHERE').map((n) => n.term);
  const neverAtWork = input.neverClaims.map((n) => n.term);
  const banned = (name: string, paid: boolean) =>
    (paid ? neverAtWork : neverAnywhere).some((t) => mentionsTerm(name, t));

  // The job's requirements the user has confirmed evidence for — the only skills a message may
  // name. Paid work needs COMMERCIAL evidence; otherwise it's "my own projects".
  const skillById = new Map(input.skills.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const matched: { name: string; paid: boolean; years: number | null; best: string | null; core: boolean }[] = [];
  for (const req of job.requirements) {
    for (const id of req.matchedSkillIds) {
      const skill = skillById.get(id);
      const key = skill && normalizeSkillName(skill.name);
      if (!skill || !key || seen.has(key)) continue;
      const confirmed = skill.evidence.filter((e) => e.isVerified && e.depth !== 'EXPOSURE');
      // A term on the never-claim list is never named: in paid work (either scope), or at all.
      const paidEvidence = banned(skill.name, true) ? [] : confirmed.filter((e) => e.context === 'COMMERCIAL');
      const ownEvidence = banned(skill.name, false) ? [] : confirmed.filter((e) => e.context !== 'COMMERCIAL');
      const paid = paidEvidence.length > 0;
      if (!paid && ownEvidence.length === 0) continue;
      seen.add(key);
      // Years: the roles this skill's paid evidence is linked to, overlaps counted once.
      const roles = paidEvidence.flatMap((e) => {
        const r = e.workExperienceId ? roleById.get(e.workExperienceId) : undefined;
        return r ? [{ startDate: toDate(r.startDate), endDate: r.endDate ? toDate(r.endDate) : null }] : [];
      });
      // The example quoted in the cover note: the user's own words, never naming a banned term.
      const pool = (paid ? paidEvidence : ownEvidence).filter(
        (e) => !neverAtWork.some((t) => mentionsTerm(e.whatIDid, t)),
      );
      const best = [...pool].sort(
        (a, b) =>
          Number(b.depth === 'PRODUCTION') - Number(a.depth === 'PRODUCTION') ||
          toDate(b.lastUsed).getTime() - toDate(a.lastUsed).getTime(),
      )[0];
      matched.push({
        name: skill.name,
        paid,
        years: paid && roles.length > 0 ? commercialYears(roles, now) : null,
        best: best?.whatIDid.trim() ?? null,
        core: req.importance === 'REQUIRED',
      });
    }
  }
  matched.sort((a, b) => Number(b.core) - Number(a.core) || Number(b.paid) - Number(a.paid));
  const paidSkills = matched.filter((m) => m.paid).map((m) => m.name);
  const ownSkills = matched.filter((m) => !m.paid).map((m) => m.name);

  const roles = [...input.roles].sort((a, b) => toDate(b.startDate).getTime() - toDate(a.startDate).getTime());
  const latest = roles[0];
  const totalYears =
    roles.length > 0
      ? commercialYears(
          roles.map((r) => ({ startDate: toDate(r.startDate), endDate: r.endDate ? toDate(r.endDate) : null })),
          now,
        )
      : null;
  const education = [...input.education].sort((a, b) => (b.endYear ?? 9999) - (a.endYear ?? 9999))[0];

  // Answers application forms ask for: computed ones first, then the user's own.
  const facts: KitFact[] = [
    { label: 'Experience', value: totalYears !== null ? `${cap(aboutYears(totalYears))} of paid work` : null },
    { label: 'Current role', value: latest ? `${latest.title}, ${latest.company}` : null },
    { label: 'Location', value: profile.location },
    {
      label: 'Education',
      value: education
        ? `${education.degree}, ${education.institution}${education.endYear ? ` (${education.endYear})` : ''}`
        : null,
    },
    { label: 'Email', value: profile.email },
    { label: 'Phone', value: profile.phone },
    { label: 'LinkedIn', value: profile.linkedinUrl },
    { label: 'GitHub', value: profile.githubUrl },
  ].filter((f) => f.value !== null);
  for (const f of APPLICATION_ANSWER_FIELDS)
    facts.push({ label: f.label, value: answers?.[f.key] ?? null, key: f.key });

  const skillYears = matched.map((m) => ({
    skill: m.name,
    text: m.paid
      ? m.years !== null
        ? `${cap(aboutYears(m.years))} in paid work`
        : 'In paid work'
      : 'In my own projects',
  }));

  // ── Messages ──
  const signature = [profile.name, [profile.phone, profile.email].filter(Boolean).join(' · '), profile.linkedinUrl]
    .filter(Boolean)
    .join('\n');
  const greeting = `Dear ${job.company} hiring team,`;
  const skillsLine = [
    paidSkills.length > 0
      ? `In paid work I've used ${joinNames(paidSkills.slice(0, 4))}, which this role asks for.`
      : '',
    ownSkills.length > 0
      ? `${paidSkills.length > 0 ? "I've also" : "I've"} built with ${joinNames(ownSkills.slice(0, 3))} in my own projects.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const experienceLine =
    latest && totalYears !== null
      ? `I have ${aboutYears(totalYears)} of paid experience, most recently as ${article(latest.title)} ${latest.title} at ${latest.company}.`
      : '';
  // One thing the user did, in their own words, for the most relevant skill.
  const example = matched.find((m) => m.best)?.best;
  const exampleLine = example ? `One example of my work: ${sentence(example)}` : '';
  const cover = [
    greeting,
    [`I'm applying for the ${job.title} role.`, skillsLine].filter(Boolean).join(' '),
    [experienceLine, exampleLine].filter(Boolean).join(' '),
    "My resume is attached. I'd welcome the chance to talk.",
    `Best regards,\n${signature}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const appliedOn = job.appliedAt
    ? toDate(job.appliedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
    : null;
  const followUp = [
    greeting,
    `I applied for the ${job.title} role${appliedOn ? ` on ${appliedOn}` : ''} and wanted to ask whether there's any update. I'm still very interested, and happy to share anything else that would help.`,
    `Best regards,\n${signature}`,
  ].join('\n\n');

  const linkedin = clip(
    [
      `Hi, I've just applied for the ${job.title} role at ${job.company}.`,
      paidSkills.length > 0
        ? `I work with ${joinNames(paidSkills.slice(0, 2))}${totalYears !== null ? ` and have ${aboutYears(totalYears)} of paid experience` : ''}.`
        : '',
      "I'd be glad to connect.",
    ]
      .filter(Boolean)
      .join(' '),
    LINKEDIN_NOTE_LIMIT,
  );

  return {
    route: applyRoute(job.rawJD, job.sourceUrl),
    facts,
    skillYears,
    messages: [
      {
        id: 'cover',
        title: 'Cover note',
        hint: 'For the email with your CV, or a form’s cover letter box.',
        subject: `Application for ${job.title} – ${profile.name}`,
        text: cover,
      },
      {
        id: 'follow-up',
        title: 'Follow-up',
        hint: 'If you’ve heard nothing in one to two weeks.',
        subject: `Following up: ${job.title} application`,
        text: followUp,
      },
      {
        id: 'linkedin',
        title: 'LinkedIn note',
        hint: `To someone who works there, after you apply. Up to ${LINKEDIN_NOTE_LIMIT} characters.`,
        text: linkedin,
      },
    ],
  };
}

// LinkedIn's limit for a note sent with a connection request.
export const LINKEDIN_NOTE_LIMIT = 300;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
// The user's words kept as written, ending in a full stop.
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);
