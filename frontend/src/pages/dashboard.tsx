import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, Boxes, PackageX } from 'lucide-react';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';

export function DashboardPage() {
  const alerts = useQuery({
    queryKey: ['alerts-preview'],
    queryFn: api.alertsPreview,
  });
  const products = useQuery({
    queryKey: ['products', { page: 1 }],
    queryFn: () => api.listProducts({ page: 1 }),
  });

  const stats = [
    {
      label: 'Products',
      value: products.data?.total,
      icon: Boxes,
      to: '/products',
    },
    {
      label: 'Low stock',
      value: alerts.data?.lowStock.length,
      icon: PackageX,
      to: '/inventory?lowStock=true',
    },
    {
      label: 'Near expiry',
      value: alerts.data?.nearExpiry.length,
      icon: AlertTriangle,
      to: '/alerts',
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="At-a-glance stock health for your pharmacy."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, icon: Icon, to }) => (
          <Link key={label} to={to}>
            <Card className="transition-colors hover:bg-accent/40">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  {label}
                </CardTitle>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                {value === undefined ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <div className="text-3xl font-semibold">{value}</div>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Soonest expiring lots</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {alerts.isLoading && <Skeleton className="h-20 w-full" />}
          {alerts.data?.nearExpiry.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No lots nearing expiry. 🎉
            </p>
          )}
          {alerts.data?.nearExpiry.slice(0, 6).map((f) => (
            <div
              key={f.batchId}
              className="flex items-center justify-between border-b pb-2 text-sm last:border-0"
            >
              <div>
                <span className="font-medium">{f.productName}</span>{' '}
                <span className="text-muted-foreground">
                  · lot {f.batchNumber} · {f.quantityUnits} units
                </span>
              </div>
              <Badge variant={f.daysToExpiry <= 30 ? 'destructive' : 'warning'}>
                {formatDate(f.expiryDate)} · {f.daysToExpiry}d
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
