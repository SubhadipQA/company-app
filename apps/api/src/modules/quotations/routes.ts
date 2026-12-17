import { Router } from 'express';

import {
  calculateQuotationSchema,
  closeQuotationSchema,
  createQuotationSchema,
  quotationIdParamSchema,
  quotationListQuerySchema,
  quotationPdfQuerySchema,
  rejectQuotationSchema,
  sendQuotationEmailSchema,
  updateQuotationSchema,
  type CalculateQuotationInput,
  type CloseQuotationInput,
  type CreateQuotationInput,
  type QuotationListQuery,
  type RejectQuotationInput,
  type SendQuotationEmailInput,
  type UpdateQuotationInput,
} from '@company/shared';

import { authorize } from '../../middleware/authorize.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { requestIp } from '../../support/audit.js';
import { getCurrentUser } from '../../support/authContext.js';
import {
  allQuotations,
  getQuotationDetail,
  getQuotationEmailLogs,
  getQuotationHistory,
  listQuotations,
} from './queries.js';
import {
  approveQuotation,
  calculateQuotationTotals,
  createQuotation,
  getQuotationPdf,
  loseQuotation,
  markQuotationSent,
  rejectQuotation,
  reopenQuotation,
  reviseQuotation,
  sendQuotationEmail,
  submitQuotation,
  updateQuotation,
  winQuotation,
} from './service.js';
import { buildQuotationsWorkbook } from './xlsx.js';

export const quotationsRouter: Router = Router();

const pdfLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 60,
  message: 'Too many PDF requests. Please wait a moment and try again.',
});

const emailLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: 'Too many email attempts. Please wait a moment and try again.',
});

function exportFileName(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `quotations-${date}.xlsx`;
}

quotationsRouter.get(
  '/',
  authorize('quotations.read'),
  validate({ query: quotationListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as QuotationListQuery;
    const result = await listQuotations(query, getCurrentUser(req));
    res.status(200).json({
      data: result.data,
      meta: { page: query.page, pageSize: query.pageSize, total: result.total },
    });
  },
);

quotationsRouter.get(
  '/export.xlsx',
  authorize('exports.sales'),
  validate({ query: quotationListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as QuotationListQuery;
    const rows = await allQuotations(query, getCurrentUser(req));
    const buffer = await buildQuotationsWorkbook(rows);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${exportFileName()}"`);
    res.status(200).send(buffer);
  },
);

quotationsRouter.post(
  '/',
  authorize('quotations.manage'),
  validate({ body: createQuotationSchema }),
  async (req, res) => {
    const input = getValidated(req).body as CreateQuotationInput;
    const created = await createQuotation(getCurrentUser(req), input, requestIp(req));
    res.status(201).json({ data: created });
  },
);

quotationsRouter.post(
  '/calculate',
  authorize('quotations.read'),
  validate({ body: calculateQuotationSchema }),
  async (req, res) => {
    const input = getValidated(req).body as CalculateQuotationInput;
    res.status(200).json({ data: await calculateQuotationTotals(input) });
  },
);

quotationsRouter.get(
  '/:id',
  authorize('quotations.read'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({ data: await getQuotationDetail(id, getCurrentUser(req)) });
  },
);

quotationsRouter.patch(
  '/:id',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema, body: updateQuotationSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as UpdateQuotationInput;
    const updated = await updateQuotation(getCurrentUser(req), id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/submit',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await submitQuotation(getCurrentUser(req), id, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/approve',
  authorize('quotations.approve'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await approveQuotation(getCurrentUser(req), id, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/reject',
  authorize('quotations.approve'),
  validate({ params: quotationIdParamSchema, body: rejectQuotationSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as RejectQuotationInput;
    const updated = await rejectQuotation(getCurrentUser(req), id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/mark-sent',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await markQuotationSent(getCurrentUser(req), id, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/send-email',
  authorize('email.send'),
  emailLimiter,
  validate({ params: quotationIdParamSchema, body: sendQuotationEmailSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as SendQuotationEmailInput;
    const updated = await sendQuotationEmail(getCurrentUser(req), id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/win',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema, body: closeQuotationSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as CloseQuotationInput;
    const updated = await winQuotation(getCurrentUser(req), id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/lose',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema, body: closeQuotationSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as CloseQuotationInput;
    const updated = await loseQuotation(getCurrentUser(req), id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/reopen',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await reopenQuotation(getCurrentUser(req), id, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

quotationsRouter.post(
  '/:id/revise',
  authorize('quotations.manage'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const created = await reviseQuotation(getCurrentUser(req), id, requestIp(req));
    res.status(201).json({ data: created });
  },
);

quotationsRouter.get(
  '/:id/pdf',
  authorize('quotations.read'),
  pdfLimiter,
  validate({ params: quotationIdParamSchema, query: quotationPdfQuerySchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const { draft } = getValidated(req).query as { draft: boolean };
    const pdf = await getQuotationPdf(getCurrentUser(req), id, draft);
    const fileName = `quotation-${id}${draft ? '-draft' : ''}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(pdf);
  },
);

quotationsRouter.get(
  '/:id/email-logs',
  authorize('quotations.read'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({ data: await getQuotationEmailLogs(id, getCurrentUser(req)) });
  },
);

quotationsRouter.get(
  '/:id/history',
  authorize('quotations.read'),
  validate({ params: quotationIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({ data: await getQuotationHistory(id, getCurrentUser(req)) });
  },
);
