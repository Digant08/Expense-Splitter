import { forwardRef, type ReactNode } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children' | 'ref'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-bg)] text-[var(--accent-fg)] border border-transparent font-bold hover:brightness-95',
  secondary:
    'bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] font-semibold hover:bg-[var(--bg-surface)]',
  ghost:
    'bg-transparent text-[var(--text-muted)] border border-transparent font-semibold hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]',
  danger:
    'bg-[var(--negative-soft-bg)] text-[var(--negative-soft-fg)] border border-[var(--negative-fg)]/40 font-bold hover:brightness-95',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
  lg: 'min-h-[48px] px-5 py-3 text-sm',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      className = '',
      type = 'button',
      children,
      ...props
    },
    ref
  ) => {
    const reduced = useReducedMotion();
    const isDisabled = Boolean(disabled || loading);

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        whileTap={reduced || isDisabled ? undefined : { scale: 0.97 }}
        transition={{ duration: reduced ? 0 : 0.15, ease: [0.16, 1, 0.3, 1] }}
        className={`theme-focus inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          leftIcon
        )}
        <span>{children}</span>
      </motion.button>
    );
  }
);

Button.displayName = 'Button';
