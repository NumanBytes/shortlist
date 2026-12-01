import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Sheet, Skeleton } from '../../components/ui';
import { pushNavigate } from '../../lib/navigation';
import { useProfile } from '../../lib/queries';
import type { PublicUser } from '../../lib/types';
import { Account } from './Account';
import { Budget } from './Budget';
import { PlanCard } from './PlanCard';
import { ClockAndPaper } from './ClockAndPaper';
import { JobSearch } from './JobSearch';
import { FormAnswers } from './FormAnswers';
import { ContactForm } from './ContactForm';
import { Notifications } from './Notifications';
import { YourData } from './YourData';

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

// Profile (design board 6): who you are — the name and contact details at the top of every
// resume, with Edit — and how Shortlist behaves: the job search, notifications, plan, AI
// budget, your data and the account. What resumes are built from (roles, projects, skills)
// moved to Experience (docs/web-design.md §8.4.8). Personal details live only in the
// database — never in committed files.
export function ProfilePage() {
  const profile = useProfile();
  const [editing, setEditing] = useState(false);
  // Back returns to wherever Profile was opened from (UI audit N1); opened directly (a
  // bookmark, a fresh tab) there is no in-app history, so it goes to Jobs.
  const navigate = useNavigate();
  const hasHistory = useLocation().key !== 'default';
  return (
    <main className="mx-auto max-w-2xl space-y-3 pb-6">
      <nav className="grid grid-cols-[1fr_auto_1fr] items-center">
        <button
          type="button"
          onClick={() => pushNavigate(navigate, hasHistory ? -1 : '/', 'back')}
          className="-ml-1 inline-flex min-h-11 items-center gap-0.5 justify-self-start text-headline font-medium text-accent-fg"
        >
          <ChevronLeft className="size-6" /> {hasHistory ? 'Back' : 'Jobs'}
        </button>
        <h1 className="text-body font-semibold text-fg">Profile</h1>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="min-h-11 justify-self-end px-1 text-body font-semibold text-accent-fg"
        >
          Edit
        </button>
      </nav>

      {profile.data ? <Identity profile={profile.data} /> : <Skeleton className="mx-auto h-40 w-64" />}
      <JobSearch />
      <FormAnswers />
      <Notifications />
      <ClockAndPaper />
      <PlanCard />
      <Budget />
      <YourData />
      <Account />

      {profile.data && (
        <Sheet open={editing} onClose={() => setEditing(false)} title="Edit your details">
          <ContactForm profile={profile.data} onDone={() => setEditing(false)} />
        </Sheet>
      )}
    </main>
  );
}

function Identity({ profile: p }: { profile: PublicUser }) {
  return (
    <header className="flex flex-col items-center gap-1 px-4 pt-2 pb-2 text-center">
      <span className="mb-2 grid size-[72px] place-items-center rounded-full bg-accent-soft text-title font-semibold text-accent-fg">
        {initialsOf(p.name)}
      </span>
      <p className="text-title font-bold tracking-[-0.01em] text-fg">{p.name}</p>
      {p.headline && <p className="text-body text-muted">{p.headline}</p>}
      <p className="text-footnote text-muted">{[p.location, p.email].filter(Boolean).join(' · ')}</p>
      <p className="pt-1 text-caption text-muted">Shown at the top of your resumes.</p>
    </header>
  );
}
