import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  PackagePlus,
  Pencil,
  Pill,
  Trash2,
} from 'lucide-react';

import { TableState } from '@/components/data-state';
import { PageHeader } from '@/components/page-header';
import { Badge, type BadgeProps } from '@/components/ui/badge';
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
import { Switch } from '@/components/ui/switch';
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
import { formatDate } from '@/lib/format';
import type { Batch, BatchStatus, ProductDetail } from '@/lib/types';

const STATUS_VARIANT: Record<BatchStatus, BadgeProps['variant']> = {
  ACTIVE: 'success',
  QUARANTINED: 'warning',
  DEPLETED: 'secondary',
};

export function ProductDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const product = useQuery({
    queryKey: ['product', id],
    queryFn: () => api.getProduct(id),
  });
  const batches = useQuery({
    queryKey: ['batches', id],
    queryFn: () => api.listBatches(id),
  });

  const canWriteOff = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  if (product.isError) {
    return (
      <div className="space-y-4">
        <Link
          to="/products"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Products
        </Link>
        <div className="flex items-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          {product.error instanceof Error
            ? product.error.message
            : 'Could not load this product.'}
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/products"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Products
      </Link>
      <PageHeader
        icon={Pill}
        title={product.data?.name ?? 'Product'}
        description={
          product.data
            ? `${product.data.form}${product.data.strength ? ` · ${product.data.strength}` : ''} · ${product.data.unitsPerPack} units/pack`
            : undefined
        }
        action={
          product.data && (
            <div className="flex items-center gap-2">
              {canWriteOff && <EditProductDialog product={product.data} />}
              <ReceiveDialog productId={id} />
              <DispenseDialog productId={id} />
            </div>
          )
        }
      />

      <div className="mb-6 flex gap-4">
        <div className="rounded-2xl border bg-card shadow-soft overflow-hidden px-4 py-3">
          <div className="text-xs text-muted-foreground">On hand</div>
          <div className="text-2xl font-semibold">
            {product.data ? product.data.onHand : '—'}
          </div>
        </div>
        <div className="rounded-2xl border bg-card shadow-soft overflow-hidden px-4 py-3">
          <div className="text-xs text-muted-foreground">Reorder point</div>
          <div className="text-2xl font-semibold">
            {product.data?.reorderPoint ?? '—'}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border bg-card shadow-soft overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Lot</TableHead>
              <TableHead>Expiry</TableHead>
              <TableHead className="text-right">Quantity</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Status</TableHead>
              {canWriteOff && <TableHead />}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              colSpan={canWriteOff ? 6 : 5}
              isLoading={batches.isLoading}
              isError={batches.isError}
              error={batches.error}
              isEmpty={(batches.data?.length ?? 0) === 0}
              emptyText="No lots received yet."
            />
            {batches.data?.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.batchNumber}</TableCell>
                <TableCell>{formatDate(b.expiryDate)}</TableCell>
                <TableCell className="text-right">{b.quantityUnits}</TableCell>
                <TableCell>{b.supplierName ?? '—'}</TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[b.status]}>{b.status}</Badge>
                </TableCell>
                {canWriteOff && (
                  <TableCell className="text-right">
                    {b.status !== 'DEPLETED' && (
                      <WriteOffDialog productId={id} batch={b} />
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function useRefresh(productId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['product', productId] });
    void qc.invalidateQueries({ queryKey: ['batches', productId] });
  };
}

function ReceiveDialog({ productId }: { productId: string }) {
  const { toast } = useToast();
  const refresh = useRefresh(productId);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    batchNumber: '',
    expiryDate: '',
    quantity: '',
    unit: 'PACK' as 'UNIT' | 'PACK',
    supplierName: '',
  });

  const mutation = useMutation({
    mutationFn: () =>
      api.receiveBatch(productId, {
        batchNumber: form.batchNumber.trim(),
        expiryDate: form.expiryDate,
        quantity: Number(form.quantity),
        unit: form.unit,
        supplierName: form.supplierName.trim() || undefined,
      }),
    onSuccess: () => {
      refresh();
      toast({ title: 'Stock received' });
      setOpen(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Receive failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <PackagePlus className="h-4 w-4" /> Receive
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Receive stock</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="batchNumber">Lot number</Label>
            <Input
              id="batchNumber"
              value={form.batchNumber}
              onChange={(e) =>
                setForm({ ...form, batchNumber: e.target.value })
              }
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="expiryDate">Expiry date</Label>
              <Input
                id="expiryDate"
                type="date"
                value={form.expiryDate}
                onChange={(e) =>
                  setForm({ ...form, expiryDate: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="supplierName">Supplier</Label>
              <Input
                id="supplierName"
                value={form.supplierName}
                onChange={(e) =>
                  setForm({ ...form, supplierName: e.target.value })
                }
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="quantity">Quantity</Label>
              <Input
                id="quantity"
                type="number"
                min={1}
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Unit</Label>
              <div className="flex gap-2">
                {(['PACK', 'UNIT'] as const).map((u) => (
                  <Button
                    key={u}
                    type="button"
                    variant={form.unit === u ? 'default' : 'outline'}
                    className="flex-1"
                    onClick={() => setForm({ ...form, unit: u })}
                  >
                    {u}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Receiving…' : 'Receive'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DispenseDialog({ productId }: { productId: string }) {
  const { toast } = useToast();
  const refresh = useRefresh(productId);
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'UNIT' | 'PACK'>('UNIT');

  const mutation = useMutation({
    mutationFn: () =>
      api.dispense({ productId, quantity: Number(quantity), unit }),
    onSuccess: (result) => {
      refresh();
      toast({
        title: `Dispensed ${result.requestedUnits} units`,
        description: `${result.allocations.length} lot(s) used (FEFO).`,
      });
      setOpen(false);
      setQuantity('');
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Dispense failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Pill className="h-4 w-4" /> Dispense
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dispense (FEFO)</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="dispenseQty">Quantity</Label>
              <Input
                id="dispenseQty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Unit</Label>
              <div className="flex gap-2">
                {(['UNIT', 'PACK'] as const).map((u) => (
                  <Button
                    key={u}
                    type="button"
                    variant={unit === u ? 'default' : 'outline'}
                    className="flex-1"
                    onClick={() => setUnit(u)}
                  >
                    {u}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Dispensing…' : 'Dispense'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function WriteOffDialog({
  productId,
  batch,
}: {
  productId: string;
  batch: Batch;
}) {
  const { toast } = useToast();
  const refresh = useRefresh(productId);
  const [open, setOpen] = useState(false);
  const [quantityUnits, setQuantityUnits] = useState('');
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.writeOff({
        batchId: batch.id,
        quantityUnits: Number(quantityUnits),
        reason: reason.trim(),
      }),
    onSuccess: () => {
      refresh();
      toast({ title: 'Stock written off' });
      setOpen(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Write-off failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Write off">
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Write off lot {batch.batchNumber}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="woQty">Quantity (max {batch.quantityUnits})</Label>
            <Input
              id="woQty"
              type="number"
              min={1}
              max={batch.quantityUnits}
              value={quantityUnits}
              onChange={(e) => setQuantityUnits(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="woReason">Reason</Label>
            <Input
              id="woReason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Damaged / expired"
              required
            />
          </div>
          <DialogFooter>
            <Button
              type="submit"
              variant="destructive"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? 'Writing off…' : 'Write off'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditProductDialog({ product }: { product: ProductDetail }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: product.name,
    brand: product.brand ?? '',
    strength: product.strength ?? '',
    reorderPoint: String(product.reorderPoint),
    isActive: product.isActive,
  });

  const mutation = useMutation({
    mutationFn: () =>
      api.updateProduct(product.id, {
        name: form.name.trim(),
        brand: form.brand.trim() || undefined,
        strength: form.strength.trim() || undefined,
        reorderPoint: Number(form.reorderPoint),
        isActive: form.isActive,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['product', product.id] });
      void qc.invalidateQueries({ queryKey: ['products'] });
      toast({ title: 'Product updated' });
      setOpen(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" title="Edit product">
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit product</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="editName">Name</Label>
            <Input
              id="editName"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="editBrand">Brand</Label>
              <Input
                id="editBrand"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editStrength">Strength</Label>
              <Input
                id="editStrength"
                value={form.strength}
                onChange={(e) => setForm({ ...form, strength: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="editReorder">Reorder point</Label>
            <Input
              id="editReorder"
              type="number"
              min={0}
              value={form.reorderPoint}
              onChange={(e) =>
                setForm({ ...form, reorderPoint: e.target.value })
              }
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <div className="text-sm font-medium">Active</div>
              <div className="text-xs text-muted-foreground">
                Inactive products cannot be dispensed.
              </div>
            </div>
            <Switch
              checked={form.isActive}
              onCheckedChange={(isActive) => setForm({ ...form, isActive })}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
