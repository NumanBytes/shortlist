import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JobListItem } from '../../lib/types';
import { job } from '../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../test/render';
import { JobRow } from './JobRow';

const row = (j: JobListItem = job) =>
  renderWithProviders(
    <ul>
      <JobRow job={j} selected={false} />
    </ul>,
  );

describe('JobRow', () => {
  it('leads with the match score and links to the job detail', () => {
    row();
    expect(screen.getByText('86')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Full Stack Software Engineer/ })).toHaveAttribute('href', '/jobs/j1');
  });

  it('links to the original posting to apply — never applies itself', () => {
    row();
    const link = screen.getByRole('link', { name: 'Open posting' });
    expect(link).toHaveAttribute('href', job.sourceUrl);
    expect(link).toHaveAttribute('target', '_blank');
    // noopener for safety; not noreferrer/nofollow — aggregators ask for referral traffic.
    expect(link).toHaveAttribute('rel', 'noopener');
    expect(screen.queryByRole('button', { name: /^apply/i })).not.toBeInTheDocument();
  });

  it("formats the location and hides a company board's stale publish date", () => {
    row();
    expect(screen.getByText(/Lahore, Punjab, PK/)).toBeInTheDocument();
    expect(screen.queryByText(/posted/)).not.toBeInTheDocument(); // company board: a listed job is open
  });

  it('says when Shortlist found the job', () => {
    row({ ...job, discoveredAt: new Date(Date.now() - 2 * 86_400_000).toISOString() });
    expect(screen.getByText('Found 2d ago')).toHaveAttribute('dateTime');
  });

  it('credits an aggregator by name, and shows only when the job was found — not its posting age', () => {
    row({ ...job, source: 'remoteok', postedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() });
    expect(screen.getByText(/via Remote OK/)).toBeInTheDocument();
    expect(screen.queryByText(/posted/)).not.toBeInTheDocument();
  });

  it('marks a job interested, and skips it', async () => {
    const fetchMock = mockFetch({ ...job, status: 'INTERESTED' });
    row();
    await userEvent.click(screen.getByRole('button', { name: 'Mark interested' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/jobs/j1');
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ status: 'INTERESTED' });
  });

  it('skips a job — the row animates away first, then the change is saved', async () => {
    const fetchMock = mockFetch({ ...job, status: 'SKIPPED' });
    row();
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(fetchMock).not.toHaveBeenCalled(); // still animating out
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ status: 'SKIPPED' });
  });

  it('swiping right past the threshold marks it interested; a short swipe springs back', async () => {
    const fetchMock = mockFetch({ ...job, status: 'INTERESTED' });
    row();
    const card = screen.getByRole('link', { name: /Full Stack Software Engineer/ }).parentElement!;
    // jsdom has no layout: give the row a width so 35% means something.
    Object.defineProperty(card.parentElement!, 'offsetWidth', { value: 300, configurable: true });
    const swipe = (to: number) => {
      fireEvent.pointerDown(card, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
      fireEvent.pointerMove(card, { clientX: 10 + to / 2, clientY: 12, pointerId: 1 });
      fireEvent.pointerMove(card, { clientX: 10 + to, clientY: 12, pointerId: 1 });
      fireEvent.pointerUp(card, { clientX: 10 + to, clientY: 12, pointerId: 1 });
    };
    swipe(60); // 20% — not enough
    await new Promise((r) => setTimeout(r, 450));
    expect(fetchMock).not.toHaveBeenCalled();
    swipe(150); // 50%
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ status: 'INTERESTED' });
  });

  it('confirms a move with a toast, and Undo restores the previous status', async () => {
    const fetchMock = mockFetch({ ...job, status: 'INTERESTED' });
    row();
    await userEvent.click(screen.getByRole('button', { name: 'Mark interested' }));
    expect(await screen.findByText('Moved to Interested')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({ status: 'DISCOVERED' });
  });

  it("names a company board from the user's list by its careers page", () => {
    row();
    expect(screen.getByText('via Septem Systems careers')).toBeInTheDocument();
  });

  it('names the portal of a job-alert email', () => {
    row({ ...job, source: 'linkedin', jobSource: { id: 's2', name: 'LinkedIn', type: 'EMAIL_INBOX' } });
    expect(screen.getByText('via LinkedIn alert')).toBeInTheDocument();
  });

  it('shows why a job has no score yet', () => {
    row({ ...job, match: null, analysisStatus: 'DEFERRED', analysisError: 'Daily analysis cap reached' });
    expect(screen.getByText('Scoring deferred')).toBeInTheDocument();
  });

  it('flags a suspected scam on the row', () => {
    row({ ...job, redFlags: ['asks for a registration fee'] });
    expect(screen.getByText('Possible scam')).toBeInTheDocument();
  });

  it('flags a company the user already applied to', () => {
    row({ ...job, appliedBefore: true });
    expect(screen.getByText('Applied here before')).toBeInTheDocument();
  });

  it('hides the company from the row menu, with Undo', async () => {
    const fetchMock = mockFetch({ id: 'h1', name: job.company, createdAt: '2026-12-01T00:00:00Z' });
    row();
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('button', { name: `Hide ${job.company}` }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/hidden-companies$/),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ company: job.company }) }),
      ),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/hidden-companies\/h1$/),
        expect.objectContaining({ method: 'DELETE' }),
      ),
    );
  });

  it('marks a job applied from the row menu — it only records what the user did', async () => {
    const fetchMock = mockFetch({ ...job, status: 'APPLIED' });
    row();
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mark as applied' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/jobs\/j1$/),
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'APPLIED' }) }),
      ),
    );
  });

  // One green tick for "Rejected" and "Offer" alike said nothing (QA, 2026-12-01).
  it('shows where an application stands', () => {
    row({ ...job, status: 'REJECTED' });
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.queryByLabelText('Applied')).not.toBeInTheDocument();
  });
});
