import { Card, PageHeader } from '@/components/ui/form';

export function OutcomeReasonsPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Outcome reasons"
        description="Reasons used when closing or reopening a lead. Management arrives with the leads module."
      />
      <Card>
        <h2 className="text-lg font-semibold">Coming soon</h2>
        <p className="mt-2 text-sm text-text-muted">
          This page is a placeholder for Phase 1. The list and editing controls will be added with
          leads in the next module.
        </p>
      </Card>
    </div>
  );
}
