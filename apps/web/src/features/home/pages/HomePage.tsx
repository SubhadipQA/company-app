import { ROLE_LABELS } from '@company/shared';

import { Card, PageHeader } from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';

export function HomePage() {
  const { user } = useAuth();

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Welcome${user ? `, ${user.name}` : ''}`}
        description="Sales-to-cash modules will appear here as they are built."
      />
      <Card>
        <h2 className="text-lg font-semibold">{user ? ROLE_LABELS[user.role] : ''} dashboard</h2>
        <p className="mt-2 text-sm text-text-muted">
          Phase 1 starts with accounts and company settings. Leads, quotations, orders, invoices and
          payments follow in the next modules.
        </p>
      </Card>
    </div>
  );
}
