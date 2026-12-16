import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Card, SkeletonCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';

export function AuthCallbackPage() {
  const { isAuthenticated, authLoading } = useAuth();
  const navigate = useNavigate();

  const callbackError = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const queryParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawDesc =
      queryParams.get('error_description')?.trim() ||
      hashParams.get('error_description')?.trim();
    const rawCode = queryParams.get('error')?.trim() || hashParams.get('error')?.trim();

    if (rawCode === 'access_denied' && !rawDesc) {
      return 'Google sign-in was cancelled. You can try again anytime.';
    }
    return rawDesc || rawCode || null;
  }, []);

  useEffect(() => {
    if (!callbackError && !authLoading && isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [authLoading, callbackError, isAuthenticated, navigate]);

  return (
    <AuthLayout>
      <div className="mx-auto max-w-md space-y-4">
        <Card padding="lg" className="space-y-4">
          <h1 className="font-display text-2xl font-bold">
            {callbackError ? 'Sign-in interrupted' : 'Completing sign-in'}
          </h1>

          {callbackError ? (
            <div className="space-y-3">
              <p
                role="alert"
                className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
              >
                {callbackError}
              </p>
              <Link
                to="/login"
                className="theme-focus inline-flex min-h-[44px] items-center font-bold text-sm text-[var(--positive-fg)] underline"
              >
                Back to Log in
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[var(--text-muted)]">
                Signing you in and loading your account...
              </p>
              <SkeletonCard />
            </div>
          )}
        </Card>
      </div>
    </AuthLayout>
  );
}
