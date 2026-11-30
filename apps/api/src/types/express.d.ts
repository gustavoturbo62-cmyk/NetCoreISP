import type { TenantPrismaClient } from '../config/prisma.js';
import type { AccessTokenPayload } from '../utils/jwt.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AccessTokenPayload;
      tenantId?: string;
      tenantDb?: TenantPrismaClient;
    }
  }
}

export {};
