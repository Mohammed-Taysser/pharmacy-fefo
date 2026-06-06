import { type ReactNode } from 'react';
import { Clock, Layers, Pill, ShieldCheck } from 'lucide-react';

const FEATURES = [
  {
    icon: Clock,
    title: 'FEFO, enforced',
    body: 'Earliest-expiry stock leaves first — automatically, under lock.',
  },
  {
    icon: ShieldCheck,
    title: 'Tenant-isolated',
    body: 'Every query is scoped to your pharmacy. Nothing leaks across.',
  },
  {
    icon: Layers,
    title: 'Lot-level truth',
    body: 'An immutable ledger and audit trail behind every movement.',
  },
];

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            backgroundImage:
              'radial-gradient(40rem 30rem at 110% -10%, hsl(152 60% 45% / 0.55), transparent 60%), radial-gradient(34rem 28rem at -10% 110%, hsl(36 90% 55% / 0.28), transparent 55%)',
          }}
        />
        <div
          className="pointer-events-none absolute -right-24 top-1/4 h-96 w-96 rounded-full border border-primary-foreground/10 animate-float"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -right-10 top-1/3 h-64 w-64 rounded-full border border-primary-foreground/10"
          aria-hidden
        />

        <div className="relative flex items-center gap-2.5 font-display text-xl font-semibold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-foreground/15 ring-1 ring-primary-foreground/20">
            <Pill className="h-5 w-5" />
          </span>
          Pharmacy&nbsp;FEFO
        </div>

        <div className="relative max-w-md space-y-8">
          <h2 className="font-display text-[2.7rem] font-semibold leading-[1.05] tracking-tight text-balance">
            First-expiry,
            <br />
            first-out.
            <span className="text-primary-foreground/60">
              {' '}
              Down to the unit.
            </span>
          </h2>
          <ul className="space-y-5">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3.5">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/10 ring-1 ring-primary-foreground/15">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <div className="font-semibold">{title}</div>
                  <div className="text-sm text-primary-foreground/70">
                    {body}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-xs text-primary-foreground/50">
          Multi-tenant pharmacy stock &amp; dispensing.
        </div>
      </div>

      {/* Form side */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm animate-rise">{children}</div>
      </div>
    </div>
  );
}
