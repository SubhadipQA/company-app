import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Format, PRODUCT_TYPES, can } from '@company/shared';

import { Button } from '@/components/ui/button';
import {
  Badge,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  inputClass,
} from '@/components/ui/form';
import { useAuth } from '@/features/auth/AuthProvider';
import { ApiError, api, apiDownload } from '@/lib/api';
import type { Paginated, Product, Single } from '@/lib/types';
import { ProductFormDialog } from '../components/ProductFormDialog';

function errorMessage(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'Something went wrong';
}

export function ProductsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [isActive, setIsActive] = useState('');
  const [sort, setSort] = useState('name');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const canManage = user ? can(user.role, 'products.manage') : false;
  const canExport = user ? can(user.role, 'exports.sales') : false;

  const filterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (type) params.set('type', type);
    if (isActive) params.set('isActive', isActive);
    if (sort) params.set('sort', sort);
    return params;
  }, [q, type, isActive, sort]);

  const query = useMemo(() => {
    const params = new URLSearchParams(filterParams);
    params.set('page', String(page));
    params.set('pageSize', '25');
    return params.toString();
  }, [filterParams, page]);

  const productsQuery = useQuery({
    queryKey: ['products', query],
    queryFn: () => api.get<Paginated<Product>>(`/api/products?${query}`),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['products'] });

  const activeMutation = useMutation({
    mutationFn: async ({ product, active }: { product: Product; active: boolean }) =>
      api.post<Single<Product>>(
        `/api/products/${product.id}/${active ? 'activate' : 'deactivate'}`,
      ),
    onSuccess: async (_response, variables) => {
      toast.success(variables.active ? 'Product activated' : 'Product deactivated');
      await refresh();
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (product: Product) =>
      api.delete<Single<Product>>(`/api/products/${product.id}`),
    onSuccess: async () => {
      toast.success('Product deleted');
      await refresh();
    },
    onError: (cause) => toast.error(errorMessage(cause)),
  });

  const exportProducts = async () => {
    try {
      const blob = await apiDownload(`/api/products/export.xlsx?${filterParams.toString()}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'products.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  };

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setDialogOpen(true);
  };

  const toggleActive = (product: Product) => {
    const nextActive = !product.isActive;
    const action = nextActive ? 'activate' : 'deactivate';
    if (window.confirm(`Are you sure you want to ${action} ${product.name}?`)) {
      activeMutation.mutate({ product, active: nextActive });
    }
  };

  const removeProduct = (product: Product) => {
    if (window.confirm(`Delete ${product.name}? This cannot be undone.`)) {
      deleteMutation.mutate(product);
    }
  };

  const products = productsQuery.data?.data ?? [];
  const total = productsQuery.data?.meta.total ?? 0;
  const pageSize = productsQuery.data?.meta.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products & services"
        description="Catalog used for quotations and invoices. Existing documents keep their own copy."
        actions={
          <>
            {canExport ? (
              <Button variant="secondary" onClick={exportProducts}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export to Excel
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New product
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            placeholder="Search name, SKU or HSN/SAC"
            className={inputClass}
            value={q}
            onChange={(event) => {
              setPage(1);
              setQ(event.target.value);
            }}
            aria-label="Search products"
          />
          <select
            className={inputClass}
            value={type}
            onChange={(event) => {
              setPage(1);
              setType(event.target.value);
            }}
            aria-label="Filter by product type"
          >
            <option value="">All types</option>
            {PRODUCT_TYPES.map((value) => (
              <option key={value} value={value}>
                {value === 'goods' ? 'Goods' : 'Service'}
              </option>
            ))}
          </select>
          <select
            className={inputClass}
            value={isActive}
            onChange={(event) => {
              setPage(1);
              setIsActive(event.target.value);
            }}
            aria-label="Filter by active status"
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <select
            className={inputClass}
            value={sort}
            onChange={(event) => {
              setPage(1);
              setSort(event.target.value);
            }}
            aria-label="Sort products"
          >
            <option value="name">Name A-Z</option>
            <option value="-name">Name Z-A</option>
            <option value="-createdAt">Newest first</option>
            <option value="-unitPrice">Highest price</option>
          </select>
        </div>
      </Card>

      <Card className="space-y-4">
        {productsQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-text-muted">Loading products...</p>
        ) : productsQuery.isError ? (
          <ErrorMessage>{errorMessage(productsQuery.error)}</ErrorMessage>
        ) : products.length === 0 ? (
          <EmptyState
            title="No products or services found"
            description="Adjust the filters or add a catalog item."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-primary-dark">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">SKU</th>
                  <th className="px-3 py-2 font-semibold">HSN/SAC</th>
                  <th className="px-3 py-2 font-semibold">Unit</th>
                  <th className="px-3 py-2 text-right font-semibold">Unit price</th>
                  <th className="px-3 py-2 text-right font-semibold">GST</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  {canManage ? (
                    <th className="px-3 py-2 text-right font-semibold">Actions</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium">
                      {product.name}
                      {product.description ? (
                        <p className="mt-0.5 max-w-xs truncate text-xs text-text-muted">
                          {product.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 text-text-muted">
                      {product.type === 'goods' ? 'Goods' : 'Service'}
                    </td>
                    <td className="px-3 py-3 text-text-muted">{product.sku ?? '-'}</td>
                    <td className="px-3 py-3 text-text-muted">{product.hsnSac || '-'}</td>
                    <td className="px-3 py-3 text-text-muted">{product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {Format.inr(product.unitPrice)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.gstRate}%</td>
                    <td className="px-3 py-3">
                      <Badge variant={product.isActive ? 'success' : 'grey'}>
                        {product.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    {canManage ? (
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(product)}>
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleActive(product)}
                          >
                            {product.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => removeProduct(product)}>
                            Delete
                          </Button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-text-muted">
          <span>
            {total} product{total === 1 ? '' : 's'}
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

      <ProductFormDialog
        open={dialogOpen}
        product={editing}
        onClose={() => setDialogOpen(false)}
      />
    </div>
  );
}
