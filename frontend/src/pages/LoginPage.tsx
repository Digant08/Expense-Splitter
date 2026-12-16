import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, LogIn } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Card, Input, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { loginSchema, type LoginFormValues } from '../lib/validation';

export function LoginPage() {
  const { signInWithPassword, signInWithGoogle, supabaseReady } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [serverError, setServerError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    setUnverifiedEmail(null);
    try {
      await signInWithPassword({ email: values.email, password: values.password });
      showToast({ message: 'Signed in cleanly', tone: 'success' });
      navigate(fromPath, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to log in.';
      setServerError(msg);
      if (/verify your email/i.test(msg)) {
        setUnverifiedEmail(values.email.trim().toLowerCase());
      }
    }
  }

  async function handleGoogle() {
    setServerError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  }

  return (
    <AuthLayout>
      <div className="mx-auto max-w-md space-y-5">
        <Link
          to="/welcome"
          className="theme-focus inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to welcome</span>
        </Link>

        <Card padding="lg" className="space-y-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold">Welcome back</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Log in to your verified SplitIt account.
            </p>
          </div>

          <Button
            variant="secondary"
            className="w-full"
            disabled={!supabaseReady}
            onClick={() => void handleGoogle()}
          >
            Continue with Google
          </Button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
            <span className="mx-3 text-xs text-[var(--text-muted)]">or email</span>
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
          </div>

          {serverError && (
            <div
              role="alert"
              className="space-y-2 rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
            >
              <p>{serverError}</p>
              {unverifiedEmail && (
                <Link
                  to={`/signup?verify=${encodeURIComponent(unverifiedEmail)}`}
                  className="inline-block underline"
                >
                  Enter verification OTP for {unverifiedEmail}
                </Link>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="aarav.mehta@iitb.ac.in"
              error={errors.email?.message}
              {...register('email')}
            />

            <div className="space-y-1">
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Your password"
                error={errors.password?.message}
                {...register('password')}
              />
              <div className="flex justify-end">
                <Link
                  to="/forgot-password"
                  className="theme-focus py-1 text-xs font-semibold text-[var(--positive-fg)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              loading={isSubmitting}
              leftIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
            >
              Log in
            </Button>
          </form>

          <p className="text-center text-xs text-[var(--text-muted)]">
            New to SplitIt?{' '}
            <Link
              to="/signup"
              state={location.state}
              className="theme-focus font-bold text-[var(--positive-fg)] underline"
            >
              Create account with OTP
            </Link>
          </p>
        </Card>
      </div>
    </AuthLayout>
  );
}
