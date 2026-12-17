import type { QuotationStatus, UserRole } from '@company/shared';

import { ApiError } from '@/lib/api';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'grey' | 'primary';

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending approval',
  APPROVED: 'Approved',
  SENT: 'Sent',
  WON: 'Won',
  LOST: 'Lost',
  EXPIRED: 'Expired',
  SUPERSEDED: 'Superseded',
};

export const QUOTATION_STATUS_VARIANTS: Record<QuotationStatus, BadgeVariant> = {
  DRAFT: 'grey',
  PENDING_APPROVAL: 'warning',
  APPROVED: 'primary',
  SENT: 'primary',
  WON: 'success',
  LOST: 'danger',
  EXPIRED: 'grey',
  SUPERSEDED: 'grey',
};

export const HISTORY_ACTION_LABELS: Record<string, string> = {
  QUOTATION_CREATED: 'Created',
  QUOTATION_UPDATED: 'Updated draft',
  QUOTATION_SUBMITTED: 'Submitted for approval',
  QUOTATION_APPROVED: 'Approved',
  QUOTATION_REJECTED: 'Rejected and returned to draft',
  QUOTATION_SENT: 'Marked as sent',
  QUOTATION_EMAIL_SENT: 'Email sent',
  QUOTATION_EMAIL_FAILED: 'Email failed',
  QUOTATION_WON: 'Marked as won',
  QUOTATION_LOST: 'Marked as lost',
  QUOTATION_REOPENED: 'Reopened',
  QUOTATION_REVISED: 'Revised',
  QUOTATION_EXPIRED: 'Expired',
  QUOTATION_SUPERSEDED: 'Superseded by a new revision',
};

export function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

export function isSalesManager(role: UserRole): boolean {
  return role === 'admin' || role === 'sales_manager';
}

export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
