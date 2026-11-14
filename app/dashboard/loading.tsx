export default function DashboardLoading() {
  return (
    <div className="p-space-lg space-y-space-lg max-w-[1720px] mx-auto w-full animate-pulse">
      <div className="h-20 bg-surface-container-low rounded-xl border border-outline-variant/60" />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-space-md">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 bg-surface-container rounded-xl border border-outline-variant/60"
          />
        ))}
      </div>
      <div className="h-96 bg-surface-container rounded-xl border border-outline-variant/60" />
    </div>
  );
}

