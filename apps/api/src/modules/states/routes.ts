import { Router } from 'express';

import { authorize } from '../../middleware/authorize.js';
import { listStates } from './queries.js';

export const statesRouter: Router = Router();

statesRouter.get('/', authorize('states.read'), async (_req, res) => {
  res.status(200).json({ data: await listStates() });
});
