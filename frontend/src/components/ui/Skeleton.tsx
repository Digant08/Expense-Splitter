export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-base skeleton-shimmer rounded-[var(--radius-control)] ${className}`}
    />
  );
}

export function SkeletonCard() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading card"
      className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
    >
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-4 w-full" />
    </div>
  );
}
