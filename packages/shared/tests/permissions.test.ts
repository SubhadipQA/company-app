import { describe, expect, it } from 'vitest';

import { can, type Action } from '../src/permissions.js';
import { isValidGstin } from '../src/gstin.js';

describe('permissions', () => {
  it('grants admin-only actions only to admin', () => {
    const adminOnly: Action[] = [
      'users.manage',
      'settings.manage',
      'audit.read',
      'audit.export',
      'outcomeReasons.manage',
    ];
    for (const action of adminOnly) {
      expect(can('admin', action)).toBe(true);
      expect(can('sales_manager', action)).toBe(false);
      expect(can('salesperson', action)).toBe(false);
      expect(can('accountant', action)).toBe(false);
    }
  });

  it('lets every role read settings, states and outcome reasons', () => {
    for (const role of ['admin', 'sales_manager', 'salesperson', 'accountant'] as const) {
      expect(can(role, 'settings.read')).toBe(true);
      expect(can(role, 'states.read')).toBe(true);
      expect(can(role, 'outcomeReasons.read')).toBe(true);
    }
  });

  it('gives invoice issuing only to admin and accountant', () => {
    expect(can('admin', 'invoices.issue')).toBe(true);
    expect(can('accountant', 'invoices.issue')).toBe(true);
    expect(can('sales_manager', 'invoices.issue')).toBe(false);
    expect(can('salesperson', 'invoices.issue')).toBe(false);
  });

  it('restricts customer conversion, reopening and reassignment to admin and sales manager', () => {
    for (const action of [
      'customers.convert',
      'customers.reopen',
      'customers.reassign',
    ] as const) {
      expect(can('admin', action)).toBe(true);
      expect(can('sales_manager', action)).toBe(true);
      expect(can('salesperson', action)).toBe(false);
      expect(can('accountant', action)).toBe(false);
    }
  });

  it('lets admin and sales manager manage products', () => {
    expect(can('admin', 'products.manage')).toBe(true);
    expect(can('sales_manager', 'products.manage')).toBe(true);
    expect(can('salesperson', 'products.manage')).toBe(false);
    expect(can('accountant', 'products.manage')).toBe(false);
  });
});

describe('GSTIN validation', () => {
  it('accepts a valid GSTIN whose prefix matches the state code', () => {
    expect(isValidGstin('27AAPFU0939F1ZV', '27')).toBe(true);
  });

  it('rejects a bad format', () => {
    expect(isValidGstin('27AAPFU0939F1Z', '27')).toBe(false);
    expect(isValidGstin('99AAPFU0939F1ZV', '27')).toBe(false);
    expect(isValidGstin('27AAPFU0939F1ZV', '29')).toBe(false);
    expect(isValidGstin('27AAPFU0939F1ZV', null)).toBe(false);
  });
});
