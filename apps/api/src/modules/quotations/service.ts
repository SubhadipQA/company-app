import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';

import {
  addDays,
  BusinessRuleError,
  DocumentCalculator,
  financialYear,
  formatDocumentNumber,
  Money,
  today,
  type CalculateQuotationInput,
  type CloseQuotationInput,
  type CreateQuotationInput,
  type QuotationLineInput,
  type RejectQuotationInput,
  type SendQuotationEmailInput,
  type UpdateQuotationInput,
} from '@company/shared';

import { customers, type Customer } from '../../db/schema/customers.js';
import { emailLogs } from '../../db/schema/numberSequences.js';
import { products } from '../../db/schema/products.js';
import {
  outcomeReasons,
  quotationLines,
  quotations,
  type Quotation,
  type QuotationLine,
} from '../../db/schema/quotations.js';
import { companySettings, type CompanySettings } from '../../db/schema/settings.js';
import { states } from '../../db/schema/states.js';
import { withTx, type Tx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import type { CurrentUser } from '../../support/authContext.js';
import { ForbiddenError, NotFoundError } from '../../support/errors.js';
import * as numberSequence from '../../support/numberSequence.js';
import { buildQuotationPdfBuffer } from '../../support/pdf/quotationPdf.js';
import { sendMail, type MailAttachment } from '../../support/mail/transport.js';
import {
  getQuotationDetail,
  type QuotationDetail,
  type QuotationDto,
} from './queries.js';
import { visibleTo } from './scope.js';

interface InternalLine {
  productId: number | null;
  description: string;
  hsnSac: string;
  quantity: string;
  unit: QuotationLine['unit'];
  unitPrice: string;
  gstRate: string | number;
}

const SALES_ROLES: readonly CurrentUser['role'][] = ['admin', 'sales_manager', 'salesperson'];
const APPROVAL_ROLES: readonly CurrentUser['role'][] = ['admin', 'sales_manager'];

function requireRole(actor: CurrentUser, roles: readonly CurrentUser['role'][]): void {
  if (!roles.includes(actor.role)) throw new ForbiddenError();
}

async function loadSettings(tx: Tx): Promise<CompanySettings> {
  const [settings] = await tx.select().from(companySettings).limit(1);
  if (!settings) throw new BusinessRuleError('Company settings are not configured');
  return settings;
}

async function assertActiveCustomer(tx: Tx, customerId: number): Promise<Customer> {
  const [customer] = await tx
    .select()
    .from(customers)
    .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
    .limit(1);
  if (!customer) throw new BusinessRuleError('Customer not found or deleted');
  return customer;
}

async function assertStateExists(tx: Tx, stateCode: string | null): Promise<void> {
  if (!stateCode) return;
  const [state] = await tx
    .select({ code: states.gstStateCode })
    .from(states)
    .where(eq(states.gstStateCode, stateCode))
    .limit(1);
  if (!state) throw new BusinessRuleError('Invalid place of supply state code');
}

async function assertProductsExist(tx: Tx, lines: InternalLine[]): Promise<void> {
  const ids = [
    ...new Set(
      lines
        .map((line) => line.productId)
        .filter((value): value is number => value !== null && value !== undefined),
    ),
  ];
  if (ids.length === 0) return;
  const rows = await tx
    .select({ id: products.id })
    .from(products)
    .where(and(inArray(products.id, ids), isNull(products.deletedAt)));
  const found = new Set(rows.map((row) => row.id));
  const missing = ids.filter((id) => !found.has(id));
  if (missing.length > 0) throw new BusinessRuleError('One or more products were not found');
}

function calculate(lines: InternalLine[], settings: CompanySettings, place: string | null) {
  return DocumentCalculator.calculate({
    gstRegistered: settings.gstRegistered,
    sellerStateCode: settings.stateCode,
    placeOfSupplyStateCode: place,
    lines: lines.map((line) => ({
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      gstRate: line.gstRate,
      hsnSac: line.hsnSac,
    })),
  });
}

function toInternalLine(line: QuotationLineInput): InternalLine {
  return {
    productId: line.productId ?? null,
    description: line.description,
    hsnSac: line.hsnSac,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: line.unitPrice,
    gstRate: line.gstRate,
  };
}

function toInternalLineFromRow(line: QuotationLine): InternalLine {
  return {
    productId: line.productId,
    description: line.description,
    hsnSac: line.hsnSac,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: line.unitPrice,
    gstRate: line.gstRate,
  };
}

type Calculated = ReturnType<typeof calculate>;

async function lockVisibleQuotation(
  tx: Tx,
  actor: CurrentUser,
  id: number,
): Promise<Quotation> {
  const conditions = [eq(quotations.id, id), isNull(quotations.deletedAt)];
  const scope = visibleTo(actor);
  if (scope) conditions.push(scope);
  const [current] = await tx
    .select()
    .from(quotations)
    .where(and(...conditions))
    .for('update')
    .limit(1);
  if (!current) throw new NotFoundError('Quotation not found');
  return current;
}

async function loadLines(tx: Tx, quotationId: number): Promise<QuotationLine[]> {
  return tx
    .select()
    .from(quotationLines)
    .where(eq(quotationLines.quotationId, quotationId))
    .orderBy(asc(quotationLines.sortOrder), asc(quotationLines.id));
}

async function replaceLines(
  tx: Tx,
  quotationId: number,
  lines: InternalLine[],
  calculated: Calculated,
): Promise<void> {
  await tx.delete(quotationLines).where(eq(quotationLines.quotationId, quotationId));
  if (lines.length === 0) return;
  await tx.insert(quotationLines).values(
    lines.map((line, index) => {
      const result = calculated.lines[index];
      if (!result) throw new Error('Missing calculated line');
      return {
        quotationId,
        sortOrder: index,
        productId: line.productId,
        description: line.description,
        hsnSac: line.hsnSac,
        quantity: line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        gstRate: String(line.gstRate),
        taxableAmount: result.taxableAmount,
        cgst: result.cgst,
        sgst: result.sgst,
        igst: result.igst,
        lineTotal: result.lineTotal,
      };
    }),
  );
}

function quotationSnapshot(quotation: Quotation, lines: QuotationLine[]) {
  return {
    quotationNumber: quotation.quotationNumber,
    revision: quotation.revision,
    rootQuotationId: quotation.rootQuotationId,
    customerId: quotation.customerId,
    ownerId: quotation.ownerId,
    status: quotation.status,
    issueDate: quotation.issueDate,
    validUntil: quotation.validUntil,
    placeOfSupplyStateCode: quotation.placeOfSupplyStateCode,
    subtotal: quotation.subtotal,
    cgstTotal: quotation.cgstTotal,
    sgstTotal: quotation.sgstTotal,
    igstTotal: quotation.igstTotal,
    roundOff: quotation.roundOff,
    grandTotal: quotation.grandTotal,
    terms: quotation.terms,
    notes: quotation.notes,
    submittedAt: quotation.submittedAt,
    approvedById: quotation.approvedById,
    approvedAt: quotation.approvedAt,
    rejectionComment: quotation.rejectionComment,
    sentAt: quotation.sentAt,
    closedAt: quotation.closedAt,
    closedById: quotation.closedById,
    outcomeReasonId: quotation.outcomeReasonId,
    outcomeNote: quotation.outcomeNote,
    competitorName: quotation.competitorName,
    outcomeValue: quotation.outcomeValue,
    lines: lines.map((line) => ({
      productId: line.productId,
      description: line.description,
      hsnSac: line.hsnSac,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      gstRate: line.gstRate,
      taxableAmount: line.taxableAmount,
      cgst: line.cgst,
      sgst: line.sgst,
      igst: line.igst,
      lineTotal: line.lineTotal,
    })),
  };
}

export async function createQuotation(
  actor: CurrentUser,
  input: CreateQuotationInput,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, SALES_ROLES);
  const id = await withTx(async (tx) => {
    const settings = await loadSettings(tx);
    const customer = await assertActiveCustomer(tx, input.customerId);
    const issueDate = input.issueDate ?? today();
    const validUntil =
      input.validUntil ?? addDays(issueDate, settings.defaultQuotationValidityDays);
    const place =
      input.placeOfSupplyStateCode !== undefined
        ? input.placeOfSupplyStateCode
        : customer.billingStateCode;
    await assertStateExists(tx, place);

    const lines = input.lines.map(toInternalLine);
    await assertProductsExist(tx, lines);
    const calculated = calculate(lines, settings, place);

    const fy = financialYear(issueDate);
    const sequence = await numberSequence.next(tx, 'QTN', fy);
    const quotationNumber = formatDocumentNumber('QTN', fy, sequence);

    const [created] = await tx
      .insert(quotations)
      .values({
        quotationNumber,
        revision: 1,
        rootQuotationId: null,
        customerId: customer.id,
        ownerId: actor.id,
        status: 'DRAFT',
        issueDate,
        validUntil,
        placeOfSupplyStateCode: place,
        subtotal: calculated.subtotal,
        cgstTotal: calculated.cgstTotal,
        sgstTotal: calculated.sgstTotal,
        igstTotal: calculated.igstTotal,
        roundOff: calculated.roundOff,
        grandTotal: calculated.grandTotal,
        terms: input.terms,
        notes: input.notes,
        createdById: actor.id,
      })
      .returning();
    if (!created) throw new Error('Failed to create quotation');

    await replaceLines(tx, created.id, lines, calculated);
    const storedLines = await loadLines(tx, created.id);

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_CREATED',
      entityType: 'quotation',
      entityId: created.id,
      after: quotationSnapshot(created, storedLines),
      ipAddress,
    });
    return created.id;
  });
  return getQuotationDetail(id, actor);
}

