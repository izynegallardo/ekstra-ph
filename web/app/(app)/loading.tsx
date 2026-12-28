export default function AuthenticatedAppLoading() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="space-y-2">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-neutral-200" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-md bg-neutral-200" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="h-36 animate-pulse rounded-2xl bg-neutral-200" />
        <div className="h-36 animate-pulse rounded-2xl bg-neutral-200" />
      </div>
    </div>
  )
}
