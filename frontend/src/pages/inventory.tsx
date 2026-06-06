import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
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

export function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const lowStock = params.get('lowStock') === 'true';
  const nearExpiry = params.get('nearExpiry') === 'true';

  const inventory = useQuery({
    queryKey: ['inventory', { lowStock, nearExpiry }],
    queryFn: () => api.getInventory({ lowStock, nearExpiry, page: 1 }),
  });

  const toggle = (key: string, value: boolean) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, 'true');
    else next.delete(key);
    setParams(next);
  };

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="On-hand quantities across active lots."
      />

      <div className="mb-4 flex gap-2">
        <Button
          variant={lowStock ? 'default' : 'outline'}
          size="sm"
          onClick={() => toggle('lowStock', !lowStock)}
        >
          Low stock
        </Button>
        <Button
          variant={nearExpiry ? 'default' : 'outline'}
          size="sm"
          onClick={() => toggle('nearExpiry', !nearExpiry)}
        >
          Near expiry
        </Button>
      </div>

      <div className="rounded-2xl border bg-card shadow-soft overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead className="text-right">On hand</TableHead>
              <TableHead className="text-right">Reorder pt</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {inventory.isLoading && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            )}
            {inventory.data?.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  Nothing to show.
                </TableCell>
              </TableRow>
            )}
            {inventory.data?.data.map((row) => {
              const low = row.onHand <= row.reorderPoint;
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    <Link
                      to={`/products/${row.id}`}
                      className="hover:underline"
                    >
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right">{row.onHand}</TableCell>
                  <TableCell className="text-right">
                    {row.reorderPoint}
                  </TableCell>
                  <TableCell>
                    <Badge variant={low ? 'destructive' : 'success'}>
                      {low ? 'Low' : 'OK'}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
