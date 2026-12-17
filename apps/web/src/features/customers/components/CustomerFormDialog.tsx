import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { can } from '@company/shared';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorMessage, Field, inputClass, textareaClass } from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api } from '@/lib/api';
import type { Customer, CustomerSaveResponse, GstState } from '@/lib/types';

interface CustomerFormState {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  gstin: string;
  pan: string;
  billingAddressLine1: string;
  billingAddressLine2: string;
  billingCity: string;
  billingStateCode: string;
  billingPincode: string;
  source: string;
  notes: string;
  ownerId: string;
}

const emptyForm: CustomerFormState = {
  name: '',
  companyName: '',
  email: '',
  phone: '',
  gstin: '',
  pan: '',
  billingAddressLine1: '',
  billingAddressLine2: '',
  billingCity: '',
  billingStateCode: '',
  billingPincode: '',
  source: '',
  notes: '',
  ownerId: '',
};

function toForm(customer: Customer): CustomerFormState {
  return {
    name: customer.name,
    companyName: customer.companyName,
    email: customer.email,
    phone: customer.phone,
    gstin: customer.gstin ?? '',
    pan: customer.pan ?? '',
    billingAddressLine1: customer.billingAddressLine1,
    billingAddressLine2: customer.billingAddressLine2,
    billingCity: customer.billingCity,
    billingStateCode: customer.billingStateCode ?? '',
    billingPincode: customer.billingPincode,
    source: customer.source,
    notes: customer.notes,
    ownerId: String(customer.ownerId),
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

export function CustomerFormDialog({
  open,
  customer,
  onClose,
}: {
  open: boolean;
  customer?: Customer | null | undefined;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CustomerFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const canAssign = user ? can(user.role, 'customers.reassign') : false;

  useEffect(() => {
    if (!open) return;
    setForm(customer ? toForm(customer) : emptyForm);
    setFormError(null);
  }, [open, customer]);

  const statesQuery = useQuery({
    queryKey: ['states'],
    queryFn: () => api.get<{ data: GstState[] }>('/api/states'),
    enabled: open,
  });

  const dupParams = useMemo(() => {
    const params = new URLSearchParams();
    if (form.email.trim()) params.set('email', form.email.trim());
    if (form.phone.trim()) params.set('phone', form.phone.trim());
    if (form.gstin.trim()) params.set('gstin', form.gstin.trim());
    return params;
  }, [form.email, form.phone, form.gstin]);

  const duplicatesQuery = useQuery({
    queryKey: ['customers', 'duplicates', dupParams.toString(), customer?.id ?? 'new'],
    queryFn: () =>
      api.get<{ data: Customer[] }>(`/api/customers/duplicates?${dupParams.toString()}`),
    enabled: open && dupParams.toString().length > 0,
  });

  const duplicates = (duplicatesQuery.data?.data ?? []).filter(
    (match) => match.id !== customer?.id,
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        name: form.name,
        companyName: form.companyName,
        email: form.email,
        phone: form.phone,
        gstin: form.gstin.trim() ? form.gstin.trim().toUpperCase() : null,
        pan: form.pan.trim() ? form.pan.trim().toUpperCase() : null,
        billingAddressLine1: form.billingAddressLine1,
        billingAddressLine2: form.billingAddressLine2,
        billingCity: form.billingCity,
        billingStateCode: form.billingStateCode || null,
        billingPincode: form.billingPincode,
        source: form.source,
        notes: form.notes,
      };
      if (!customer && canAssign && form.ownerId.trim()) {
        payload.ownerId = Number(form.ownerId);
      }
      if (customer) {
        return api.patch<CustomerSaveResponse>(`/api/customers/${customer.id}`, payload);
      }
      return api.post<CustomerSaveResponse>('/api/customers', payload);
    },
    onSuccess: async (response) => {
      const matchCount = response.duplicates?.length ?? 0;
      if (matchCount > 0) {
        toast.warning(
          `Saved, but ${matchCount} possible duplicate record${matchCount === 1 ? '' : 's'} found`,
        );
      } else {
        toast.success(customer ? 'Customer updated' : 'Lead created');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
        queryClient.invalidateQueries({ queryKey: ['customer'] }),
      ]);
      onClose();
    },
    onError: (cause) => setFormError(errorMessage(cause)),
  });

  const update =
    <K extends keyof CustomerFormState>(key: K) =>
    (value: CustomerFormState[K]) =>
      setForm((current) => ({ ...current, [key]: value }));

  const states = statesQuery.data?.data ?? [];

  return (
    <Dialog
      open={open}
      title={customer ? 'Edit customer' : 'New lead'}
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          saveMutation.mutate();
        }}
      >
        {formError ? <ErrorMessage>{formError}</ErrorMessage> : null}

        {duplicates.length > 0 ? (
          <div
            role="status"
            className="rounded-md border border-badge-warning-bg bg-badge-warning-bg p-3 text-sm text-badge-warning-text"
          >
            <p className="font-medium">Possible duplicates found (saving is not blocked)</p>
            <ul className="mt-1 list-inside list-disc text-xs">
              {duplicates.slice(0, 5).map((match) => (
                <li key={match.id}>
                  {match.name}
                  {match.companyName ? ` (${match.companyName})` : ''} - {match.kind}
                  {match.email ? `, ${match.email}` : ''}
                  {match.phone ? `, ${match.phone}` : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" htmlFor="customer-name">
            <input
              id="customer-name"
              className={inputClass}
              value={form.name}
              onChange={(event) => update('name')(event.target.value)}
              required
            />
          </Field>
          <Field label="Company name" htmlFor="customer-company">
            <input
              id="customer-company"
              className={inputClass}
              value={form.companyName}
              onChange={(event) => update('companyName')(event.target.value)}
            />
          </Field>
          <Field label="Email" htmlFor="customer-email">
            <input
              id="customer-email"
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(event) => update('email')(event.target.value)}
            />
          </Field>
          <Field label="Phone" htmlFor="customer-phone">
            <input
              id="customer-phone"
              className={inputClass}
              value={form.phone}
              onChange={(event) => update('phone')(event.target.value)}
            />
          </Field>
          <Field label="GSTIN" htmlFor="customer-gstin" hint="First two digits must match billing state">
            <input
              id="customer-gstin"
              className={inputClass}
              value={form.gstin}
              onChange={(event) => update('gstin')(event.target.value.toUpperCase())}
            />
          </Field>
          <Field label="PAN" htmlFor="customer-pan" hint="Format: ABCDE1234F">
            <input
              id="customer-pan"
              className={inputClass}
              value={form.pan}
              onChange={(event) => update('pan')(event.target.value.toUpperCase())}
            />
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Billing address line 1" htmlFor="customer-address1">
            <input
              id="customer-address1"
              className={inputClass}
              value={form.billingAddressLine1}
              onChange={(event) => update('billingAddressLine1')(event.target.value)}
            />
          </Field>
          <Field label="Billing address line 2" htmlFor="customer-address2">
            <input
              id="customer-address2"
              className={inputClass}
              value={form.billingAddressLine2}
              onChange={(event) => update('billingAddressLine2')(event.target.value)}
            />
          </Field>
          <Field label="City" htmlFor="customer-city">
            <input
              id="customer-city"
              className={inputClass}
              value={form.billingCity}
              onChange={(event) => update('billingCity')(event.target.value)}
            />
          </Field>
          <Field label="State" htmlFor="customer-state">
            <select
              id="customer-state"
              className={inputClass}
              value={form.billingStateCode}
              onChange={(event) => update('billingStateCode')(event.target.value)}
            >
              <option value="">Select a state</option>
              {states.map((state) => (
                <option key={state.gstStateCode} value={state.gstStateCode}>
                  {state.gstStateCode} - {state.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Pincode" htmlFor="customer-pincode">
            <input
              id="customer-pincode"
              className={inputClass}
              value={form.billingPincode}
              onChange={(event) => update('billingPincode')(event.target.value)}
            />
          </Field>
          <Field label="Source" htmlFor="customer-source">
            <input
              id="customer-source"
              className={inputClass}
              value={form.source}
              onChange={(event) => update('source')(event.target.value)}
            />
          </Field>
        </div>

        {!customer && canAssign ? (
          <Field
            label="Owner user ID (optional)"
            htmlFor="customer-owner"
            hint="Leave blank to own this lead yourself"
          >
            <input
              id="customer-owner"
              type="number"
              min={1}
              className={inputClass}
              value={form.ownerId}
              onChange={(event) => update('ownerId')(event.target.value)}
            />
          </Field>
        ) : null}

        <Field label="Notes" htmlFor="customer-notes">
          <textarea
            id="customer-notes"
            className={textareaClass}
            value={form.notes}
            onChange={(event) => update('notes')(event.target.value)}
          />
        </Field>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
