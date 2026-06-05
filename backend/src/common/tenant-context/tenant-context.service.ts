import { AsyncLocalStorage } from 'node:async_hooks';

import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';

export interface TenantStore {
  tenantId?: string;
  userId?: string;
  role?: Role;
}

/**
 * Per-request tenant context backed by AsyncLocalStorage. A middleware opens an
 * (empty) store around each request; the JwtAuthGuard fills it after verifying the
 * token; the Prisma tenant extension reads `tenantId` from it at query time.
 */
@Injectable()
export class TenantContextService {
  private readonly als = new AsyncLocalStorage<TenantStore>();

  run<T>(store: TenantStore, callback: () => T): T {
    return this.als.run(store, callback);
  }

  set(patch: Partial<TenantStore>): void {
    const store = this.als.getStore();
    if (store) Object.assign(store, patch);
  }

  get(): TenantStore | undefined {
    return this.als.getStore();
  }

  getTenantId(): string | undefined {
    return this.als.getStore()?.tenantId;
  }
}
