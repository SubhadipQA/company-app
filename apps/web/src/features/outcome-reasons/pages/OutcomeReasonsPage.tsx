import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import type { OutcomeReasonType } from '@company/shared';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  PageHeader,
  inputClass,
} from '@/components/ui/form';
import { api } from '@/lib/api';
import type { OutcomeReason, Single } from '@/lib/types';
import { errorMessage } from '@/features/quotations/utils';

interface ReasonFormState {
  type: OutcomeReasonType;
  label: string;
  sortOrder: string;
  isActive: boolean;
}

const emptyForm: ReasonFormState = {
  type: 'lost',
  label: '',
  sortOrder: '0',
  isActive: true,
};

function toForm(reason: OutcomeReason): ReasonFormState {
  return {
    type: reason.type,
    label: reason.label,
    sortOrder: String(reason.sortOrder),
    isActive: reason.isActive,
  };
}

export function OutcomeReasonsPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OutcomeReason | null>(null);
  const [form, setForm] = useState<ReasonFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const reasonsQuery = useQuery({
    queryKey: ['outcome-reasons', 'all'],
    queryFn: () =>
      api.get<{ data: OutcomeReason[] }>('/api/outcome-reasons?includeInactive=true'),
  });

  useEffect(() => {
    if (!dialogOpen) return;
    setForm(editing ? toForm(editing) : emptyForm);
    setFormError(null);
  }, [dialogOpen, editing]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['outcome-reasons'] });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        label: form.label,
        sortOrder: Number(form.sortOrder),
        isActive: form.isActive,
      };
      if (!editing) payload.type = form.type;
      if (editing) {
        return api.patch<Single<OutcomeReason>>(
          `/api/outcome-reasons/${editing.id}`,
          payload,
        );
      }
      return api.post<Single<OutcomeReason>>('/api/outcome-reasons', payload);
    },
    onSuccess: async () => {
      toast.success(editing ? 'Outcome reason updated' : 'Outcome reason created');
      await refresh();
      setDialogOpen(false);
    },
    onError: (cause) => setFormError(errorMessage(cause)),
  });

  const toggleMutation = useMutation({
    mutationFn: async (reason: OutcomeReason) =>
      api.patch<Single<OutcomeReason>>(`/api/outcome-reasons/${reason.id}`, {
        isActive: !reason.isActive,
      }),
    onSuccess: async (_response, reason) => {
      toast.success(
        reason.isActive ? 'Outcome reason deactivated' : 'Outcome reason activated',
      );
      await refresh();
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (reason: OutcomeReason) => {
    setEditing(reason);
    setDialogOpen(true);
  };

  const reasons = reasonsQuery.data?.data ?? [];
  const wonReasons = reasons.filter((reason) => reason.type === 'won');
  const lostReasons = reasons.filter((reason) => reason.type === 'lost');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Outcome reasons"
        description="Reasons available when marking a quotation or lead as won or lost. Used reasons are deactivated, never deleted."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New reason
          </Button>
        }
      />

      {reasonsQuery.isLoading ? (
        <Card>
          <p className="py-8 text-center text-sm text-text-muted">
            Loading outcome reasons...
          </p>
        </Card>
      ) : reasonsQuery.isError ? (
        <ErrorMessage>{errorMessage(reasonsQuery.error)}</ErrorMessage>
      ) : reasons.length === 0 ? (
        <EmptyState
          title="No outcome reasons"
          description="Create at least one reason for won and lost outcomes."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {(
            [
              { type: 'won', title: 'Won reasons', rows: wonReasons },
              { type: 'lost', title: 'Lost reasons', rows: lostReasons },
            ] as const
          ).map((group) => (
            <Card key={group.type} className="space-y-4">
              <h2 className="text-lg font-semibold">{group.title}</h2>
              {group.rows.length === 0 ? (
                <EmptyState title={`No ${group.type} reasons yet`} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Label</th>
                        <th className="px-3 py-2 text-right font-semibold">Order</th>
                        <th className="px-3 py-2 font-semibold">Status</th>
                        <th className="px-3 py-2 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((reason) => (
                        <tr
                          key={reason.id}
                          className="border-b border-border last:border-0"
                        >
                          <td className="px-3 py-3 font-medium">{reason.label}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-text-muted">
                            {reason.sortOrder}
                          </td>
                          <td className="px-3 py-3">
                            <Badge variant={reason.isActive ? 'success' : 'grey'}>
                              {reason.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEdit(reason)}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={toggleMutation.isPending}
                                onClick={() => toggleMutation.mutate(reason)}
                              >
                                {reason.isActive ? 'Deactivate' : 'Activate'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        title={editing ? 'Edit outcome reason' : 'New outcome reason'}
        onClose={() => setDialogOpen(false)}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            saveMutation.mutate();
          }}
        >
          {formError ? <ErrorMessage>{formError}</ErrorMessage> : null}
          <Field label="Type" htmlFor="reason-type">
            <select
              id="reason-type"
              className={inputClass}
              value={form.type}
              disabled={Boolean(editing)}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  type: event.target.value as OutcomeReasonType,
                }))
              }
            >
              <option value="won">Won</option>
              <option value="lost">Lost</option>
            </select>
          </Field>
          <Field label="Label" htmlFor="reason-label">
            <input
              id="reason-label"
              className={inputClass}
              value={form.label}
              onChange={(event) =>
                setForm((current) => ({ ...current, label: event.target.value }))
              }
              required
            />
          </Field>
          <Field label="Sort order" htmlFor="reason-sort">
            <input
              id="reason-sort"
              type="number"
              min={0}
              className={inputClass}
              value={form.sortOrder}
              onChange={(event) =>
                setForm((current) => ({ ...current, sortOrder: event.target.value }))
              }
              required
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) =>
                setForm((current) => ({ ...current, isActive: event.target.checked }))
              }
            />
            Active (available for selection)
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
