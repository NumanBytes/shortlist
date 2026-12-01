import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { job } from '../../test/fixtures';
import type { ApplicationItem } from '../../lib/types';
import { mockFetch, renderWithProviders } from '../../test/render';
import { ApplicationsLayout } from './ApplicationsPage';

vi.mock('../auth/AuthProvider', () => import('../../test/signed-in'));

const apps: ApplicationItem[] = [
  {
    ...job,
    id: 'a1',
    company: 'Acme',
    title: 'Frontend Engineer',
    status: 'INTERVIEWING',
    appliedAt: '2026-11-20T12:00:00Z',
    interviewedAt: '2026-11-25T00:00:00Z',
  },
  {
    ...job,
    id: 'a2',
    company: 'Beta',
    title: 'React Developer',
    status: 'REJECTED',
    appliedAt: '2026-11-02T12:00:00Z',
    interviewedAt: null,
  },
];

function setup(list = apps) {
  const fetchMock = mockFetch({}, (url, init) =>
    url.endsWith('/applications') && (init?.method ?? 'GET') === 'GET'
      ? list
      : init?.method === 'PATCH'
        ? { ...list[0] }
        : {},
  );
  renderWithProviders(<ApplicationsLayout />);
  return fetchMock;
}

describe('ApplicationsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the interview rate and each application with its stage', async () => {
    setup();
    expect(await screen.findByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('Interview rate').parentElement).toHaveTextContent('50%');
    expect(screen.getByLabelText('Stage of Beta')).toHaveValue('REJECTED');
  });

  it('filters by stage from the tiles', async () => {
    setup();
    await userEvent.click(await screen.findByRole('button', { name: /Rejected/ }));
    expect(screen.queryByText('Acme')).not.toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('changes a stage from the list, with Undo', async () => {
    const fetchMock = setup();
    await userEvent.selectOptions(await screen.findByLabelText('Stage of Acme'), 'OFFER');
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/jobs\/a1$/),
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'OFFER' }) }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('starts empty with a way in', async () => {
    setup([]);
    expect(await screen.findByText('No applications yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('adds an application made elsewhere, without a description', async () => {
    const fetchMock = setup([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Add' }));
    await userEvent.type(screen.getByLabelText('Job title'), 'Platform Engineer');
    await userEvent.type(screen.getByLabelText('Company'), 'Gamma');
    await userEvent.click(screen.getByRole('button', { name: 'Add application' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST');
      expect(JSON.parse(post![1]!.body as string)).toMatchObject({
        title: 'Platform Engineer',
        company: 'Gamma',
        stage: 'APPLIED',
        sourceUrl: null,
      });
    });
  });
});
