import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant = 'surface' | 'raised' | 'hero';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: CardPadding;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  surface:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)]',
  raised:
    'bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)]',
  hero: 'bg-[image:var(--bg-hero)] bg-[var(--bg-surface)] text-[var(--text-hero)] border border-[var(--border-subtle)] rounded-[var(--radius-hero)] shadow-[var(--shadow-hero)]',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  sm: 'p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export function Card({
  variant = 'surface',
  padding = 'md',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
