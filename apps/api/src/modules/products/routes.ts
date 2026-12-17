import { Router } from 'express';

import {
  createProductSchema,
  productIdParamSchema,
  productListQuerySchema,
  updateProductSchema,
  type CreateProductInput,
  type ProductListQuery,
  type UpdateProductInput,
} from '@company/shared';

import { authorize } from '../../middleware/authorize.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { requestIp } from '../../support/audit.js';
import { getCurrentUser } from '../../support/authContext.js';
import { allProducts, getProduct, listProducts } from './queries.js';
import {
  createProduct,
  deleteProduct,
  setProductActive,
  updateProduct,
} from './service.js';
import { buildProductsWorkbook } from './xlsx.js';

export const productsRouter: Router = Router();

productsRouter.get(
  '/',
  authorize('products.read'),
  validate({ query: productListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as ProductListQuery;
    const result = await listProducts(query);
    res.status(200).json({
      data: result.data,
      meta: { page: query.page, pageSize: query.pageSize, total: result.total },
    });
  },
);

productsRouter.get(
  '/export.xlsx',
  authorize('exports.sales'),
  validate({ query: productListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as ProductListQuery;
    const rows = await allProducts(query);
    const buffer = await buildProductsWorkbook(rows);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="products.xlsx"');
    res.status(200).send(buffer);
  },
);

productsRouter.post(
  '/',
  authorize('products.manage'),
  validate({ body: createProductSchema }),
  async (req, res) => {
    const input = getValidated(req).body as CreateProductInput;
    const created = await createProduct(getCurrentUser(req).id, input, requestIp(req));
    res.status(201).json({ data: created });
  },
);

productsRouter.get(
  '/:id',
  authorize('products.read'),
  validate({ params: productIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({ data: await getProduct(id) });
  },
);

productsRouter.patch(
  '/:id',
  authorize('products.manage'),
  validate({ params: productIdParamSchema, body: updateProductSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as UpdateProductInput;
    const updated = await updateProduct(getCurrentUser(req).id, id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

productsRouter.post(
  '/:id/activate',
  authorize('products.manage'),
  validate({ params: productIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await setProductActive(getCurrentUser(req).id, id, true, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

productsRouter.post(
  '/:id/deactivate',
  authorize('products.manage'),
  validate({ params: productIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await setProductActive(getCurrentUser(req).id, id, false, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

productsRouter.delete(
  '/:id',
  authorize('products.manage'),
  validate({ params: productIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const deleted = await deleteProduct(getCurrentUser(req).id, id, requestIp(req));
    res.status(200).json({ data: deleted });
  },
);
