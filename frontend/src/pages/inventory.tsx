import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Boxes } from 'lucide-react';

import { TableState } from '@/components/data-state';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  const [page, setPage] = useState(1);
  const lowStock = params.get('lowStock') === 'true';
  const nearExpiry = params.get('nearExpiry') === 'true';

  const inventory = useQuery({
    queryKey: ['inventory', { lowStock, nearExpiry, page }],
    queryFn: () => api.getInventory({ lowStock, nearExpiry, page }),
    placeholderData: keepPreviousData,
  });
  const rows = inventory.data?.data ?? [];

  const toggle = (key: string, value: boolean) => {
    setPage(1);
    const next = new URLSearchParams(params);
    if (value) next.set(key, 'true');
    else next.delete(key);
    setParams(next);
  };

  return (
    <div>
      <PageHeader
        icon={Boxes}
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

      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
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
            <TableState
              colSpan={4}
              isLoading={inventory.isLoading}
              isError={inventory.isError}
              error={inventory.error}
              isEmpty={rows.length === 0}
              emptyText="Nothing to show."
            />
            {rows.map((row) => {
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
                  <TableCell className="text-right tabular">
                    {row.onHand}
                  </TableCell>
                  <TableCell className="text-right tabular">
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
      {inventory.data && (
        <Pagination
          page={inventory.data.page}
          limit={inventory.data.limit}
          total={inventory.data.total}
          onPage={setPage}
        />
      )}
    </div>
  );
}