export async function updateQuotation(
  actor: CurrentUser,
  id: number,
  input: UpdateQuotationInput,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, SALES_ROLES);
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'DRAFT') {
      throw new BusinessRuleError('Only a draft quotation can be edited');
    }
    const beforeLines = await loadLines(tx, id);
    const settings = await loadSettings(tx);

    let customer: Customer | null = null;
    if (input.customerId !== undefined) {
      customer = await assertActiveCustomer(tx, input.customerId);
    }
    const issueDate = input.issueDate ?? current.issueDate;
    const validUntil = input.validUntil ?? current.validUntil;
    let place =
      input.placeOfSupplyStateCode !== undefined
        ? input.placeOfSupplyStateCode
        : current.placeOfSupplyStateCode;
    if (
      input.customerId !== undefined &&
      input.customerId !== current.customerId &&
      input.placeOfSupplyStateCode === undefined &&
      customer
    ) {
      place = customer.billingStateCode;
    }
    await assertStateExists(tx, place);

    const lines: InternalLine[] =
      input.lines !== undefined
        ? input.lines.map(toInternalLine)
        : beforeLines.map(toInternalLineFromRow);
    await assertProductsExist(tx, lines);
    const calculated = calculate(lines, settings, place);

    const [updated] = await tx
      .update(quotations)
      .set({
        customerId: input.customerId ?? current.customerId,
        issueDate,
        validUntil,
        placeOfSupplyStateCode: place,
        subtotal: calculated.subtotal,
        cgstTotal: calculated.cgstTotal,
        sgstTotal: calculated.sgstTotal,
        igstTotal: calculated.igstTotal,
        roundOff: calculated.roundOff,
        grandTotal: calculated.grandTotal,
        terms: input.terms ?? current.terms,
        notes: input.notes ?? current.notes,
        updatedAt: new Date(),
      })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update quotation');

    await replaceLines(tx, id, lines, calculated);
    const afterLines = await loadLines(tx, id);

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_UPDATED',
      entityType: 'quotation',
      entityId: id,
      before: quotationSnapshot(current, beforeLines),
      after: quotationSnapshot(updated, afterLines),
      ipAddress,
    });
  });
  return getQuotationDetail(id, actor);
}

