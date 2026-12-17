import { useQuery } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { can } from '@company/shared';

import { Button } from '@/components/ui/button';
import {
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  inputClass,
} from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api, apiDownload } from '@/lib/api';
import type { Customer, Paginated } from '@/lib/types';
import { CustomerFormDialog } from '../components/CustomerFormDialog';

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

function kindVariant(kind: Customer['kind']): 'success' | 'primary' {
  return kind === 'customer' ? 'success' : 'primary';
}

function leadStatusVariant(status: Customer['leadStatus']): 'grey' | 'primary' | 'danger' {
  if (status === 'lost') return 'danger';
  if (status === 'contacted') return 'primary';
  return 'grey';
}

export function CustomersPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [leadStatus, setLeadStatus] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [source, setSource] = useState('');
  const [sort, setSort] = useState('-createdAt');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const canManage = user ? can(user.role, 'customers.manage') : false;
  const canExport = user ? can(user.role, 'exports.sales') : false;

  const filterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (kind) params.set('kind', kind);
    if (leadStatus) params.set('leadStatus', leadStatus);
    if (ownerId.trim()) params.set('ownerId', ownerId.trim());
    if (source.trim()) params.set('source', source.trim());
    if (sort) params.set('sort', sort);
    return params;
  }, [q, kind, leadStatus, ownerId, source, sort]);

  const query = useMemo(() => {
    const params = new URLSearchParams(filterParams);
    params.set('page', String(page));
    params.set('pageSize', '25');
    return params.toString();
  }, [filterParams, page]);

  const customersQuery = useQuery({
    queryKey: ['customers', query],
    queryFn: () => api.get<Paginated<Customer>>(`/api/customers?${query}`),
  });

  const exportCustomers = async () => {
    try {
      const blob = await apiDownload(`/api/customers/export.xlsx?${filterParams.toString()}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'customers.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (customer: Customer) => {
    setEditing(customer);
    setDialogOpen(true);
  };

  const customers = customersQuery.data?.data ?? [];
  const total = customersQuery.data?.meta.total ?? 0;
  const pageSize = customersQuery.data?.meta.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leads & customers"
        description="Leads are created manually; convert them to customers once qualified."
        actions={
          <>
            {canExport ? (
              <Button variant="secondary" onClick={exportCustomers}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export to Excel
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New lead
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
          <input
            type="search"
            placeholder="Search name, company, email, phone"
            className={inputClass}
            value={q}
            onChange={(event) => {
              setPage(1);
              setQ(event.target.value);
            }}
            aria-label="Search customers"
          />
          <select
            className={inputClass}
            value={kind}
            onChange={(event) => {
              setPage(1);
              setKind(event.target.value);
            }}
            aria-label="Filter by kind"
          >
            <option value="">All kinds</option>
            <option value="lead">Lead</option>
            <option value="customer">Customer</option>
          </select>
          <select
            className={inputClass}
            value={leadStatus}
            onChange={(event) => {
              setPage(1);
              setLeadStatus(event.target.value);
            }}
            aria-label="Filter by lead status"
          >
            <option value="">All lead statuses</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="lost">Lost</option>
          </select>
          <input
            type="number"
            min={1}
            placeholder="Owner user ID"
            className={inputClass}
            value={ownerId}
            onChange={(event) => {
              setPage(1);
              setOwnerId(event.target.value);
            }}
            aria-label="Filter by owner user ID"
          />
          <input
            type="search"
            placeholder="Source"
            className={inputClass}
            value={source}
            onChange={(event) => {
              setPage(1);
              setSource(event.target.value);
            }}
            aria-label="Filter by source"
          />
          <select
            className={inputClass}
            value={sort}
            onChange={(event) => {
              setPage(1);
              setSort(event.target.value);
            }}
            aria-label="Sort customers"
          >
            <option value="-createdAt">Newest first</option>
            <option value="createdAt">Oldest first</option>
            <option value="name">Name A-Z</option>
            <option value="-name">Name Z-A</option>
          </select>
        </div>
      </Card>

      <Card className="space-y-4">
        {customersQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-text-muted">Loading customers...</p>
        ) : customersQuery.isError ? (
          <ErrorMessage>{errorMessage(customersQuery.error)}</ErrorMessage>
        ) : customers.length === 0 ? (
          <EmptyState
            title="No leads or customers found"
            description="Adjust the filters or create a new lead."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Company</th>
                  <th className="px-3 py-2 font-semibold">Kind</th>
                  <th className="px-3 py-2 font-semibold">Lead status</th>
                  <th className="px-3 py-2 font-semibold">Contact</th>
                  <th className="px-3 py-2 font-semibold">Owner</th>
                  <th className="px-3 py-2 font-semibold">Source</th>
                  <th className="px-3 py-2 font-semibold">Created</th>
                  {canManage ? (
                    <th className="px-3 py-2 text-right font-semibold">Actions</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium">
                      <Link
                        to={`/customers/${customer.id}`}
                        className="text-primary hover:text-primary-dark hover:underline"
                      >
                        {customer.name}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-text-muted">{customer.companyName || '-'}</td>
                    <td className="px-3 py-3">
                      <Badge variant={kindVariant(customer.kind)}>
                        {customer.kind === 'customer' ? 'Customer' : 'Lead'}
                      </Badge>
                    </td>
                    <td className="px-3 py-3">
                      {customer.kind === 'lead' ? (
                        <Badge variant={leadStatusVariant(customer.leadStatus)}>
                          {customer.leadStatus}
                        </Badge>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-3 py-3 text-text-muted">
                      <div>{customer.email || '-'}</div>
                      <div>{customer.phone || '-'}</div>
                    </td>
                    <td className="px-3 py-3 text-text-muted">
                      {customer.ownerName ?? `User #${customer.ownerId}`}
                    </td>
                    <td className="px-3 py-3 text-text-muted">{customer.source || '-'}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-muted">
                      {formatTimestamp(customer.createdAt)}
                    </td>
                    {canManage ? (
                      <td className="px-3 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(customer)}>
                          Edit
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            {total} record{total === 1 ? '' : 's'}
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

      <CustomerFormDialog
        open={dialogOpen}
        customer={editing}
        onClose={() => setDialogOpen(false)}
      />
    </div>
  );
}
