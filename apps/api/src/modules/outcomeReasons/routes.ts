import { Router } from 'express';

import {
  createOutcomeReasonSchema,
  outcomeReasonIdParamSchema,
  outcomeReasonListQuerySchema,
  updateOutcomeReasonSchema,
  type CreateOutcomeReasonInput,
  type OutcomeReasonListQuery,
  type UpdateOutcomeReasonInput,
} from '@company/shared';

import { authorize } from '../../middleware/authorize.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { requestIp } from '../../support/audit.js';
import { getCurrentUser } from '../../support/authContext.js';
import { listOutcomeReasons } from './queries.js';
import { createOutcomeReason, updateOutcomeReason } from './service.js';

export const outcomeReasonsRouter: Router = Router();

outcomeReasonsRouter.get(
  '/',
  authorize('outcomeReasons.read'),
  validate({ query: outcomeReasonListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as OutcomeReasonListQuery;
    res.status(200).json({ data: await listOutcomeReasons(query) });
  },
);

outcomeReasonsRouter.post(
  '/',
  authorize('outcomeReasons.manage'),
  validate({ body: createOutcomeReasonSchema }),
  async (req, res) => {
    const input = getValidated(req).body as CreateOutcomeReasonInput;
    const created = await createOutcomeReason(getCurrentUser(req).id, input, requestIp(req));
    res.status(201).json({ data: created });
  },
);

outcomeReasonsRouter.patch(
  '/:id',
  authorize('outcomeReasons.manage'),
  validate({ params: outcomeReasonIdParamSchema, body: updateOutcomeReasonSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as UpdateOutcomeReasonInput;
    const updated = await updateOutcomeReason(
      getCurrentUser(req).id,
      id,
      input,
      requestIp(req),
    );
    res.status(200).json({ data: updated });
  },
);
