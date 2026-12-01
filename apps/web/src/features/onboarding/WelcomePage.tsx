import { STARTER_DISCOVERY_PREFERENCES, regionMatches } from '@shortlist/shared';
import { Building2, ChevronLeft, Globe, Mail } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button, Card, Skeleton, buttonStyles } from '../../components/ui';
import { PushLink } from '../../components/PushLink';
import { useAddRemoteBoards, useCatalog, useFollowPlaces, useLatestImport, usePreferences } from '../../lib/queries';
import { ResumeImport } from '../experience/ResumeImport';
import { SearchSettingsForm } from '../profile/SearchSettingsForm';

const STEPS = ['resume', 'search', 'sources'] as const;

// Set when onboarding is finished, even with every step skipped, so the gate in App.tsx never
// sends the user back to it. A UI flag on this device only — nothing private.
export const ONBOARDING_DONE_KEY = 'shortlist:onboarding-done';
type Step = (typeof STEPS)[number];

// First run for a new account (docs/discovery.md §9.13): your career from your resume, what
// you're looking for, and where to look. Every step can be skipped and done later from Profile
// or Sources. The step lives in the URL so the phone's back gesture steps back.
export function WelcomePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const step: Step = STEPS.includes(params.get('step') as Step) ? (params.get('step') as Step) : 'resume';
  const go = (s: Step) => setParams({ step: s });
  const finish = () => {
    localStorage.setItem(ONBOARDING_DONE_KEY, '1');
    void navigate('/', { replace: true });
  };
  const n = STEPS.indexOf(step) + 1;
  const imported = useLatestImport().data != null; // an import started: moving on isn't skipping

  return (
    <main className="mx-auto max-w-md space-y-4 pb-8">
      {/* Where you are and a way back (UI audit N4). The back gesture also steps back. */}
      <header className="space-y-1 pt-2">
        <div className="flex min-h-11 items-center gap-3">
          {n > 1 ? (
            <button
              type="button"
              onClick={() => go(STEPS[n - 2]!)}
              className="-ml-1 inline-flex min-h-11 items-center gap-0.5 text-body font-medium text-accent-fg"
            >
              <ChevronLeft className="size-5" /> Back
            </button>
          ) : null}
          <p className="ml-auto text-footnote font-medium text-muted tabular-nums">Step {n} of 3</p>
          <div aria-hidden="true" className="flex gap-1">
            {STEPS.map((s, i) => (
              <span key={s} className={`h-1.5 w-6 rounded-full ${i < n ? 'bg-accent' : 'bg-input-border/40'}`} />
            ))}
          </div>
        </div>
        <h1 className="text-title font-bold tracking-[-0.01em] text-fg">
          {step === 'resume'
            ? 'Start from your resume'
            : step === 'search'
              ? "What you're looking for"
              : 'Where to look'}
        </h1>
      </header>

      {step === 'resume' && (
        <>
          <p className="text-body text-muted">
            Shortlist tailors each resume only from things you've confirmed you did. Importing your current resume gives
            you a list to confirm instead of typing it all.
          </p>
          <ResumeImport />
          <Button variant={imported ? 'primary' : 'ghost'} className="w-full" onClick={() => go('search')}>
            {imported ? 'Continue' : 'Skip for now'}
          </Button>
        </>
      )}

      {step === 'search' && (
        <>
          <SearchStep onDone={() => go('sources')} />
          <Button variant="ghost" className="w-full" onClick={() => go('sources')}>
            Skip for now
          </Button>
        </>
      )}

      {step === 'sources' && <SourcesStep onDone={finish} />}
    </main>
  );
}

function SearchStep({ onDone }: { onDone: () => void }) {
  const prefs = usePreferences();
  if (!prefs.data) return <Skeleton className="h-96" />;
  // A new account starts from neutral settings, not from defaults tuned for someone else.
  const initial = prefs.data.isDefault ? STARTER_DISCOVERY_PREFERENCES : prefs.data.preferences;
  return <SearchSettingsForm initial={initial} onDone={onDone} submitLabel="Save and continue" />;
}

// Companies in the shared catalog (docs/discovery.md §9.16) that hire where the user said they
// can work on site — followed in one tap. Hidden when they named no places or none match.
function NearbyCompanies() {
  const prefs = usePreferences();
  const catalog = useCatalog({});
  const follow = useFollowPlaces();
  const places = prefs.data && !prefs.data.isDefault ? prefs.data.preferences.onsiteLocations : [];
  const matches = (catalog.data ?? []).filter((e) => e.type !== 'AGGREGATOR_API' && regionMatches(e.regions, places));
  if (places.length === 0 || matches.length === 0) return null;
  const done = follow.isSuccess;
  return (
    <Card className="space-y-2 p-4">
      <p className="flex items-center gap-2 font-semibold text-fg">
        <Building2 className="size-4" aria-hidden="true" /> Companies near you
      </p>
      <p className="text-footnote text-muted">
        {matches.length} {matches.length === 1 ? 'company hires' : 'companies hire'} where you work on site:{' '}
        {matches
          .slice(0, 4)
          .map((e) => e.name)
          .join(', ')}
        {matches.length > 4 ? ' and more' : ''}. Pick others any time on Sources.
      </p>
      <Button
        className="w-full"
        variant={done ? 'secondary' : 'tinted'}
        disabled={follow.isPending || done}
        onClick={() => follow.mutate(places)}
      >
        {done ? 'Following them' : `Follow ${matches.length} ${matches.length === 1 ? 'company' : 'companies'}`}
      </Button>
      {follow.isError && <p className="text-caption text-danger-fg">{follow.error.message}</p>}
    </Card>
  );
}

function SourcesStep({ onDone }: { onDone: () => void }) {
  const boards = useAddRemoteBoards();
  return (
    <div className="space-y-3">
      <NearbyCompanies />
      <Card className="space-y-2 p-4">
        <p className="flex items-center gap-2 font-semibold text-fg">
          <Globe className="size-4" aria-hidden="true" /> Remote job boards
        </p>
        <p className="text-footnote text-muted">
          Remote OK, Remotive, Himalayas, We Work Remotely and others, checked every night and filtered by what you just
          set.
        </p>
        {/* Tinted, not primary: "Done" below is the one primary action on this step. */}
        <Button
          className="w-full"
          variant={boards.isSuccess ? 'secondary' : 'tinted'}
          disabled={boards.isPending || boards.isSuccess}
          onClick={() => boards.mutate()}
        >
          {boards.isSuccess ? 'Following them' : 'Follow remote boards'}
        </Button>
      </Card>
      <Card className="space-y-2 p-4">
        <p className="flex items-center gap-2 font-semibold text-fg">
          <Mail className="size-4" aria-hidden="true" /> LinkedIn, Indeed and other job alerts
        </p>
        <p className="text-footnote text-muted">
          Shortlist can read the job-alert emails those sites send you — only from one Gmail label you choose.
        </p>
        {/* Leaving for Sources finishes onboarding: until something is saved, the gate in
            App.tsx would otherwise send the user straight back to step 1 (UI audit N3). */}
        <PushLink
          to="/sources"
          dir="forward"
          onClick={() => localStorage.setItem(ONBOARDING_DONE_KEY, '1')}
          className={`${buttonStyles('secondary')} w-full`}
        >
          Set up on Sources
        </PushLink>
      </Card>
      <Button size="lg" className="w-full" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
