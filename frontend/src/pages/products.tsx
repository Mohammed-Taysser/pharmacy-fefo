import { useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Package, Plus } from 'lucide-react';

import { TableState } from '@/components/data-state';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PRODUCT_FORMS, type ProductForm } from '@/lib/types';

export function ProductsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const products = useQuery({
    queryKey: ['products', { q, page }],
    queryFn: () => api.listProducts({ q, page }),
    placeholderData: keepPreviousData,
  });

  const canManage = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  return (
    <div>
      <PageHeader
        icon={Package}
        title="Products"
        description="Your catalog of dispensable items."
        action={canManage ? <CreateProductDialog /> : undefined}
      />

      <div className="mb-4 max-w-xs">
        <Input
          placeholder="Search name, brand, barcode…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="rounded-2xl border bg-card shadow-soft overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Form</TableHead>
              <TableHead>Strength</TableHead>
              <TableHead className="text-right">Units / pack</TableHead>
              <TableHead className="text-right">Reorder pt</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              colSpan={6}
              isLoading={products.isLoading}
              isError={products.isError}
              error={products.error}
              isEmpty={(products.data?.data.length ?? 0) === 0}
              emptyText="No products yet."
            />
            {products.data?.data.map((p) => (
              <TableRow
                key={p.id}
                className="cursor-pointer"
                onClick={() => navigate(`/products/${p.id}`)}
              >
                <TableCell className="font-medium">
                  {p.name}
                  {p.brand && (
                    <span className="text-muted-foreground"> · {p.brand}</span>
                  )}
                </TableCell>
                <TableCell>{p.form}</TableCell>
                <TableCell>{p.strength ?? '—'}</TableCell>
                <TableCell className="text-right">{p.unitsPerPack}</TableCell>
                <TableCell className="text-right">{p.reorderPoint}</TableCell>
                <TableCell>
                  <Badge variant={p.isActive ? 'success' : 'secondary'}>
                    {p.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {products.data && (
        <Pagination
          page={products.data.page}
          limit={products.data.limit}
          total={products.data.total}
          onPage={setPage}
        />
      )}
    </div>
  );
}

function CreateProductDialog() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    form: 'TABLET' as ProductForm,
    strength: '',
    brand: '',
    unitsPerPack: '1',
    reorderPoint: '0',
  });

  const mutation = useMutation({
    mutationFn: () =>
      api.createProduct({
        name: form.name.trim(),
        form: form.form,
        strength: form.strength.trim() || undefined,
        brand: form.brand.trim() || undefined,
        unitsPerPack: Number(form.unitsPerPack),
        reorderPoint: Number(form.reorderPoint),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast({ title: 'Product created' });
      setOpen(false);
      setForm({
        name: '',
        form: 'TABLET',
        strength: '',
        brand: '',
        unitsPerPack: '1',
        reorderPoint: '0',
      });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Could not create product',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> New product
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New product</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Form</Label>
              <Select
                value={form.form}
                onValueChange={(v) =>
                  setForm({ ...form, form: v as ProductForm })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_FORMS.map((f) => (
                    <SelectItem key={f} value={f}>
                      {f}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="strength">Strength</Label>
              <Input
                id="strength"
                placeholder="500mg"
                value={form.strength}
                onChange={(e) => setForm({ ...form, strength: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="unitsPerPack">Units per pack</Label>
              <Input
                id="unitsPerPack"
                type="number"
                min={1}
                value={form.unitsPerPack}
                onChange={(e) =>
                  setForm({ ...form, unitsPerPack: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reorderPoint">Reorder point</Label>
              <Input
                id="reorderPoint"
                type="number"
                min={0}
                value={form.reorderPoint}
                onChange={(e) =>
                  setForm({ ...form, reorderPoint: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating…' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
