import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Boxes, CalendarClock, PackageX } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { user } = useAuth();
  const alerts = useQuery({
    queryKey: ['alerts-preview'],
    queryFn: api.alertsPreview,
  });
  const products = useQuery({
    queryKey: ['products', { page: 1 }],
    queryFn: () => api.listProducts({ page: 1 }),
  });

  const nearCount = alerts.data?.nearExpiry.length;
  const lowCount = alerts.data?.lowStock.length;

  const stats = [
    {
      label: 'Products',
      value: products.data?.total,
      icon: Boxes,
      to: '/products',
      tint: 'from-primary/10 to-primary/0 text-primary',
    },
    {
      label: 'Low stock',
      value: lowCount,
      icon: PackageX,
      to: '/inventory?lowStock=true',
      tint: lowCount
        ? 'from-warning/20 to-warning/0 text-warning-foreground'
        : 'from-muted to-transparent text-muted-foreground',
    },
    {
      label: 'Near expiry',
      value: nearCount,
      icon: CalendarClock,
      to: '/alerts',
      tint: nearCount
        ? 'from-destructive/15 to-destructive/0 text-destructive'
        : 'from-muted to-transparent text-muted-foreground',
    },
  ];

  return (
    <div>
      <div className="relative mb-8 animate-rise overflow-hidden rounded-3xl border border-primary/20 bg-primary p-8 text-primary-foreground shadow-lifted">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(38rem 26rem at 100% -20%, hsl(152 62% 46% / 0.6), transparent 60%), radial-gradient(30rem 24rem at -10% 130%, hsl(36 92% 56% / 0.32), transparent 55%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full border border-primary-foreground/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute right-14 top-12 h-28 w-28 rounded-full border border-primary-foreground/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-4 bottom-0 h-40 w-40 translate-y-1/3 rounded-full bg-primary-foreground/5 blur-2xl"
        />
        <div className="relative">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-primary-foreground/70">
            {greeting()}
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight">
            {user?.fullName?.split(' ')[0]}&apos;s pharmacy
          </h1>
          <p className="mt-2 max-w-md text-sm text-primary-foreground/70">
            A live read on stock health, expiry risk and reorder needs.
          </p>
        </div>
      </div>

      <div className="stagger grid gap-4 sm:grid-cols-3">
        {stats.map(({ label, value, icon: Icon, to, tint }, i) => (
          <Link key={label} to={to} style={{ '--i': i } as React.CSSProperties}>
            <Card className="group relative overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-lifted">
              <div
                className={cn(
                  'pointer-events-none absolute inset-0 bg-gradient-to-br opacity-90',
                  tint
                )}
              />
              <CardContent className="relative flex items-start justify-between p-6">
                <div>
                  <div className="text-sm font-medium text-muted-foreground">
                    {label}
                  </div>
                  {value === undefined ? (
                    <Skeleton className="mt-2 h-10 w-16" />
                  ) : (
                    <div className="mt-1 font-display text-4xl font-semibold tabular">
                      {value}
                    </div>
                  )}
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-background/70 ring-1 ring-border/60">
                  <Icon className="h-5 w-5" />
                </span>
              </CardContent>
              <ArrowUpRight className="absolute right-4 top-4 h-4 w-4 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground" />
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardContent className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                Soonest expiring lots
              </h2>
              <Link
                to="/alerts"
                className="text-sm font-medium text-primary hover:underline"
              >
                View all
              </Link>
            </div>
            {alerts.isLoading && <Skeleton className="h-40 w-full" />}
            {alerts.data?.nearExpiry.length === 0 && (
              <EmptyLine text="Nothing nearing expiry — you're in great shape." />
            )}
            <div className="space-y-3">
              {alerts.data?.nearExpiry.slice(0, 6).map((f) => (
                <div
                  key={f.batchId}
                  className="flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {f.productName}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      lot <span className="font-mono">{f.batchNumber}</span> ·{' '}
                      {f.quantityUnits} units
                    </div>
                  </div>
                  <Badge
                    variant={f.daysToExpiry <= 30 ? 'destructive' : 'warning'}
                  >
                    {formatDate(f.expiryDate)} · {f.daysToExpiry}d
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="p-6">
            <h2 className="mb-4 font-display text-lg font-semibold">
              Low on stock
            </h2>
            {alerts.isLoading && <Skeleton className="h-40 w-full" />}
            {alerts.data?.lowStock.length === 0 && (
              <EmptyLine text="No products below reorder point." />
            )}
            <div className="space-y-3">
              {alerts.data?.lowStock.slice(0, 6).map((f) => (
                <Link
                  key={f.productId}
                  to={`/products/${f.productId}`}
                  className="flex items-center justify-between gap-4 rounded-lg px-2 py-1 -mx-2 hover:bg-accent/50"
                >
                  <span className="truncate text-sm font-medium">
                    {f.productName}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular">
                    {f.onHand}/{f.reorderPoint}
                  </span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <p className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}
