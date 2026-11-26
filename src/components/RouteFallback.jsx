/** Lightweight Suspense fallback shown while a lazily-loaded route chunk downloads. */
export default function RouteFallback({ fullscreen = false }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={
        fullscreen
          ? 'fixed inset-0 flex items-center justify-center bg-[rgb(var(--hudby-bg-rgb))]'
          : 'flex h-full min-h-[40vh] w-full items-center justify-center'
      }
    >
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-[rgba(var(--hudby-accent-rgb),0.2)] border-t-[rgb(var(--hudby-accent-rgb))]" />
    </div>
  );
}
