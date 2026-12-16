import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, KeyRound, MailCheck, RefreshCw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button, Card, Input, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import {
  otpSchema,
  signupSchema,
  type OtpFormValues,
  type SignupFormValues,
} from '../lib/validation';

const OTP_EXPIRY_SECONDS = 600;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

export function SignupPage() {
  const {
    signUpWithOtp,
    verifyEmailOtp,
    resendSignupOtp,
    signInWithGoogle,
    supabaseReady,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const fromPath = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const initialVerifyEmail = searchParams.get('verify')?.trim() ?? '';
  const [step, setStep] = useState<'form' | 'otp'>(initialVerifyEmail ? 'otp' : 'form');
  const [pendingEmail, setPendingEmail] = useState(initialVerifyEmail);
  const [attemptsLeft, setAttemptsLeft] = useState(OTP_MAX_ATTEMPTS);
  const [expirySeconds, setExpirySeconds] = useState(OTP_EXPIRY_SECONDS);
  const [cooldownSeconds, setCooldownSeconds] = useState(OTP_RESEND_COOLDOWN_SECONDS);
  const [serverError, setServerError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const signupForm = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const otpForm = useForm<OtpFormValues>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  });

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = window.setInterval(() => {
      setExpirySeconds((prev) => Math.max(0, prev - 1));
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  async function onSubmitSignup(values: SignupFormValues) {
    setServerError(null);
    try {
      const result = await signUpWithOtp({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
      });
      if (result.duplicateEmailSuspected) {
        setServerError(
          'An account with this email may already exist. Try logging in or resetting your password.'
        );
        return;
      }
      if (!result.needsEmailVerification) {
        navigate(fromPath, { replace: true });
        return;
      }
      setPendingEmail(values.email.trim().toLowerCase());
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      setExpirySeconds(OTP_EXPIRY_SECONDS);
      setCooldownSeconds(OTP_RESEND_COOLDOWN_SECONDS);
      otpForm.reset({ otp: '' });
      setStep('otp');
      showToast({
        message: `Verification email sent to ${values.email.trim().toLowerCase()}`,
        tone: 'success',
      });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Sign-up failed.');
    }
  }

  async function onVerifyOtp(values: OtpFormValues) {
    setServerError(null);
    if (expirySeconds <= 0) {
      setServerError('Verification code expired after 10 minutes. Request a new code.');
      return;
    }
    if (attemptsLeft <= 0) {
      setServerError(
        'Maximum 5 OTP attempts reached. Request a fresh verification code.'
      );
      return;
    }

    try {
      await verifyEmailOtp({ email: pendingEmail, token: values.otp });
      showToast({ message: 'Email verified — welcome to SplitIt!', tone: 'success' });
      navigate(fromPath, { replace: true });
    } catch (err) {
      const remaining = Math.max(0, attemptsLeft - 1);
      setAttemptsLeft(remaining);
      const base = err instanceof Error ? err.message : 'Invalid verification code.';
      setServerError(
        remaining > 0
          ? `${base} (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`
          : 'Too many invalid attempts (0 remaining). Request a fresh code below.'
      );
    }
  }

  async function handleResendOtp() {
    if (cooldownSeconds > 0 || !pendingEmail || resending) return;
    setServerError(null);
    setResending(true);
    try {
      await resendSignupOtp(pendingEmail);
      setCooldownSeconds(OTP_RESEND_COOLDOWN_SECONDS);
      setExpirySeconds(OTP_EXPIRY_SECONDS);
      setAttemptsLeft(OTP_MAX_ATTEMPTS);
      otpForm.reset({ otp: '' });
      showToast({ message: `Sent a new verification email to ${pendingEmail}` });
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Could not resend verification code.'
      );
    } finally {
      setResending(false);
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

  const mins = String(Math.floor(expirySeconds / 60)).padStart(2, '0');
  const secs = String(expirySeconds % 60).padStart(2, '0');
  const otpLocked = expirySeconds <= 0 || attemptsLeft <= 0;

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
          {step === 'form' ? (
            <>
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold">Create your account</h1>
                <p className="text-sm text-[var(--text-muted)]">
                  Your SplitIt profile activates only after your email is verified.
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
                  className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
                >
                  {serverError}
                </div>
              )}

              <form
                onSubmit={signupForm.handleSubmit(onSubmitSignup)}
                className="space-y-4"
                noValidate
              >
                <Input
                  label="Full name"
                  autoComplete="name"
                  placeholder="Aarav Mehta"
                  error={signupForm.formState.errors.fullName?.message}
                  {...signupForm.register('fullName')}
                />

                <Input
                  label="Email"
                  type="email"
                  autoComplete="email"
                  placeholder="aarav.mehta@iitb.ac.in"
                  error={signupForm.formState.errors.email?.message}
                  {...signupForm.register('email')}
                />

                <Input
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters with letters & numbers"
                  error={signupForm.formState.errors.password?.message}
                  {...signupForm.register('password')}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={signupForm.formState.isSubmitting}
                >
                  Send verification code
                </Button>
              </form>

              <p className="text-center text-xs text-[var(--text-muted)]">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="theme-focus font-bold text-[var(--positive-fg)] underline"
                >
                  Log in
                </Link>
              </p>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]">
                  <MailCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <h1 className="font-display text-2xl font-bold">Verify your email</h1>
                <p className="text-sm text-[var(--text-muted)]">
                  Enter the 6-digit verification code sent to{' '}
                  <strong className="text-[var(--text-primary)]">{pendingEmail}</strong>{' '}
                  or click the confirmation link in that email.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-raised)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--text-muted)]">
                  Expires in{' '}
                  <strong className="font-display tabular-nums text-[var(--text-primary)]">
                    {mins}:{secs}
                  </strong>
                </span>
                <span className="font-semibold text-[var(--amber-soft-fg)]">
                  {attemptsLeft} / {OTP_MAX_ATTEMPTS} attempts left
                </span>
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] bg-[var(--negative-soft-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--negative-soft-fg)]"
                >
                  {serverError}
                </div>
              )}

              <form
                onSubmit={otpForm.handleSubmit(onVerifyOtp)}
                className="space-y-4"
                noValidate
              >
                <Input
                  label="6-digit OTP code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  error={otpForm.formState.errors.otp?.message}
                  {...otpForm.register('otp')}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={otpLocked}
                  loading={otpForm.formState.isSubmitting}
                >
                  Verify &amp; activate account
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={cooldownSeconds > 0 || resending}
                  loading={resending}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => void handleResendOtp()}
                >
                  {cooldownSeconds > 0
                    ? `Resend OTP (${cooldownSeconds}s)`
                    : 'Resend OTP'}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setServerError(null);
                    setStep('form');
                  }}
                >
                  Change email
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </AuthLayout>
  );
}
