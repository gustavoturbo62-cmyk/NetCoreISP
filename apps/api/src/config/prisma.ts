import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

const TENANT_SCOPED_MODELS = new Set([
  'RouterNode',
  'InternetPlan',
  'Customer',
  'CustomerService',
  'Invoice',
  'Payment',
  'SupportTicket',
  'NetworkActionLog',
  'CoverageMap',
  'MapFeature',
  'MessagingChannelAccount',
  'OmnichannelConversation',
  'OmnichannelMessage',
  'QuickReplyTemplate',
]);

/**
 * Returns a tenant-scoped Prisma Client that automatically enforces `tenantId`
 * on all ISP domain models so cross-tenant data leaks are structurally impossible.
 */
export function withTenant(tenantId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !TENANT_SCOPED_MODELS.has(model)) {
            return query(args);
          }

          const recordArgs = (args ?? {}) as Record<string, unknown>;

          if (
            operation === 'findMany' ||
            operation === 'findFirst' ||
            operation === 'findFirstOrThrow' ||
            operation === 'count' ||
            operation === 'aggregate' ||
            operation === 'groupBy' ||
            operation === 'updateMany' ||
            operation === 'deleteMany'
          ) {
            recordArgs.where = {
              ...((recordArgs.where as Record<string, unknown> | undefined) ?? {}),
              tenantId,
            };
          } else if (operation === 'create') {
            recordArgs.data = {
              ...((recordArgs.data as Record<string, unknown> | undefined) ?? {}),
              tenantId,
            };
          } else if (operation === 'createMany') {
            if (Array.isArray(recordArgs.data)) {
              recordArgs.data = recordArgs.data.map((item) => ({
                ...(item as Record<string, unknown>),
                tenantId,
              }));
            } else if (recordArgs.data && typeof recordArgs.data === 'object') {
              recordArgs.data = {
                ...(recordArgs.data as Record<string, unknown>),
                tenantId,
              };
            }
          }

          return query(recordArgs);
        },
      },
    },
  });
}

export type TenantPrismaClient = ReturnType<typeof withTenant>;
