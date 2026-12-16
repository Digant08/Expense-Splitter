import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-12 max-w-md rounded-[var(--radius-card)] border border-[var(--negative-fg)] bg-[var(--bg-surface)] p-6 text-center space-y-3"
        >
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Something went wrong
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Reload the page to restore your SplitIt workspace.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="theme-focus min-h-[44px] rounded-[var(--radius-control)] bg-[var(--accent-bg)] px-4 text-sm font-bold text-[var(--accent-fg)]"
          >
            Reload page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
