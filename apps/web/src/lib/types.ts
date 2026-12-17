import type {
  CustomerKind,
  EmailStatus,
  LeadStatus,
  OutcomeReasonType,
  ProductType,
  ProductUnit,
  QuotationStatus,
  UserRole,
} from '@company/shared';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanySettings {
  id: number;
  legalName: string;
  tradeName: string;
  gstRegistered: boolean;
  gstin: string | null;
  pan: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateCode: string | null;
  pincode: string;
  email: string;
  phone: string;
  website: string;
  logoPath: string | null;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  defaultQuotationValidityDays: number;
  defaultInvoiceDueDays: number;
  quotationTerms: string;
  invoiceTerms: string;
  createdAt: string;
  updatedAt: string;
}

export interface GstState {
  gstStateCode: string;
  name: string;
}

export interface AuditLogRow {
  id: number;
  userId: number | null;
  userName: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  createdAt: string;
}

export interface Paginated<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
  };
}

export interface Single<T> {
  data: T;
}

export interface Customer {
  id: number;
  kind: CustomerKind;
  leadStatus: LeadStatus;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  gstin: string | null;
  pan: string | null;
  billingAddressLine1: string;
  billingAddressLine2: string;
  billingCity: string;
  billingStateCode: string | null;
  billingPincode: string;
  source: string;
  notes: string;
  ownerId: number;
  ownerName: string | null;
  convertedAt: string | null;
  deletedAt: string | null;
  createdById: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetail extends Customer {
  quotations: unknown[];
  salesOrders: unknown[];
  invoices: unknown[];
  payments: unknown[];
  outstandingBalance: string;
}

export interface CustomerSaveResponse extends Single<Customer> {
  duplicates?: Customer[];
}

export interface Product {
  id: number;
  name: string;
  type: ProductType;
  sku: string | null;
  hsnSac: string;
  unit: ProductUnit;
  unitPrice: string;
  gstRate: number;
  description: string;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationLine {
  id: number;
  quotationId: number;
  sortOrder: number;
  productId: number | null;
  description: string;
  hsnSac: string;
  quantity: string;
  unit: ProductUnit;
  unitPrice: string;
  gstRate: number;
  taxableAmount: string;
  cgst: string;
  sgst: string;
  igst: string;
  lineTotal: string;
}

export interface Quotation {
  id: number;
  quotationNumber: string;
  revision: number;
  rootQuotationId: number | null;
  customerId: number;
  customerName: string | null;
  ownerId: number;
  ownerName: string | null;
  status: QuotationStatus;
  issueDate: string;
  validUntil: string;
  placeOfSupplyStateCode: string | null;
  placeOfSupplyStateName: string | null;
  subtotal: string;
  cgstTotal: string;
  sgstTotal: string;
  igstTotal: string;
  roundOff: string;
  grandTotal: string;
  terms: string;
  notes: string;
  submittedAt: string | null;
  approvedById: number | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectionComment: string | null;
  sentAt: string | null;
  closedAt: string | null;
  closedById: number | null;
  outcomeReasonId: number | null;
  outcomeReasonLabel: string | null;
  outcomeNote: string;
  competitorName: string | null;
  outcomeValue: string | null;
  deletedAt: string | null;
  createdById: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuotationDetail extends Quotation {
  lines: QuotationLine[];
}

export interface OutcomeReason {
  id: number;
  type: OutcomeReasonType;
  label: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmailLog {
  id: number;
  entityType: string;
  entityId: number;
  toEmails: string[];
  ccEmails: string[];
  subject: string;
  status: EmailStatus;
  error: string | null;
  sentById: number;
  sentByName: string | null;
  sentAt: string;
}

export interface QuotationHistoryEntry {
  id: number;
  action: string;
  userId: number | null;
  userName: string | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  createdAt: string;
}