export async function submitQuotation(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, SALES_ROLES);
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'DRAFT') {
      throw new BusinessRuleError('Only a draft quotation can be submitted for approval');
    }
    const lines = await loadLines(tx, id);
    if (lines.length === 0) {
      throw new BusinessRuleError('Add at least one line before submitting the quotation');
    }
    if (!current.customerId) {
      throw new BusinessRuleError('Choose a customer before submitting the quotation');
    }
    if (current.validUntil < current.issueDate) {
      throw new BusinessRuleError('Valid until must be on or after the issue date');
    }
    if (!current.placeOfSupplyStateCode) {
      throw new BusinessRuleError('Place of supply is required before submitting the quotation');
    }

    const now = new Date();
    const [updated] = await tx
      .update(quotations)
      .set({
        status: 'PENDING_APPROVAL',
        submittedAt: now,
        rejectionComment: null,
        updatedAt: now,
      })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to submit quotation');

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_SUBMITTED',
      entityType: 'quotation',
      entityId: id,
      before: { status: current.status },
      after: { status: updated.status, submittedAt: updated.submittedAt },
      ipAddress,
    });
  });
  return getQuotationDetail(id, actor);
}

export async function approveQuotation(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, APPROVAL_ROLES);
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'PENDING_APPROVAL') {
      throw new BusinessRuleError('Only a quotation pending approval can be approved');
    }
    const now = new Date();
    const [updated] = await tx
      .update(quotations)
      .set({
        status: 'APPROVED',
        approvedById: actor.id,
        approvedAt: now,
        updatedAt: now,
      })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to approve quotation');

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_APPROVED',
      entityType: 'quotation',
      entityId: id,
      before: { status: current.status },
      after: { status: updated.status, approvedById: actor.id, approvedAt: now },
      ipAddress,
    });
  });
  return getQuotationDetail(id, actor);
}

