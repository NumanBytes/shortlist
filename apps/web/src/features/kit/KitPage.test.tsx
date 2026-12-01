import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { job } from '../../test/fixtures';
import type { JobDetail, Skill } from '../../lib/types';
import { mockFetch, renderWithProviders } from '../../test/render';
import { KitPage } from './KitPage';

const detail = (over: Partial<JobDetail> = {}): JobDetail =>
  ({
    previousApplication: null,
    hiddenCompanyId: null,
    unscoredSkillIds: [],
    ...job,
    title: 'Frontend Engineer',
    company: 'Acme',
    rawJD: 'Build our web app. Send your CV to jobs@acme.example.',
    seniority: 'MID',
    yearsRequired: 2,
    analyzedAt: null,
    requirements: [{ skillName: 'React.js', importance: 'REQUIRED', isCore: true, matchedSkillIds: ['s1'] }],
    match: null,
    ...over,
  }) as JobDetail;

const skills: Skill[] = [
  {
    id: 's1',
    name: 'React',
    category: 'FRAMEWORK',
    evidence: [
      {
        id: 'e1',
        skillId: 's1',
        context: 'COMMERCIAL',
        depth: 'PRODUCTION',
        whatIDid: 'Built the onboarding flow',
        lastUsed: '2026-10-01T00:00:00Z',
        workExperienceId: 'r1',
        projectId: null,
        isVerified: true,
        verifiedAt: null,
      },
    ],
  },
];
const profile = {
  id: 'u1',
  email: 'ayesha@example.com',
  name: 'Ayesha Khan',
  headline: null,
  targetRole: null,
  location: 'Lahore',
  phone: null,
  linkedinUrl: null,
  githubUrl: null,
};
const roles = [
  {
    id: 'r1',
    title: 'Software Engineer',
    company: 'Northwind',
    startDate: '2024-06-01T00:00:00Z',
    endDate: null,
    isCurrent: true,
  },
];
const answers = {
  noticePeriod: 'One month',
  earliestStart: null,
  expectedSalary: null,
  currentSalary: null,
  workAuthorization: null,
  relocation: null,
  whyLooking: null,
};

const open = (d: JobDetail = detail()) => {
  const fetchMock = mockFetch(undefined, (url) =>
    url.endsWith('/skills')
      ? skills
      : url.endsWith('/profile')
        ? profile
        : url.endsWith('/work-experiences')
          ? roles
          : url.endsWith('/education') || url.endsWith('/never-claim')
            ? []
            : url.endsWith('/application-answers')
              ? answers
              : d,
  );
  renderWithProviders(<KitPage />, { path: '/jobs/:jobId/kit', route: '/jobs/j1/kit' });
  return fetchMock;
};

// The application kit (docs/resume.md §13.5).
describe('KitPage', () => {
  it('applies by email when the posting asks, with the cover note in the draft', async () => {
    open();
    const write = await screen.findByRole('link', { name: /Write the email/ });
    const href = write.getAttribute('href')!;
    expect(href).toMatch(/^mailto:jobs@acme\.example\?subject=Application%20for%20Frontend%20Engineer/);
    expect(decodeURIComponent(href)).toContain("In paid work I've used React, which this role asks for.");
  });

  it('lists the form answers with copy buttons, and offers to add the missing ones', async () => {
    open();
    const answersCard = await screen.findByRole('region', { name: 'Answers for application forms' });
    expect(within(answersCard).getByText('One month')).toBeInTheDocument();
    expect(within(answersCard).getByText('In paid work', { exact: false })).toBeInTheDocument();
    expect(within(answersCard).getByRole('button', { name: 'Copy Notice period' })).toBeInTheDocument();
    await userEvent.click(within(answersCard).getByRole('button', { name: /6 more answers/ }));
    expect(screen.getByRole('dialog', { name: 'Answers for application forms' })).toBeInTheDocument();
  });

  it('saves only the answers that changed', async () => {
    const fetchMock = open();
    await userEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    await userEvent.type(screen.getByLabelText('Earliest start'), 'Two weeks');
    await userEvent.click(screen.getByRole('button', { name: 'Save answers' }));
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([, i]) => i?.method === 'PUT');
      expect(JSON.parse(put![1]!.body as string)).toEqual({ earliestStart: 'Two weeks' });
    });
  });

  it('keeps edits to a message on screen, with a way back to the draft', async () => {
    open(detail({ rawJD: 'Apply on our site.', sourceUrl: 'https://acme.example/jobs/1' }));
    expect(await screen.findByRole('link', { name: /Open the posting/ })).toHaveAttribute(
      'href',
      'https://acme.example/jobs/1',
    );
    const note = screen.getByLabelText('LinkedIn note');
    await userEvent.type(note, ' Thanks!');
    expect(screen.getByText(/of 300 characters/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo my changes' }));
    expect(note).not.toHaveValue(expect.stringContaining('Thanks!'));
  });
});
