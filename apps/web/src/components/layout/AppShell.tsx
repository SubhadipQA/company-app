import { LayoutDashboard, Search } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

import { APP_NAME } from '@company/shared';

const navItems = [{ to: '/', label: 'Dashboard', icon: LayoutDashboard }];

export function AppShell() {
  return (
    <div className="flex min-h-screen bg-surface text-text">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-bg">
        <div className="flex h-16 items-center border-b border-border px-6 text-base font-semibold">
          {APP_NAME}
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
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
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <div className="flex items-center gap-3">
            <label className="relative block">
              <span className="sr-only">Search</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                placeholder="Search..."
                className="h-9 w-64 rounded-md border border-border bg-bg pl-9 pr-3 text-sm text-text placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-dark"
              />
            </label>
            <button
              type="button"
              className="flex h-9 items-center gap-2 rounded-md border border-border bg-bg px-3 text-sm text-text hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-dark">
                A
              </span>
              <span>Admin</span>
            </button>
          </div>
        </header>

        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
