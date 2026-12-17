import { and, asc, count, desc, eq, getTableColumns, ilike, isNull, ne, or, type SQL } from 'drizzle-orm';

import type { CustomerDuplicatesQuery, CustomerListQuery } from '@company/shared';

import { db } from '../../db/client.js';
import { customers } from '../../db/schema/customers.js';
import { users } from '../../db/schema/users.js';
import type { CurrentUser } from '../../support/authContext.js';
import { NotFoundError } from '../../support/errors.js';
import { visibleTo } from './scope.js';

export interface CustomerRow {
  id: number;
  kind: 'lead' | 'customer';
  leadStatus: 'new' | 'contacted' | 'lost';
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
  convertedAt: Date | null;
  deletedAt: Date | null;
  createdById: number;
  createdAt: Date;
  updatedAt: Date;
}

export const customerRowColumns = {
  ...getTableColumns(customers),
  ownerName: users.name,
};

const SORT_COLUMNS = {
  name: customers.name,
  companyName: customers.companyName,
  kind: customers.kind,
  leadStatus: customers.leadStatus,
  email: customers.email,
  phone: customers.phone,
  source: customers.source,
  createdAt: customers.createdAt,
  updatedAt: customers.updatedAt,
} as const;

function orderBy(sort: string | undefined) {
  const descending = sort ? sort.startsWith('-') : true;
  const field = sort?.replace(/^-/, '') ?? 'createdAt';
  const column = SORT_COLUMNS[field as keyof typeof SORT_COLUMNS] ?? customers.createdAt;
  return descending ? desc(column) : asc(column);
}

function buildWhere(filters: CustomerListQuery, user: CurrentUser): SQL | undefined {
  const conditions: SQL[] = [isNull(customers.deletedAt)];

  const scope = visibleTo(user);
  if (scope) conditions.push(scope);

  if (filters.q) {
    const term = `%${filters.q}%`;
    const search = or(
      ilike(customers.name, term),
      ilike(customers.companyName, term),
      ilike(customers.email, term),
      ilike(customers.phone, term),
    );
    if (search) conditions.push(search);
  }
  if (filters.kind) conditions.push(eq(customers.kind, filters.kind));
  if (filters.leadStatus) conditions.push(eq(customers.leadStatus, filters.leadStatus));
  if (filters.ownerId !== undefined) conditions.push(eq(customers.ownerId, filters.ownerId));
  if (filters.source) conditions.push(ilike(customers.source, filters.source));

  return and(...conditions);
}

function selectRows() {
  return db
    .select(customerRowColumns)
    .from(customers)
    .leftJoin(users, eq(users.id, customers.ownerId));
}

export async function listCustomers(
  filters: CustomerListQuery,
  user: CurrentUser,
): Promise<{ data: CustomerRow[]; total: number }> {
  const where = buildWhere(filters, user);

  const [data, totalRow] = await Promise.all([
    selectRows()
      .where(where)
      .orderBy(orderBy(filters.sort))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
    db.select({ value: count() }).from(customers).where(where),
  ]);

  return { data, total: Number(totalRow[0]?.value ?? 0) };
}

export async function allCustomers(
  filters: CustomerListQuery,
  user: CurrentUser,
): Promise<CustomerRow[]> {
  return selectRows().where(buildWhere(filters, user)).orderBy(orderBy(filters.sort));
}

export interface CustomerDetail extends CustomerRow {
  quotations: [];
  salesOrders: [];
  invoices: [];
  payments: [];
  outstandingBalance: string;
}

export async function getCustomerDetail(
  id: number,
  user: CurrentUser,
): Promise<CustomerDetail> {
  const scope = visibleTo(user);
  const conditions: SQL[] = [eq(customers.id, id), isNull(customers.deletedAt)];
  if (scope) conditions.push(scope);

  const [customer] = await selectRows()
    .where(and(...conditions))
    .limit(1);
  if (!customer) throw new NotFoundError('Customer not found');

  return {
    ...customer,
    quotations: [],
    salesOrders: [],
    invoices: [],
    payments: [],
    outstandingBalance: '0.00',
  };
}

export async function findDuplicateCustomers(
  values: CustomerDuplicatesQuery,
  user: CurrentUser,
  excludeId?: number,
): Promise<CustomerRow[]> {
  const matches: SQL[] = [];
  const email = values.email?.trim().toLowerCase();
  const phone = values.phone?.trim();
  const gstin = values.gstin?.trim().toUpperCase();

  if (email) matches.push(eq(customers.email, email));
  if (phone) matches.push(eq(customers.phone, phone));
  if (gstin) matches.push(eq(customers.gstin, gstin));

  const matchCondition = or(...matches);
  if (!matchCondition) return [];

  const conditions: SQL[] = [isNull(customers.deletedAt), matchCondition];
  if (excludeId !== undefined) conditions.push(ne(customers.id, excludeId));
  const scope = visibleTo(user);
  if (scope) conditions.push(scope);

  return selectRows()
    .where(and(...conditions))
    .orderBy(asc(customers.name))
    .limit(50);
}
