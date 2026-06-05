import { TenantContextService } from './tenant-context.service';

/**
 * Opens an empty AsyncLocalStorage store around each request (wired in main.ts via
 * `app.use`, so it runs before guards). The JwtAuthGuard then fills it, and the Prisma
 * tenant extension reads it. Functional middleware avoids Express 5 wildcard-route issues.
 */
export function tenantContextMiddleware(tenant: TenantContextService) {
  return (_req: unknown, _res: unknown, next: () => void): void => {
    tenant.run({}, () => next());
  };
}
