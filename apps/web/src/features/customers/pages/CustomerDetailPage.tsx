import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { Format, can } from '@company/shared';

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
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api } from '@/lib/api';
import type { CustomerDetail, Single } from '@/lib/types';
import { CustomerFormDialog } from '../components/CustomerFormDialog';

type LeadAction = 'contact' | 'lose' | 'convert' | 'reopen';

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

function formatTimestamp(value: string | null): string {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function DetailItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className="mt-1 text-sm text-text">{children}</dd>
    </div>
  );
}

export function CustomerDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [editOpen, setEditOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [newOwnerId, setNewOwnerId] = useState('');
  const [reassignError, setReassignError] = useState<string | null>(null);

  const customerQuery = useQuery({
    queryKey: ['customer', id],
    queryFn: () => api.get<Single<CustomerDetail>>(`/api/customers/${id}`),
    enabled: Boolean(id),
  });

  const canManage = user ? can(user.role, 'customers.manage') : false;
  const canConvert = user ? can(user.role, 'customers.convert') : false;
  const canReopen = user ? can(user.role, 'customers.reopen') : false;
  const canReassign = user ? can(user.role, 'customers.reassign') : false;

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['customer', id] }),
      queryClient.invalidateQueries({ queryKey: ['customers'] }),
    ]);
  };

  const actionMutation = useMutation({
    mutationFn: async (action: LeadAction) =>
      api.post<Single<CustomerDetail>>(`/api/customers/${id}/${action}`),
    onSuccess: async (_response, action) => {
      toast.success(
        action === 'convert'
          ? 'Lead converted to customer'
          : action === 'reopen'
            ? 'Lead reopened'
            : action === 'lose'
              ? 'Lead marked lost'
              : 'Lead marked contacted',
      );
      await refresh();
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => api.delete<Single<CustomerDetail>>(`/api/customers/${id}`),
    onSuccess: async () => {
      toast.success('Customer deleted');
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      navigate('/customers', { replace: true });
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const reassignMutation = useMutation({
    mutationFn: async () =>
      api.post<Single<CustomerDetail>>(`/api/customers/${id}/reassign`, {
        ownerId: Number(newOwnerId),
      }),
    onSuccess: async () => {
      toast.success('Owner updated');
      setReassignOpen(false);
      setReassignError(null);
      await refresh();
    },
    onError: (cause) => setReassignError(errorMessage(cause)),
  });

  if (customerQuery.isLoading) {
    return <p className="text-sm text-text-muted">Loading customer...</p>;
  }
  if (customerQuery.isError) {
    return <ErrorMessage>{errorMessage(customerQuery.error)}</ErrorMessage>;
  }

  const customer = customerQuery.data?.data;
  if (!customer) return <EmptyState title="Customer not found" />;

  const confirmAction = (action: LeadAction, message: string) => {
    if (window.confirm(message)) actionMutation.mutate(action);
  };

  const confirmDelete = () => {
    if (window.confirm(`Delete ${customer.name}? This cannot be undone.`)) {
      deleteMutation.mutate();
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/customers"
          className="inline-flex items-center gap-1 text-sm text-primary hover:text-primary-dark hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to leads & customers
        </Link>
      </div>

      <PageHeader
        title={customer.name}
        description={customer.companyName || 'Lead / customer details'}
        actions={
          <>
            {canManage ? (
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
            ) : null}
            {canReassign ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setNewOwnerId(String(customer.ownerId));
                  setReassignError(null);
                  setReassignOpen(true);
                }}
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                Reassign
              </Button>
            ) : null}
            {canManage && customer.kind === 'lead' && customer.leadStatus === 'new' ? (
              <Button
                variant="secondary"
                disabled={actionMutation.isPending}
                onClick={() => actionMutation.mutate('contact')}
              >
                Mark contacted
              </Button>
            ) : null}
            {canManage && customer.kind === 'lead' && customer.leadStatus !== 'lost' ? (
              <Button
                variant="secondary"
                disabled={actionMutation.isPending}
                onClick={() =>
                  confirmAction('lose', `Mark ${customer.name} as a lost lead?`)
                }
              >
                Mark lost
              </Button>
            ) : null}
            {canConvert && customer.kind === 'lead' && customer.leadStatus !== 'lost' ? (
              <Button
                disabled={actionMutation.isPending}
                onClick={() =>
                  confirmAction('convert', `Convert ${customer.name} to a customer?`)
                }
              >
                Convert to customer
              </Button>
            ) : null}
            {canReopen && customer.kind === 'lead' && customer.leadStatus === 'lost' ? (
              <Button
                disabled={actionMutation.isPending}
                onClick={() => actionMutation.mutate('reopen')}
              >
                Reopen lead
              </Button>
            ) : null}
            {canManage ? (
              <Button
                variant="ghost"
                className="text-badge-danger-text hover:bg-badge-danger-bg"
                disabled={deleteMutation.isPending}
                onClick={confirmDelete}
              >
                Delete
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={customer.kind === 'customer' ? 'success' : 'primary'}>
          {customer.kind === 'customer' ? 'Customer' : 'Lead'}
        </Badge>
        {customer.kind === 'lead' ? (
          <Badge
            variant={
              customer.leadStatus === 'lost'
                ? 'danger'
                : customer.leadStatus === 'contacted'
                  ? 'primary'
                  : 'grey'
            }
          >
            {customer.leadStatus}
          </Badge>
        ) : null}
        <span className="text-sm text-text-muted">
          Owner: {customer.ownerName ?? `User #${customer.ownerId}`}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Contact</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <DetailItem label="Email">{customer.email || '-'}</DetailItem>
            <DetailItem label="Phone">{customer.phone || '-'}</DetailItem>
            <DetailItem label="GSTIN">{customer.gstin ?? '-'}</DetailItem>
            <DetailItem label="PAN">{customer.pan ?? '-'}</DetailItem>
            <DetailItem label="Source">{customer.source || '-'}</DetailItem>
            <DetailItem label="Converted at">
              {formatTimestamp(customer.convertedAt)}
            </DetailItem>
          </dl>
          {customer.notes ? (
            <div className="mt-4">
              <h3 className="text-xs font-medium uppercase tracking-wide text-text-muted">
                Notes
              </h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-text">{customer.notes}</p>
            </div>
          ) : null}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Billing address</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <DetailItem label="Address line 1">
              {customer.billingAddressLine1 || '-'}
            </DetailItem>
            <DetailItem label="Address line 2">
              {customer.billingAddressLine2 || '-'}
            </DetailItem>
            <DetailItem label="City">{customer.billingCity || '-'}</DetailItem>
            <DetailItem label="State code">{customer.billingStateCode ?? '-'}</DetailItem>
            <DetailItem label="Pincode">{customer.billingPincode || '-'}</DetailItem>
          </dl>
          <div className="mt-4 rounded-md bg-surface p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
              Outstanding balance
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {Format.inr(customer.outstandingBalance)}
            </p>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Quotations</h2>
          <div className="mt-4">
            <EmptyState
              title="No quotations yet"
              description="Quotations for this customer will appear here."
            />
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Sales orders</h2>
          <div className="mt-4">
            <EmptyState title="No sales orders yet" description="Won quotations become orders." />
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Invoices</h2>
          <div className="mt-4">
            <EmptyState title="No invoices yet" description="Invoices will appear here." />
          </div>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Payments</h2>
          <div className="mt-4">
            <EmptyState title="No payments yet" description="Payments will appear here." />
          </div>
        </Card>
      </div>

      <CustomerFormDialog
        open={editOpen}
        customer={customer}
        onClose={() => setEditOpen(false)}
      />

      <Dialog open={reassignOpen} title="Reassign owner" onClose={() => setReassignOpen(false)}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            reassignMutation.mutate();
          }}
        >
          {reassignError ? <ErrorMessage>{reassignError}</ErrorMessage> : null}
          <Field label="New owner user ID" htmlFor="reassign-owner">
            <input
              id="reassign-owner"
              type="number"
              min={1}
              className={inputClass}
              value={newOwnerId}
              onChange={(event) => setNewOwnerId(event.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReassignOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={reassignMutation.isPending}>
              {reassignMutation.isPending ? 'Saving...' : 'Reassign'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
