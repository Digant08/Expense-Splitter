export type AvatarHue = 'mint' | 'sky' | 'amber' | 'violet' | 'coral';

export interface AvatarProps {
  name: string;
  src?: string | null;
  hue?: AvatarHue;
  size?: 'sm' | 'md' | 'lg';
}

const HUE_STYLES: Record<AvatarHue, { bg: string; fg: string }> = {
  mint: { bg: 'var(--positive-soft-bg)', fg: 'var(--positive-soft-fg)' },
  sky: { bg: 'var(--sky-soft-bg)', fg: 'var(--sky-soft-fg)' },
  amber: { bg: 'var(--amber-soft-bg)', fg: 'var(--amber-soft-fg)' },
  violet: { bg: 'var(--violet-soft-bg)', fg: 'var(--violet-soft-fg)' },
  coral: { bg: 'var(--negative-soft-bg)', fg: 'var(--negative-soft-fg)' },
};

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
};

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SP';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function Avatar({ name, src, hue = 'mint', size = 'md' }: AvatarProps) {
  const colors = HUE_STYLES[hue];

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`shrink-0 rounded-full border border-[var(--border-subtle)] object-cover ${SIZE_CLASSES[size]}`}
      />
    );
  }

  return (
    <span
      role="img"
      title={name}
      aria-label={name}
      style={{ backgroundColor: colors.bg, color: colors.fg }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] font-display font-bold tracking-tight ${SIZE_CLASSES[size]}`}
    >
      {computeInitials(name)}
    </span>
  );
}

export function AvatarStack({ names }: { names: string[] }) {
  const hues: AvatarHue[] = ['mint', 'sky', 'violet', 'amber', 'coral'];
  return (
    <div role="group" className="flex items-center -space-x-2" aria-label="Members">
      {names.slice(0, 4).map((name, idx) => {
        const hue = hues[idx % hues.length] ?? 'sky';
        const colors = HUE_STYLES[hue];
        return (
          <span
            key={`${name}-${idx}`}
            title={name}
            style={{ backgroundColor: colors.bg, color: colors.fg }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] font-display text-[11px] font-bold"
          >
            {computeInitials(name)}
          </span>
        );
      })}
      {names.length > 4 && (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-raised)] font-display text-[11px] font-bold text-[var(--text-primary)]">
          +{names.length - 4}
        </span>
      )}
    </div>
  );
}
