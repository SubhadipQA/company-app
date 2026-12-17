export const USER_ROLES = ['admin', 'sales_manager', 'salesperson', 'accountant'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  sales_manager: 'Sales Manager',
  salesperson: 'Salesperson',
  accountant: 'Accountant',
};

export const MIN_PASSWORD_LENGTH = 10;
