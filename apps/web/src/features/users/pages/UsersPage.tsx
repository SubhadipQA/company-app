import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, UserCheck, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  MIN_PASSWORD_LENGTH,
  ROLE_LABELS,
  USER_ROLES,
  type UserRole,
} from '@company/shared';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  Field,
  PageHeader,
  inputClass,
} from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api } from '@/lib/api';
import type { Paginated, Single, User } from '@/lib/types';

interface UserFormState {
  name: string;
  email: string;
  role: UserRole;
  password: string;
}

const emptyForm: UserFormState = {
  name: '',
  email: '',
  role: 'salesperson',
  password: '',
};

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

function formatDate(value: string | null): string {
  if (!value) return 'Never';
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [dialog, setDialog] = useState<'create' | 'edit' | 'reset' | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<UserFormState>(emptyForm);
  const [resetPassword, setResetPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (q.trim()) params.set('q', q.trim());
    if (role) params.set('role', role);
    if (status) params.set('isActive', status);
    return params.toString();
  }, [page, q, role, status]);

  const usersQuery = useQuery({
    queryKey: ['users', query],
    queryFn: () => api.get<Paginated<User>>(`/api/users?${query}`),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users'] });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setDialog('create');
  };

  const openEdit = (user: User) => {
    setEditing(user);
    setForm({ name: user.name, email: user.email, role: user.role, password: '' });
    setFormError(null);
    setDialog('edit');
  };

  const openReset = (user: User) => {
    setEditing(user);
    setResetPassword('');
    setFormError(null);
    setDialog('reset');
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        return api.patch<Single<User>>(`/api/users/${editing.id}`, {
          name: form.name,
          email: form.email,
          role: form.role,
        });
      }
      return api.post<Single<User>>('/api/users', {
        name: form.name,
        email: form.email,
        role: form.role,
        password: form.password,
      });
    },
    onSuccess: async () => {
      setDialog(null);
      await refresh();
    },
    onError: (cause) => setFormError(errorMessage(cause)),
  });

  const resetMutation = useMutation({
    mutationFn: async () =>
      api.post<Single<User>>(`/api/users/${editing?.id}/reset-password`, {
        newPassword: resetPassword,
      }),
    onSuccess: async () => {
      setDialog(null);
      await refresh();
    },
    onError: (cause) => setFormError(errorMessage(cause)),
  });

  const activeMutation = useMutation({
    mutationFn: async ({ user, active }: { user: User; active: boolean }) =>
      api.post<Single<User>>(`/api/users/${user.id}/${active ? 'activate' : 'deactivate'}`),
    onSuccess: refresh,
    onError: (cause) => window.alert(errorMessage(cause)),
  });

  const toggleActive = (user: User) => {
    const nextActive = !user.isActive;
    const action = nextActive ? 'activate' : 'deactivate';
    if (window.confirm(`Are you sure you want to ${action} ${user.name}?`)) {
      activeMutation.mutate({ user, active: nextActive });
    }
  };

  const users = usersQuery.data?.data ?? [];
  const total = usersQuery.data?.meta.total ?? 0;
  const pageSize = usersQuery.data?.meta.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        description="Create accounts, change roles and deactivate access."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New user
          </Button>
        }
      />

      <Card className="space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <input
            type="search"
            placeholder="Search name or email"
            className={inputClass}
            value={q}
            onChange={(event) => {
              setPage(1);
              setQ(event.target.value);
            }}
            aria-label="Search users"
          />
          <select
            className={inputClass}
            value={role}
            onChange={(event) => {
              setPage(1);
              setRole(event.target.value);
            }}
            aria-label="Filter by role"
          >
            <option value="">All roles</option>
            {USER_ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABELS[value]}
              </option>
            ))}
          </select>
          <select
            className={inputClass}
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        {usersQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-text-muted">Loading users...</p>
        ) : usersQuery.isError ? (
          <ErrorMessage>{errorMessage(usersQuery.error)}</ErrorMessage>
        ) : users.length === 0 ? (
          <EmptyState title="No users found" description="Adjust the filters or create a user." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Email</th>
                  <th className="px-3 py-2 font-semibold">Role</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Last login</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isSelf = user.id === currentUser?.id;
                  return (
                    <tr key={user.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-3 font-medium">
                        {user.name}
                        {isSelf ? <span className="ml-2 text-xs text-text-muted">(you)</span> : null}
                      </td>
                      <td className="px-3 py-3 text-text-muted">{user.email}</td>
                      <td className="px-3 py-3">{ROLE_LABELS[user.role]}</td>
                      <td className="px-3 py-3">
                        <Badge variant={user.isActive ? 'success' : 'danger'}>
                          {user.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        {user.mustChangePassword ? (
                          <span className="ml-2">
                            <Badge variant="warning">Password change due</Badge>
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-text-muted">{formatDate(user.lastLoginAt)}</td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(user)}
                            aria-label={`Edit ${user.name}`}
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openReset(user)}
                            aria-label={`Reset password for ${user.name}`}
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            Reset
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleActive(user)}
                            disabled={isSelf && user.isActive}
                            aria-label={`${user.isActive ? 'Deactivate' : 'Activate'} ${user.name}`}
                          >
                            {user.isActive ? (
                              <UserX className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <UserCheck className="h-4 w-4" aria-hidden="true" />
                            )}
                            {user.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            {total} user{total === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Previous
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>

      <Dialog
        open={dialog === 'create' || dialog === 'edit'}
        title={editing ? 'Edit user' : 'New user'}
        onClose={() => setDialog(null)}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            saveMutation.mutate();
          }}
        >
          {formError ? <ErrorMessage>{formError}</ErrorMessage> : null}
          <Field label="Name" htmlFor="user-name">
            <input
              id="user-name"
              className={inputClass}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
          </Field>
          <Field label="Email" htmlFor="user-email">
            <input
              id="user-email"
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
            />
          </Field>
          <Field label="Role" htmlFor="user-role">
            <select
              id="user-role"
              className={inputClass}
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })}
            >
              {USER_ROLES.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABELS[value]}
                </option>
              ))}
            </select>
          </Field>
          {!editing ? (
            <Field
              label="Temporary password"
              htmlFor="user-password"
              hint={`At least ${MIN_PASSWORD_LENGTH} characters; the user must change it at first login`}
            >
              <input
                id="user-password"
                type="password"
                className={inputClass}
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                required
              />
            </Field>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={dialog === 'reset'} title="Reset password" onClose={() => setDialog(null)}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            resetMutation.mutate();
          }}
        >
          {formError ? <ErrorMessage>{formError}</ErrorMessage> : null}
          <p className="text-sm text-text-muted">
            Set a temporary password for <span className="font-medium">{editing?.name}</span>. Their
            active sessions will be signed out.
          </p>
          <Field
            label="Temporary password"
            htmlFor="reset-password"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
          >
            <input
              id="reset-password"
              type="password"
              className={inputClass}
              value={resetPassword}
              onChange={(event) => setResetPassword(event.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={resetMutation.isPending}>
              {resetMutation.isPending ? 'Resetting...' : 'Reset password'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
