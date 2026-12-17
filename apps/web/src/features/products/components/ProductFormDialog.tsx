import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import {
  GST_RATES,
  PRODUCT_TYPES,
  PRODUCT_UNITS,
  type ProductType,
  type ProductUnit,
} from '@company/shared';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorMessage, Field, inputClass, textareaClass } from '@/components/ui/form';
import { ApiError, api } from '@/lib/api';
import type { Product, Single } from '@/lib/types';

interface ProductFormState {
  name: string;
  type: ProductType;
  sku: string;
  hsnSac: string;
  unit: ProductUnit;
  unitPrice: string;
  gstRate: string;
  description: string;
}

const emptyForm: ProductFormState = {
  name: '',
  type: 'goods',
  sku: '',
  hsnSac: '',
  unit: 'nos',
  unitPrice: '',
  gstRate: '18',
  description: '',
};

function toForm(product: Product): ProductFormState {
  return {
    name: product.name,
    type: product.type,
    sku: product.sku ?? '',
    hsnSac: product.hsnSac,
    unit: product.unit,
    unitPrice: product.unitPrice,
    gstRate: String(product.gstRate),
    description: product.description,
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

export function ProductFormDialog({
  open,
  product,
  onClose,
}: {
  open: boolean;
  product?: Product | null | undefined;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(product ? toForm(product) : emptyForm);
    setFormError(null);
  }, [open, product]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        type: form.type,
        sku: form.sku.trim() ? form.sku.trim() : null,
        hsnSac: form.hsnSac,
        unit: form.unit,
        unitPrice: form.unitPrice,
        gstRate: Number(form.gstRate),
        description: form.description,
      };
      if (product) {
        return api.patch<Single<Product>>(`/api/products/${product.id}`, payload);
      }
      return api.post<Single<Product>>('/api/products', payload);
    },
    onSuccess: async () => {
      toast.success(product ? 'Product updated' : 'Product created');
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      onClose();
    },
    onError: (cause) => setFormError(errorMessage(cause)),
  });

  const update =
    <K extends keyof ProductFormState>(key: K) =>
    (value: ProductFormState[K]) =>
      setForm((current) => ({ ...current, [key]: value }));

  return (
    <Dialog
      open={open}
      title={product ? 'Edit product' : 'New product or service'}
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

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" htmlFor="product-name">
            <input
              id="product-name"
              className={inputClass}
              value={form.name}
              onChange={(event) => update('name')(event.target.value)}
              required
            />
          </Field>
          <Field label="Type" htmlFor="product-type">
            <select
              id="product-type"
              className={inputClass}
              value={form.type}
              onChange={(event) => update('type')(event.target.value as ProductType)}
            >
              {PRODUCT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === 'goods' ? 'Goods' : 'Service'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="SKU" htmlFor="product-sku" hint="Optional, must be unique">
            <input
              id="product-sku"
              className={inputClass}
              value={form.sku}
              onChange={(event) => update('sku')(event.target.value)}
            />
          </Field>
          <Field
            label="HSN/SAC"
            htmlFor="product-hsn"
            hint="Required when company is GST registered"
          >
            <input
              id="product-hsn"
              className={inputClass}
              value={form.hsnSac}
              onChange={(event) => update('hsnSac')(event.target.value)}
            />
          </Field>
          <Field label="Unit" htmlFor="product-unit">
            <select
              id="product-unit"
              className={inputClass}
              value={form.unit}
              onChange={(event) => update('unit')(event.target.value as ProductUnit)}
            >
              {PRODUCT_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit price (₹)" htmlFor="product-price">
            <input
              id="product-price"
              inputMode="decimal"
              className={inputClass}
              placeholder="0.00"
              value={form.unitPrice}
              onChange={(event) => update('unitPrice')(event.target.value)}
              required
            />
          </Field>
          <Field label="GST rate (%)" htmlFor="product-gst-rate">
            <select
              id="product-gst-rate"
              className={inputClass}
              value={form.gstRate}
              onChange={(event) => update('gstRate')(event.target.value)}
            >
              {GST_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}%
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Description" htmlFor="product-description">
          <textarea
            id="product-description"
            className={textareaClass}
            value={form.description}
            onChange={(event) => update('description')(event.target.value)}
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
