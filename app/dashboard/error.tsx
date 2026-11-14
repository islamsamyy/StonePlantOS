"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="p-space-lg max-w-[1720px] mx-auto w-full">
      <div className="bg-error-container/15 border border-error rounded-xl p-space-lg space-y-space-md">
        <div className="flex items-center gap-space-sm text-error">
          <span className="material-symbols-outlined text-[28px]">error</span>
          <h2 className="font-headline-md text-headline-md font-semibold">
            Database / View Query Error
          </h2>
        </div>
        <p className="font-mono text-body-sm text-on-surface-variant">
          {error.message || "Failed to load data from Supabase."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="px-4 py-2 rounded bg-secondary text-on-secondary font-label-sm text-label-sm uppercase font-semibold"
        >
          Retry Request
        </button>
      </div>
    </div>
  );
}

