import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { job } from '../../../test/fixtures';
import type { JobDetail, Skill } from '../../../lib/types';
import { mockFetch, renderWithProviders } from '../../../test/render';
import { JobDetailPage } from './JobDetailPage';

const detail: JobDetail = {
  previousApplication: null,
  hiddenCompanyId: null,
  unscoredSkillIds: [],
  ...job,
  rawJD: 'Build MERN apps.',
  seniority: 'MID',
  yearsRequired: 3,
  analyzedAt: new Date().toISOString(),
  requirements: [],
  match: {
    overallScore: 86,
    commercialScore: 80,
    verdict: 'APPLY',
    strengths: ['React.js — React (commercial production, CloudCard Inc.)', 'Node.js — Node.js (personal working)'],
    risks: ['Asks for 3+ years; you have about 2.4 commercial', 'Missing: GraphQL'],
    computedAt: new Date().toISOString(),
    gaps: [{ skillName: 'GraphQL', severity: 'MODERATE', note: 'related experience: REST APIs' }],
  },
};

const graphql = (isVerified: boolean): Skill => ({
  id: 's-gql',
  name: 'graphQL',
  category: 'TOOL',
  evidence: [
    {
      id: 'e-gql',
      skillId: 's-gql',
      context: 'PERSONAL',
      depth: 'WORKING',
      whatIDid: 'Built a GraphQL API for a side project',
      lastUsed: '2026-06-01T00:00:00.000Z',
      workExperienceId: null,
      projectId: null,
      isVerified,
      verifiedAt: null,
    },
  ],
});

const open = (d: JobDetail, skills: Skill[] = []) => {
  // The resume card asks for the job's resume; everything else gets the job.
  const noResume = {
    status: 'NONE',
    error: null,
    reused: false,
    overlap: null,
    canTailor: true,
    variant: null,
    sources: {},
    reuse: [],
  };
  const fetchMock = mockFetch(d, (url) => (url.endsWith('/resume') ? noResume : url.endsWith('/skills') ? skills : d));
  renderWithProviders(<JobDetailPage />, { path: '/jobs/:jobId', route: '/jobs/j1' });
  return fetchMock;
};

describe('JobDetailPage', () => {
  it('shows the score, why it fits, the gaps and risks, with the description collapsed', async () => {
    open(detail);
    expect(await screen.findByText('A strong fit for your confirmed experience.')).toBeInTheDocument();
    expect(screen.getByText('React.js')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument(); // the verified skill it maps to
    expect(screen.getByText('commercial production, CloudCard Inc.')).toBeInTheDocument();
    expect(screen.getByText('GraphQL')).toBeInTheDocument();
    expect(screen.getByText('related experience: REST APIs')).toBeInTheDocument();
    expect(screen.getByText(/Asks for 3\+ years/)).toBeInTheDocument();
    expect(screen.getByText('Build MERN apps.')).toHaveClass('line-clamp-4');
  });

  // A gap leads to what you can do about it (docs/web-design.md §8.4.8).
  describe('gaps', () => {
    it('with nothing said about the skill: add what you did, the sheet prefilled', async () => {
      open(detail);
      await userEvent.click(await screen.findByRole('button', { name: /Add what you did/ }));
      expect(screen.getByRole('dialog', { name: 'What you did with GraphQL' })).toBeInTheDocument();
      expect(screen.getByLabelText('Skill')).toHaveValue('GraphQL');
    });

    it('with an unconfirmed item, however spelled: confirm it without leaving the job', async () => {
      const fetchMock = open(detail, [graphql(false)]);
      await userEvent.click(await screen.findByRole('button', { name: 'Confirm what you have (1)' }));
      const sheet = screen.getByRole('dialog', { name: 'What you did with graphQL' });
      expect(sheet).toHaveTextContent('Built a GraphQL API for a side project');
      await userEvent.click(screen.getByRole('button', { name: /^Confirm$/ }));
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(([url, init]) => url.endsWith('/evidence/e-gql/verify') && init?.method === 'POST'),
        ).toBe(true),
      );
    });

    it('confirmed since the job was scored: score again', async () => {
      const fetchMock = open({ ...detail, unscoredSkillIds: ['s-gql'] }, [graphql(true)]);
      expect(await screen.findByText('Confirmed since this job was scored.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /Score again/ }));
      await waitFor(() =>
        expect(
          fetchMock.mock.calls.some(([url, init]) => url.endsWith('/jobs/j1/analyze') && init?.method === 'POST'),
        ).toBe(true),
      );
    });

    it('confirmed, scored, and still a gap: add more', async () => {
      open(detail, [graphql(true)]);
      expect(await screen.findByRole('button', { name: /Add more about it/ })).toBeInTheDocument();
    });
  });

  // UI audit D6: a bad link reads as a missing job, not the API's validator message.
  it('says a job that does not exist was removed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ message: 'Validation failed (uuid is expected)' }), { status: 400 }),
        ),
      ),
    );
    renderWithProviders(<JobDetailPage />, { path: '/jobs/:jobId', route: '/jobs/nope' });
    expect(await screen.findByText("This job doesn't exist or was removed")).toBeInTheDocument();
    expect(screen.queryByText(/uuid/)).not.toBeInTheDocument();
  });

  // The bar's button says the next step, never the status the job is in (§8.4.5).
  it('offers the next step for where the job is', async () => {
    open(detail);
    expect(await screen.findByRole('button', { name: 'Mark interested' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^New/ })).not.toBeInTheDocument();
    expect(screen.getByText('Status:')).toHaveTextContent('Status: New');
  });

  it('names the stage of an application on its button, which opens the stages', async () => {
    open({ ...detail, status: 'INTERVIEWING', appliedAt: '2026-11-20T00:00:00Z' });
    await userEvent.click(await screen.findByRole('button', { name: 'Stage: Interviewing' }));
    expect(screen.getByRole('dialog', { name: 'Set status' })).toBeInTheDocument();
  });

  it('records Applied for an interested job — the user applies themselves', async () => {
    const fetchMock = open({ ...detail, status: 'INTERESTED' });
    await userEvent.click(await screen.findByRole('button', { name: 'Mark as applied' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'PATCH')).toBe(true));
    const patch = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH')!;
    expect(JSON.parse(patch[1]!.body as string)).toEqual({ status: 'APPLIED' });
  });

  it('explains a deferred score and lets the user retry', async () => {
    const fetchMock = open({
      ...detail,
      match: null,
      analysisStatus: 'DEFERRED',
      analysisError: 'Daily analysis cap reached (40 of 40)',
    });
    expect(await screen.findByText('Daily analysis cap reached (40 of 40)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => u === '/api/v1/jobs/j1/analyze')).toBe(true));
  });

  it('the ··· menu can skip the job, with Undo', async () => {
    const fetchMock = open(detail);
    await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('button', { name: /Skip this job/ }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'PATCH')).toBe(true));
    const patch = fetchMock.mock.calls.find(([, i]) => i?.method === 'PATCH')!;
    expect(JSON.parse(patch[1]!.body as string)).toEqual({ status: 'SKIPPED' });
    expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('warns about a possible scam before anything else', async () => {
    open({ ...detail, redFlags: ['asks for a registration fee'] });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Possible scam.*registration fee/);
  });
});
