import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { can } from '@company/shared';

import { Button } from '@/components/ui/button';
import {
  Card,
  ErrorMessage,
  Field,
  PageHeader,
  textareaClass,
  inputClass,
} from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api } from '@/lib/api';
import type { CompanySettings, GstState, Single } from '@/lib/types';

interface SettingsForm {
  legalName: string;
  tradeName: string;
  gstRegistered: boolean;
  gstin: string;
  pan: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateCode: string;
  pincode: string;
  email: string;
  phone: string;
  website: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  defaultQuotationValidityDays: string;
  defaultInvoiceDueDays: string;
  quotationTerms: string;
  invoiceTerms: string;
}

const emptyForm: SettingsForm = {
  legalName: '',
  tradeName: '',
  gstRegistered: false,
  gstin: '',
  pan: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  stateCode: '',
  pincode: '',
  email: '',
  phone: '',
  website: '',
  bankName: '',
  accountName: '',
  accountNumber: '',
  ifsc: '',
  upiId: '',
  defaultQuotationValidityDays: '15',
  defaultInvoiceDueDays: '15',
  quotationTerms: '',
  invoiceTerms: '',
};

function toForm(settings: CompanySettings): SettingsForm {
  return {
    legalName: settings.legalName,
    tradeName: settings.tradeName,
    gstRegistered: settings.gstRegistered,
    gstin: settings.gstin ?? '',
    pan: settings.pan,
    addressLine1: settings.addressLine1,
    addressLine2: settings.addressLine2,
    city: settings.city,
    stateCode: settings.stateCode ?? '',
    pincode: settings.pincode,
    email: settings.email,
    phone: settings.phone,
    website: settings.website,
    bankName: settings.bankName,
    accountName: settings.accountName,
    accountNumber: settings.accountNumber,
    ifsc: settings.ifsc,
    upiId: settings.upiId,
    defaultQuotationValidityDays: String(settings.defaultQuotationValidityDays),
    defaultInvoiceDueDays: String(settings.defaultInvoiceDueDays),
    quotationTerms: settings.quotationTerms,
    invoiceTerms: settings.invoiceTerms,
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

export function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canEdit = user ? can(user.role, 'settings.manage') : false;

  const [form, setForm] = useState<SettingsForm>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<Single<CompanySettings>>('/api/settings'),
  });

  const statesQuery = useQuery({
    queryKey: ['states'],
    queryFn: () => api.get<{ data: GstState[] }>('/api/states'),
  });

  useEffect(() => {
    if (settingsQuery.data?.data) {
      setForm(toForm(settingsQuery.data.data));
    }
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () =>
      api.patch<Single<CompanySettings>>('/api/settings', {
        legalName: form.legalName,
        tradeName: form.tradeName,
        gstRegistered: form.gstRegistered,
        gstin: form.gstin.trim() ? form.gstin.trim() : null,
        pan: form.pan,
        addressLine1: form.addressLine1,
        addressLine2: form.addressLine2,
        city: form.city,
        stateCode: form.stateCode ? form.stateCode : null,
        pincode: form.pincode,
        email: form.email,
        phone: form.phone,
        website: form.website,
        bankName: form.bankName,
        accountName: form.accountName,
        accountNumber: form.accountNumber,
        ifsc: form.ifsc,
        upiId: form.upiId,
        defaultQuotationValidityDays: Number(form.defaultQuotationValidityDays),
        defaultInvoiceDueDays: Number(form.defaultInvoiceDueDays),
        quotationTerms: form.quotationTerms,
        invoiceTerms: form.invoiceTerms,
      }),
    onSuccess: async (response) => {
      setError(null);
      setForm(toForm(response.data));
      toast.success('Company settings saved');
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (cause) => setError(errorMessage(cause)),
  });

  const logoMutation = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('logo', file);
      return api.postForm<Single<CompanySettings>>('/api/settings/logo', body);
    },
    onSuccess: async (response) => {
      setError(null);
      setForm(toForm(response.data));
      toast.success('Logo updated');
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (cause) => setError(errorMessage(cause)),
  });

  if (settingsQuery.isLoading || statesQuery.isLoading) {
    return <p className="text-sm text-text-muted">Loading company settings...</p>;
  }

  if (settingsQuery.isError) {
    return <ErrorMessage>{errorMessage(settingsQuery.error)}</ErrorMessage>;
  }

  const states = statesQuery.data?.data ?? [];
  const settings = settingsQuery.data?.data;

  const update =
    <K extends keyof SettingsForm>(key: K) =>
    (value: SettingsForm[K]) =>
      setForm((current) => ({ ...current, [key]: value }));

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        saveMutation.mutate();
      }}
    >
      <PageHeader
        title="Company settings"
        description={
          canEdit
            ? 'These details appear on quotations, invoices and other documents.'
            : 'Read-only: only an Admin can edit company settings.'
        }
        actions={
          canEdit ? (
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save settings'}
            </Button>
          ) : null
        }
      />

      {error ? <ErrorMessage>{error}</ErrorMessage> : null}

      <fieldset disabled={!canEdit} className="space-y-5">
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Identity</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Legal name" htmlFor="legalName">
              <input
                id="legalName"
                className={inputClass}
                value={form.legalName}
                onChange={(event) => update('legalName')(event.target.value)}
                required
              />
            </Field>
            <Field label="Trade name" htmlFor="tradeName">
              <input
                id="tradeName"
                className={inputClass}
                value={form.tradeName}
                onChange={(event) => update('tradeName')(event.target.value)}
              />
            </Field>
            <Field label="PAN" htmlFor="pan" hint="Format: ABCDE1234F">
              <input
                id="pan"
                className={inputClass}
                value={form.pan}
                onChange={(event) => update('pan')(event.target.value.toUpperCase())}
              />
            </Field>
            <Field label="Email" htmlFor="settingsEmail">
              <input
                id="settingsEmail"
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(event) => update('email')(event.target.value)}
              />
            </Field>
            <Field label="Phone" htmlFor="phone">
              <input
                id="phone"
                className={inputClass}
                value={form.phone}
                onChange={(event) => update('phone')(event.target.value)}
              />
            </Field>
            <Field label="Website" htmlFor="website" hint="Include https://">
              <input
                id="website"
                className={inputClass}
                value={form.website}
                onChange={(event) => update('website')(event.target.value)}
              />
            </Field>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">GST</h2>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary-dark"
              checked={form.gstRegistered}
              onChange={(event) => update('gstRegistered')(event.target.checked)}
            />
            GST registered
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="GSTIN" htmlFor="gstin" hint="Required when GST registered">
              <input
                id="gstin"
                className={inputClass}
                value={form.gstin}
                onChange={(event) => update('gstin')(event.target.value.toUpperCase())}
              />
            </Field>
            <Field label="State" htmlFor="stateCode">
              <select
                id="stateCode"
                className={inputClass}
                value={form.stateCode}
                onChange={(event) => update('stateCode')(event.target.value)}
              >
                <option value="">Select a state</option>
                {states.map((state) => (
                  <option key={state.gstStateCode} value={state.gstStateCode}>
                    {state.gstStateCode} - {state.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Address</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Address line 1" htmlFor="addressLine1">
              <input
                id="addressLine1"
                className={inputClass}
                value={form.addressLine1}
                onChange={(event) => update('addressLine1')(event.target.value)}
              />
            </Field>
            <Field label="Address line 2" htmlFor="addressLine2">
              <input
                id="addressLine2"
                className={inputClass}
                value={form.addressLine2}
                onChange={(event) => update('addressLine2')(event.target.value)}
              />
            </Field>
            <Field label="City" htmlFor="city">
              <input
                id="city"
                className={inputClass}
                value={form.city}
                onChange={(event) => update('city')(event.target.value)}
              />
            </Field>
            <Field label="Pincode" htmlFor="pincode">
              <input
                id="pincode"
                className={inputClass}
                value={form.pincode}
                onChange={(event) => update('pincode')(event.target.value)}
              />
            </Field>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Bank details</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Bank name" htmlFor="bankName">
              <input
                id="bankName"
                className={inputClass}
                value={form.bankName}
                onChange={(event) => update('bankName')(event.target.value)}
              />
            </Field>
            <Field label="Account name" htmlFor="accountName">
              <input
                id="accountName"
                className={inputClass}
                value={form.accountName}
                onChange={(event) => update('accountName')(event.target.value)}
              />
            </Field>
            <Field label="Account number" htmlFor="accountNumber">
              <input
                id="accountNumber"
                className={inputClass}
                value={form.accountNumber}
                onChange={(event) => update('accountNumber')(event.target.value)}
              />
            </Field>
            <Field label="IFSC" htmlFor="ifsc">
              <input
                id="ifsc"
                className={inputClass}
                value={form.ifsc}
                onChange={(event) => update('ifsc')(event.target.value.toUpperCase())}
              />
            </Field>
            <Field label="UPI ID" htmlFor="upiId">
              <input
                id="upiId"
                className={inputClass}
                value={form.upiId}
                onChange={(event) => update('upiId')(event.target.value)}
              />
            </Field>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Defaults and terms</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Quotation validity (days)" htmlFor="quotationValidity">
              <input
                id="quotationValidity"
                type="number"
                min={0}
                max={365}
                className={inputClass}
                value={form.defaultQuotationValidityDays}
                onChange={(event) => update('defaultQuotationValidityDays')(event.target.value)}
              />
            </Field>
            <Field label="Invoice due (days)" htmlFor="invoiceDue">
              <input
                id="invoiceDue"
                type="number"
                min={0}
                max={365}
                className={inputClass}
                value={form.defaultInvoiceDueDays}
                onChange={(event) => update('defaultInvoiceDueDays')(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Quotation terms" htmlFor="quotationTerms">
            <textarea
              id="quotationTerms"
              className={textareaClass}
              value={form.quotationTerms}
              onChange={(event) => update('quotationTerms')(event.target.value)}
            />
          </Field>
          <Field label="Invoice terms" htmlFor="invoiceTerms">
            <textarea
              id="invoiceTerms"
              className={textareaClass}
              value={form.invoiceTerms}
              onChange={(event) => update('invoiceTerms')(event.target.value)}
            />
          </Field>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Logo</h2>
          <div className="flex flex-wrap items-center gap-4">
            {settings?.logoPath ? (
              <img
                src={settings.logoPath}
                alt="Company logo"
                className="h-16 w-16 rounded border border-border object-contain"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded border border-dashed border-border text-xs text-text-muted">
                No logo
              </div>
            )}
            {canEdit ? (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) logoMutation.mutate(file);
                    event.target.value = '';
                  }}
                />
                <Button
                  variant="secondary"
                  onClick={() => fileInput.current?.click()}
                  disabled={logoMutation.isPending}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {logoMutation.isPending ? 'Uploading...' : 'Upload logo'}
                </Button>
                <p className="text-xs text-text-muted">PNG, JPEG or WebP, up to 2 MB.</p>
              </>
            ) : null}
          </div>
        </Card>
      </fieldset>
    </form>
  );
}
