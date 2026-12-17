import { useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  PageHeader,
  inputClass,
} from '@/components/ui/form';
import { ApiError, api, apiDownload } from '@/lib/api';
import type { AuditLogRow, Paginated } from '@/lib/types';

interface Filters {
  userId: string;
  entityType: string;
  entityId: string;
  action: string;
  from: string;
  to: string;
}

const emptyFilters: Filters = {
  userId: '',
  entityType: '',
  entityId: '',
  action: '',
  from: '',
  to: '',
};

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

function filterParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.userId) params.set('userId', filters.userId);
  if (filters.entityType.trim()) params.set('entityType', filters.entityType.trim());
  if (filters.entityId) params.set('entityId', filters.entityId);
  if (filters.action.trim()) params.set('action', filters.action.trim());
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  return params;
}

function formatJson(value: unknown): string {
  if (value === null || value === undefined) return '-';
  return JSON.stringify(value, null, 2);
}

export function AuditLogsPage() {
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(1);

  const query = new URLSearchParams(filterParams(filters));
  query.set('page', String(page));
  query.set('pageSize', '25');

  const logsQuery = useQuery({
    queryKey: ['audit-logs', query.toString()],
    queryFn: () => api.get<Paginated<AuditLogRow>>(`/api/audit-logs?${query.toString()}`),
  });

  const logs = logsQuery.data?.data ?? [];
  const total = logsQuery.data?.meta.total ?? 0;
  const pageSize = logsQuery.data?.meta.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setPage(1);
    setFilters(draft);
  };

  const clearFilters = () => {
    setDraft(emptyFilters);
    setFilters(emptyFilters);
    setPage(1);
  };

  const exportLogs = async () => {
    try {
      const params = filterParams(filters);
      const blob = await apiDownload(`/api/audit-logs/export.xlsx?${params.toString()}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'audit-logs.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };

  const update = (key: keyof Filters) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit log"
        description="Every change is recorded and cannot be edited or deleted."
        actions={
          <Button variant="secondary" onClick={exportLogs}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export to Excel
          </Button>
        }
      />

      <Card>
        <form className="grid gap-3 md:grid-cols-3 lg:grid-cols-6" onSubmit={applyFilters}>
          <Field label="User ID" htmlFor="filter-user">
            <input
              id="filter-user"
              type="number"
              min={1}
              className={inputClass}
              value={draft.userId}
              onChange={(event) => update('userId')(event.target.value)}
            />
          </Field>
          <Field label="Entity type" htmlFor="filter-entity-type">
            <input
              id="filter-entity-type"
              className={inputClass}
              placeholder="user"
              value={draft.entityType}
              onChange={(event) => update('entityType')(event.target.value)}
            />
          </Field>
          <Field label="Entity ID" htmlFor="filter-entity-id">
            <input
              id="filter-entity-id"
              type="number"
              min={1}
              className={inputClass}
              value={draft.entityId}
              onChange={(event) => update('entityId')(event.target.value)}
            />
          </Field>
          <Field label="Action" htmlFor="filter-action">
            <input
              id="filter-action"
              className={inputClass}
              placeholder="USER_CREATED"
              value={draft.action}
              onChange={(event) => update('action')(event.target.value)}
            />
          </Field>
          <Field label="From" htmlFor="filter-from">
            <input
              id="filter-from"
              type="date"
              className={inputClass}
              value={draft.from}
              onChange={(event) => update('from')(event.target.value)}
            />
          </Field>
          <Field label="To" htmlFor="filter-to">
            <input
              id="filter-to"
              type="date"
              className={inputClass}
              value={draft.to}
              onChange={(event) => update('to')(event.target.value)}
            />
          </Field>
          <div className="flex items-end gap-2 md:col-span-3 lg:col-span-6">
            <Button type="submit">
              <Search className="h-4 w-4" aria-hidden="true" />
              Apply filters
            </Button>
            <Button variant="secondary" onClick={clearFilters}>
              Clear
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-4">
        {logsQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-text-muted">Loading audit log...</p>
        ) : logsQuery.isError ? (
          <ErrorMessage>{errorMessage(logsQuery.error)}</ErrorMessage>
        ) : logs.length === 0 ? (
          <EmptyState title="No entries found" description="Try clearing the filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
                <tr>
                  <th className="px-3 py-2 font-semibold">When</th>
                  <th className="px-3 py-2 font-semibold">User</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                  <th className="px-3 py-2 font-semibold">Entity</th>
                  <th className="px-3 py-2 font-semibold">IP</th>
                  <th className="px-3 py-2 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-border align-top last:border-0">
                    <td className="whitespace-nowrap px-3 py-3 text-text-muted">
                      {new Date(log.createdAt).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'medium',
                      })}
                    </td>
                    <td className="px-3 py-3">{log.userName ?? 'System'}</td>
                    <td className="px-3 py-3 font-medium">{log.action}</td>
                    <td className="px-3 py-3 text-text-muted">
                      {log.entityType}
                      {log.entityId ? ` #${log.entityId}` : ''}
                    </td>
                    <td className="px-3 py-3 text-text-muted">{log.ipAddress ?? '-'}</td>
                    <td className="px-3 py-3">
                      <details>
                        <summary className="cursor-pointer text-primary">View</summary>
                        <div className="mt-2 grid gap-2 lg:grid-cols-2">
                          <div>
                            <p className="text-xs font-semibold text-text-muted">Before</p>
                            <pre className="mt-1 max-h-48 overflow-auto rounded bg-surface p-2 text-xs">
                              {formatJson(log.before)}
                            </pre>
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-text-muted">After</p>
                            <pre className="mt-1 max-h-48 overflow-auto rounded bg-surface p-2 text-xs">
                              {formatJson(log.after)}
                            </pre>
                          </div>
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            {total} entr{total === 1 ? 'y' : 'ies'}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Previous
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
