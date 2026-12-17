import { and, eq, sql } from 'drizzle-orm';

import {
  BusinessRuleError,
  can,
  isValidGstin,
  type CreateCustomerInput,
  type UpdateCustomerInput,
} from '@company/shared';

import { customers, type Customer } from '../../db/schema/customers.js';
import { states } from '../../db/schema/states.js';
import { users } from '../../db/schema/users.js';
import { withTx, type Tx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import type { CurrentUser } from '../../support/authContext.js';
import { ForbiddenError, NotFoundError } from '../../support/errors.js';
import { findDuplicateCustomers, customerRowColumns, type CustomerRow } from './queries.js';
import { visibleTo } from './scope.js';

function customerSnapshot(customer: Customer) {
  return {
    kind: customer.kind,
    leadStatus: customer.leadStatus,
    name: customer.name,
    companyName: customer.companyName,
    email: customer.email,
    phone: customer.phone,
    gstin: customer.gstin,
    pan: customer.pan,
    billingAddressLine1: customer.billingAddressLine1,
    billingAddressLine2: customer.billingAddressLine2,
    billingCity: customer.billingCity,
    billingStateCode: customer.billingStateCode,
    billingPincode: customer.billingPincode,
    source: customer.source,
    notes: customer.notes,
    ownerId: customer.ownerId,
    convertedAt: customer.convertedAt,
  };
}

async function assertStateExists(tx: Tx, stateCode: string | null): Promise<void> {
  if (!stateCode) return;
  const [state] = await tx
    .select({ code: states.gstStateCode })
    .from(states)
    .where(eq(states.gstStateCode, stateCode))
    .limit(1);
  if (!state) throw new BusinessRuleError('Invalid billing state code');
}

function assertGstinMatchesState(customer: {
  gstin: string | null;
  billingStateCode: string | null;
}): void {
  if (
    customer.gstin &&
    (!customer.billingStateCode || !isValidGstin(customer.gstin, customer.billingStateCode))
  ) {
    throw new BusinessRuleError(
      'GSTIN is invalid or its first two digits do not match the billing state code',
    );
  }
}

async function assertActiveOwner(tx: Tx, ownerId: number): Promise<void> {
  const [owner] = await tx
    .select({ id: users.id, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1);
  if (!owner) throw new BusinessRuleError('Owner not found');
  if (!owner.isActive) throw new BusinessRuleError('Owner is not an active user');
}

async function selectCustomerWithOwner(tx: Tx, id: number): Promise<CustomerRow> {
  const [row] = await tx
    .select(customerRowColumns)
    .from(customers)
    .leftJoin(users, eq(users.id, customers.ownerId))
    .where(eq(customers.id, id))
    .limit(1);
  if (!row) throw new NotFoundError('Customer not found');
  return row;
}

async function lockVisibleCustomer(
  tx: Tx,
  actor: CurrentUser,
  id: number,
): Promise<Customer> {
  const conditions = [eq(customers.id, id), sql`${customers.deletedAt} is null`];
  const scope = visibleTo(actor);
  if (scope) conditions.push(scope);

  const [current] = await tx
    .select()
    .from(customers)
    .where(and(...conditions))
    .for('update')
    .limit(1);
  if (!current) throw new NotFoundError('Customer not found');
  return current;
}

async function hasLinkedQuotations(tx: Tx, customerId: number): Promise<boolean> {
  const tableResult = await tx.execute<{ name: string | null }>(
    sql`select to_regclass('public.quotations') as name`,
  );
  if (!tableResult.rows[0]?.name) return false;

  const result = await tx.execute<{ has_rows: boolean }>(
    sql`select exists(select 1 from quotations where customer_id = ${customerId}) as has_rows`,
  );
  return Boolean(result.rows[0]?.has_rows);
}

export async function createCustomer(
  actor: CurrentUser,
  input: CreateCustomerInput,
  ipAddress: string,
): Promise<{ customer: CustomerRow; duplicates: CustomerRow[] }> {
  const { ownerId: requestedOwnerId, ...fields } = input;

  const customer = await withTx(async (tx) => {
    let ownerId = actor.id;
    if (requestedOwnerId !== undefined && requestedOwnerId !== actor.id) {
      if (!can(actor.role, 'customers.reassign')) {
        throw new ForbiddenError('Only Admin or Sales Manager can assign another owner');
      }
      ownerId = requestedOwnerId;
    }
    if (ownerId !== actor.id) {
      await assertActiveOwner(tx, ownerId);
    }

    const gstin = fields.gstin ?? null;
    const billingStateCode = fields.billingStateCode ?? null;
    await assertStateExists(tx, billingStateCode);
    assertGstinMatchesState({ gstin, billingStateCode });

    const [created] = await tx
      .insert(customers)
      .values({
        ...fields,
        email: fields.email ?? '',
        gstin,
        pan: fields.pan ?? null,
        billingStateCode,
        ownerId,
        createdById: actor.id,
      })
      .returning();
    if (!created) throw new Error('Failed to create customer');

    const row = await selectCustomerWithOwner(tx, created.id);
    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_CREATED',
      entityType: 'customer',
      entityId: created.id,
      after: customerSnapshot(created),
      ipAddress,
    });
    return row;
  });

  const duplicates = await findDuplicateCustomers(
    { email: customer.email, phone: customer.phone, ...(customer.gstin ? { gstin: customer.gstin } : {}) },
    actor,
    customer.id,
  );
  return { customer, duplicates };
}

