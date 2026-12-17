import { Router } from 'express';
import type { z } from 'zod';

import { BusinessRuleError, companySettingsUpdateSchema } from '@company/shared';

import { requestIp } from '../../support/audit.js';
import { getCurrentUser } from '../../support/authContext.js';
import { authorize } from '../../middleware/authorize.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { logoUpload } from './logoUpload.js';
import { getSettings, updateLogo, updateSettings } from './service.js';

type SettingsUpdate = z.infer<typeof companySettingsUpdateSchema>;

export const settingsRouter: Router = Router();

settingsRouter.get('/', authorize('settings.read'), async (_req, res) => {
  res.status(200).json({ data: await getSettings() });
});

settingsRouter.patch(
  '/',
  authorize('settings.manage'),
  validate({ body: companySettingsUpdateSchema }),
  async (req, res) => {
    const input = getValidated(req).body as SettingsUpdate;
    const updated = await updateSettings(getCurrentUser(req).id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

settingsRouter.post(
  '/logo',
  authorize('settings.manage'),
  logoUpload.single('logo'),
  async (req, res) => {
    if (!req.file) {
      throw new BusinessRuleError('Logo must be a PNG, JPEG or WebP image');
    }
    const updated = await updateLogo(
      getCurrentUser(req).id,
      `/uploads/logos/${req.file.filename}`,
      requestIp(req),
    );
    res.status(200).json({ data: updated });
  },
);
