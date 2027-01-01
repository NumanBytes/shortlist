import {
  buildApplicationKit,
  LINKEDIN_NOTE_LIMIT,
  type ApplicationKit,
  type KitFact,
  type KitMessage,
} from '@shortlist/shared';
import { ChevronLeft, Copy, ExternalLink, FileText, Info, Mail, Pencil } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { ApplicationAnswersForm } from '../../components/ApplicationAnswersForm';
import { PushLink } from '../../components/PushLink';
import { useToast } from '../../components/Toast';
import {
  Button,
  buttonStyles,
  Card,
  EmptyState,
  IconButton,
  INPUT,
  SectionLabel,
  Sheet,
  Skeleton,
} from '../../components/ui';
import {
  useApplicationAnswers,
  useEducation,
  useJobDetail,
  useNeverClaims,
  useProfile,
  useSkills,
  useWorkExperiences,
} from '../../lib/queries';

// The application kit (docs/resume.md §13.5): how to apply, the answers forms ask for, and
// drafted messages — all built in the browser from the user's confirmed data by
// `buildApplicationKit()`, so nothing here costs a plan unit or claims what isn't confirmed.
// Shortlist prepares; the user copies, sends and submits (docs/product.md §1.2).
export function KitPage() {
  const { jobId = '' } = useParams();
  const job = useJobDetail(jobId, true);
  const profile = useProfile();
  const roles = useWorkExperiences();
  const education = useEducation();
  const skills = useSkills();
  const never = useNeverClaims();
  const answers = useApplicationAnswers();
  const [editing, setEditing] = useState(false);

  const all = [job, profile, roles, education, skills, never, answers];
  const ready = all.every((q) => q.isSuccess);
  // Cheap and pure, so built on every render from whatever the queries hold.
  const kit = ready
    ? buildApplicationKit({
        job: job.data!,
        profile: profile.data!,
        roles: roles.data!,
        education: education.data!,
        skills: skills.data!,
        neverClaims: never.data!,
        answers: answers.data!,
      })
    : null;

  return (
    <main className="mx-auto max-w-2xl space-y-3 pb-8">
      <nav className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <PushLink
          to={`/jobs/${jobId}`}
          dir="back"
          className="-ml-1 flex min-h-11 min-w-0 items-center gap-0.5 text-headline font-medium text-accent-fg"
        >
          <ChevronLeft className="size-6 shrink-0" />
          <span className="truncate">{job.data?.company ?? 'Job'}</span>
        </PushLink>
        <h1 className="text-body font-semibold whitespace-nowrap text-fg">Application kit</h1>
        <span />
      </nav>

      {all.some((q) => q.isError) && (
        <EmptyState icon={<Info className="size-6" />} title="Couldn't load the kit">
          The server didn't respond. Try again in a moment.
        </EmptyState>
      )}
      {!kit && !all.some((q) => q.isError) && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      )}

      {kit && job.data && (
        <>
          <header className="px-1 pt-1">
            <p className="text-title font-bold tracking-[-0.02em] text-fg">{job.data.title}</p>
            <p className="text-body text-muted">{job.data.company}</p>
          </header>

          <HowToApply kit={kit} jobId={jobId} company={job.data.company} />
          <Answers kit={kit} onEdit={() => setEditing(true)} />
          <section aria-label="Messages" className="space-y-2.5 pt-2">
            <SectionLabel>Messages to send yourself</SectionLabel>
            {kit.messages.map((m) => (
              <Message key={m.id} message={m} email={kit.route.kind === 'email' ? kit.route.email : null} />
            ))}
          </section>

          <p className="flex gap-2 px-1 text-caption text-muted">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            Drafted from what you've confirmed in Experience, so it never says more than you have. Read it, change what
            you like, and send it yourself.
          </p>

          {answers.data && (
            <Sheet open={editing} onClose={() => setEditing(false)} title="Answers for application forms">
              {editing && <ApplicationAnswersForm initial={answers.data} onDone={() => setEditing(false)} />}
            </Sheet>
          )}
        </>
      )}
    </main>
  );
}

function HowToApply({ kit, jobId, company }: { kit: ApplicationKit; jobId: string; company: string }) {
  const r = kit.route;
  const cover = kit.messages.find((m) => m.id === 'cover')!;
  return (
    <Card className="space-y-3 px-4 py-3.5">
      <p className="text-body font-semibold text-fg">How to apply</p>
      {r.kind === 'email' ? (
        <>
          <p className="text-body text-fg">
            The posting asks for CVs by email to <span className="font-semibold break-all">{r.email}</span>.
          </p>
          <a href={mailto(r.email, cover.subject, cover.text)} className={`${buttonStyles('primary', 'md')} w-full`}>
            <Mail className="size-4" /> Write the email
          </a>
          <p className="text-caption text-muted">
            Your mail app opens with the cover note below. Attach your resume PDF, read it over, and send it yourself.
            {r.others.length > 0 && ` The posting also mentions ${r.others.join(', ')}.`}
          </p>
        </>
      ) : r.kind === 'site' ? (
        <>
          <p className="text-body text-fg">
            On {siteName(r.url, company)}. Copy your answers and the cover note below into the form.
          </p>
          {/* rel="noopener" but not "noreferrer": aggregators ask for referral traffic. */}
          <a href={r.url} target="_blank" rel="noopener" className={`${buttonStyles('primary', 'md')} w-full`}>
            Open the posting <ExternalLink className="size-4" />
          </a>
        </>
      ) : (
        <p className="text-body text-fg">
          The posting doesn't say. Look for the role on {company}'s careers page, or ask the person who shared it.
        </p>
      )}
      <PushLink
        to={`/jobs/${jobId}/resume`}
        dir="forward"
        className="flex min-h-11 items-center gap-2 border-t border-border pt-3 text-body font-semibold text-accent-fg"
      >
        <FileText className="size-4" /> Your resume for this job
      </PushLink>
    </Card>
  );
}

