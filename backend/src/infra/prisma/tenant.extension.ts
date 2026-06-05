import { Prisma, PrismaClient } from '@prisma/client';

import { TenantContextService } from '../../common/tenant-context/tenant-context.service';

// Models carrying a tenantId — must be auto-scoped. (Tenant itself is the boundary.)
const TENANT_SCOPED = new Set<string>([
  'User',
  'Invite',
  'TenantSettings',
  'Product',
  'Batch',
  'StockMovement',
  'Notification',
  'AuditLog',
  'RefreshToken',
]);

const CREATE_OPERATIONS = new Set<string>([
  'create',
  'createMany',
  'createManyAndReturn',
]);

const WHERE_OPERATIONS = new Set<string>([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'update',
  'updateMany',
  'delete',
  'deleteMany',
  'count',
  'aggregate',
  'groupBy',
]);

type QueryArgs = Record<string, unknown>;

function asRecord(value: unknown): QueryArgs {
  return (value as QueryArgs | undefined) ?? {};
}

function scopeArgs(
  operation: string,
  args: QueryArgs,
  tenantId: string
): QueryArgs {
  if (CREATE_OPERATIONS.has(operation)) {
    const data = args.data;
    if (Array.isArray(data)) {
      return {
        ...args,
        data: data.map((row) => ({ tenantId, ...asRecord(row) })),
      };
    }
    return { ...args, data: { tenantId, ...asRecord(data) } };
  }
  if (operation === 'upsert') {
    return {
      ...args,
      where: { ...asRecord(args.where), tenantId },
      create: { tenantId, ...asRecord(args.create) },
    };
  }
  if (WHERE_OPERATIONS.has(operation)) {
    return { ...args, where: { ...asRecord(args.where), tenantId } };
  }
  return args;
}

/**
 * Auto-injects the current tenantId into every query/write for tenant-scoped models.
 * Passes through untouched when there is no tenant context (e.g. public auth routes,
 * which scope by tenant slug explicitly).
 */
export function createTenantExtension(tenant: TenantContextService) {
  return Prisma.defineExtension((client) =>
    client.$extends({
      name: 'tenant-scoping',
      query: {
        $allModels: {
          $allOperations({ model, operation, args, query }) {
            const tenantId = tenant.getTenantId();
            if (!tenantId || !TENANT_SCOPED.has(model)) {
              return query(args);
            }
            const scoped = scopeArgs(operation, args as QueryArgs, tenantId);
            return query(scoped as typeof args);
          },
        },
      },
    })
  );
}

export function applyTenantExtension(
  client: PrismaClient,
  tenant: TenantContextService
) {
  return client.$extends(createTenantExtension(tenant));
}

export type TenantPrisma = ReturnType<typeof applyTenantExtension>;
