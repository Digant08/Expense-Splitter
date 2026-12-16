import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  Activity,
  CheckCircle2,
  Database,
  IndianRupee,
  Plus,
  ReceiptIndianRupee,
  ShieldCheck,
} from 'lucide-react';
import { z } from 'zod';
import {
  Avatar,
  AvatarStack,
  Button,
  Card,
  Input,
  Sheet,
  SkeletonCard,
  ThemeSwitch,
  useToast,
} from '../components/ui';
import { useTheme } from '../context/ThemeContext';
import { fetchApiHealth, fetchDbHealth } from '../lib/api';
import { formatINR } from '../lib/format';
import { isSupabaseConfigured } from '../lib/supabase';

const quickExpenseSchema = z.object({
  description: z.string().trim().min(2, 'Enter at least 2 characters'),
  amountRupees: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid ₹ amount (e.g. 450 or 450.50)'),
});

type QuickExpenseForm = z.infer<typeof quickExpenseSchema>;

export function FoundationPage() {
  const { resolvedTheme, preference } = useTheme();
  const { showToast } = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [savedLabel, setSavedLabel] = useState<string | null>(null);

  const apiHealth = useQuery({
    queryKey: ['health', 'api'],
    queryFn: fetchApiHealth,
    retry: false,
  });

  const dbHealth = useQuery({
    queryKey: ['health', 'db'],
    queryFn: fetchDbHealth,
    retry: false,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<QuickExpenseForm>({
    resolver: zodResolver(quickExpenseSchema),
    defaultValues: {
      description: '',
      amountRupees: '',
    },
  });

  function onSubmit(values: QuickExpenseForm) {
    const [whole = '0', frac = ''] = values.amountRupees.split('.');
    const paise =
      Number.parseInt(whole, 10) * 100 + Number.parseInt(frac.padEnd(2, '0'), 10);
    const formatted = formatINR(paise);
    setSavedLabel(`${values.description} · ${formatted}`);
    setSheetOpen(false);
    reset();
    showToast({
      message: `Validated "${values.description}" (${formatted})`,
      actionLabel: 'Undo',
      onAction: () => setSavedLabel(null),
    });
  }

  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 sm:px-6 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-bg)] text-[var(--accent-fg)]">
              <ReceiptIndianRupee className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block truncate font-display text-lg font-bold leading-tight">
                SplitIt
              </span>
              <span className="block truncate text-[11px] font-medium text-[var(--text-muted)]">
                Phase 1 · Foundation
              </span>
            </div>
          </div>

          <ThemeSwitch compact />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Hero */}
        <Card variant="hero" padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--positive-soft-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--positive-soft-fg)]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Direction A Tokens · System / Light / Dark</span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-hero)]">
                SplitIt Production Foundation
              </h1>
              <p className="text-sm text-[var(--text-hero-muted)]">
                React 18, FastAPI, Supabase RLS schema, integer-paise formatting (
                <span className="font-display font-bold tabular-nums">
                  {formatINR(12345650)}
                </span>
                ), and accessible component primitives.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setSheetOpen(true)}
              >
                Open Sheet / Modal
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  showToast({
                    message: 'Toast notification with Undo support',
                    actionLabel: 'Undo',
                    onAction: () => showToast({ message: 'Action undone' }),
                  })
                }
              >
                Trigger Toast
              </Button>
            </div>
          </div>
        </Card>

        {/* System Health Checks */}
        <section aria-labelledby="health-heading" className="space-y-3">
          <h2
            id="health-heading"
            className="font-display text-lg font-bold text-[var(--text-primary)]"
          >
            Live stack health checks
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card padding="md" className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  <span>FastAPI Service</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    apiHealth.isSuccess
                      ? 'bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                      : apiHealth.isError
                        ? 'bg-[var(--negative-soft-bg)] text-[var(--negative-soft-fg)]'
                        : 'bg-[var(--amber-soft-bg)] text-[var(--amber-soft-fg)]'
                  }`}
                >
                  {apiHealth.isSuccess
                    ? 'Healthy'
                    : apiHealth.isError
                      ? 'Offline'
                      : 'Checking'}
                </span>
              </div>
              <p className="font-display text-base font-bold">
                {apiHealth.data
                  ? `${apiHealth.data.service} v${apiHealth.data.version}`
                  : 'Waiting for /api/v1/health'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Env: {apiHealth.data?.environment ?? 'local'}
              </p>
            </Card>

            <Card padding="md" className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  <Database className="h-4 w-4" aria-hidden="true" />
                  <span>Database Probe</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    dbHealth.isSuccess
                      ? 'bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                      : dbHealth.isError
                        ? 'bg-[var(--negative-soft-bg)] text-[var(--negative-soft-fg)]'
                        : 'bg-[var(--amber-soft-bg)] text-[var(--amber-soft-fg)]'
                  }`}
                >
                  {dbHealth.isSuccess
                    ? 'Connected'
                    : dbHealth.isError
                      ? 'Unreachable'
                      : 'Checking'}
                </span>
              </div>
              <p className="font-display text-base font-bold">
                {dbHealth.data ? dbHealth.data.dialect : 'SELECT 1 pending'}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                SQLAlchemy 2 async + Alembic
              </p>
            </Card>

            <Card padding="md" className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Supabase Auth Client
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isSupabaseConfigured()
                      ? 'bg-[var(--positive-soft-bg)] text-[var(--positive-soft-fg)]'
                      : 'bg-[var(--sky-soft-bg)] text-[var(--sky-soft-fg)]'
                  }`}
                >
                  {isSupabaseConfigured() ? 'Configured' : 'Awaiting .env'}
                </span>
              </div>
              <p className="font-display text-base font-bold">
                Theme: {resolvedTheme} ({preference})
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Auth &amp; session only on client
              </p>
            </Card>
          </div>
        </section>

        {/* Component Library Showcase */}
        <section aria-labelledby="kit-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="kit-heading"
              className="font-display text-lg font-bold text-[var(--text-primary)]"
            >
              Design token primitives
            </h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowSkeleton((prev) => !prev)}
            >
              {showSkeleton ? 'Show Live Card' : 'Preview Skeleton'}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card padding="md" className="lg:col-span-6 space-y-4">
              <h3 className="font-display text-base font-bold">Buttons &amp; Avatars</h3>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-2.5">
                  <Avatar name="Aarav Mehta" hue="mint" size="lg" />
                  <Avatar name="Priya Nair" hue="violet" size="md" />
                  <Avatar name="Rohan Sharma" hue="sky" size="sm" />
                </div>
                <AvatarStack
                  names={[
                    'Aarav Mehta',
                    'Rohan Sharma',
                    'Priya Nair',
                    'Kabir Verma',
                    'Meera Iyer',
                  ]}
                />
              </div>
            </Card>

            <div className="lg:col-span-6">
              {showSkeleton ? (
                <SkeletonCard />
              ) : (
                <Card padding="md" className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold">
                      Zod + React Hook Form Input
                    </h3>
                    {savedLabel && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--positive-soft-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--positive-soft-fg)]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>{savedLabel}</span>
                      </span>
                    )}
                  </div>

                  <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
                    <Input
                      label="Expense description"
                      placeholder="e.g., Mess tea & snacks"
                      error={errors.description?.message}
                      {...register('description')}
                    />
                    <Input
                      label="Amount (₹)"
                      placeholder="450.50"
                      inputMode="decimal"
                      leftIcon={<IndianRupee className="h-4 w-4" />}
                      error={errors.amountRupees?.message}
                      {...register('amountRupees')}
                    />
                    <Button type="submit" loading={isSubmitting} className="w-full">
                      Validate &amp; Preview Toast
                    </Button>
                  </form>
                </Card>
              )}
            </div>
          </div>
        </section>
      </main>

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Adaptive Sheet / Modal"
        subtitle="Bottom sheet on mobile (<768px) and centered modal on desktop"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-muted)]">
            This shared primitive handles Escape key closing, backdrop clicks, safe-area
            bottom padding, and reduced-motion transitions cleanly.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSheetOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                setSheetOpen(false);
                showToast({ message: 'Confirmed from Sheet primitive' });
              }}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
