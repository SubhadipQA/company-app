import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import { Format, can } from '@company/shared';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  PageHeader,
  inputClass,
  textareaClass,
} from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';
import { api } from '@/lib/api';
import type {
  CustomerDetail,
  EmailLog,
  OutcomeReason,
  QuotationDetail,
  QuotationHistoryEntry,
  Single,
} from '@/lib/types';
import {
  HISTORY_ACTION_LABELS,
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUS_VARIANTS,
  errorMessage,
  formatTimestamp,
  isSalesManager,
} from '../utils';

type WorkflowAction = 'submit' | 'approve' | 'mark-sent' | 'reopen';
type OutcomeType = 'won' | 'lost';

const WORKFLOW_MESSAGES: Record<WorkflowAction, string> = {
  submit: 'Quotation submitted for approval',
  approve: 'Quotation approved',
  'mark-sent': 'Quotation marked as sent',
  reopen: 'Quotation reopened',
};

function DetailItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-text-muted">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-text">{children}</dd>
    </div>
  );
}

function parseEmailList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0);
}

export function QuotationDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [emailOpen, setEmailOpen] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailCc, setEmailCc] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);

  const [outcomeType, setOutcomeType] = useState<OutcomeType | null>(null);
  const [outcomeReasonId, setOutcomeReasonId] = useState('');
  const [outcomeNote, setOutcomeNote] = useState('');
  const [competitorName, setCompetitorName] = useState('');
  const [outcomeValue, setOutcomeValue] = useState('');
  const [outcomeError, setOutcomeError] = useState<string | null>(null);

  const quotationQuery = useQuery({
    queryKey: ['quotation', id],
    queryFn: () => api.get<Single<QuotationDetail>>(`/api/quotations/${id}`),
    enabled: Boolean(id),
  });

  const detail = quotationQuery.data?.data;

  const emailLogsQuery = useQuery({
    queryKey: ['quotation-email-logs', id],
    queryFn: () => api.get<{ data: EmailLog[] }>(`/api/quotations/${id}/email-logs`),
    enabled: Boolean(detail),
  });

  const historyQuery = useQuery({
    queryKey: ['quotation-history', id],
    queryFn: () =>
      api.get<{ data: QuotationHistoryEntry[] }>(`/api/quotations/${id}/history`),
    enabled: Boolean(detail),
  });

  const customerQuery = useQuery({
    queryKey: ['customer', detail?.customerId ?? 0],
    queryFn: () =>
      api.get<Single<CustomerDetail>>(`/api/customers/${detail?.customerId}`),
    enabled: Boolean(detail?.customerId),
  });

  const outcomeReasonsQuery = useQuery({
    queryKey: ['outcome-reasons', 'active'],
    queryFn: () => api.get<{ data: OutcomeReason[] }>('/api/outcome-reasons'),
    enabled: outcomeType !== null,
  });

  const canManage = user ? can(user.role, 'quotations.manage') : false;
  const canApprove = user ? can(user.role, 'quotations.approve') : false;
  const canEmail = user ? can(user.role, 'email.send') : false;
  const canSendEmail = canManage && canEmail;
  const canReopen = canManage && Boolean(user && isSalesManager(user.role));

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['quotation', id] }),
      queryClient.invalidateQueries({ queryKey: ['quotations'] }),
      queryClient.invalidateQueries({ queryKey: ['quotation-email-logs', id] }),
      queryClient.invalidateQueries({ queryKey: ['quotation-history', id] }),
    ]);
  };

  const workflowMutation = useMutation({
    mutationFn: async (action: WorkflowAction) =>
      api.post<Single<QuotationDetail>>(`/api/quotations/${id}/${action}`),
    onSuccess: async (_response, action) => {
      toast.success(WORKFLOW_MESSAGES[action]);
      await refresh();
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const reviseMutation = useMutation({
    mutationFn: async () =>
      api.post<Single<QuotationDetail>>(`/api/quotations/${id}/revise`),
    onSuccess: async (response) => {
      toast.success('New revision created as draft');
      await queryClient.invalidateQueries({ queryKey: ['quotations'] });
      navigate(`/quotations/${response.data.id}/edit`);
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const rejectMutation = useMutation({
    mutationFn: async () =>
      api.post<Single<QuotationDetail>>(`/api/quotations/${id}/reject`, {
        comment: rejectComment,
      }),
    onSuccess: async () => {
      toast.success('Quotation rejected and returned to draft');
      setRejectOpen(false);
      setRejectComment('');
      setRejectError(null);
      await refresh();
    },
    onError: (cause) => setRejectError(errorMessage(cause)),
  });

  const emailMutation = useMutation({
    mutationFn: async () =>
      api.post<Single<QuotationDetail>>(`/api/quotations/${id}/send-email`, {
        to: parseEmailList(emailTo),
        cc: parseEmailList(emailCc),
        subject: emailSubject,
        body: emailBody,
      }),
    onSuccess: async () => {
      toast.success('Quotation email sent');
      setEmailOpen(false);
      setEmailError(null);
      await refresh();
    },
    onError: (cause) => setEmailError(errorMessage(cause)),
  });

  const outcomeMutation = useMutation({
    mutationFn: async (type: OutcomeType) => {
      const payload: Record<string, unknown> = {
        reasonId: outcomeReasonId ? Number(outcomeReasonId) : null,
        note: outcomeNote,
        outcomeValue: outcomeValue.trim() ? outcomeValue.trim() : null,
      };
      if (type === 'lost') payload.competitorName = competitorName.trim() || null;
      return api.post<Single<QuotationDetail>>(`/api/quotations/${id}/${type}`, payload);
    },
    onSuccess: async (_response, type) => {
      toast.success(
        type === 'won' ? 'Quotation marked as won' : 'Quotation marked as lost',
      );
      setOutcomeType(null);
      setOutcomeError(null);
      await refresh();
    },
    onError: (cause) => setOutcomeError(errorMessage(cause)),
  });

  useEffect(() => {
    if (!rejectOpen) return;
    setRejectComment('');
    setRejectError(null);
  }, [rejectOpen]);

  useEffect(() => {
    if (!outcomeType || !detail) return;
    setOutcomeReasonId('');
    setOutcomeNote('');
    setCompetitorName('');
    setOutcomeValue(detail.grandTotal);
    setOutcomeError(null);
  }, [outcomeType, detail]);

  if (quotationQuery.isLoading) {
    return <p className="text-sm text-text-muted">Loading quotation...</p>;
  }
  if (quotationQuery.isError) {
    return <ErrorMessage>{errorMessage(quotationQuery.error)}</ErrorMessage>;
  }
  if (!detail) return <EmptyState title="Quotation not found" />;

  const text = {
    draft: detail.status === 'DRAFT',
    pending: detail.status === 'PENDING_APPROVAL',
    approved: detail.status === 'APPROVED',
    sent: detail.status === 'SENT',
    won: detail.status === 'WON',
    lost: detail.status === 'LOST',
    expired: detail.status === 'EXPIRED',
  };
  const canClose = canManage && (text.approved || text.sent);
  const canRevise = canManage && (text.approved || text.sent || text.expired);
  const canDraftPdf = canManage && (text.draft || text.pending);
  const canFinalPdf = canManage && !text.draft && !text.pending;
  const activeReasons = (outcomeReasonsQuery.data?.data ?? []).filter(
    (reason) => reason.type === outcomeType,
  );
  const emailLogs = emailLogsQuery.data?.data ?? [];
  const history = historyQuery.data?.data ?? [];
  const pdfHref = `/api/quotations/${detail.id}/pdf${canDraftPdf ? '?draft=1' : ''}`;

  const openEmailDialog = () => {
    const customer = customerQuery.data?.data;
    const customerEmail = customer?.email ?? '';
    setEmailTo(customerEmail);
    setEmailCc('');
    setEmailSubject(`Quotation ${detail.quotationNumber} Rev ${detail.revision}`);
    setEmailBody(
      `Dear ${customer?.name ?? detail.customerName ?? 'Customer'},\n\nPlease find attached our quotation ${detail.quotationNumber} (Rev ${detail.revision}) dated ${Format.date(detail.issueDate)} for ${Format.inr(detail.grandTotal)}.\n\nRegards,\n${user?.name ?? ''}`,
    );
    setEmailError(null);
    setEmailOpen(true);
  };

  const submitEmail = () => {
    setEmailError(null);
    if (parseEmailList(emailTo).length === 0) {
      setEmailError('At least one recipient email is required');
      return;
    }
    if (!emailSubject.trim()) {
      setEmailError('Subject is required');
      return;
    }
    emailMutation.mutate();
  };

  const openOutcome = (type: OutcomeType) => {
    setOutcomeType(type);
  };

  const submitOutcome = () => {
    if (!outcomeType) return;
    setOutcomeError(null);
    if (!outcomeReasonId) {
      setOutcomeError('Choose an outcome reason');
      return;
    }
    outcomeMutation.mutate(outcomeType);
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/quotations"
          className="inline-flex items-center gap-1 text-sm text-primary hover:text-primary-dark hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to quotations
        </Link>
      </div>

      <PageHeader
        title={`${detail.quotationNumber} · Rev ${detail.revision}`}
        description={detail.customerName ?? `Customer #${detail.customerId}`}
        actions={
          <>
            {canDraftPdf || canFinalPdf ? (
              <a
                href={pdfHref}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'secondary' })}
              >
                {canDraftPdf ? 'Preview PDF (draft)' : 'Download PDF'}
              </a>
            ) : null}
            {text.draft && canManage ? (
              <>
                <Link
                  to={`/quotations/${detail.id}/edit`}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit
                </Link>
                <Button
                  disabled={workflowMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(`Submit ${detail.quotationNumber} for approval?`)
                    ) {
                      workflowMutation.mutate('submit');
                    }
                  }}
                >
                  Submit for approval
                </Button>
              </>
            ) : null}
            {text.pending && canApprove ? (
              <>
                <Button
                  variant="secondary"
                  disabled={workflowMutation.isPending || rejectMutation.isPending}
                  onClick={() => setRejectOpen(true)}
                >
                  Reject
                </Button>
                <Button
                  disabled={workflowMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Approve ${detail.quotationNumber}?`)) {
                      workflowMutation.mutate('approve');
                    }
                  }}
                >
                  Approve
                </Button>
              </>
            ) : null}
            {text.approved && canManage ? (
              <Button
                variant="secondary"
                disabled={workflowMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Mark ${detail.quotationNumber} as sent without email?`,
                    )
                  ) {
                    workflowMutation.mutate('mark-sent');
                  }
                }}
              >
                Mark as sent
              </Button>
            ) : null}
            {(text.approved || text.sent) && canSendEmail ? (
              <Button variant="secondary" onClick={openEmailDialog}>
                Send email
              </Button>
            ) : null}
            {canClose ? (
              <>
                <Button variant="secondary" onClick={() => openOutcome('lost')}>
                  Mark lost
                </Button>
                <Button onClick={() => openOutcome('won')}>Mark won</Button>
              </>
            ) : null}
            {text.lost && canReopen ? (
              <Button
                disabled={workflowMutation.isPending}
                onClick={() => {
                  if (window.confirm(`Reopen ${detail.quotationNumber} as sent?`)) {
                    workflowMutation.mutate('reopen');
                  }
                }}
              >
                Reopen
              </Button>
            ) : null}
            {canRevise ? (
              <Button
                variant="secondary"
                disabled={reviseMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      'Create a new draft revision? The current revision will be superseded.',
                    )
                  ) {
                    reviseMutation.mutate();
                  }
                }}
              >
                Revise
              </Button>
            ) : null}
            {text.won ? (
              <Button disabled title="Sales orders will be available in the next module">
                Create sales order
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={QUOTATION_STATUS_VARIANTS[detail.status]}>
          {QUOTATION_STATUS_LABELS[detail.status]}
        </Badge>
        <span className="text-sm text-text-muted">
          Owner: {detail.ownerName ?? `User #${detail.ownerId}`}
        </span>
        {detail.rootQuotationId ? (
          <span className="text-sm text-text-muted">
            Root quotation #{detail.rootQuotationId}
          </span>
        ) : null}
      </div>

      {text.draft && detail.rejectionComment ? (
        <div
          role="alert"
          className="rounded-md border border-badge-warning-bg bg-badge-warning-bg p-4 text-sm text-badge-warning-text"
        >
          <p className="font-semibold">Rejected and returned to draft</p>
          <p className="mt-1 whitespace-pre-wrap">{detail.rejectionComment}</p>
        </div>
      ) : null}

      {detail.outcomeReasonId ? (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Outcome</h2>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DetailItem label="Result">
              <Badge variant={text.won ? 'success' : 'danger'}>
                {text.won ? 'Won' : 'Lost'}
              </Badge>
            </DetailItem>
            <DetailItem label="Reason">{detail.outcomeReasonLabel ?? '-'}</DetailItem>
            <DetailItem label="Outcome value">
              {detail.outcomeValue ? Format.inr(detail.outcomeValue) : '-'}
            </DetailItem>
            <DetailItem label="Closed at">{formatTimestamp(detail.closedAt)}</DetailItem>
            {detail.competitorName ? (
              <DetailItem label="Competitor">{detail.competitorName}</DetailItem>
            ) : null}
          </dl>
          {detail.outcomeNote ? (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
                Note
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{detail.outcomeNote}</p>
            </div>
          ) : null}
        </Card>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-lg font-semibold">Quotation details</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DetailItem label="Customer">
              {detail.customerName ?? `#${detail.customerId}`}
            </DetailItem>
            <DetailItem label="Issue date">{Format.date(detail.issueDate)}</DetailItem>
            <DetailItem label="Valid until">{Format.date(detail.validUntil)}</DetailItem>
            <DetailItem label="Place of supply">
              {detail.placeOfSupplyStateName
                ? `${detail.placeOfSupplyStateCode} - ${detail.placeOfSupplyStateName}`
                : (detail.placeOfSupplyStateCode ?? '-')}
            </DetailItem>
            <DetailItem label="Approved by">
              {detail.approvedByName ?? '-'}
              {detail.approvedAt ? ` · ${formatTimestamp(detail.approvedAt)}` : ''}
            </DetailItem>
            <DetailItem label="Sent at">{formatTimestamp(detail.sentAt)}</DetailItem>
          </dl>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Totals</h2>
          <dl className="space-y-2 text-sm tabular-nums">
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Subtotal</dt>
              <dd>{Format.inr(detail.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">CGST</dt>
              <dd>{Format.inr(detail.cgstTotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">SGST</dt>
              <dd>{Format.inr(detail.sgstTotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">IGST</dt>
              <dd>{Format.inr(detail.igstTotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-text-muted">Round off</dt>
              <dd>{Format.inr(detail.roundOff)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold">
              <dt>Grand total</dt>
              <dd>{Format.inr(detail.grandTotal)}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Line items</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
              <tr>
                <th className="px-3 py-2 font-semibold">Description</th>
                <th className="px-3 py-2 font-semibold">HSN/SAC</th>
                <th className="px-3 py-2 text-right font-semibold">Qty</th>
                <th className="px-3 py-2 text-right font-semibold">Rate</th>
                <th className="px-3 py-2 text-right font-semibold">Taxable</th>
                <th className="px-3 py-2 text-right font-semibold">GST</th>
                <th className="px-3 py-2 text-right font-semibold">CGST</th>
                <th className="px-3 py-2 text-right font-semibold">SGST</th>
                <th className="px-3 py-2 text-right font-semibold">IGST</th>
                <th className="px-3 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {detail.lines.map((line) => (
                <tr key={line.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-3 font-medium">{line.description}</td>
                  <td className="px-3 py-3 text-text-muted">{line.hsnSac || '-'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {Format.qty(line.quantity)} {line.unit}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {Format.inr(line.unitPrice)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {Format.inr(line.taxableAmount)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {line.gstRate}%
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {Format.inr(line.cgst)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {Format.inr(line.sgst)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                    {Format.inr(line.igst)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums font-medium">
                    {Format.inr(line.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {detail.terms || detail.notes ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {detail.terms ? (
            <Card>
              <h2 className="text-lg font-semibold">Terms and conditions</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm">{detail.terms}</p>
            </Card>
          ) : null}
          {detail.notes ? (
            <Card>
              <h2 className="text-lg font-semibold">Notes</h2>
              <p className="mt-3 whitespace-pre-wrap text-sm">{detail.notes}</p>
            </Card>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Email history</h2>
          {emailLogsQuery.isLoading ? (
            <p className="text-sm text-text-muted">Loading emails...</p>
          ) : emailLogsQuery.isError ? (
            <ErrorMessage>{errorMessage(emailLogsQuery.error)}</ErrorMessage>
          ) : emailLogs.length === 0 ? (
            <EmptyState title="No emails sent yet" />
          ) : (
            <ul className="space-y-3">
              {emailLogs.map((log) => (
                <li key={log.id} className="rounded-md border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={log.status === 'SENT' ? 'success' : 'danger'}>
                      {log.status === 'SENT' ? 'Sent' : 'Failed'}
                    </Badge>
                    <span className="font-medium">{log.subject}</span>
                  </div>
                  <p className="mt-1 text-xs text-text-muted">
                    To: {log.toEmails.join(', ') || '-'}
                    {log.ccEmails.length > 0 ? ` · CC: ${log.ccEmails.join(', ')}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-text-muted">
                    {log.sentByName ?? `User #${log.sentById}`} ·{' '}
                    {formatTimestamp(log.sentAt)}
                  </p>
                  {log.error ? (
                    <p className="mt-1 text-xs text-badge-danger-text">{log.error}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Status timeline</h2>
          {historyQuery.isLoading ? (
            <p className="text-sm text-text-muted">Loading history...</p>
          ) : historyQuery.isError ? (
            <ErrorMessage>{errorMessage(historyQuery.error)}</ErrorMessage>
          ) : history.length === 0 ? (
            <EmptyState title="No history yet" />
          ) : (
            <ol className="space-y-4 border-l border-border pl-4">
              {history.map((entry) => (
                <li key={entry.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                  <p className="text-sm font-medium">
                    {HISTORY_ACTION_LABELS[entry.action] ?? entry.action}
                  </p>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {entry.userName ?? `User #${entry.userId ?? '-'}`} ·{' '}
                    {formatTimestamp(entry.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <Dialog
        open={rejectOpen}
        title="Reject quotation"
        onClose={() => setRejectOpen(false)}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setRejectError(null);
            rejectMutation.mutate();
          }}
        >
          {rejectError ? <ErrorMessage>{rejectError}</ErrorMessage> : null}
          <Field label="Rejection comment" htmlFor="reject-comment">
            <textarea
              id="reject-comment"
              className={textareaClass}
              value={rejectComment}
              onChange={(event) => setRejectComment(event.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={rejectMutation.isPending}>
              {rejectMutation.isPending ? 'Rejecting...' : 'Reject quotation'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={emailOpen}
        title="Send quotation email"
        onClose={() => setEmailOpen(false)}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitEmail();
          }}
        >
          {emailError ? <ErrorMessage>{emailError}</ErrorMessage> : null}
          <Field label="To" htmlFor="email-to" hint="Comma-separated email addresses">
            <input
              id="email-to"
              className={inputClass}
              value={emailTo}
              onChange={(event) => setEmailTo(event.target.value)}
              required
            />
          </Field>
          <Field label="CC" htmlFor="email-cc" hint="Optional, comma-separated">
            <input
              id="email-cc"
              className={inputClass}
              value={emailCc}
              onChange={(event) => setEmailCc(event.target.value)}
            />
          </Field>
          <Field label="Subject" htmlFor="email-subject">
            <input
              id="email-subject"
              className={inputClass}
              value={emailSubject}
              onChange={(event) => setEmailSubject(event.target.value)}
              required
            />
          </Field>
          <Field label="Message" htmlFor="email-body">
            <textarea
              id="email-body"
              className={textareaClass}
              rows={7}
              value={emailBody}
              onChange={(event) => setEmailBody(event.target.value)}
            />
          </Field>
          <p className="text-xs text-text-muted">
            The final PDF is attached automatically. Sending moves an approved quotation
            to Sent.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEmailOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={emailMutation.isPending}>
              {emailMutation.isPending ? 'Sending...' : 'Send email'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={outcomeType !== null}
        title={outcomeType === 'won' ? 'Mark quotation as won' : 'Mark quotation as lost'}
        onClose={() => setOutcomeType(null)}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitOutcome();
          }}
        >
          {outcomeError ? <ErrorMessage>{outcomeError}</ErrorMessage> : null}
          <Field label="Outcome reason" htmlFor="outcome-reason">
            <select
              id="outcome-reason"
              className={inputClass}
              value={outcomeReasonId}
              onChange={(event) => setOutcomeReasonId(event.target.value)}
              required
            >
              <option value="">Select a reason</option>
              {activeReasons.map((reason) => (
                <option key={reason.id} value={reason.id}>
                  {reason.label}
                </option>
              ))}
            </select>
          </Field>
          {outcomeReasonsQuery.isLoading ? (
            <p className="text-xs text-text-muted">Loading reasons...</p>
          ) : activeReasons.length === 0 ? (
            <p className="text-xs text-badge-danger-text">
              No active reasons for this outcome. Ask an admin to add one.
            </p>
          ) : null}
          <Field
            label="Outcome value (₹)"
            htmlFor="outcome-value"
            hint="Defaults to the quotation grand total"
          >
            <input
              id="outcome-value"
              inputMode="decimal"
              className={inputClass}
              value={outcomeValue}
              onChange={(event) => setOutcomeValue(event.target.value)}
            />
          </Field>
          {outcomeType === 'lost' ? (
            <Field label="Competitor" htmlFor="outcome-competitor" hint="Optional">
              <input
                id="outcome-competitor"
                className={inputClass}
                value={competitorName}
                onChange={(event) => setCompetitorName(event.target.value)}
              />
            </Field>
          ) : null}
          <Field label="Note" htmlFor="outcome-note" hint="Optional">
            <textarea
              id="outcome-note"
              className={textareaClass}
              rows={3}
              value={outcomeNote}
              onChange={(event) => setOutcomeNote(event.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOutcomeType(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={outcomeMutation.isPending}>
              {outcomeMutation.isPending
                ? 'Saving...'
                : outcomeType === 'won'
                  ? 'Mark as won'
                  : 'Mark as lost'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
