import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lte,
  or,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { Money, type QuotationListQuery } from '@company/shared';

import { db } from '../../db/client.js';
import { auditLogs } from '../../db/schema/auditLogs.js';
import { customers } from '../../db/schema/customers.js';
import { emailLogs } from '../../db/schema/numberSequences.js';
import {
  outcomeReasons,
  quotationLines,
  quotations,
  type Quotation,
  type QuotationLine,
} from '../../db/schema/quotations.js';
import { states } from '../../db/schema/states.js';
import { users } from '../../db/schema/users.js';
import type { CurrentUser } from '../../support/authContext.js';
import { NotFoundError } from '../../support/errors.js';
import { visibleTo } from './scope.js';

const ownerUsers = alias(users, 'owner_users');
const approvedByUsers = alias(users, 'approved_by_users');

export interface QuotationDraftLineDto {
  id: number;
  quotationId: number;
  sortOrder: number;
  productId: number | null;
  description: string;
  hsnSac: string;
  quantity: string;
  unit: QuotationLine['unit'];
  unitPrice: string;
  gstRate: number;
  taxableAmount: string;
  cgst: string;
  sgst: string;
  igst: string;
  lineTotal: string;
}

export interface QuotationDto {
  id: number;
  quotationNumber: string;
  revision: number;
  rootQuotationId: number | null;
  customerId: number;
  customerName: string | null;
  ownerId: number;
  ownerName: string | null;
  status: Quotation['status'];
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
  submittedAt: Date | null;
  approvedById: number | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  rejectionComment: string | null;
  sentAt: Date | null;
  closedAt: Date | null;
  closedById: number | null;
  outcomeReasonId: number | null;
  outcomeReasonLabel: string | null;
  outcomeNote: string;
  competitorName: string | null;
  outcomeValue: string | null;
  deletedAt: Date | null;
  createdById: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuotationDetail extends QuotationDto {
  lines: QuotationDraftLineDto[];
}

export interface EmailLogDto {
  id: number;
  entityType: string;
  entityId: number;
  toEmails: string[];
  ccEmails: string[];
  subject: string;
  status: 'SENT' | 'FAILED';
  error: string | null;
  sentById: number;
  sentByName: string | null;
  sentAt: Date;
}

export interface QuotationHistoryEntry {
  id: number;
  action: string;
  userId: number | null;
  userName: string | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  createdAt: Date;
}

const rowColumns = {
  id: quotations.id,
  quotationNumber: quotations.quotationNumber,
  revision: quotations.revision,
  rootQuotationId: quotations.rootQuotationId,
  customerId: quotations.customerId,
  customerName: customers.name,
  ownerId: quotations.ownerId,
  ownerName: ownerUsers.name,
  status: quotations.status,
  issueDate: quotations.issueDate,
  validUntil: quotations.validUntil,
  placeOfSupplyStateCode: quotations.placeOfSupplyStateCode,
  placeOfSupplyStateName: states.name,
  subtotal: quotations.subtotal,
  cgstTotal: quotations.cgstTotal,
  sgstTotal: quotations.sgstTotal,
  igstTotal: quotations.igstTotal,
  roundOff: quotations.roundOff,
  grandTotal: quotations.grandTotal,
  terms: quotations.terms,
  notes: quotations.notes,
  submittedAt: quotations.submittedAt,
  approvedById: quotations.approvedById,
  approvedByName: approvedByUsers.name,
  approvedAt: quotations.approvedAt,
  rejectionComment: quotations.rejectionComment,
  sentAt: quotations.sentAt,
  closedAt: quotations.closedAt,
  closedById: quotations.closedById,
  outcomeReasonId: quotations.outcomeReasonId,
  outcomeReasonLabel: outcomeReasons.label,
  outcomeNote: quotations.outcomeNote,
  competitorName: quotations.competitorName,
  outcomeValue: quotations.outcomeValue,
  deletedAt: quotations.deletedAt,
  createdById: quotations.createdById,
  createdAt: quotations.createdAt,
  updatedAt: quotations.updatedAt,
};

type Row = {
  id: number;
  quotationNumber: string;
  revision: number;
  rootQuotationId: number | null;
  customerId: number;
  customerName: string | null;
  ownerId: number;
  ownerName: string | null;
  status: Quotation['status'];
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
  submittedAt: Date | null;
  approvedById: number | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  rejectionComment: string | null;
  sentAt: Date | null;
  closedAt: Date | null;
  closedById: number | null;
  outcomeReasonId: number | null;
  outcomeReasonLabel: string | null;
  outcomeNote: string;
  competitorName: string | null;
  outcomeValue: string | null;
  deletedAt: Date | null;
  createdById: number;
  createdAt: Date;
  updatedAt: Date;
};

function toQuotationDto(row: Row): QuotationDto {
  return {
    ...row,
    subtotal: Money.from(row.subtotal).toString(),
    cgstTotal: Money.from(row.cgstTotal).toString(),
    sgstTotal: Money.from(row.sgstTotal).toString(),
    igstTotal: Money.from(row.igstTotal).toString(),
    roundOff: Money.from(row.roundOff).toString(),
    grandTotal: Money.from(row.grandTotal).toString(),
    outcomeValue: row.outcomeValue === null ? null : Money.from(row.outcomeValue).toString(),
  };
}

function toLineDto(line: QuotationLine): QuotationDraftLineDto {
  return {
    id: line.id,
    quotationId: line.quotationId,
    sortOrder: line.sortOrder,
    productId: line.productId,
    description: line.description,
    hsnSac: line.hsnSac,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: Money.from(line.unitPrice).toString(),
    gstRate: Number(Money.from(line.gstRate).toString()),
    taxableAmount: Money.from(line.taxableAmount).toString(),
    cgst: Money.from(line.cgst).toString(),
    sgst: Money.from(line.sgst).toString(),
    igst: Money.from(line.igst).toString(),
    lineTotal: Money.from(line.lineTotal).toString(),
  };
}

const SORT_COLUMNS = {
  quotationNumber: quotations.quotationNumber,
  revision: quotations.revision,
  status: quotations.status,
  issueDate: quotations.issueDate,
  validUntil: quotations.validUntil,
  grandTotal: quotations.grandTotal,
  customerName: customers.name,
  createdAt: quotations.createdAt,
  updatedAt: quotations.updatedAt,
} as const;

function orderBy(sort: string | undefined) {
  const descending = sort ? sort.startsWith('-') : true;
  const field = sort?.replace(/^-/, '') ?? 'createdAt';
  const column = SORT_COLUMNS[field as keyof typeof SORT_COLUMNS] ?? quotations.createdAt;
  return descending ? desc(column) : asc(column);
}

function buildWhere(filters: QuotationListQuery, user: CurrentUser): SQL | undefined {
  const conditions: SQL[] = [isNull(quotations.deletedAt)];
  const scope = visibleTo(user);
  if (scope) conditions.push(scope);

  if (filters.q) {
    const term = `%${filters.q}%`;
    const search = or(
      ilike(quotations.quotationNumber, term),
      ilike(customers.name, term),
      ilike(customers.companyName, term),
    );
    if (search) conditions.push(search);
  }
  if (filters.status) conditions.push(eq(quotations.status, filters.status));
  if (filters.customerId !== undefined) conditions.push(eq(quotations.customerId, filters.customerId));
  if (filters.ownerId !== undefined) conditions.push(eq(quotations.ownerId, filters.ownerId));
  if (filters.from) conditions.push(gte(quotations.issueDate, filters.from));
  if (filters.to) conditions.push(lte(quotations.issueDate, filters.to));

  return and(...conditions);
}

function selectRows() {
  return db
    .select(rowColumns)
    .from(quotations)
    .leftJoin(customers, eq(customers.id, quotations.customerId))
    .leftJoin(ownerUsers, eq(ownerUsers.id, quotations.ownerId))
    .leftJoin(approvedByUsers, eq(approvedByUsers.id, quotations.approvedById))
    .leftJoin(outcomeReasons, eq(outcomeReasons.id, quotations.outcomeReasonId))
    .leftJoin(states, eq(states.gstStateCode, quotations.placeOfSupplyStateCode));
}

export async function listQuotations(
  filters: QuotationListQuery,
  user: CurrentUser,
): Promise<{ data: QuotationDto[]; total: number }> {
  const where = buildWhere(filters, user);
  const [rows, totalRow] = await Promise.all([
    selectRows()
      .where(where)
      .orderBy(orderBy(filters.sort))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
    db
      .select({ value: count() })
      .from(quotations)
      .leftJoin(customers, eq(customers.id, quotations.customerId))
      .where(where),
  ]);
  return { data: rows.map(toQuotationDto), total: Number(totalRow[0]?.value ?? 0) };
}

export async function allQuotations(
  filters: QuotationListQuery,
  user: CurrentUser,
): Promise<QuotationDto[]> {
  const rows = await selectRows()
    .where(buildWhere(filters, user))
    .orderBy(orderBy(filters.sort));
  return rows.map(toQuotationDto);
}

export async function getQuotationDetail(
  id: number,
  user: CurrentUser,
): Promise<QuotationDetail> {
  const conditions: SQL[] = [eq(quotations.id, id), isNull(quotations.deletedAt)];
  const scope = visibleTo(user);
  if (scope) conditions.push(scope);

  const [row] = await selectRows()
    .where(and(...conditions))
    .limit(1);
  if (!row) throw new NotFoundError('Quotation not found');

  const lines = await db
    .select()
    .from(quotationLines)
    .where(eq(quotationLines.quotationId, id))
    .orderBy(asc(quotationLines.sortOrder), asc(quotationLines.id));

  return { ...toQuotationDto(row), lines: lines.map(toLineDto) };
}

export async function getQuotationEmailLogs(
  id: number,
  user: CurrentUser,
): Promise<EmailLogDto[]> {
  const conditions: SQL[] = [eq(quotations.id, id), isNull(quotations.deletedAt)];
  const scope = visibleTo(user);
  if (scope) conditions.push(scope);
  const [row] = await db
    .select({ id: quotations.id })
    .from(quotations)
    .where(and(...conditions))
    .limit(1);
  if (!row) throw new NotFoundError('Quotation not found');

  const rows = await db
    .select({
      id: emailLogs.id,
      entityType: emailLogs.entityType,
      entityId: emailLogs.entityId,
      toEmails: emailLogs.toEmails,
      ccEmails: emailLogs.ccEmails,
      subject: emailLogs.subject,
      status: emailLogs.status,
      error: emailLogs.error,
      sentById: emailLogs.sentById,
      sentByName: users.name,
      sentAt: emailLogs.sentAt,
    })
    .from(emailLogs)
    .leftJoin(users, eq(users.id, emailLogs.sentById))
    .where(and(eq(emailLogs.entityType, 'quotation'), eq(emailLogs.entityId, id)))
    .orderBy(desc(emailLogs.sentAt), desc(emailLogs.id));
  return rows;
}

export async function getQuotationHistory(
  id: number,
  user: CurrentUser,
): Promise<QuotationHistoryEntry[]> {
  const conditions: SQL[] = [eq(quotations.id, id), isNull(quotations.deletedAt)];
  const scope = visibleTo(user);
  if (scope) conditions.push(scope);
  const [row] = await db
    .select({ id: quotations.id })
    .from(quotations)
    .where(and(...conditions))
    .limit(1);
  if (!row) throw new NotFoundError('Quotation not found');

  return db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      userId: auditLogs.userId,
      userName: users.name,
      before: auditLogs.before,
      after: auditLogs.after,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(and(eq(auditLogs.entityType, 'quotation'), eq(auditLogs.entityId, id)))
    .orderBy(asc(auditLogs.createdAt), asc(auditLogs.id));
}
