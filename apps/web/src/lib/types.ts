import type { CustomerKind, LeadStatus, ProductType, ProductUnit, UserRole } from '@company/shared';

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
