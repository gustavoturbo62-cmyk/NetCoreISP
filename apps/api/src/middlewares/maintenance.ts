import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

export function getMaintenanceFlagPath(): string {
  return path.resolve(env.TMP_DIR, 'maintenance.flag');
}

export function maintenanceMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (
    req.path === '/admin/api/health' ||
    req.path.startsWith('/admin/api/v1/system/updates')
  ) {
    next();
    return;
  }

  if (fs.existsSync(getMaintenanceFlagPath())) {
    res.status(503).json({
      ok: false,
      error: {
        code: 'MAINTENANCE_MODE',
        message:
          'El sistema se está actualizando de forma segura. Intenta nuevamente en unos segundos.',
      },
    });
    return;
  }

  next();
}
