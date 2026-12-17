import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFieldArray, useForm, type FieldPath } from 'react-hook-form';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';

import {
  DocumentCalculator,
  Format,
  GST_RATES,
  PRODUCT_UNITS,
  addDays,
  today,
  type ProductUnit,
} from '@company/shared';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
  Card,
  ErrorMessage,
  Field,
  PageHeader,
  inputClass,
  textareaClass,
} from '@/components/ui/form';
import { ApiError, api } from '@/lib/api';
import type {
  CompanySettings,
  Customer,
  GstState,
  Paginated,
  Product,
  QuotationDetail,
  Single,
} from '@/lib/types';
import { errorMessage } from '../utils';

const GST_RATE_VALUES = GST_RATES.map(String) as [string, ...string[]];

const lineFormSchema = z.object({
  productId: z.string(),
  description: z.string().trim().min(1, 'Description is required').max(500),
  hsnSac: z.string().trim().max(20),
  quantity: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,3})?$/, 'Enter a quantity with up to 3 decimals'),
  unit: z.enum(PRODUCT_UNITS),
  unitPrice: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a price with up to 2 decimals'),
  gstRate: z.enum(GST_RATE_VALUES),
});

const formSchema = z.object({
  customerId: z.string().regex(/^\d+$/, 'Choose a customer'),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  placeOfSupplyStateCode: z.string(),
  terms: z.string().max(5000),
  notes: z.string().max(5000),
  lines: z.array(lineFormSchema).max(200),
});

type LineFormValues = z.infer<typeof lineFormSchema>;
type FormValues = z.infer<typeof formSchema>;

function emptyLine(): LineFormValues {
  return {
    productId: '',
    description: '',
    hsnSac: '',
    quantity: '1',
    unit: 'nos',
    unitPrice: '',
    gstRate: '18',
  };
}

function toFormValues(quotation: QuotationDetail): FormValues {
  return {
    customerId: String(quotation.customerId),
    issueDate: quotation.issueDate,
    validUntil: quotation.validUntil,
    placeOfSupplyStateCode: quotation.placeOfSupplyStateCode ?? '',
    terms: quotation.terms,
    notes: quotation.notes,
    lines: quotation.lines.map((line) => ({
      productId: line.productId === null ? '' : String(line.productId),
      description: line.description,
      hsnSac: line.hsnSac,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      gstRate: String(line.gstRate),
    })),
  };
}

function newFormValues(settings: CompanySettings | undefined): FormValues {
  const issueDate = today();
  const validityDays = settings?.defaultQuotationValidityDays ?? 15;
  return {
    customerId: '',
    issueDate,
    validUntil: addDays(issueDate, validityDays),
    placeOfSupplyStateCode: settings?.stateCode ?? '',
    terms: settings?.quotationTerms ?? '',
    notes: '',
    lines: [],
  };
}

