import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Home, ReceiptIndianRupee, Settings, UserPlus, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Avatar, ThemeSwitch } from '../ui';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', shortLabel: 'Home', Icon: Home },
  { to: '/groups', label: 'Groups', shortLabel: 'Groups', Icon: Users },
  { to: '/friends', label: 'Friends', shortLabel: 'Friends', Icon: UserPlus },
  {
    to: '/settings',
    label: 'Profile & Settings',
    shortLabel: 'Account',
    Icon: Settings,
  },
] as const;

function isNavActive(pathname: string, target: string): boolean {
  if (target === '/groups') {
    return pathname === '/groups' || pathname.startsWith('/groups/');
  }
  if (target === '/friends') {
    return pathname === '/friends' || pathname.startsWith('/expenses/');
  }
  return pathname === target;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, session } = useAuth();
  const location = useLocation();
  const reduced = useReducedMotion();

  const displayName =
    profile?.full_name ??
    (session?.user.user_metadata?.full_name as string | undefined) ??
    session?.user.email?.split('@')[0] ??
    'Member';

  const displayEmail = profile?.email ?? session?.user.email ?? '';

  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#app-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-[var(--accent-bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[var(--accent-fg)]"
      >
        Skip to content
      </a>

      <div className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-6">
          <div className="space-y-6">
            <Link
              to="/dashboard"
              className="theme-focus flex items-center gap-2.5 rounded-[var(--radius-control)]"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-bg)] text-[var(--accent-fg)]">
                <ReceiptIndianRupee className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <span className="block font-display text-lg font-bold leading-tight">
                  SplitIt
                </span>
                <span className="block text-[11px] font-medium text-[var(--text-muted)]">
                  Shared expenses · ₹
                </span>
              </div>
            </Link>

            <nav aria-label="Primary app navigation" className="space-y-1.5">
              {NAV_ITEMS.map(({ to, label, Icon }) => {
                const active = isNavActive(location.pathname, to);
                return (
                  <Link
                    key={to}
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    className={`theme-focus flex min-h-[44px] items-center gap-3 rounded-[var(--radius-control)] border px-3.5 py-2.5 text-sm transition-colors ${
                      active
                        ? 'border-[var(--border-strong)] bg-[var(--bg-raised)] font-semibold text-[var(--text-primary)]'
                        : 'border-transparent font-medium text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <ThemeSwitch compact />
            <Link
              to="/settings"
              className="theme-focus flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] p-1.5 hover:bg-[var(--bg-raised)]"
            >
              <Avatar name={displayName} src={profile?.avatar_url} size="md" />
              <div className="min-w-0">
                <span className="block truncate text-xs font-bold text-[var(--text-primary)]">
                  {displayName}
                </span>
                <span className="block truncate text-[11px] text-[var(--text-muted)]">
                  {displayEmail}
                </span>
              </div>
            </Link>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile / Tablet Top Header */}
          <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 sm:px-6 py-2.5 backdrop-blur-sm lg:hidden">
            <div className="flex items-center justify-between gap-2">
              <Link
                to="/dashboard"
                aria-label="SplitIt Dashboard"
                className="theme-focus flex min-h-[44px] shrink-0 items-center gap-2 rounded-[var(--radius-control)]"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-bg)] text-[var(--accent-fg)]">
                  <ReceiptIndianRupee className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="hidden min-[380px]:inline font-display text-base font-bold">
                  SplitIt
                </span>
              </Link>

              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                <ThemeSwitch compact />
                <Link
                  to="/settings"
                  aria-label="Open Profile & Settings"
                  className="theme-focus inline-flex h-11 w-11 items-center justify-center rounded-full"
                >
                  <Avatar name={displayName} src={profile?.avatar_url} size="sm" />
                </Link>
              </div>
            </div>
          </header>

          <motion.main
            id="app-main"
            tabIndex={-1}
            initial={reduced ? false : { y: 6 }}
            animate={{ y: 0 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 px-3 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8"
          >
            <div className="mx-auto w-full max-w-5xl space-y-4">{children}</div>
          </motion.main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-1.5 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
          {NAV_ITEMS.map(({ to, shortLabel, Icon }) => {
            const active = isNavActive(location.pathname, to);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`theme-focus flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] px-1 py-1 text-[10px] sm:text-[11px] transition-colors ${
                  active
                    ? 'bg-[var(--bg-raised)] font-bold text-[var(--positive-fg)]'
                    : 'font-medium text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
