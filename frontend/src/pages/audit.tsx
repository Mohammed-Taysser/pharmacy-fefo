import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';

import { TableState } from '@/components/data-state';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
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
  const [page, setPage] = useState(1);
  const audit = useQuery({
    queryKey: ['audit', { page }],
    queryFn: () => api.getAudit({ page }),
    placeholderData: keepPreviousData,
  });
  const rows = audit.data?.data ?? [];

  return (
    <div>
      <PageHeader
        icon={ScrollText}
        title="Audit log"
        description="Append-only record of every change."
      />

      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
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
            <TableState
              colSpan={4}
              isLoading={audit.isLoading}
              isError={audit.isError}
              error={audit.error}
              isEmpty={rows.length === 0}
              emptyText="No audit entries."
            />
            {rows.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(entry.createdAt)}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{entry.action}</Badge>
                </TableCell>
                <TableCell>
                  {entry.entityType}
                  <span className="font-mono text-muted-foreground">
                    {' '}
                    · {entry.entityId.slice(0, 8)}
                  </span>
                </TableCell>
                <TableCell className="font-mono text-muted-foreground">
                  {entry.actorUserId ? entry.actorUserId.slice(0, 8) : 'system'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {audit.data && (
        <Pagination
          page={audit.data.page}
          limit={audit.data.limit}
          total={audit.data.total}
          onPage={setPage}
        />
      )}
    </div>
  );
}
