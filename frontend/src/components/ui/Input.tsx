import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, leftIcon, id, className = '', ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const describedBy =
      [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') ||
      undefined;

    return (
      <div className="space-y-1.5">
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-[var(--text-muted)]"
        >
          {label}
        </label>

        <div className="relative flex items-center">
          {leftIcon && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 text-[var(--text-muted)]"
            >
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={`theme-focus min-h-[44px] w-full rounded-[var(--radius-control)] border bg-[var(--bg-raised)] py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors ${
              leftIcon ? 'pl-9 pr-3' : 'px-3'
            } ${
              error
                ? 'border-[var(--negative-fg)]'
                : 'border-[var(--border-subtle)] focus:border-[var(--border-strong)]'
            } ${className}`}
            {...props}
          />
        </div>

        {hint && !error && (
          <p id={hintId} className="text-xs text-[var(--text-muted)]">
            {hint}
          </p>
        )}
        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-semibold text-[var(--negative-fg)]"
          >
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
