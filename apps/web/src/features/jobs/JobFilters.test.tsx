import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { job } from '../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../test/render';
import { JobsLayout } from './JobsPage';

vi.mock('../auth/AuthProvider', () => import('../../test/signed-in'));

// Search, "Filter & sort" and the pills (docs/web-design.md §8.4.5). The list's state lives in
// the URL and goes to the API as query parameters.
function setup(route = '/', jobs = [job]) {
  const fetchMock = mockFetch({}, (url) =>
    url.includes('/jobs/counts') ? { DISCOVERED: jobs.length } : url.includes('/jobs?') ? jobs : {},
  );
  renderWithProviders(<JobsLayout />, { route });
  const listUrls = () => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/jobs?'));
  return { fetchMock, listUrls };
}

describe('Jobs search and filters', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the filters in the URL to the API, and shows each as a removable pill', async () => {
    const { listUrls } = setup('/?mode=REMOTE&salary=listed&found=7d&q=react');
    await waitFor(() => expect(listUrls().at(-1)).toContain('workMode=REMOTE'));
    expect(listUrls().at(-1)).toMatch(/salary=listed/);
    expect(listUrls().at(-1)).toMatch(/found=7d/);
    expect(listUrls().at(-1)).toMatch(/q=react/);
    expect(screen.getByRole('button', { name: 'Filter and sort, 3 filters on' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove filter Remote' }));
    await waitFor(() => expect(listUrls().at(-1)).not.toContain('workMode'));
    expect(listUrls().at(-1)).toMatch(/salary=listed/);
  });

  it('searches after a short pause, not on every keystroke', async () => {
    const { listUrls } = setup();
    await waitFor(() => expect(listUrls().length).toBeGreaterThan(0));
    await userEvent.type(screen.getByLabelText('Search jobs'), 'acme');
    await waitFor(() => expect(listUrls().at(-1)).toContain('q=acme'));
    expect(listUrls().some((u) => /q=a(&|$)/.test(u))).toBe(false);
    expect(screen.getByText('“acme”')).toBeInTheDocument();
  });

  it('picks filters and the sort in one sheet, applied at once', async () => {
    const { listUrls } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Filter and sort' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hybrid' }));
    await waitFor(() => expect(listUrls().at(-1)).toContain('workMode=HYBRID'));
    await userEvent.click(screen.getByRole('button', { name: 'Best match' }));
    await waitFor(() => expect(listUrls().at(-1)).toContain('sort=score'));
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(listUrls().at(-1)).not.toContain('workMode'));
    expect(listUrls().at(-1)).toContain('sort=recent');
  });

  it('says when nothing matches, with a way out', async () => {
    const { listUrls } = setup('/?q=nothing', []);
    expect(await screen.findByText('No jobs match')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    await waitFor(() => expect(listUrls().at(-1)).not.toContain('q='));
  });

  it('filters by how well jobs match from the sheet — one row of tabs, no second row of chips', async () => {
    const weak = {
      ...job,
      id: 'j2',
      title: 'PHP Developer',
      match: { overallScore: 30, commercialScore: 30, verdict: 'SKIP' as const },
    };
    setup('/', [job, weak]);
    expect(await screen.findByText('Full Stack Software Engineer (MERN)')).toBeInTheDocument();
    // Named for the fit, never "Skip", which is only something the user does.
    expect(screen.getByText('Strong match')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Apply/ })).not.toBeInTheDocument();
    // The weak match is folded away under its own heading.
    expect(screen.getByText('Weak matches, all days')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Filter and sort' }));
    await userEvent.click(screen.getByRole('button', { name: /^Weak match/ }));
    expect(await screen.findByText('Weak matches')).toBeInTheDocument(); // the pill
    expect(screen.queryByText('Full Stack Software Engineer (MERN)')).not.toBeInTheDocument();
    expect(screen.getByText('PHP Developer')).toBeInTheDocument();
  });
});
