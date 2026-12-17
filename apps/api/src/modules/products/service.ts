import { and, eq, ne, sql } from 'drizzle-orm';

import {
  BusinessRuleError,
  type CreateProductInput,
  type UpdateProductInput,
} from '@company/shared';

import { companySettings } from '../../db/schema/settings.js';
import { products } from '../../db/schema/products.js';
import { withTx, type Tx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import { NotFoundError } from '../../support/errors.js';
import { toProductDto, type ProductDto } from './queries.js';

const DOCUMENT_LINE_TABLES = [
  'quotation_lines',
  'sales_order_lines',
  'invoice_lines',
  'credit_note_lines',
] as const;

function productSnapshot(product: typeof products.$inferSelect) {
  return {
    name: product.name,
    type: product.type,
    sku: product.sku,
    hsnSac: product.hsnSac,
    unit: product.unit,
    unitPrice: product.unitPrice,
    gstRate: product.gstRate,
    description: product.description,
    isActive: product.isActive,
  };
}

async function isGstRegistered(tx: Tx): Promise<boolean> {
  const [settings] = await tx
    .select({ gstRegistered: companySettings.gstRegistered })
    .from(companySettings)
    .limit(1);
  return settings?.gstRegistered ?? false;
}

function assertHsnSac(hsnSac: string, gstRegistered: boolean): void {
  if (gstRegistered && hsnSac.trim() === '') {
    throw new BusinessRuleError('HSN/SAC is required when GST is registered');
  }
}

async function assertSkuAvailable(
  tx: Tx,
  sku: string | null,
  excludeId?: number,
): Promise<void> {
  if (!sku) return;
  const conditions = [eq(products.sku, sku)];
  if (excludeId !== undefined) conditions.push(ne(products.id, excludeId));
  const [existing] = await tx
    .select({ id: products.id })
    .from(products)
    .where(and(...conditions))
    .limit(1);
  if (existing) throw new BusinessRuleError('SKU is already in use');
}

async function lockProduct(tx: Tx, id: number): Promise<typeof products.$inferSelect> {
  const [product] = await tx
    .select()
    .from(products)
    .where(and(eq(products.id, id), sql`${products.deletedAt} is null`))
    .for('update')
    .limit(1);
  if (!product) throw new NotFoundError('Product not found');
  return product;
}

async function isProductUsedInDocuments(tx: Tx, productId: number): Promise<boolean> {
  for (const table of DOCUMENT_LINE_TABLES) {
    const tableResult = await tx.execute<{ name: string | null }>(
      sql`select to_regclass(${`public.${table}`}) as name`,
    );
    if (!tableResult.rows[0]?.name) continue;

    const result = await tx.execute<{ has_rows: boolean }>(
      sql`select exists(select 1 from ${sql.raw(table)} where product_id = ${productId}) as has_rows`,
    );
    if (result.rows[0]?.has_rows) return true;
  }
  return false;
}

export async function createProduct(
  actorId: number,
  input: CreateProductInput,
  ipAddress: string,
): Promise<ProductDto> {
  return withTx(async (tx) => {
    const gstRegistered = await isGstRegistered(tx);
    assertHsnSac(input.hsnSac, gstRegistered);
    await assertSkuAvailable(tx, input.sku ?? null);

    const [created] = await tx
      .insert(products)
      .values({
        name: input.name,
        type: input.type,
        sku: input.sku ?? null,
        hsnSac: input.hsnSac,
        unit: input.unit,
        unitPrice: input.unitPrice,
        gstRate: String(input.gstRate),
        description: input.description,
      })
      .returning();
    if (!created) throw new Error('Failed to create product');

    await record(tx, {
      userId: actorId,
      action: 'PRODUCT_CREATED',
      entityType: 'product',
      entityId: created.id,
      after: productSnapshot(created),
      ipAddress,
    });

    return toProductDto(created);
  });
}

export async function updateProduct(
  actorId: number,
  id: number,
  input: UpdateProductInput,
  ipAddress: string,
): Promise<ProductDto> {
  return withTx(async (tx) => {
    const current = await lockProduct(tx, id);
    const nextHsnSac = input.hsnSac !== undefined ? input.hsnSac : current.hsnSac;
    const nextSku = input.sku !== undefined ? input.sku : current.sku;

    const gstRegistered = await isGstRegistered(tx);
    assertHsnSac(nextHsnSac, gstRegistered);
    await assertSkuAvailable(tx, nextSku, id);

    const updates: Partial<typeof products.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.name !== undefined) updates.name = input.name;
    if (input.type !== undefined) updates.type = input.type;
    if (input.sku !== undefined) updates.sku = input.sku;
    if (input.hsnSac !== undefined) updates.hsnSac = input.hsnSac;
    if (input.unit !== undefined) updates.unit = input.unit;
    if (input.unitPrice !== undefined) updates.unitPrice = input.unitPrice;
    if (input.gstRate !== undefined) updates.gstRate = String(input.gstRate);
    if (input.description !== undefined) updates.description = input.description;

    const [updated] = await tx
      .update(products)
      .set(updates)
      .where(eq(products.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update product');

    await record(tx, {
      userId: actorId,
      action: 'PRODUCT_UPDATED',
      entityType: 'product',
      entityId: id,
      before: productSnapshot(current),
      after: productSnapshot(updated),
      ipAddress,
    });

    return toProductDto(updated);
  });
}

export async function setProductActive(
  actorId: number,
  id: number,
  isActive: boolean,
  ipAddress: string,
): Promise<ProductDto> {
  return withTx(async (tx) => {
    const current = await lockProduct(tx, id);
    if (current.isActive === isActive) return toProductDto(current);

    const [updated] = await tx
      .update(products)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update product');

    await record(tx, {
      userId: actorId,
      action: isActive ? 'PRODUCT_ACTIVATED' : 'PRODUCT_DEACTIVATED',
      entityType: 'product',
      entityId: id,
      before: { isActive: current.isActive },
      after: { isActive: updated.isActive },
      ipAddress,
    });

    return toProductDto(updated);
  });
}

export async function deleteProduct(
  actorId: number,
  id: number,
  ipAddress: string,
): Promise<ProductDto> {
  return withTx(async (tx) => {
    const current = await lockProduct(tx, id);
    if (await isProductUsedInDocuments(tx, id)) {
      throw new BusinessRuleError(
        'Product is used in documents and cannot be deleted; deactivate it instead',
      );
    }

    const [deleted] = await tx
      .update(products)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    if (!deleted) throw new Error('Failed to delete product');

    await record(tx, {
      userId: actorId,
      action: 'PRODUCT_DELETED',
      entityType: 'product',
      entityId: id,
      before: productSnapshot(current),
      after: productSnapshot(deleted),
      ipAddress,
    });

    return toProductDto(deleted);
  });
}