export async function updateCustomer(
  actor: CurrentUser,
  id: number,
  input: UpdateCustomerInput,
  ipAddress: string,
): Promise<{ customer: CustomerRow; duplicates: CustomerRow[] }> {
  const customer = await withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    const nextGstin = input.gstin !== undefined ? input.gstin : current.gstin;
    const nextStateCode =
      input.billingStateCode !== undefined
        ? input.billingStateCode
        : current.billingStateCode;

    await assertStateExists(tx, nextStateCode);
    assertGstinMatchesState({ gstin: nextGstin, billingStateCode: nextStateCode });

    const [updated] = await tx
      .update(customers)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update customer');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_UPDATED',
      entityType: 'customer',
      entityId: id,
      before: customerSnapshot(current),
      after: customerSnapshot(updated),
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });

  const duplicates = await findDuplicateCustomers(
    { email: customer.email, phone: customer.phone, ...(customer.gstin ? { gstin: customer.gstin } : {}) },
    actor,
    customer.id,
  );
  return { customer, duplicates };
}

export async function deleteCustomer(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<CustomerRow> {
  return withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    if (await hasLinkedQuotations(tx, id)) {
      throw new BusinessRuleError('Customer is linked to quotations and cannot be deleted');
    }

    const [deleted] = await tx
      .update(customers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!deleted) throw new Error('Failed to delete customer');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_DELETED',
      entityType: 'customer',
      entityId: id,
      before: customerSnapshot(current),
      after: customerSnapshot(deleted),
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });
}

export async function convertCustomer(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<CustomerRow> {
  return withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    if (current.kind !== 'lead') {
      throw new BusinessRuleError('Only leads can be converted to customers');
    }
    if (current.leadStatus === 'lost') {
      throw new BusinessRuleError('Reopen the lost lead before converting it');
    }

    const now = new Date();
    const [updated] = await tx
      .update(customers)
      .set({ kind: 'customer', convertedAt: now, updatedAt: now })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new Error('Failed to convert customer');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_CONVERTED',
      entityType: 'customer',
      entityId: id,
      before: customerSnapshot(current),
      after: customerSnapshot(updated),
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });
}

export async function reopenCustomer(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<CustomerRow> {
  return withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    if (current.kind !== 'lead' || current.leadStatus !== 'lost') {
      throw new BusinessRuleError('Only lost leads can be reopened');
    }

    const [updated] = await tx
      .update(customers)
      .set({ leadStatus: 'contacted', updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new Error('Failed to reopen lead');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_REOPENED',
      entityType: 'customer',
      entityId: id,
      before: { leadStatus: current.leadStatus },
      after: { leadStatus: updated.leadStatus },
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });
}

export async function markLeadContacted(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<CustomerRow> {
  return withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    if (current.kind !== 'lead') {
      throw new BusinessRuleError('Only leads can be marked contacted');
    }
    if (current.leadStatus !== 'new') {
      throw new BusinessRuleError('Only new leads can be marked contacted');
    }

    const [updated] = await tx
      .update(customers)
      .set({ leadStatus: 'contacted', updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update lead');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_LEAD_CONTACTED',
      entityType: 'customer',
      entityId: id,
      before: { leadStatus: current.leadStatus },
      after: { leadStatus: updated.leadStatus },
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });
}

export async function markLeadLost(
  actor: CurrentUser,
  id: number,
  ipAddress: string,
): Promise<CustomerRow> {
  return withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    if (current.kind !== 'lead') {
      throw new BusinessRuleError('Only leads can be marked lost');
    }
    if (current.leadStatus === 'lost') {
      throw new BusinessRuleError('Lead is already lost');
    }

    const [updated] = await tx
      .update(customers)
      .set({ leadStatus: 'lost', updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update lead');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_LEAD_LOST',
      entityType: 'customer',
      entityId: id,
      before: { leadStatus: current.leadStatus },
      after: { leadStatus: updated.leadStatus },
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });
}

export async function reassignCustomer(
  actor: CurrentUser,
  id: number,
  ownerId: number,
  ipAddress: string,
): Promise<CustomerRow> {
  return withTx(async (tx) => {
    const current = await lockVisibleCustomer(tx, actor, id);
    if (current.ownerId === ownerId) {
      return selectCustomerWithOwner(tx, id);
    }
    await assertActiveOwner(tx, ownerId);

    const [updated] = await tx
      .update(customers)
      .set({ ownerId, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    if (!updated) throw new Error('Failed to reassign customer');

    await record(tx, {
      userId: actor.id,
      action: 'CUSTOMER_REASSIGNED',
      entityType: 'customer',
      entityId: id,
      before: { ownerId: current.ownerId },
      after: { ownerId: updated.ownerId },
      ipAddress,
    });
    return selectCustomerWithOwner(tx, id);
  });
}
