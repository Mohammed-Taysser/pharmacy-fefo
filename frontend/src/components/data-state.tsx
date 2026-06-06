import { AlertCircle } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

/**
 * Loading / error / empty state for a table body. Returns `null` once there is
 * data, so the caller renders its rows normally. Covers the error case that
 * previously rendered misleadingly as "empty".
 */
export function TableState({
  colSpan,
  isLoading,
  isError,
  error,
  isEmpty,
  emptyText = 'Nothing here yet.',
}: {
  colSpan: number;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  isEmpty: boolean;
  emptyText?: string;
}) {
  if (isLoading) {
    return (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={colSpan} className="py-6">
          <Skeleton className="h-6 w-full" />
        </TableCell>
      </TableRow>
    );
  }
  if (isError) {
    return (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={colSpan} className="py-8">
          <div className="flex items-center justify-center gap-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            {message(error)}
          </div>
        </TableCell>
      </TableRow>
    );
  }
  if (isEmpty) {
    return (
      <TableRow className="hover:bg-transparent">
        <TableCell
          colSpan={colSpan}
          className="py-8 text-center text-sm text-muted-foreground"
        >
          {emptyText}
        </TableCell>
      </TableRow>
    );
  }
  return null;
}
