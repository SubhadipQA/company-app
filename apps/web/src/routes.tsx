import { Route, Routes } from 'react-router-dom';

import { AppShell } from '@/components/layout/AppShell';
import { RequireAction, RequireAuth, RequireUser } from '@/features/auth/guards';
import { ChangePasswordPage } from '@/features/auth/pages/ChangePasswordPage';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { AuditLogsPage } from '@/features/audit/pages/AuditLogsPage';
import { CustomerDetailPage } from '@/features/customers/pages/CustomerDetailPage';
import { CustomersPage } from '@/features/customers/pages/CustomersPage';
import { ForbiddenPage } from '@/features/errors/pages/ForbiddenPage';
import { NotFoundPage } from '@/features/errors/pages/NotFoundPage';
import { HomePage } from '@/features/home/pages/HomePage';
import { OutcomeReasonsPage } from '@/features/outcome-reasons/pages/OutcomeReasonsPage';
import { ProductsPage } from '@/features/products/pages/ProductsPage';
import { QuotationDetailPage } from '@/features/quotations/pages/QuotationDetailPage';
import { QuotationEditorPage } from '@/features/quotations/pages/QuotationEditorPage';
import { QuotationsPage } from '@/features/quotations/pages/QuotationsPage';
import { SettingsPage } from '@/features/settings/pages/SettingsPage';
import { UsersPage } from '@/features/users/pages/UsersPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireUser />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route
            path="customers"
            element={
              <RequireAction action="customers.read">
                <CustomersPage />
              </RequireAction>
            }
          />
          <Route
            path="customers/:id"
            element={
              <RequireAction action="customers.read">
                <CustomerDetailPage />
              </RequireAction>
            }
          />
          <Route
            path="products"
            element={
              <RequireAction action="products.read">
                <ProductsPage />
              </RequireAction>
            }
          />
          <Route
            path="quotations"
            element={
              <RequireAction action="quotations.read">
                <QuotationsPage />
              </RequireAction>
            }
          />
          <Route
            path="quotations/new"
            element={
              <RequireAction action="quotations.manage">
                <QuotationEditorPage />
              </RequireAction>
            }
          />
          <Route
            path="quotations/:id"
            element={
              <RequireAction action="quotations.read">
                <QuotationDetailPage />
              </RequireAction>
            }
          />
          <Route
            path="quotations/:id/edit"
            element={
              <RequireAction action="quotations.manage">
                <QuotationEditorPage />
              </RequireAction>
            }
          />
          <Route
            path="users"
            element={
              <RequireAction action="users.manage">
                <UsersPage />
              </RequireAction>
            }
          />
          <Route
            path="settings"
            element={
              <RequireAction action="settings.read">
                <SettingsPage />
              </RequireAction>
            }
          />
          <Route
            path="outcome-reasons"
            element={
              <RequireAction action="outcomeReasons.manage">
                <OutcomeReasonsPage />
              </RequireAction>
            }
          />
          <Route
            path="audit-logs"
            element={
              <RequireAction action="audit.read">
                <AuditLogsPage />
              </RequireAction>
            }
          />
          <Route path="403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
