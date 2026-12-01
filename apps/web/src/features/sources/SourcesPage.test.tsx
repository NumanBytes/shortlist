import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { SourcesPage } from './SourcesPage';

// The page header shows the account button, which needs a signed-in user.
vi.mock('../auth/AuthProvider', () => import('../../test/signed-in'));

const usage = {
  settings: { maxAnalysesPerDay: 40, monthlyBudgetUsd: 4.5, resumeReuseMinOverlap: 0.85 },
  plan: {
    name: 'FREE',
    label: 'Free',
    priceUsdPerMonth: 0,
    period: 'trial',
    resetsAt: null,
    runNow: false,
    discoveryEveryDays: 2,
    scoredJobs: { used: 12, limit: 50 },
    tailoredResumes: { used: 1, limit: 5 },
  },
  monthToDateUsd: 0.12,
  callsThisMonth: 20,
  analysesLast24h: 20,
  last24hUsd: 0.05,
  jobs: { pending: 1, done: 20, deferred: 0, failed: 0 },
};

function setup(role: 'USER' | 'ADMIN' = 'USER') {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const body = url.endsWith('/profile')
      ? { id: 'u1', role }
      : url.endsWith('/ai/usage')
        ? usage
        : url.endsWith('/discovery/sources') || url.endsWith('/hidden-companies')
          ? []
          : url.endsWith('/gmail')
            ? {
                configured: false,
                connection: null,
                last30Days: { alerts: 0, notAlerts: 0, deferred: 0, failed: 0, portals: [] },
              }
            : {};
    return new Response(JSON.stringify(init.method === 'PATCH' ? usage.settings : body), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SourcesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchMock;
}

describe('SourcesPage', () => {
  // Users pay in plan units, so that's what they see; dollars are for admins (§8.4.5).
  it('leads with what the plan has left, in its own units, and links to the plan', async () => {
    setup();
    expect(await screen.findByText('Free plan · one-time trial')).toBeInTheDocument();
    expect(screen.getByText('12 of 50')).toBeInTheDocument();
    expect(screen.getByText('1 of 5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan' })).toHaveAttribute('href', '/profile?tab=settings');
    expect(screen.queryByText(/\$0\.12/)).not.toBeInTheDocument();
  });

  it("shows an admin this month's AI spend against the budget", async () => {
    setup('ADMIN');
    expect(await screen.findByText(/\$0\.12/)).toBeInTheDocument();
    expect(screen.getByText('of $4.50')).toBeInTheDocument();
  });

  // docs/discovery.md §9.15: a company's jobs page is added from the app, not in code.
  it('adds a company jobs page, checking the fields first', async () => {
    const fetchMock = setup();
    await userEvent.click(await screen.findByRole('button', { name: /Add a company's jobs page/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Add source' }));
    expect(screen.getByText('Give the company a name')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(false);

    await userEvent.type(screen.getByLabelText('Company'), 'BrainX');
    await userEvent.type(screen.getByLabelText('Jobs page link'), 'careers.brainxtech.com');
    await userEvent.click(screen.getByRole('button', { name: 'Add source' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST');
      expect(post![0]).toBe('/api/v1/discovery/sources');
      expect(JSON.parse(post![1]!.body as string)).toEqual({ name: 'BrainX', link: 'careers.brainxtech.com' });
    });
  });
});
