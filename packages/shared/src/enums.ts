export const USER_ROLES = ['admin', 'sales_manager', 'salesperson', 'accountant'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  sales_manager: 'Sales Manager',
  salesperson: 'Salesperson',
  accountant: 'Accountant',
};

export const CUSTOMER_KINDS = ['lead', 'customer'] as const;
export type CustomerKind = (typeof CUSTOMER_KINDS)[number];

export const LEAD_STATUSES = ['new', 'contacted', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const PRODUCT_TYPES = ['goods', 'service'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const PRODUCT_UNITS = [
  'nos',
  'hrs',
  'days',
  'months',
  'kg',
  'litre',
  'box',
  'set',
  'service',
] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const GST_RATES = [0, 5, 12, 18, 28] as const;
export type GstRate = (typeof GST_RATES)[number];

export const QUOTATION_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'WON',
  'LOST',
  'EXPIRED',
  'SUPERSEDED',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const OUTCOME_REASON_TYPES = ['won', 'lost'] as const;
export type OutcomeReasonType = (typeof OUTCOME_REASON_TYPES)[number];

export const EMAIL_STATUSES = ['SENT', 'FAILED'] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

export const MIN_PASSWORD_LENGTH = 10;
