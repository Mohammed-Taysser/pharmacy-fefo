import { useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { Bell } from 'lucide-react';

import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';

export function AlertsPage() {
  const qc = useQueryClient();
  const alerts = useQuery({
    queryKey: ['alerts-preview'],
    queryFn: api.alertsPreview,
  });
  const [page, setPage] = useState(1);
  const notifications = useQuery({
    queryKey: ['notifications', { page }],
    queryFn: () => api.listNotifications({ page }),
    placeholderData: keepPreviousData,
  });

  const markAll = useMutation({
    mutationFn: api.markAllNotificationsRead,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markOne = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <div>
      <PageHeader
        icon={Bell}
        title="Alerts"
        description="Expiry & low-stock findings, and your notifications."
      />

      <Tabs defaultValue="findings">
        <TabsList>
          <TabsTrigger value="findings">Findings</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
        </TabsList>

        <TabsContent value="findings" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Near expiry</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {alerts.isLoading && <Skeleton className="h-16 w-full" />}
              {alerts.data?.nearExpiry.length === 0 && (
                <p className="text-sm text-muted-foreground">None.</p>
              )}
              {alerts.data?.nearExpiry.map((f) => (
                <div
                  key={f.batchId}
                  className="flex items-center justify-between border-b pb-2 text-sm last:border-0"
                >
                  <span>
                    <span className="font-medium">{f.productName}</span> · lot{' '}
                    {f.batchNumber} · {f.quantityUnits} units
                  </span>
                  <Badge
                    variant={f.daysToExpiry <= 30 ? 'destructive' : 'warning'}
                  >
                    {formatDate(f.expiryDate)} · {f.daysToExpiry}d
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Low stock</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {alerts.data?.lowStock.length === 0 && (
                <p className="text-sm text-muted-foreground">None.</p>
              )}
              {alerts.data?.lowStock.map((f) => (
                <div
                  key={f.productId}
                  className="flex items-center justify-between border-b pb-2 text-sm last:border-0"
                >
                  <span className="font-medium">{f.productName}</span>
                  <span className="text-muted-foreground">
                    {f.onHand} on hand · reorder {f.reorderPoint}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Notifications</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => markAll.mutate()}
                disabled={markAll.isPending}
              >
                Mark all read
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {notifications.isLoading && <Skeleton className="h-16 w-full" />}
              {notifications.data?.data.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No notifications.
                </p>
              )}
              {notifications.data?.data.map((n) => (
                <button
                  key={n.id}
                  onClick={() => !n.readAt && markOne.mutate(n.id)}
                  className="flex w-full items-center justify-between border-b pb-2 text-left text-sm last:border-0"
                >
                  <span>
                    {!n.readAt && (
                      <span className="mr-2 inline-block h-2 w-2 rounded-full bg-primary align-middle" />
                    )}
                    <span className="font-medium">{n.title}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(n.createdAt)}
                  </span>
                </button>
              ))}
              {notifications.data && (
                <Pagination
                  page={notifications.data.page}
                  limit={notifications.data.limit}
                  total={notifications.data.total}
                  onPage={setPage}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
