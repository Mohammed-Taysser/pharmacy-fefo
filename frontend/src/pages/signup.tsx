import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

import { AuthShell } from '@/components/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function SignupPage() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [form, setForm] = useState({
    pharmacyName: '',
    fullName: '',
    email: '',
    password: '',
  });
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const slug = await signup({
        pharmacyName: form.pharmacyName.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      toast({
        title: 'Pharmacy created',
        description: `Your sign-in handle is "${slug}".`,
      });
      navigate('/', { replace: true });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Could not create pharmacy',
        description: err instanceof ApiError ? err.message : 'Unexpected error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div className="mb-8">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-primary/70">
          Get started
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">
          Create your pharmacy
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          You become the first admin — invite your team later.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="pharmacyName">Pharmacy name</Label>
          <Input
            id="pharmacyName"
            placeholder="Acme Pharmacy"
            value={form.pharmacyName}
            onChange={set('pharmacyName')}
            required
            minLength={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="fullName">Your name</Label>
          <Input
            id="fullName"
            value={form.fullName}
            onChange={set('fullName')}
            required
            minLength={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@pharmacy.com"
            value={form.email}
            onChange={set('email')}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            placeholder="At least 8 characters"
            value={form.password}
            onChange={set('password')}
            required
            minLength={8}
          />
        </div>
        <Button
          type="submit"
          size="lg"
          className="group w-full"
          disabled={submitting}
        >
          {submitting ? 'Creating…' : 'Create pharmacy'}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
