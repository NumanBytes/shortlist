import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Evidence, Skill, SkillGapSummary } from '../../lib/types';
import { mockFetch, renderWithProviders } from '../../test/render';
import { ExperiencePage } from './ExperiencePage';

vi.mock('../auth/AuthProvider', () => import('../../test/signed-in'));

const item = (id: string, skillId: string, isVerified: boolean, whatIDid: string): Evidence => ({
  id,
  skillId,
  context: 'COMMERCIAL',
  depth: 'PRODUCTION',
  whatIDid,
  lastUsed: '2026-06-01T00:00:00.000Z',
  workExperienceId: 'r1',
  projectId: null,
  isVerified,
  verifiedAt: null,
});
const skills: Skill[] = [
  { id: 's-node', name: 'Node.js', category: 'FRAMEWORK', evidence: [item('e1', 's-node', false, 'Wrote an API')] },
  { id: 's-react', name: 'React', category: 'FRAMEWORK', evidence: [item('e2', 's-react', true, 'Built a UI')] },
];
const gap = (over: Partial<SkillGapSummary>): SkillGapSummary => ({
  name: 'GraphQL',
  jobCount: 2,
  blocking: 0,
  jobs: [
    { id: 'j1', title: 'Frontend Engineer', company: 'Acme' },
    { id: 'j2', title: 'Web Developer', company: 'Beta' },
  ],
  skillId: null,
  confirmed: 0,
  unconfirmed: 0,
  ...over,
});
const gaps = [
  gap({ name: 'Node.js', jobCount: 3, blocking: 1, skillId: 's-node', unconfirmed: 1 }),
  gap({}),
  gap({ name: 'React', skillId: 's-react', confirmed: 1 }), // confirmed: waits for re-scoring, not listed
];
const roles = [
  {
    id: 'r1',
    company: 'CloudCard Inc.',
    title: 'Software Engineer',
    startDate: '2024-05-01T00:00:00Z',
    endDate: null,
    isCurrent: true,
    location: null,
  },
];

const setup = (route = '/') => {
  mockFetch([], (url) =>
    url.endsWith('/skills')
      ? skills
      : url.endsWith('/skill-gaps')
        ? gaps
        : url.endsWith('/work-experiences')
          ? roles
          : [],
  );
  renderWithProviders(<ExperiencePage />, { route });
};

// Experience (docs/web-design.md §8.4.8): Evidence and Profile → Career in one place.
describe('ExperiencePage', () => {
  it('shows what to confirm, what you did by skill, and your roles', async () => {
    setup();
    expect(await screen.findByText('to confirm')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 confirmed')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Node.js: what you did' })).toHaveTextContent('Wrote an API');
    expect(await screen.findByText('Software Engineer')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Roles' })).toBeInTheDocument();
  });

  it('lists the skills your jobs ask for, with the next step for each', async () => {
    setup();
    const asked = await screen.findByRole('region', { name: 'Skills your jobs ask for' });
    expect(within(asked).getByText('Node.js')).toBeInTheDocument();
    expect(within(asked).getByText(/a must in 1/)).toBeInTheDocument();
    expect(within(asked).getByRole('button', { name: 'Confirm 1' })).toBeInTheDocument();
    // Already confirmed: it counts once its jobs are scored again, so it isn't asked for.
    expect(within(asked).queryByText('React')).not.toBeInTheDocument();

    // The jobs that ask, one tap away.
    await userEvent.click(within(asked).getAllByRole('button', { name: /Asked for by 2 jobs/ })[0]!);
    expect(within(asked).getByRole('link', { name: 'Frontend Engineer · Acme' })).toHaveAttribute('href', '/jobs/j1');

    // Nothing said about GraphQL yet: Add opens the sheet with the skill filled in.
    await userEvent.click(within(asked).getByRole('button', { name: /Add/ }));
    expect(screen.getByRole('dialog', { name: 'What you did with GraphQL' })).toBeInTheDocument();
    expect(screen.getByLabelText('Skill')).toHaveValue('GraphQL');
  });

  it('opens the resume import from a link', async () => {
    setup('/?open=import');
    expect(await screen.findByRole('dialog', { name: 'Import from my resume' })).toBeInTheDocument();
  });
});