export async function rejectQuotation(
  actor: CurrentUser,
  id: number,
  input: RejectQuotationInput,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, APPROVAL_ROLES);
  const comment = input.comment.trim();
  if (!comment) throw new BusinessRuleError('A rejection comment is required');
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'PENDING_APPROVAL') {
      throw new BusinessRuleError('Only a quotation pending approval can be rejected');
    }
    const [updated] = await tx
      .update(quotations)
      .set({
        status: 'DRAFT',
        rejectionComment: comment,
        approvedById: null,
        approvedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to reject quotation');

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_REJECTED',
      entityType: 'quotation',
      entityId: id,
      before: { status: current.status },
      after: { status: updated.status, rejectionComment: comment },
      ipAddress,
    });
  });
  return getQuotationDetail(id, actor);
}

export async function markQuotationSent(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, SALES_ROLES);
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'APPROVED') {
      throw new BusinessRuleError('Only an approved quotation can be marked as sent');
    }
    const now = new Date();
    const [updated] = await tx
      .update(quotations)
      .set({ status: 'SENT', sentAt: now, updatedAt: now })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to mark quotation as sent');

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_MARKED_SENT',
      entityType: 'quotation',
      entityId: id,
      before: { status: current.status },
      after: { status: updated.status, sentAt: now },
      ipAddress,
    });
  });
  return getQuotationDetail(id, actor);
}

async function closeQuotation(
  actor: CurrentUser,
  id: number,
  input: CloseQuotationInput,
  outcome: 'won' | 'lost',
  ipAddress: string,
): Promise<void> {
  requireRole(actor, SALES_ROLES);
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'APPROVED' && current.status !== 'SENT') {
      throw new BusinessRuleError('Only an approved or sent quotation can be closed');
    }
    if (!input.reasonId) {
      throw new BusinessRuleError('An outcome reason is required to close the quotation');
    }
    const [reason] = await tx
      .select()
      .from(outcomeReasons)
      .where(eq(outcomeReasons.id, input.reasonId))
      .limit(1);
    if (!reason) throw new BusinessRuleError('Outcome reason not found');
    if (reason.type !== outcome) {
      throw new BusinessRuleError(`Outcome reason must be a ${outcome} reason`);
    }
    if (!reason.isActive) throw new BusinessRuleError('Outcome reason is inactive');
    if (outcome === 'won' && input.competitorName) {
      throw new BusinessRuleError('Competitor name is only allowed for lost quotations');
    }

    const outcomeValue =
      input.outcomeValue !== undefined && input.outcomeValue !== null
        ? Money.from(input.outcomeValue).toString()
        : Money.from(current.grandTotal).toString();
    const now = new Date();
    const status = outcome === 'won' ? 'WON' : 'LOST';
    const [updated] = await tx
      .update(quotations)
      .set({
        status,
        closedAt: now,
        closedById: actor.id,
        outcomeReasonId: reason.id,
        outcomeNote: input.note,
        competitorName: outcome === 'lost' ? (input.competitorName ?? null) : null,
        outcomeValue,
        updatedAt: now,
      })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to close quotation');

    await record(tx, {
      userId: actor.id,
      action: outcome === 'won' ? 'QUOTATION_WON' : 'QUOTATION_LOST',
      entityType: 'quotation',
      entityId: id,
      before: { status: current.status },
      after: {
        status: updated.status,
        outcomeReasonId: reason.id,
        outcomeNote: updated.outcomeNote,
        competitorName: updated.competitorName,
        outcomeValue: updated.outcomeValue,
      },
      ipAddress,
    });
  });
}

export async function winQuotation(
  actor: CurrentUser,
  id: number,
  input: CloseQuotationInput,
  ipAddress: string,
): Promise<QuotationDetail> {
  await closeQuotation(actor, id, input, 'won', ipAddress);
  return getQuotationDetail(id, actor);
}

