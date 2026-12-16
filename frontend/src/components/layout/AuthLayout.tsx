import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ReceiptIndianRupee } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ThemeSwitch } from '../ui';

export function AuthLayout({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();

  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-[var(--accent-bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[var(--accent-fg)]"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 sm:px-6 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <Link
            to="/welcome"
            className="theme-focus flex min-h-[44px] items-center gap-2.5 rounded-[var(--radius-control)] pr-1"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-bg)] text-[var(--accent-fg)]">
              <ReceiptIndianRupee className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block truncate font-display text-lg font-bold leading-tight">
                SplitIt
              </span>
              <span className="block truncate text-[11px] font-medium text-[var(--text-muted)]">
                Shared expenses · ₹
              </span>
            </div>
          </Link>

          <ThemeSwitch compact />
        </div>
      </header>

      <motion.main
        id="main-content"
        tabIndex={-1}
        initial={reduced ? false : { y: 6 }}
        animate={{ y: 0 }}
        transition={{ duration: reduced ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="flex-1 px-3 sm:px-6 py-6 sm:py-10"
      >
        <div className="mx-auto w-full max-w-5xl">{children}</div>
      </motion.main>

      <footer className="border-t border-[var(--border-subtle)] px-3 sm:px-6 py-4 text-xs text-[var(--text-muted)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <span>SplitIt · Shared expenses in ₹</span>
          <nav
            aria-label="Footer legal and status links"
            className="flex flex-wrap gap-4"
          >
            <Link
              to="/privacy"
              className="theme-focus hover:text-[var(--text-primary)] py-1"
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms"
              className="theme-focus hover:text-[var(--text-primary)] py-1"
            >
              Terms
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
