import { formatINR } from '../../lib/format';

export interface BalanceLabelProps {
  paise: number;
  positivePrefix?: string;
  negativePrefix?: string;
  zeroLabel?: string;
  className?: string;
}

/**
 * Formats integer-paise net balance with consistent Direction A semantic color
 * (mint when owed to user, coral when user owes, muted neutral when settled).
 */
export function BalanceLabel({
  paise,
  positivePrefix = 'You get back',
  negativePrefix = 'You owe',
  zeroLabel = 'Settled',
  className = '',
}: BalanceLabelProps) {
  if (paise > 0) {
    return (
      <span
        className={`font-display font-bold tabular-nums text-[var(--positive-fg)] ${className}`}
      >
        {positivePrefix ? `${positivePrefix} ` : ''}
        {formatINR(paise)}
      </span>
    );
  }
  if (paise < 0) {
    return (
      <span
        className={`font-display font-bold tabular-nums text-[var(--negative-fg)] ${className}`}
      >
        {negativePrefix ? `${negativePrefix} ` : ''}
        {formatINR(Math.abs(paise))}
      </span>
    );
  }
  return (
    <span
      className={`font-display font-semibold tabular-nums text-[var(--text-muted)] ${className}`}
    >
      {zeroLabel} · {formatINR(0)}
    </span>
  );
}
