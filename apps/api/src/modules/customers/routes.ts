import { Router } from 'express';

import {
  createCustomerSchema,
  customerDuplicatesQuerySchema,
  customerIdParamSchema,
  customerListQuerySchema,
  reassignCustomerSchema,
  updateCustomerSchema,
  type CustomerDuplicatesQuery,
  type CustomerListQuery,
  type CreateCustomerInput,
  type UpdateCustomerInput,
} from '@company/shared';

import { authorize } from '../../middleware/authorize.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { requestIp } from '../../support/audit.js';
import { getCurrentUser } from '../../support/authContext.js';
import {
  allCustomers,
  findDuplicateCustomers,
  getCustomerDetail,
  listCustomers,
} from './queries.js';
import {
  convertCustomer,
  createCustomer,
  deleteCustomer,
  markLeadContacted,
  markLeadLost,
  reassignCustomer,
  reopenCustomer,
  updateCustomer,
} from './service.js';
import { buildCustomersWorkbook } from './xlsx.js';

export const customersRouter: Router = Router();

customersRouter.get(
  '/',
  authorize('customers.read'),
  validate({ query: customerListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as CustomerListQuery;
    const result = await listCustomers(query, getCurrentUser(req));
    res.status(200).json({
      data: result.data,
      meta: { page: query.page, pageSize: query.pageSize, total: result.total },
    });
  },
);

customersRouter.get(
  '/duplicates',
  authorize('customers.read'),
  validate({ query: customerDuplicatesQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as CustomerDuplicatesQuery;
    const matches = await findDuplicateCustomers(query, getCurrentUser(req));
    res.status(200).json({ data: matches });
  },
);

customersRouter.get(
  '/export.xlsx',
  authorize('exports.sales'),
  validate({ query: customerListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as CustomerListQuery;
    const rows = await allCustomers(query, getCurrentUser(req));
    const buffer = await buildCustomersWorkbook(rows);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="customers.xlsx"');
    res.status(200).send(buffer);
  },
);

customersRouter.post(
  '/',
  authorize('customers.manage'),
  validate({ body: createCustomerSchema }),
  async (req, res) => {
    const input = getValidated(req).body as CreateCustomerInput;
    const result = await createCustomer(getCurrentUser(req), input, requestIp(req));
    res.status(201).json({ data: result.customer, duplicates: result.duplicates });
  },
);

customersRouter.get(
  '/:id',
  authorize('customers.read'),
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({ data: await getCustomerDetail(id, getCurrentUser(req)) });
  },
);

customersRouter.patch(
  '/:id',
  authorize('customers.manage'),
  validate({ params: customerIdParamSchema, body: updateCustomerSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as UpdateCustomerInput;
    const result = await updateCustomer(getCurrentUser(req), id, input, requestIp(req));
    res.status(200).json({ data: result.customer, duplicates: result.duplicates });
  },
);

customersRouter.delete(
  '/:id',
  authorize('customers.manage'),
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const deleted = await deleteCustomer(getCurrentUser(req), id, requestIp(req));
    res.status(200).json({ data: deleted });
  },
);

customersRouter.post(
  '/:id/convert',
  authorize('customers.convert'),
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({
      data: await convertCustomer(getCurrentUser(req), id, requestIp(req)),
    });
  },
);

customersRouter.post(
  '/:id/reopen',
  authorize('customers.reopen'),
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({
      data: await reopenCustomer(getCurrentUser(req), id, requestIp(req)),
    });
  },
);

customersRouter.post(
  '/:id/reassign',
  authorize('customers.reassign'),
  validate({ params: customerIdParamSchema, body: reassignCustomerSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const { ownerId } = getValidated(req).body as { ownerId: number };
    res.status(200).json({
      data: await reassignCustomer(getCurrentUser(req), id, ownerId, requestIp(req)),
    });
  },
);

customersRouter.post(
  '/:id/contact',
  authorize('customers.manage'),
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({
      data: await markLeadContacted(getCurrentUser(req), id, requestIp(req)),
    });
  },
);

customersRouter.post(
  '/:id/lose',
  authorize('customers.manage'),
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({
      data: await markLeadLost(getCurrentUser(req), id, requestIp(req)),
    });
  },
);
