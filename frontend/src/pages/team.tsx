import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Users } from 'lucide-react';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { Role } from '@/lib/types';

export function TeamPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const users = useQuery({ queryKey: ['users'], queryFn: api.listUsers });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, string> }) =>
      api.updateUser(id, body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['users'] }),
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <div>
      <PageHeader
        icon={Users}
        title="Team"
        description="Manage users and invitations."
        action={<InviteDialog />}
      />

      <div className="rounded-2xl border bg-card shadow-soft overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.isLoading && (
              <TableRow>
                <TableCell colSpan={6}>
                  <Skeleton className="h-8 w-full" />
                </TableCell>
              </TableRow>
            )}
            {users.data?.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.fullName}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>
                  <Select
                    value={u.role}
                    onValueChange={(role) =>
                      update.mutate({ id: u.id, body: { role } })
                    }
                  >
                    <SelectTrigger className="h-8 w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(['ADMIN', 'MANAGER', 'PHARMACIST'] as Role[]).map(
                        (r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        )
                      )}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={u.status === 'ACTIVE' ? 'success' : 'secondary'}
                  >
                    {u.status}
                  </Badge>
                </TableCell>
                <TableCell>{formatDate(u.createdAt)}</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      update.mutate({
                        id: u.id,
                        body: {
                          status:
                            u.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED',
                        },
                      })
                    }
                  >
                    {u.status === 'DISABLED' ? 'Enable' : 'Disable'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function InviteDialog() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('PHARMACIST');

  const mutation = useMutation({
    mutationFn: () => api.createInvite({ email: email.trim(), role }),
    onSuccess: (invite) => {
      const url = `${window.location.origin}/invites/accept?token=${invite.token}`;
      void navigator.clipboard?.writeText(url);
      toast({
        title: 'Invite link copied',
        description: 'Share it with the new user so they can join.',
      });
      setOpen(false);
      setEmail('');
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Invite failed',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="h-4 w-4" /> Invite
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a user</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="inviteEmail">Email</Label>
            <Input
              id="inviteEmail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(['MANAGER', 'PHARMACIST'] as Role[]).map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Inviting…' : 'Create invite'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
