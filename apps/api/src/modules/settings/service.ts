import { BusinessRuleError, isValidGstin, type companySettingsUpdateSchema } from '@company/shared';
import type { z } from 'zod';

import { db } from '../../db/client.js';
import { companySettings, type CompanySettings } from '../../db/schema/settings.js';
import { states } from '../../db/schema/states.js';
import { withTx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import { NotFoundError } from '../../support/errors.js';
import { eq } from 'drizzle-orm';

export async function getSettings(): Promise<CompanySettings> {
  const [settings] = await db.select().from(companySettings).limit(1);
  if (!settings) throw new NotFoundError('Company settings not found');
  return settings;
}

function snapshot(settings: CompanySettings) {
  return {
    legalName: settings.legalName,
    tradeName: settings.tradeName,
    gstRegistered: settings.gstRegistered,
    gstin: settings.gstin,
    pan: settings.pan,
    addressLine1: settings.addressLine1,
    addressLine2: settings.addressLine2,
    city: settings.city,
    stateCode: settings.stateCode,
    pincode: settings.pincode,
    email: settings.email,
    phone: settings.phone,
    website: settings.website,
    logoPath: settings.logoPath,
    bankName: settings.bankName,
    accountName: settings.accountName,
    accountNumber: settings.accountNumber,
    ifsc: settings.ifsc,
    upiId: settings.upiId,
    defaultQuotationValidityDays: settings.defaultQuotationValidityDays,
    defaultInvoiceDueDays: settings.defaultInvoiceDueDays,
    quotationTerms: settings.quotationTerms,
    invoiceTerms: settings.invoiceTerms,
  };
}

type SettingsUpdate = z.infer<typeof companySettingsUpdateSchema>;

export async function updateSettings(
  actorId: number,
  input: SettingsUpdate,
  ipAddress: string,
): Promise<CompanySettings> {
  return withTx(async (tx) => {
    const [current] = await tx.select().from(companySettings).limit(1).for('update');
    if (!current) throw new NotFoundError('Company settings not found');

    const next = { ...current, ...input };

    if (next.stateCode) {
      const [state] = await tx
        .select({ code: states.gstStateCode })
        .from(states)
        .where(eq(states.gstStateCode, next.stateCode))
        .limit(1);
      if (!state) throw new BusinessRuleError('Invalid state code');
    }

    if (next.gstin && (!next.stateCode || !isValidGstin(next.gstin, next.stateCode))) {
      throw new BusinessRuleError(
        'GSTIN is invalid or its first two digits do not match the state code',
      );
    }

    if (next.gstRegistered && (!next.gstin || !next.stateCode)) {
      throw new BusinessRuleError('GSTIN and state code are required when GST registered');
    }

    const [updated] = await tx
      .update(companySettings)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(companySettings.id, current.id))
      .returning();
    if (!updated) throw new Error('Failed to update company settings');

    await record(tx, {
      userId: actorId,
      action: 'SETTINGS_UPDATED',
      entityType: 'company_settings',
      entityId: updated.id,
      before: snapshot(current),
      after: snapshot(updated),
      ipAddress,
    });

    return updated;
  });
}

export async function updateLogo(
  actorId: number,
  logoPath: string,
  ipAddress: string,
): Promise<CompanySettings> {
  return withTx(async (tx) => {
    const [current] = await tx.select().from(companySettings).limit(1).for('update');
    if (!current) throw new NotFoundError('Company settings not found');

    const [updated] = await tx
      .update(companySettings)
      .set({ logoPath, updatedAt: new Date() })
      .where(eq(companySettings.id, current.id))
      .returning();
    if (!updated) throw new Error('Failed to update logo');

    await record(tx, {
      userId: actorId,
      action: 'SETTINGS_LOGO_UPDATED',
      entityType: 'company_settings',
      entityId: updated.id,
      before: { logoPath: current.logoPath },
      after: { logoPath: updated.logoPath },
      ipAddress,
    });

    return updated;
  });
}
