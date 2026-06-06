import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { PageHeader } from '@/components/page-header';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { MovementType } from '@/lib/types';

const TYPE_VARIANT: Record<MovementType, BadgeProps['variant']> = {
  RECEIVE: 'success',
  DISPENSE: 'default',
  WRITE_OFF: 'destructive',
};

const TYPES: (MovementType | 'ALL')[] = [
  'ALL',
  'RECEIVE',
  'DISPENSE',
  'WRITE_OFF',
];

export function MovementsPage() {
  const [type, setType] = useState<MovementType | 'ALL'>('ALL');

  const movements = useQuery({
    queryKey: ['movements', { type }],
    queryFn: () =>
      api.getMovements({ type: type === 'ALL' ? undefined : type, page: 1 }),
  });
  const products = useQuery({
    queryKey: ['products', { page: 1, all: true }],
    queryFn: () => api.listProducts({ page: 1 }),
  });
  const nameById = new Map(products.data?.data.map((p) => [p.id, p.name]));

  return (
    <div>
      <PageHeader title="Movements" description="The immutable stock ledger." />

      <div className="mb-4 flex gap-2">
        {TYPES.map((t) => (
          <Button
            key={t}
            variant={type === t ? 'default' : 'outline'}
            size="sm"
            onClick={() => setType(t)}
          >
            {t}
          </Button>
        ))}
      </div>

      <div className="rounded-2xl border bg-card shadow-soft overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead>Reason</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {movements.isLoading && (
              <TableRow>
                <TableCell colSpan={5}>
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            )}
            {movements.data?.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No movements yet.
                </TableCell>
              </TableRow>
            )}
            {movements.data?.data.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(m.createdAt)}
                </TableCell>
                <TableCell>
                  <Badge variant={TYPE_VARIANT[m.type]}>{m.type}</Badge>
                </TableCell>
                <TableCell>
                  {nameById.get(m.productId) ?? m.productId.slice(0, 8)}
                </TableCell>
                <TableCell className="text-right">{m.quantityUnits}</TableCell>
                <TableCell className="text-muted-foreground">
                  {m.reason ?? '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
