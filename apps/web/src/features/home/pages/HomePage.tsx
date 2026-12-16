import { Button } from '@/components/ui/button';

export function HomePage() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <section className="rounded-md border border-border bg-bg p-8">
        <h2 className="text-lg font-semibold">Welcome</h2>
        <p className="mt-2 text-text-muted">
          The application shell is ready. Business modules will appear here.
        </p>
        <div className="mt-6">
          <Button>Get started</Button>
        </div>
      </section>
    </div>
  );
}
