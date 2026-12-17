import type { UserRole } from '@company/shared';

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
