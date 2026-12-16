import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Card, Input, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { resetPasswordSchema, type ResetPasswordValues } from '../lib/validation';

export function ResetPasswordPage() {
  const { updatePassword, isAuthenticated, authLoading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  async function onSubmit(values: ResetPasswordValues) {
    setServerError(null);
    try {
      await updatePassword(values.password);
      showToast({ message: 'Password updated successfully', tone: 'success' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to update password.');
    }
  }

  return (
    <AuthLayout>
      <div className="mx-auto max-w-md space-y-5">
        <Card padding="lg" className="space-y-5">
          <div className="space-y-2">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="font-display text-2xl font-bold">Choose a new password</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Set a strong password with at least 8 characters, letters, and numbers.
            </p>
          </div>

          {!authLoading && !isAuthenticated ? (
            <div className="space-y-3 rounded-[var(--radius-control)] bg-[var(--amber-soft-bg)] p-4 text-xs font-semibold text-[var(--amber-soft-fg)]">
              <p>
                Open the recovery link from your email to verify this browser session
                before resetting your password.
              </p>
              <Link to="/forgot-password" className="inline-block underline">
                Request a new reset link
              </Link>
            </div>
          ) : (
            <>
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
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  error={errors.password?.message}
                  {...register('password')}
                />

                <Input
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={isSubmitting}
                >
                  Save new password
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </AuthLayout>
  );
}