export function QuotationEditorPage() {
  const { id } = useParams();
  const quotationId = id ? Number(id) : null;
  const isEdit = quotationId !== null && Number.isFinite(quotationId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const allowNavigationRef = useRef(false);
  const initializedRef = useRef(false);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<Single<CompanySettings>>('/api/settings'),
  });

  const statesQuery = useQuery({
    queryKey: ['states'],
    queryFn: () => api.get<{ data: GstState[] }>('/api/states'),
  });

  const customersQuery = useQuery({
    queryKey: ['customers', 'picker'],
    queryFn: () =>
      api.get<Paginated<Customer>>('/api/customers?kind=customer&pageSize=100&sort=name'),
  });

  const productsQuery = useQuery({
    queryKey: ['products', 'picker'],
    queryFn: () =>
      api.get<Paginated<Product>>('/api/products?isActive=true&pageSize=100&sort=name'),
  });

  const quotationQuery = useQuery({
    queryKey: ['quotation', id],
    queryFn: () => api.get<Single<QuotationDetail>>(`/api/quotations/${id}`),
    enabled: isEdit,
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: newFormValues(undefined),
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  const watchedLines = watch('lines');
  const watchedPlace = watch('placeOfSupplyStateCode');
  const watchedCustomerId = watch('customerId');

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !allowNavigationRef.current &&
      isDirty &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (initializedRef.current) return;
    if (isEdit) {
      const detail = quotationQuery.data?.data;
      if (!detail) return;
      initializedRef.current = true;
      reset(toFormValues(detail));
      return;
    }
    if (settingsQuery.isLoading) return;
    initializedRef.current = true;
    reset(newFormValues(settingsQuery.data?.data));
  }, [isEdit, quotationQuery.data, settingsQuery.data, settingsQuery.isLoading, reset]);

  useEffect(() => {
    if (!isEdit || !watchedCustomerId || !customersQuery.data) return;
    const selected = customersQuery.data.data.find(
      (customer) => String(customer.id) === watchedCustomerId,
    );
    if (!selected) return;
    const currentPlace = watch('placeOfSupplyStateCode');
    if (!currentPlace) {
      setValue('placeOfSupplyStateCode', selected.billingStateCode ?? '', {
        shouldDirty: true,
      });
    }
  }, [customersQuery.data, isEdit, setValue, watch, watchedCustomerId]);

  const settings = settingsQuery.data?.data;
  const customers = customersQuery.data?.data ?? [];
  const products = productsQuery.data?.data ?? [];
  const states = statesQuery.data?.data ?? [];
  const detail = quotationQuery.data?.data;

  const calculation = useMemo(() => {
    if (!settings) return null;
    try {
      return DocumentCalculator.calculate({
        gstRegistered: settings.gstRegistered,
        sellerStateCode: settings.stateCode,
        placeOfSupplyStateCode: watchedPlace || null,
        lines: watchedLines.map((line) => ({
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          gstRate: line.gstRate,
          hsnSac: line.hsnSac,
        })),
      });
    } catch {
      return null;
    }
  }, [settings, watchedLines, watchedPlace]);

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        customerId: Number(values.customerId),
        issueDate: values.issueDate,
        validUntil: values.validUntil,
        placeOfSupplyStateCode: values.placeOfSupplyStateCode || null,
        terms: values.terms,
        notes: values.notes,
        lines: values.lines.map((line) => ({
          productId: line.productId ? Number(line.productId) : null,
          description: line.description,
          hsnSac: line.hsnSac,
          quantity: line.quantity,
          unit: line.unit,
          unitPrice: line.unitPrice,
          gstRate: Number(line.gstRate),
        })),
      };
      if (isEdit && quotationId !== null) {
        return api.patch<Single<QuotationDetail>>(
          `/api/quotations/${quotationId}`,
          payload,
        );
      }
      return api.post<Single<QuotationDetail>>('/api/quotations', payload);
    },
    onSuccess: async (response) => {
      allowNavigationRef.current = true;
      setFormError(null);
      toast.success(isEdit ? 'Draft quotation updated' : 'Draft quotation created');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotations'] }),
        queryClient.invalidateQueries({
          queryKey: ['quotation', String(response.data.id)],
        }),
      ]);
      navigate(`/quotations/${response.data.id}`);
    },
    onError: (cause) => {
      setFormError(errorMessage(cause));
      if (cause instanceof ApiError && cause.code === 'VALIDATION') {
        const fields = cause.details.fields as Record<string, string[]> | undefined;
        if (fields) {
          for (const [path, messages] of Object.entries(fields)) {
            const message = messages[0];
            if (message) {
              setError(path as FieldPath<FormValues>, { message });
            }
          }
        }
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    saveMutation.mutate(values);
  });

  const applyProduct = (index: number, productId: string) => {
    setValue(`lines.${index}.productId`, productId, { shouldDirty: true });
    const product = products.find((item) => String(item.id) === productId);
    if (!product) return;
    setValue(`lines.${index}.description`, product.name, { shouldDirty: true });
    setValue(`lines.${index}.hsnSac`, product.hsnSac, { shouldDirty: true });
    setValue(`lines.${index}.unit`, product.unit as ProductUnit, { shouldDirty: true });
    setValue(`lines.${index}.unitPrice`, product.unitPrice, { shouldDirty: true });
    setValue(`lines.${index}.gstRate`, String(product.gstRate), { shouldDirty: true });
  };

  if (isEdit && quotationQuery.isLoading) {
    return <p className="text-sm text-text-muted">Loading quotation...</p>;
  }
  if (isEdit && quotationQuery.isError) {
    return <ErrorMessage>{errorMessage(quotationQuery.error)}</ErrorMessage>;
  }
  if (isEdit && detail && detail.status !== 'DRAFT') {
    return (
      <div className="space-y-4">
        <ErrorMessage>
          Only a draft quotation can be edited. This quotation is{' '}
          {detail.status.toLowerCase()}.
        </ErrorMessage>
        <Link
          to={`/quotations/${detail.id}`}
          className="inline-flex items-center gap-1 text-sm text-primary hover:text-primary-dark hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to quotation
        </Link>
      </div>
    );
  }

  const selectedCustomer = customers.find(
    (customer) => String(customer.id) === watchedCustomerId,
  );

  return (
    <div className="space-y-5">
      <div>
        <Link
          to={
            isEdit && quotationId !== null ? `/quotations/${quotationId}` : '/quotations'
          }
          className="inline-flex items-center gap-1 text-sm text-primary hover:text-primary-dark hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {isEdit ? 'Back to quotation' : 'Back to quotations'}
        </Link>
      </div>

      <PageHeader
        title={
          isEdit && detail
            ? `Edit ${detail.quotationNumber} Rev ${detail.revision}`
            : 'New quotation'
        }
        description="Draft quotations recalculate all totals on the server when saved."
      />

      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        {formError ? <ErrorMessage>{formError}</ErrorMessage> : null}

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Customer and dates</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Field
              label="Customer"
              htmlFor="quotation-customer"
              error={errors.customerId?.message}
            >
              <select
                id="quotation-customer"
                className={inputClass}
                {...register('customerId', {
                  onChange: (event) => {
                    const customer = customers.find(
                      (item) => String(item.id) === event.target.value,
                    );
                    if (customer) {
                      setValue(
                        'placeOfSupplyStateCode',
                        customer.billingStateCode ?? '',
                        { shouldDirty: true },
                      );
                    }
                  },
                })}
              >
                <option value="">Select a customer</option>
                {detail ? (
                  customers.some(
                    (customer) => customer.id === detail.customerId,
                  ) ? null : (
                    <option
                      key={`current-${detail.customerId}`}
                      value={detail.customerId}
                    >
                      {detail.customerName ?? `Customer #${detail.customerId}`}
                    </option>
                  )
                ) : null}
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.companyName ? ` (${customer.companyName})` : ''}
                    {customer.gstin ? ` - ${customer.gstin}` : ''}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="Issue date"
              htmlFor="quotation-issue-date"
              error={errors.issueDate?.message}
            >
              <input
                id="quotation-issue-date"
                type="date"
                className={inputClass}
                {...register('issueDate')}
              />
            </Field>

            <Field
              label="Valid until"
              htmlFor="quotation-valid-until"
              error={errors.validUntil?.message}
            >
              <input
                id="quotation-valid-until"
                type="date"
                className={inputClass}
                {...register('validUntil')}
              />
            </Field>

            <Field
              label="Place of supply"
              htmlFor="quotation-place"
              hint={
                selectedCustomer?.billingStateCode
                  ? 'Defaults to the customer billing state'
                  : undefined
              }
              error={errors.placeOfSupplyStateCode?.message}
            >
              <select
                id="quotation-place"
                className={inputClass}
                {...register('placeOfSupplyStateCode')}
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
          {settings && !settings.gstRegistered ? (
            <p className="text-xs text-text-muted">
              Company is not GST registered; tax is calculated as zero.
            </p>
          ) : null}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">Line items</h2>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => append(emptyLine())}
              disabled={fields.length >= 200}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add line
            </Button>
          </div>

          {errors.lines?.message ? (
            <ErrorMessage>{errors.lines.message}</ErrorMessage>
          ) : null}

          {fields.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-text-muted">
              No lines yet. Add at least one line before submitting for approval.
            </div>
          ) : (
            <div className="space-y-4">
              {fields.map((field, index) => {
                const lineErrors = errors.lines?.[index];
                const line = watchedLines[index];
                const calculated = calculation?.lines[index];
                const selectedProductId = line?.productId ?? '';
                return (
                  <div key={field.id} className="rounded-md border border-border p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-medium">Line {index + 1}</p>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-text-muted">
                          Line total:{' '}
                          <span className="tabular-nums text-text">
                            {calculated ? Format.inr(calculated.lineTotal) : '-'}
                          </span>
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => remove(index)}
                          aria-label={`Remove line ${index + 1}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Remove
                        </Button>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
                      <Field
                        label="Product or service"
                        htmlFor={`line-product-${index}`}
                        className="lg:col-span-3"
                      >
                        <select
                          id={`line-product-${index}`}
                          className={inputClass}
                          value={selectedProductId}
                          onChange={(event) => applyProduct(index, event.target.value)}
                        >
                          <option value="">Custom / free text</option>
                          {selectedProductId &&
                          !products.some(
                            (product) => String(product.id) === selectedProductId,
                          ) ? (
                            <option value={selectedProductId}>
                              Product #{selectedProductId}
                            </option>
                          ) : null}
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field
                        label="Description"
                        htmlFor={`line-description-${index}`}
                        error={lineErrors?.description?.message}
                        className="lg:col-span-4"
                      >
                        <input
                          id={`line-description-${index}`}
                          className={inputClass}
                          {...register(`lines.${index}.description`)}
                        />
                      </Field>

                      <Field
                        label="HSN/SAC"
                        htmlFor={`line-hsn-${index}`}
                        error={lineErrors?.hsnSac?.message}
                        className="lg:col-span-2"
                      >
                        <input
                          id={`line-hsn-${index}`}
                          className={inputClass}
                          {...register(`lines.${index}.hsnSac`)}
                        />
                      </Field>

                      <Field
                        label="Quantity"
                        htmlFor={`line-qty-${index}`}
                        error={lineErrors?.quantity?.message}
                        className="lg:col-span-1"
                      >
                        <input
                          id={`line-qty-${index}`}
                          inputMode="decimal"
                          className={inputClass}
                          {...register(`lines.${index}.quantity`)}
                        />
                      </Field>

                      <Field
                        label="Unit"
                        htmlFor={`line-unit-${index}`}
                        error={lineErrors?.unit?.message}
                        className="lg:col-span-2"
                      >
                        <select
                          id={`line-unit-${index}`}
                          className={inputClass}
                          {...register(`lines.${index}.unit`)}
                        >
                          {PRODUCT_UNITS.map((unit) => (
                            <option key={unit} value={unit}>
                              {unit}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field
                        label="Unit price (₹)"
                        htmlFor={`line-price-${index}`}
                        error={lineErrors?.unitPrice?.message}
                        className="lg:col-span-3"
                      >
                        <input
                          id={`line-price-${index}`}
                          inputMode="decimal"
                          placeholder="0.00"
                          className={inputClass}
                          {...register(`lines.${index}.unitPrice`)}
                        />
                      </Field>

                      <Field
                        label="GST rate (%)"
                        htmlFor={`line-gst-${index}`}
                        error={lineErrors?.gstRate?.message}
                        className="lg:col-span-2"
                      >
                        <select
                          id={`line-gst-${index}`}
                          className={inputClass}
                          {...register(`lines.${index}.gstRate`)}
                        >
                          {GST_RATES.map((rate) => (
                            <option key={rate} value={rate}>
                              {rate}%
                            </option>
                          ))}
                        </select>
                      </Field>

                      <div className="lg:col-span-7">
                        {calculated ? (
                          <p className="pt-6 text-xs text-text-muted tabular-nums">
                            Taxable {Format.inr(calculated.taxableAmount)} · CGST{' '}
                            {Format.inr(calculated.cgst)} · SGST{' '}
                            {Format.inr(calculated.sgst)} · IGST{' '}
                            {Format.inr(calculated.igst)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="space-y-4 lg:col-span-2">
            <h2 className="text-lg font-semibold">Terms and notes</h2>
            <Field
              label="Terms and conditions"
              htmlFor="quotation-terms"
              error={errors.terms?.message}
            >
              <textarea
                id="quotation-terms"
                className={textareaClass}
                rows={5}
                {...register('terms')}
              />
            </Field>
            <Field label="Notes" htmlFor="quotation-notes" error={errors.notes?.message}>
              <textarea
                id="quotation-notes"
                className={textareaClass}
                rows={3}
                {...register('notes')}
              />
            </Field>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Totals</h2>
            {calculation ? (
              <dl className="space-y-2 text-sm tabular-nums">
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">Subtotal</dt>
                  <dd>{Format.inr(calculation.subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">CGST</dt>
                  <dd>{Format.inr(calculation.cgstTotal)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">SGST</dt>
                  <dd>{Format.inr(calculation.sgstTotal)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">IGST</dt>
                  <dd>{Format.inr(calculation.igstTotal)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">Round off</dt>
                  <dd>{Format.inr(calculation.roundOff)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold">
                  <dt>Grand total</dt>
                  <dd>{Format.inr(calculation.grandTotal)}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-text-muted">
                Enter valid quantities and prices to preview totals.
              </p>
            )}
            <p className="text-xs text-text-muted">
              Totals update live. The server recalculates and stores the final amounts on
              save.
            </p>
          </Card>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link
            to={
              isEdit && quotationId !== null
                ? `/quotations/${quotationId}`
                : '/quotations'
            }
            className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-bg px-4 text-sm font-medium text-text hover:bg-primary-50"
          >
            Cancel
          </Link>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving...' : 'Save draft'}
          </Button>
        </div>
      </form>

      <Dialog
        open={blocker.state === 'blocked'}
        title="Unsaved changes"
        onClose={() => blocker.reset?.()}
      >
        <p className="text-sm text-text-muted">
          You have unsaved changes. If you leave this page, your changes will be lost.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => blocker.reset?.()}>
            Stay on page
          </Button>
          <Button variant="primary" onClick={() => blocker.proceed?.()}>
            Leave page
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
