import { Link } from 'react-router-dom';

export function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-lg rounded-md border border-border bg-bg p-8 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-danger">403</p>
      <h2 className="mt-2 text-xl font-semibold">You do not have access to this page</h2>
      <p className="mt-2 text-sm text-text-muted">
        Ask an Admin if you think you should be able to open it.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
