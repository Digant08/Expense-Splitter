import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { AvatarStack, Button, Card, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../lib/format';

export function WelcomePage() {
  const { signInWithGoogle, supabaseReady } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  async function handleGoogle() {
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Google sign-in unavailable',
        tone: 'danger',
      });
    }
  }

  return (
    <AuthLayout>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
        <div className="space-y-6 lg:col-span-7">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--positive-soft-bg)] px-3 py-1 text-xs font-bold text-[var(--positive-soft-fg)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Built for Indian hostels, trips &amp; mess clubs</span>
          </span>

          <h1 className="font-display text-3xl font-bold leading-[1.1] tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Split shared expenses in <span className="text-[var(--positive-fg)]">₹</span>{' '}
            without losing a paisa.
          </h1>

          <p className="max-w-xl text-base text-[var(--text-muted)]">
            Track multi-payer trips, hostel room bills, and daily chai runs with exact
            integer-paise math, fair largest-remainder splits, simplified settle-up plans,
            and one-tap UPI deep links.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              variant="primary"
              size="lg"
              onClick={() => navigate('/signup')}
              leftIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            >
              Create Account (OTP)
            </Button>

            <Link
              to="/login"
              className="theme-focus inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
            >
              Log in
            </Link>

            <Button
              variant="secondary"
              size="lg"
              disabled={!supabaseReady}
              onClick={() => void handleGoogle()}
            >
              Continue with Google
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
            <Card padding="md" className="space-y-1.5">
              <CheckCircle2
                className="h-4 w-4 text-[var(--positive-fg)]"
                aria-hidden="true"
              />
              <h2 className="text-xs font-bold text-[var(--text-primary)]">
                Exact paise math
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Bigint paise storage &amp; largest-remainder splits with zero drift.
              </p>
            </Card>
            <Card padding="md" className="space-y-1.5">
              <Smartphone
                className="h-4 w-4 text-[var(--sky-soft-fg)]"
                aria-hidden="true"
              />
              <h2 className="text-xs font-bold text-[var(--text-primary)]">
                UPI-ready settle up
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Simplify group debts + launch instant upi://pay deep links.
              </p>
            </Card>
            <Card padding="md" className="space-y-1.5">
              <ShieldCheck
                className="h-4 w-4 text-[var(--violet-soft-fg)]"
                aria-hidden="true"
              />
              <h2 className="text-xs font-bold text-[var(--text-primary)]">
                Verified accounts only
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Protected with email OTP verification and Google sign-in.
              </p>
            </Card>
          </div>
        </div>

        <Card variant="hero" padding="lg" className="space-y-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[var(--text-hero-muted)]">
                Sample trip ledger
              </p>
              <h2 className="font-display text-lg font-bold text-[var(--text-hero)]">
                Goa Sem-Break &apos;26
              </h2>
            </div>
            <AvatarStack names={['Aarav', 'Rohan', 'Priya', 'Kabir', 'Meera']} />
          </div>

          <div className="rounded-[var(--radius-control)] border border-[var(--hero-subcard-border)] bg-[var(--hero-subcard-bg)] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--text-hero-muted)]">
              <span>Anjuna Beach Villa (2 nights)</span>
              <span className="font-semibold">Equal split (5)</span>
            </div>
            <p className="font-display text-2xl font-bold tabular-nums text-[var(--text-hero)]">
              {formatINR(1800000)}
            </p>
            <p className="text-xs font-semibold text-[var(--positive-fg)]">
              You get back {formatINR(620000)} · Net balances sum to ₹0.00
            </p>
          </div>

          <div className="space-y-1 text-xs text-[var(--text-hero-muted)]">
            <p>
              Rupee formatting preview:{' '}
              <strong className="font-display tabular-nums text-[var(--text-hero)]">
                {formatINR(12345650)}
              </strong>
            </p>
            <p>Installable PWA with System, Light &amp; Dark modes.</p>
          </div>
        </Card>
      </div>
    </AuthLayout>
  );
}
