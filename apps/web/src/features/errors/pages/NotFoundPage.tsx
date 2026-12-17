import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg rounded-md border border-border bg-bg p-8 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-text-muted">404</p>
      <h2 className="mt-2 text-xl font-semibold">Page not found</h2>
      <p className="mt-2 text-sm text-text-muted">The page you opened does not exist.</p>
      <Link
        to="/"
        className="mt-6 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