export async function loseQuotation(
  actor: CurrentUser,
  id: number,
  input: CloseQuotationInput,
  ipAddress: string,
): Promise<QuotationDetail> {
  await closeQuotation(actor, id, input, 'lost', ipAddress);
  return getQuotationDetail(id, actor);
}

export async function reopenQuotation(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, APPROVAL_ROLES);
  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (current.status !== 'LOST') {
      throw new BusinessRuleError('Only a lost quotation can be reopened');
    }
    const lines = await loadLines(tx, id);
    const now = new Date();
    const [updated] = await tx
      .update(quotations)
      .set({
        status: 'SENT',
        closedAt: null,
        closedById: null,
        outcomeReasonId: null,
        outcomeNote: '',
        competitorName: null,
        outcomeValue: null,
        sentAt: current.sentAt ?? now,
        updatedAt: now,
      })
      .where(eq(quotations.id, id))
      .returning();
    if (!updated) throw new Error('Failed to reopen quotation');

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_REOPENED',
      entityType: 'quotation',
      entityId: id,
      before: quotationSnapshot(current, lines),
      after: quotationSnapshot(updated, lines),
      ipAddress,
    });
  });
  return getQuotationDetail(id, actor);
}

export async function reviseQuotation(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, SALES_ROLES);
  const newId = await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    if (!['APPROVED', 'SENT', 'EXPIRED'].includes(current.status)) {
      throw new BusinessRuleError(
        'Only an approved, sent or expired quotation can be revised',
      );
    }
    const settings = await loadSettings(tx);
    const currentLines = await loadLines(tx, id);
    const lines = currentLines.map(toInternalLineFromRow);
    const calculated = calculate(lines, settings, current.placeOfSupplyStateCode);

    const [maxRow] = await tx
      .select({ revision: sql<number>`max(${quotations.revision})` })
      .from(quotations)
      .where(eq(quotations.quotationNumber, current.quotationNumber));
    const nextRevision = Number(maxRow?.revision ?? current.revision) + 1;
    const issueDate = today();
    const validUntil = addDays(issueDate, settings.defaultQuotationValidityDays);

    const [created] = await tx
      .insert(quotations)
      .values({
        quotationNumber: current.quotationNumber,
        revision: nextRevision,
        rootQuotationId: current.rootQuotationId ?? current.id,
        customerId: current.customerId,
        ownerId: current.ownerId,
        status: 'DRAFT',
        issueDate,
        validUntil,
        placeOfSupplyStateCode: current.placeOfSupplyStateCode,
        subtotal: calculated.subtotal,
        cgstTotal: calculated.cgstTotal,
        sgstTotal: calculated.sgstTotal,
        igstTotal: calculated.igstTotal,
        roundOff: calculated.roundOff,
        grandTotal: calculated.grandTotal,
        terms: current.terms,
        notes: current.notes,
        createdById: actor.id,
      })
      .returning();
    if (!created) throw new Error('Failed to create quotation revision');

    await replaceLines(tx, created.id, lines, calculated);
    const storedLines = await loadLines(tx, created.id);

    await tx
      .update(quotations)
      .set({ status: 'SUPERSEDED', updatedAt: new Date() })
      .where(eq(quotations.id, id));

    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_SUPERSEDED',
      entityType: 'quotation',
      entityId: id,
      before: { status: current.status },
      after: { status: 'SUPERSEDED', supersededByRevision: nextRevision },
      ipAddress,
    });
    await record(tx, {
      userId: actor.id,
      action: 'QUOTATION_REVISED',
      entityType: 'quotation',
      entityId: created.id,
      before: { sourceQuotationId: current.id, revision: current.revision },
      after: quotationSnapshot(created, storedLines),
      ipAddress,
    });
    return created.id;
  });
  return getQuotationDetail(newId, actor);
}

