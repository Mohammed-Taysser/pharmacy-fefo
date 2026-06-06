import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { ApiError, api } from '@/lib/api';

export function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const [thresholds, setThresholds] = useState('');
  const [digestSendHour, setDigestSendHour] = useState('8');
  const [timezone, setTimezone] = useState('UTC');
  const [lowStockEnabled, setLowStockEnabled] = useState(true);
  const [autoQuarantineExpired, setAutoQuarantineExpired] = useState(true);

  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    setThresholds(s.nearExpiryThresholdsDays.join(', '));
    setDigestSendHour(String(s.digestSendHour));
    setTimezone(s.timezone);
    setLowStockEnabled(s.lowStockEnabled);
    setAutoQuarantineExpired(s.autoQuarantineExpired);
  }, [settings.data]);

  const mutation = useMutation({
    mutationFn: () =>
      api.updateSettings({
        nearExpiryThresholdsDays: thresholds
          .split(',')
          .map((n) => Number(n.trim()))
          .filter((n) => Number.isInteger(n) && n > 0),
        digestSendHour: Number(digestSendHour),
        timezone: timezone.trim(),
        lowStockEnabled,
        autoQuarantineExpired,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings'] });
      toast({ title: 'Settings saved' });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Could not save settings',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <div>
      <PageHeader
        icon={SlidersHorizontal}
        title="Settings"
        description="Tenant-wide alert and expiry behaviour."
      />

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Alerts &amp; expiry</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
            className="space-y-5"
          >
            <div className="space-y-2">
              <Label htmlFor="thresholds">Near-expiry windows (days)</Label>
              <Input
                id="thresholds"
                value={thresholds}
                onChange={(e) => setThresholds(e.target.value)}
                placeholder="90, 60, 30"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="digestHour">Digest hour (0–23)</Label>
                <Input
                  id="digestHour"
                  type="number"
                  min={0}
                  max={23}
                  value={digestSendHour}
                  onChange={(e) => setDigestSendHour(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="timezone">Timezone (IANA)</Label>
                <Input
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Africa/Cairo"
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">Low-stock alerts</div>
                <div className="text-xs text-muted-foreground">
                  Include low-stock findings in the daily digest.
                </div>
              </div>
              <Switch
                checked={lowStockEnabled}
                onCheckedChange={setLowStockEnabled}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">
                  Auto-quarantine expired
                </div>
                <div className="text-xs text-muted-foreground">
                  Move expired lots out of dispensable stock daily.
                </div>
              </div>
              <Switch
                checked={autoQuarantineExpired}
                onCheckedChange={setAutoQuarantineExpired}
              />
            </div>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save settings'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
