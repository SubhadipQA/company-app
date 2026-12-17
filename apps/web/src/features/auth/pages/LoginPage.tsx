import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { loginSchema } from '@company/shared';

import { Button } from '@/components/ui/button';
import { ErrorMessage, Field, inputClass } from '@/components/ui/form';
import { ApiError } from '@/lib/api';
import { useAuth } from '../AuthProvider';
import { FullPageLoader } from '../guards';

interface LoginForm {
  email: string;
  password: string;
}

export function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  if (isLoading) return <FullPageLoader />;
  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : '/'} replace />;

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const loggedIn = await login(values.email, values.password);
      navigate(loggedIn.mustChangePassword ? '/change-password' : from, { replace: true });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Unable to log in');
    }
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-md border border-border bg-bg p-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Company Admin</p>
          <h1 className="mt-2 text-xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-text-muted">Use the account created by your Admin.</p>
        </div>

        <form className="space-y-4" onSubmit={onSubmit} noValidate>
          {error ? <ErrorMessage>{error}</ErrorMessage> : null}
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <input
              id="email"
              type="email"
              autoComplete="username"
              className={inputClass}
              {...register('email')}
            />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              {...register('password')}
            />
          </Field>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </div>
    </div>
  );
}