export async function expireQuotations(referenceDate: string = today()): Promise<number> {
  return withTx(async (tx) => {
    const rows = await tx
      .select()
      .from(quotations)
      .where(
        and(
          inArray(quotations.status, ['APPROVED', 'SENT']),
          isNull(quotations.deletedAt),
          lt(quotations.validUntil, referenceDate),
        ),
      )
      .for('update');

    let expired = 0;
    for (const current of rows) {
      const now = new Date();
      const [updated] = await tx
        .update(quotations)
        .set({ status: 'EXPIRED', closedAt: now, updatedAt: now })
        .where(eq(quotations.id, current.id))
        .returning();
      if (!updated) throw new Error('Failed to expire quotation');

      await record(tx, {
        userId: null,
        action: 'QUOTATION_EXPIRED',
        entityType: 'quotation',
        entityId: current.id,
        before: { status: current.status, validUntil: current.validUntil },
        after: { status: 'EXPIRED' },
      });
      expired += 1;
    }
    return expired;
  });
}

export async function calculateQuotationTotals(
  input: CalculateQuotationInput,
): Promise<ReturnType<typeof DocumentCalculator.calculate>> {
  const [settings] = await withTx(async (tx) => tx.select().from(companySettings).limit(1));
  if (!settings) throw new BusinessRuleError('Company settings are not configured');
  const place = input.placeOfSupplyStateCode ?? null;
  const lines = input.lines.map(toInternalLine);
  return calculate(lines, settings, place);
}

async function loadPdfContext(id: number, actor: CurrentUser) {
  const detail = await getQuotationDetail(id, actor);
  const [settings] = await withTx(async (tx) => tx.select().from(companySettings).limit(1));
  if (!settings) throw new BusinessRuleError('Company settings are not configured');
  const [customer] = await withTx(async (tx) =>
    tx.select().from(customers).where(eq(customers.id, detail.customerId)).limit(1),
  );
  if (!customer) throw new NotFoundError('Customer not found');
  return { detail, settings, customer };
}

export async function getQuotationPdf(
  actor: CurrentUser,
  id: number,
  draft: boolean,
): Promise<Buffer> {
  requireRole(actor, SALES_ROLES);
  const { detail, settings, customer } = await loadPdfContext(id, actor);
  if (
    !draft &&
    (detail.status === 'DRAFT' || detail.status === 'PENDING_APPROVAL')
  ) {
    throw new BusinessRuleError('The final PDF is available only from APPROVED onward');
  }
  return buildQuotationPdfBuffer({
    quotation: detail,
    lines: detail.lines,
    settings,
    customer,
    watermark: draft,
  });
}

export async function sendQuotationEmail(
  actor: CurrentUser,
  id: number,
  input: SendQuotationEmailInput,
  ipAddress: string,
): Promise<QuotationDetail> {
  requireRole(actor, SALES_ROLES);
  const { detail, settings, customer } = await loadPdfContext(id, actor);
  if (detail.status !== 'APPROVED' && detail.status !== 'SENT') {
    throw new BusinessRuleError('Emails can be sent only for approved or sent quotations');
  }
  const pdf = await buildQuotationPdfBuffer({
    quotation: detail,
    lines: detail.lines,
    settings,
    customer,
    watermark: false,
  });
  const subject = input.subject;
  const body = input.body;
  const attachments: MailAttachment[] = [
    {
      filename: `${detail.quotationNumber.replaceAll('/', '-')}-Rev${detail.revision}.pdf`,
      content: pdf,
      contentType: 'application/pdf',
    },
  ];

  let failure: string | null = null;
  try {
    await sendMail({
      to: input.to,
      cc: input.cc,
      subject,
      text: body,
      replyTo: actor.email,
      attachments,
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : 'Email sending failed';
  }

  await withTx(async (tx) => {
    const current = await lockVisibleQuotation(tx, actor, id);
    const status = failure ? 'FAILED' : 'SENT';
    await tx.insert(emailLogs).values({
      entityType: 'quotation',
      entityId: id,
      toEmails: input.to,
      ccEmails: input.cc,
      subject,
      status,
      error: failure,
      sentById: actor.id,
    });

    if (!failure && current.status === 'APPROVED') {
      const now = new Date();
      await tx
        .update(quotations)
        .set({ status: 'SENT', sentAt: now, updatedAt: now })
        .where(eq(quotations.id, id));
    }

    await record(tx, {
      userId: actor.id,
      action: failure ? 'QUOTATION_EMAIL_FAILED' : 'QUOTATION_EMAIL_SENT',
      entityType: 'quotation',
      entityId: id,
      after: {
        to: input.to,
        cc: input.cc,
        subject,
        status,
        error: failure,
      },
      ipAddress,
    });
  });

  if (failure) throw new BusinessRuleError(`Email could not be sent: ${failure}`);
  return getQuotationDetail(id, actor);
}

export type { QuotationDto };