function Answers({ kit, onEdit }: { kit: ApplicationKit; onEdit: () => void }) {
  const missing = kit.facts.filter((f) => f.key && !f.value).length;
  return (
    <section aria-label="Answers for application forms" className="space-y-2 pt-2">
      <div className="flex items-center justify-between gap-3">
        <SectionLabel>Answers for application forms</SectionLabel>
        <Button size="sm" variant="ghost" className="text-accent-fg" onClick={onEdit}>
          <Pencil className="size-4" /> Edit
        </Button>
      </div>
      <Card className="divide-y divide-border">
        {kit.facts
          .filter((f) => f.value)
          .map((f) => (
            <FactRow key={f.label} fact={f} />
          ))}
        {kit.skillYears.length > 0 && (
          <div className="px-4 pt-3 pb-1">
            <p className="text-caption font-medium text-muted">With the skills this job asks for</p>
            <ul className="divide-y divide-border">
              {kit.skillYears.map((s) => (
                <FactRow key={s.skill} fact={{ label: s.skill, value: s.text }} inset />
              ))}
            </ul>
          </div>
        )}
        {missing > 0 && (
          <button
            type="button"
            onClick={onEdit}
            className="flex min-h-12 w-full items-center px-4 text-left text-footnote font-medium text-accent-fg"
          >
            Add {missing === 1 ? 'one more answer' : `${missing} more answers`} — notice period, salary and the like
          </button>
        )}
      </Card>
    </section>
  );
}

function FactRow({ fact, inset = false }: { fact: KitFact; inset?: boolean }) {
  const copy = useCopy();
  const Tag = inset ? 'li' : 'div';
  return (
    <Tag className={`flex items-center gap-2 py-2 ${inset ? '' : 'px-4'}`}>
      <div className="min-w-0 flex-1">
        <p className="text-caption text-muted">{fact.label}</p>
        <p className="text-body break-words text-fg">{fact.value}</p>
      </div>
      <IconButton label={`Copy ${fact.label}`} onClick={() => copy(fact.value!, fact.label)}>
        <Copy className="size-4" />
      </IconButton>
    </Tag>
  );
}

function Message({ message: m, email }: { message: KitMessage; email: string | null }) {
  const copy = useCopy();
  // Edits stay on this screen (and are what's copied or emailed); they aren't saved.
  const [text, setText] = useState(m.text);
  const over = m.id === 'linkedin' && text.length > LINKEDIN_NOTE_LIMIT;
  return (
    <Card className="space-y-2.5 px-4 py-3.5">
      <div>
        <p className="text-body font-semibold text-fg">{m.title}</p>
        <p className="text-caption text-muted">{m.hint}</p>
      </div>
      {m.subject && (
        <div className="flex items-center gap-2 rounded-md bg-surface-2 px-3 py-1.5">
          <p className="min-w-0 flex-1 text-footnote text-fg">
            <span className="text-muted">Subject: </span>
            {m.subject}
          </p>
          <IconButton
            label={`Copy the ${m.title.toLowerCase()} subject`}
            className="size-9"
            onClick={() => copy(m.subject!, 'Subject')}
          >
            <Copy className="size-4" />
          </IconButton>
        </div>
      )}
      <label htmlFor={`msg-${m.id}`} className="sr-only">
        {m.title}
      </label>
      <textarea
        id={`msg-${m.id}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={m.id === 'linkedin' ? 4 : 9}
        className={`${INPUT} py-3 leading-snug`}
      />
      {m.id === 'linkedin' && (
        <p className={`text-caption tabular-nums ${over ? 'text-danger-fg' : 'text-muted'}`}>
          {text.length} of {LINKEDIN_NOTE_LIMIT} characters
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="tinted" onClick={() => copy(text, m.title)}>
          <Copy className="size-4" /> Copy
        </Button>
        {email && m.subject && (
          <a href={mailto(email, m.subject, text)} className={buttonStyles('secondary', 'sm')}>
            <Mail className="size-4" /> Open in mail app
          </a>
        )}
        {text !== m.text && (
          <Button size="sm" variant="ghost" onClick={() => setText(m.text)}>
            Undo my changes
          </Button>
        )}
      </div>
    </Card>
  );
}

function useCopy() {
  const toast = useToast();
  return (text: string, what: string) =>
    void navigator.clipboard?.writeText(text).then(
      () => toast({ text: `${what} copied` }),
      () => toast({ text: "Couldn't copy — select the text instead", tone: 'error' }),
    );
}

const mailto = (to: string, subject = '', body = '') =>
  `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// "acme.com's site" for a company's own page; the board's name for an aggregator.
function siteName(url: string, company: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host.toLowerCase().includes(
      company
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 6),
    )
      ? `${company}'s site`
      : host;
  } catch {
    return 'the posting';
  }
}
