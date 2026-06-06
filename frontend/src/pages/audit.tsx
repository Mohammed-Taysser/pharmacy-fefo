import { useQuery } from '@tanstack/react-query';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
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

export function AuditPage() {
  const audit = useQuery({
    queryKey: ['audit'],
    queryFn: () => api.getAudit({ page: 1 }),
  });

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Append-only record of every change."
      />

      <div className="rounded-2xl border bg-card shadow-soft overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Actor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {audit.isLoading && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            )}
            {audit.data?.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  No audit entries.
                </TableCell>
              </TableRow>
            )}
            {audit.data?.data.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(entry.createdAt)}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{entry.action}</Badge>
                </TableCell>
                <TableCell>
                  {entry.entityType}
                  <span className="text-muted-foreground">
                    {' '}
                    · {entry.entityId.slice(0, 8)}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {entry.actorUserId ? entry.actorUserId.slice(0, 8) : 'system'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
