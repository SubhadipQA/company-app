import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { MIN_PASSWORD_LENGTH, changePasswordSchema } from '@company/shared';

import { Button } from '@/components/ui/button';
import { ErrorMessage, Field, inputClass } from '@/components/ui/form';
import { ApiError, api } from '@/lib/api';
import type { Single, User } from '@/lib/types';
import { useAuth } from '../AuthProvider';

const formSchema = changePasswordSchema
  .extend({ confirmPassword: z.string().min(1, 'Confirm the new password') })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

interface ChangePasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export function ChangePasswordPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordForm>({ resolver: zodResolver(formSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const response = await api.post<Single<User>>('/api/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setUser(response.data);
      navigate('/', { replace: true });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Unable to change the password');
    }
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="w-full max-w-md rounded-md border border-border bg-bg p-8">
        <h1 className="text-xl font-semibold">
          {user?.mustChangePassword ? 'Set a new password' : 'Change password'}
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          {user?.mustChangePassword
            ? 'Your account uses a temporary password. Choose a new password before continuing.'
            : 'Enter your current password and choose a new one.'}
        </p>

        <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
          {error ? <ErrorMessage>{error}</ErrorMessage> : null}
          <Field
            label="Current password"
            htmlFor="currentPassword"
            error={errors.currentPassword?.message}
          >
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              {...register('currentPassword')}
            />
          </Field>
          <Field
            label="New password"
            htmlFor="newPassword"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
            error={errors.newPassword?.message}
          >
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              {...register('newPassword')}
            />
          </Field>
          <Field
            label="Confirm new password"
            htmlFor="confirmPassword"
            error={errors.confirmPassword?.message}
          >
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              {...register('confirmPassword')}
            />
          </Field>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save new password'}
          </Button>
        </form>
      </div>
    </div>
  );
}
