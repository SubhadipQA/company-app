import { useQuery } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Format, QUOTATION_STATUSES, can } from '@company/shared';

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
import { api, apiDownload } from '@/lib/api';
import type { Paginated, Quotation } from '@/lib/types';
import {
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_VARIANTS,
  errorMessage,
} from '../utils';

export function QuotationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('-createdAt');

  const canManage = user ? can(user.role, 'quotations.manage') : false;
  const canExport = user ? can(user.role, 'exports.sales') : false;

  const filterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (status) params.set('status', status);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (sort) params.set('sort', sort);
    return params;
  }, [q, status, from, to, sort]);

  const query = useMemo(() => {
    const params = new URLSearchParams(filterParams);
    params.set('page', String(page));
    params.set('pageSize', '25');
    return params.toString();
  }, [filterParams, page]);

  const quotationsQuery = useQuery({
    queryKey: ['quotations', query],
    queryFn: () => api.get<Paginated<Quotation>>(`/api/quotations?${query}`),
  });

  const exportQuotations = async () => {
    try {
      const blob = await apiDownload(
        `/api/quotations/export.xlsx?${filterParams.toString()}`,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'quotations.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };

  const quotations = quotationsQuery.data?.data ?? [];
  const total = quotationsQuery.data?.meta.total ?? 0;
  const pageSize = quotationsQuery.data?.meta.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quotations"
        description="Create, send and track quotations. Drafts can be previewed with a watermark."
        actions={
          <>
            {canExport ? (
              <Button variant="secondary" onClick={exportQuotations}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export to Excel
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={() => navigate('/quotations/new')}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New quotation
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
          <input
            type="search"
            placeholder="Search number or customer"
            className={inputClass}
            value={q}
            onChange={(event) => {
              setPage(1);
              setQ(event.target.value);
            }}
            aria-label="Search quotations"
          />
          <select
            className={inputClass}
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {QUOTATION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {QUOTATION_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
          <input
            type="date"
            className={inputClass}
            value={from}
            onChange={(event) => {
              setPage(1);
              setFrom(event.target.value);
            }}
            aria-label="Issue date from"
          />
          <input
            type="date"
            className={inputClass}
            value={to}
            onChange={(event) => {
              setPage(1);
              setTo(event.target.value);
            }}
            aria-label="Issue date to"
          />
          <select
            className={inputClass}
            value={sort}
            onChange={(event) => {
              setPage(1);
              setSort(event.target.value);
            }}
            aria-label="Sort quotations"
          >
            <option value="-createdAt">Newest first</option>
            <option value="createdAt">Oldest first</option>
            <option value="-issueDate">Issue date newest</option>
            <option value="issueDate">Issue date oldest</option>
            <option value="customerName">Customer A-Z</option>
            <option value="-grandTotal">Grand total high to low</option>
            <option value="grandTotal">Grand total low to high</option>
            <option value="-validUntil">Valid until newest</option>
            <option value="validUntil">Valid until oldest</option>
          </select>
        </div>
      </Card>

      <Card className="space-y-4">
        {quotationsQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-text-muted">
            Loading quotations...
          </p>
        ) : quotationsQuery.isError ? (
          <ErrorMessage>{errorMessage(quotationsQuery.error)}</ErrorMessage>
        ) : quotations.length === 0 ? (
          <EmptyState
            title="No quotations found"
            description="Adjust the filters or create a new quotation."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
                <tr>
                  <th className="px-3 py-2 font-semibold">Number</th>
                  <th className="px-3 py-2 font-semibold">Customer</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Issue date</th>
                  <th className="px-3 py-2 font-semibold">Valid until</th>
                  <th className="px-3 py-2 text-right font-semibold">Grand total</th>
                  <th className="px-3 py-2 font-semibold">Owner</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {quotations.map((quotation) => (
                  <tr key={quotation.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium">
                      <Link
                        to={`/quotations/${quotation.id}`}
                        className="text-primary hover:text-primary-dark hover:underline"
                      >
                        {quotation.quotationNumber}
                      </Link>
                      <span className="ml-2 text-xs text-text-muted">
                        Rev {quotation.revision}
                      </span>
                    </td>
                    <td className="px-3 py-3">{quotation.customerName ?? '-'}</td>
                    <td className="px-3 py-3">
                      <Badge variant={QUOTATION_STATUS_VARIANTS[quotation.status]}>
                        {QUOTATION_STATUS_LABELS[quotation.status]}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-muted">
                      {Format.date(quotation.issueDate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-text-muted">
                      {Format.date(quotation.validUntil)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {Format.inr(quotation.grandTotal)}
                    </td>
                    <td className="px-3 py-3 text-text-muted">
                      {quotation.ownerName ?? `User #${quotation.ownerId}`}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {canManage && quotation.status === 'DRAFT' ? (
                        <Link
                          to={`/quotations/${quotation.id}/edit`}
                          className="text-sm font-medium text-primary hover:text-primary-dark hover:underline"
                        >
                          Edit
                        </Link>
                      ) : (
                        <Link
                          to={`/quotations/${quotation.id}`}
                          className="text-sm font-medium text-primary hover:text-primary-dark hover:underline"
                        >
                          View
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            {total} quotation{total === 1 ? '' : 's'}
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
