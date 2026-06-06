import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  Boxes,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Pill,
  ScrollText,
  Settings,
  Sun,
  Users,
} from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import type { Role } from '@/lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof Package;
  roles?: Role[];
}

const OPERATIONS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/movements', label: 'Movements', icon: ArrowLeftRight },
  { to: '/alerts', label: 'Alerts', icon: Bell },
];

const MANAGE: NavItem[] = [
  { to: '/team', label: 'Team', icon: Users, roles: ['ADMIN'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['ADMIN'] },
  {
    to: '/audit',
    label: 'Audit',
    icon: ScrollText,
    roles: ['ADMIN', 'MANAGER'],
  },
];

function initials(name: string): string {
  return name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  );

  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => api.listNotifications({ unread: true }),
    refetchInterval: 60_000,
  });
  const unreadCount = unread.data?.total ?? 0;

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('pf_theme', next ? 'dark' : 'light');
  };

  const allowed = (items: NavItem[]) =>
    items.filter((i) => !i.roles || (user && i.roles.includes(user.role)));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderNav = (items: NavItem[], onNavigate?: () => void) =>
    items.map(({ to, label, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        end={to === '/'}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all',
            isActive
              ? 'bg-primary/10 text-primary'
              : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
          )
        }
      >
        {({ isActive }) => (
          <>
            <span
              className={cn(
                'absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary transition-all',
                isActive ? 'opacity-100' : 'opacity-0'
              )}
            />
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </>
        )}
      </NavLink>
    ));

  const manage = allowed(MANAGE);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border/70 bg-card/60 backdrop-blur-sm md:flex">
        <div className="flex h-16 items-center gap-2.5 px-6">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-glow">
            <Pill className="h-5 w-5" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">
            Pharmacy&nbsp;FEFO
          </span>
        </div>

        <nav className="flex-1 space-y-6 px-3 py-4">
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
              Operations
            </p>
            {renderNav(OPERATIONS)}
          </div>
          {manage.length > 0 && (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                Manage
              </p>
              {renderNav(manage)}
            </div>
          )}
        </nav>

        <div className="border-t border-border/70 p-3">
          <div className="flex items-center gap-3 rounded-xl px-3 py-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary font-display text-sm font-semibold text-secondary-foreground">
              {user ? initials(user.fullName) : '—'}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {user?.fullName}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {user?.role}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/70 bg-background/70 px-6 backdrop-blur-md">
          <div className="flex items-center gap-2 md:hidden">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <div className="flex h-16 items-center gap-2.5 px-6">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground">
                    <Pill className="h-5 w-5" />
                  </span>
                  <span className="font-display text-lg font-semibold">
                    Pharmacy&nbsp;FEFO
                  </span>
                </div>
                <nav className="space-y-6 px-3 py-4">
                  <div className="space-y-1">
                    {renderNav(OPERATIONS, () => setMobileOpen(false))}
                  </div>
                  {manage.length > 0 && (
                    <div className="space-y-1">
                      {renderNav(manage, () => setMobileOpen(false))}
                    </div>
                  )}
                </nav>
              </SheetContent>
            </Sheet>
            <span className="font-display text-base font-semibold">
              Pharmacy&nbsp;FEFO
            </span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/alerts')}
              title="Alerts"
              className="relative"
            >
              <Bell className="h-[18px] w-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 pl-1.5">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    {user ? initials(user.fullName) : '—'}
                  </span>
                  <span className="hidden text-sm font-medium sm:inline">
                    {user?.fullName}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="font-medium">{user?.fullName}</div>
                  <div className="text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={toggleTheme}>
                  {dark ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                  {dark ? 'Light mode' : 'Dark mode'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="relative flex-1 overflow-hidden px-6 py-8">
          {/* Ambient gradient shapes — apothecary palette, depth behind content. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
          >
            <div className="absolute -right-20 -top-16 h-96 w-96 rounded-full bg-warning/30 blur-[90px]" />
            <div className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-primary/25 blur-[90px]" />
            <div className="absolute -bottom-16 right-1/3 h-96 w-96 rounded-full bg-primary/20 blur-[100px]" />
          </div>
          <div className="relative z-10 mx-auto max-w-6xl animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
