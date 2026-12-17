import {
  Building2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  ScrollText,
  Settings,
  Users,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { APP_NAME, ROLE_LABELS, can, type Action } from '@company/shared';

import { useAuth } from '@/features/auth/AuthProvider';

const navItems: Array<{
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  action?: Action;
}> = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  {
    to: '/customers',
    label: 'Leads & customers',
    icon: Building2,
    action: 'customers.read',
  },
  { to: '/products', label: 'Products', icon: Package, action: 'products.read' },
  { to: '/quotations', label: 'Quotations', icon: FileText, action: 'quotations.read' },
  { to: '/users', label: 'Users', icon: Users, action: 'users.manage' },
  { to: '/settings', label: 'Company settings', icon: Settings, action: 'settings.read' },
  {
    to: '/outcome-reasons',
    label: 'Outcome reasons',
    icon: ClipboardList,
    action: 'outcomeReasons.manage',
  },
  { to: '/audit-logs', label: 'Audit log', icon: ScrollText, action: 'audit.read' },
];

const titles: Array<{ prefix: string; title: string }> = [
  { prefix: '/customers', title: 'Leads & customers' },
  { prefix: '/products', title: 'Products & services' },
  { prefix: '/quotations', title: 'Quotations' },
  { prefix: '/users', title: 'Users' },
  { prefix: '/settings', title: 'Company settings' },
  { prefix: '/outcome-reasons', title: 'Outcome reasons' },
  { prefix: '/audit-logs', title: 'Audit log' },
  { prefix: '/', title: 'Dashboard' },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) return null;

  const title =
    titles.find((item) => location.pathname.startsWith(item.prefix))?.title ??
    'Dashboard';
  const visibleItems = navItems.filter(
    (item) => !item.action || can(user.role, item.action),
  );

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-surface text-text">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-bg">
        <div className="flex h-16 items-center border-b border-border px-6 text-base font-semibold">
          {APP_NAME}
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-50 text-primary'
                      : 'text-text-muted hover:bg-primary-50 hover:text-primary'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-bg px-6">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-md border border-border bg-bg px-3 py-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-dark">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-sm font-medium">{user.name}</span>
              <span className="text-xs text-text-muted">{ROLE_LABELS[user.role]}</span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-9 items-center gap-2 rounded-md border border-border bg-bg px-3 text-sm text-text hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Log out
            </button>
          </div>
        </header>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
