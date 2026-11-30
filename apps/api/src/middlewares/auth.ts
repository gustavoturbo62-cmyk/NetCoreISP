import type { NextFunction, Request, Response } from 'express';
import { withTenant } from '../config/prisma.js';
import { AppError } from '../utils/http.js';
import { verifyAccessToken } from '../utils/jwt.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Token de acceso requerido'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verifyAccessToken(token);
    req.auth = payload;
    if (payload.tenantId) {
      req.tenantId = payload.tenantId;
      req.tenantDb = withTenant(payload.tenantId);
    }
    next();
  } catch {
    next(new AppError(401, 'TOKEN_EXPIRED', 'Sesión expirada o token inválido'));
  }
}

export function requirePermission(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Autenticación requerida'));
      return;
    }

    if (req.auth.roleSlug === 'superadmin') {
      next();
      return;
    }

    const granted = new Set(req.auth.permissions);
    const hasAll = requiredPermissions.every((perm) => granted.has(perm));
    if (!hasAll) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'No tienes permisos suficientes para realizar esta acción',
          { required: requiredPermissions },
        ),
      );
      return;
    }

    next();
  };
}

export function requireTenant(req: Request, _res: Response, next: NextFunction): void {
  if (!req.tenantId || !req.tenantDb) {
    next(
      new AppError(
        400,
        'TENANT_REQUIRED',
        'Esta operación requiere una empresa ISP (Tenant) activa en la sesión',
      ),
    );
    return;
  }
  next();
}
