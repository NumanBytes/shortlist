import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AdminPage } from './features/admin/AdminPage';
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailGate, VerifyEmailPage } from './features/auth/AccountEmail';
import { AuthForm } from './features/auth/AuthForm';
import { useAuth } from './features/auth/AuthProvider';
import { ExperiencePage } from './features/experience/ExperiencePage';
import { PricingPage } from './features/legal/PricingPage';
import { PrivacyPage } from './features/legal/PrivacyPage';
import { RefundsPage } from './features/legal/RefundsPage';
import { TermsPage } from './features/legal/TermsPage';
import { JobsLayout, NoJobSelected } from './features/jobs/JobsPage';
import { ApplicationsLayout, NoApplicationSelected } from './features/applications/ApplicationsPage';
import { JobDetailPage } from './features/jobs/job-detail/JobDetailPage';
import { ONBOARDING_DONE_KEY, WelcomePage } from './features/onboarding/WelcomePage';
import { ProfilePage } from './features/profile/ProfilePage';
import { ResumePage } from './features/resume/ResumePage';
import { KitPage } from './features/kit/KitPage';
import { SourcesPage } from './features/sources/SourcesPage';
import { AppShell } from './layout/AppShell';
import { useOnboarding } from './lib/queries';

// Signed-in pages. While the session is being restored from the refresh cookie we
// don't know yet, so render nothing rather than flashing the login page.
function RequireAuth() {
  const { state } = useAuth();
  if (state.status === 'loading') return <FullPageMessage>Loading…</FullPageMessage>;
  if (state.status === 'signedOut') return <Navigate to="/login" replace />;
  // The API refuses an unverified account everything but this (docs/security.md §8.7).
  if (!state.user.emailVerifiedAt) return <VerifyEmailGate />;
  return <Outlet />;
}

// A brand-new account (nothing saved yet) starts at /welcome, once (docs/discovery.md §9.13).
// Finishing it — even with every step skipped — is remembered, so it never traps the user.
export function OnboardingGate() {
  const onboarding = useOnboarding();
  const { pathname } = useLocation();
  const done = localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  if (onboarding.data?.needed && !done && pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

function RedirectIfSignedIn() {
  const { state } = useAuth();
  if (state.status === 'loading') return <FullPageMessage>Loading…</FullPageMessage>;
  if (state.status === 'signedIn') return <Navigate to="/" replace />;
  return <Outlet />;
}

function FullPageMessage({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center text-muted">{children}</div>;
}

export function App() {
  return (
    <Routes>
      <Route element={<RequireAuth />}>
        <Route element={<OnboardingGate />}>
          <Route element={<AppShell />}>
            <Route element={<JobsLayout />}>
              <Route index element={<NoJobSelected />} />
              <Route path="jobs/:jobId" element={<JobDetailPage />} />
            </Route>
            <Route path="applications" element={<ApplicationsLayout />}>
              <Route index element={<NoApplicationSelected />} />
              <Route path=":jobId" element={<JobDetailPage />} />
            </Route>
            <Route path="jobs/:jobId/resume" element={<ResumePage />} />
            <Route path="jobs/:jobId/kit" element={<KitPage />} />
            <Route path="experience" element={<ExperiencePage />} />
            {/* Evidence became Experience (docs/web-design.md §8.4.8); old links keep working. */}
            <Route path="evidence" element={<KeepQuery to="/experience" />} />
            <Route path="sources" element={<SourcesPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="welcome" element={<WelcomePage />} />
          </Route>
        </Route>
      </Route>
      <Route element={<RedirectIfSignedIn />}>
        <Route path="login" element={<AuthForm mode="login" />} />
        <Route path="register" element={<AuthForm mode="register" />} />
      </Route>
      {/* Opened from email links: signed in or not. */}
      <Route path="verify-email" element={<VerifyEmailPage />} />
      <Route path="forgot-password" element={<ForgotPasswordPage />} />
      <Route path="reset-password" element={<ResetPasswordPage />} />
      {/* Public policy pages (docs/security.md §8.9): Paddle reviews them signed out. */}
      <Route path="pricing" element={<PricingPage />} />
      <Route path="terms" element={<TermsPage />} />
      <Route path="privacy" element={<PrivacyPage />} />
      <Route path="refunds" element={<RefundsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// A redirect that keeps the query string, so `/evidence?edit=<id>` still opens that item.
function KeepQuery({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}
