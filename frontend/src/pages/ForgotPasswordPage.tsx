import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Card, Input, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../lib/validation';

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const { showToast } = useToast();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values: ForgotPasswordValues) {
    setServerError(null);
    try {
      await requestPasswordReset(values.email);
      setSentTo(values.email.trim().toLowerCase());
      showToast({ message: 'Password reset link emailed', tone: 'success' });
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Unable to send password reset email.'
      );
    }
  }

  return (
    <AuthLayout>
      <div className="mx-auto max-w-md space-y-5">
        <Link
          to="/login"
          className="theme-focus inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to login</span>
        </Link>

        <Card padding="lg" className="space-y-5">
          {sentTo ? (
            <div className="space-y-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="font-display text-2xl font-bold">Check your inbox</h1>
              <p className="text-sm text-[var(--text-muted)]">
                If a verified SplitIt account exists for{' '}
                <strong className="text-[var(--text-primary)]">{sentTo}</strong>, we sent
                a password recovery link. Open it to set a new password.
              </p>
              <Link
                to="/login"
                className="theme-focus inline-flex min-h-[44px] items-center font-semibold text-sm text-[var(--positive-fg)] underline"
              >
                Return to Log in
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold">Reset password</h1>
                <p className="text-sm text-[var(--text-muted)]">
                  Enter your verified email and we will send a recovery link.
                </p>
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
                >
                  {serverError}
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

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={isSubmitting}
                >
                  Send reset link
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </AuthLayout>
  );
}
