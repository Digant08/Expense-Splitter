import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Card } from '../components/ui';

export function LegalPage({ doc }: { doc: 'privacy' | 'terms' }) {
  const isPrivacy = doc === 'privacy';

  return (
    <AuthLayout>
      <div className="mx-auto max-w-2xl space-y-5">
        <Link
          to="/welcome"
          className="theme-focus inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </Link>

        <Card padding="lg" className="space-y-4">
          <h1 className="font-display text-2xl font-bold">
            {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
          </h1>

          {isPrivacy ? (
            <div className="space-y-3 text-sm text-[var(--text-muted)]">
              <p>
                SplitIt stores only the minimum information required to manage shared
                Indian Rupee (₹) ledgers: your verified email address, display name,
                optional UPI ID, and optional avatar photo.
              </p>
              <p>
                Authentication, OTP verification, and password resets are handled by
                Supabase Auth over HTTPS. Every backend endpoint enforces verified JWT
                signatures and group membership checks, backed by PostgreSQL Row Level
                Security.
              </p>
              <p>
                You can export your account data as JSON or delete your account at any
                time from Profile &amp; Settings.
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-sm text-[var(--text-muted)]">
              <p>
                SplitIt helps friends, hostel rooms, trips, and mess groups track shared
                expenses in integer paise (₹) and generate optional UPI deep links.
              </p>
              <p>
                SplitIt is a ledger and convenience tool; UPI transfers are executed by
                your own UPI app and recorded only when confirmed by group members.
              </p>
              <p>
                Accounts require verified email ownership. You agree not to abuse rate
                limits, attempt unauthorized group access, or upload non-image payloads.
              </p>
            </div>
          )}
        </Card>
      </div>
    </AuthLayout>
  );
}
