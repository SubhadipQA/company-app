import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from 'drizzle-orm';

import { Money, type ProductListQuery } from '@company/shared';

import { db } from '../../db/client.js';
import { products } from '../../db/schema/products.js';
import { NotFoundError } from '../../support/errors.js';

export interface ProductDto {
  id: number;
  name: string;
  type: 'goods' | 'service';
  sku: string | null;
  hsnSac: string;
  unit:
    | 'nos'
    | 'hrs'
    | 'days'
    | 'months'
    | 'kg'
    | 'litre'
    | 'box'
    | 'set'
    | 'service';
  unitPrice: string;
  gstRate: number;
  description: string;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toProductDto(product: typeof products.$inferSelect): ProductDto {
  return {
    id: product.id,
    name: product.name,
    type: product.type,
    sku: product.sku,
    hsnSac: product.hsnSac,
    unit: product.unit,
    unitPrice: Money.from(product.unitPrice).toString(),
    gstRate: Number(product.gstRate),
    description: product.description,
    isActive: product.isActive,
    deletedAt: product.deletedAt,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

const SORT_COLUMNS = {
  name: products.name,
  type: products.type,
  sku: products.sku,
  unitPrice: products.unitPrice,
  gstRate: products.gstRate,
  createdAt: products.createdAt,
  updatedAt: products.updatedAt,
} as const;

function orderBy(sort: string | undefined) {
  const descending = sort ? sort.startsWith('-') : false;
  const field = sort?.replace(/^-/, '') ?? 'name';
  const column = SORT_COLUMNS[field as keyof typeof SORT_COLUMNS] ?? products.name;
  return descending ? desc(column) : asc(column);
}

function buildWhere(filters: ProductListQuery): SQL | undefined {
  const conditions: SQL[] = [isNull(products.deletedAt)];

  if (filters.q) {
    const term = `%${filters.q}%`;
    const search = or(
      ilike(products.name, term),
      ilike(products.sku, term),
      ilike(products.hsnSac, term),
    );
    if (search) conditions.push(search);
  }
  if (filters.type) conditions.push(eq(products.type, filters.type));
  if (filters.isActive !== undefined) conditions.push(eq(products.isActive, filters.isActive));

  return and(...conditions);
}

export async function listProducts(
  filters: ProductListQuery,
): Promise<{ data: ProductDto[]; total: number }> {
  const where = buildWhere(filters);

  const [rows, totalRow] = await Promise.all([
    db
      .select()
      .from(products)
      .where(where)
      .orderBy(orderBy(filters.sort))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
    db.select({ value: count() }).from(products).where(where),
  ]);

  return { data: rows.map(toProductDto), total: Number(totalRow[0]?.value ?? 0) };
}

export async function allProducts(filters: ProductListQuery): Promise<ProductDto[]> {
  const rows = await db
    .select()
    .from(products)
    .where(buildWhere(filters))
    .orderBy(orderBy(filters.sort));
  return rows.map(toProductDto);
}

export async function getProduct(id: number): Promise<ProductDto> {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), isNull(products.deletedAt)))
    .limit(1);
  if (!product) throw new NotFoundError('Product not found');
  return toProductDto(product);
}
