export function VerdictSkeleton() {
  return (
    <div
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      aria-busy="true"
      aria-label="Evaluating swap candidate"
    >
      <div className="p-5 border-b border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="skeleton-block h-8 w-40 rounded-full" />
          <div className="skeleton-block h-6 w-28 rounded-full" />
        </div>
        <div className="skeleton-block h-4 w-3/4 rounded-md" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-4 space-y-2">
            <div className="skeleton-block h-3 w-24 rounded" />
            <div className="skeleton-block h-4 w-36 rounded" />
          </div>
        ))}
      </div>
      <div className="p-5 space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="py-2.5 flex items-center justify-between gap-4 border-b border-[var(--border-divider)] last:border-b-0">
            <div className="space-y-1.5 flex-1">
              <div className="skeleton-block h-4 w-48 rounded" />
              <div className="skeleton-block h-3 w-2/3 rounded" />
            </div>
            <div className="skeleton-block h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PoolTableSkeleton() {
  return (
    <div
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      aria-busy="true"
      aria-label="Loading Solana pools"
    >
      <div className="divide-y divide-[var(--border-divider)]">
        {[0, 1, 2, 3, 4, 5, 6].map((row) => (
          <div key={row} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-1.5 w-44">
              <div className="skeleton-block h-4 w-32 rounded" />
              <div className="skeleton-block h-3 w-24 rounded" />
            </div>
            <div className="skeleton-block h-4 w-20 rounded hidden sm:block" />
            <div className="skeleton-block h-4 w-20 rounded hidden md:block" />
            <div className="skeleton-block h-4 w-24 rounded hidden lg:block" />
            <div className="skeleton-block h-8 w-32 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}
