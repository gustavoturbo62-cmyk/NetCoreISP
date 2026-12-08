import express, { type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { DEFAULT_SYSTEM_APPEARANCE } from '@netcore/shared';
import { corsOrigins, env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { maintenanceMiddleware } from './middlewares/maintenance.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { inboxRouter } from './modules/inbox/inbox.routes.js';
import { octuviaWebhookRouter } from './modules/inbox/octuvia.webhook.js';
import { ispRouter } from './modules/isp/isp.routes.js';
import { mapsRouter } from './modules/isp/maps.routes.js';
import { portalRouter } from './modules/portal/portal.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { setupRouter } from './modules/setup/setup.routes.js';
import { tenantsRouter } from './modules/tenants/tenants.routes.js';
import { updatesRouter } from './modules/updates/updates.routes.js';
import { rolesRouter, usersRouter } from './modules/users/users.routes.js';

export function createApp() {
  const app = express();

  // Required for Secure cookies & IP rate limiting behind Nginx (VPS) or Passenger (cPanel)
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origen CORS no permitido'));
      },
      credentials: true,
    }),
  );

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        ok: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Demasiadas solicitudes. Intenta nuevamente en unos minutos.',
        },
      },
    }),
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));
  app.use(maintenanceMiddleware);

  // Healthcheck (required by VPS, cPanel & GitHub In-App Updater rollback check)
  app.get('/admin/api/health', async (_req: Request, res: Response) => {
    let dbStatus: 'connected' | 'disconnected' = 'disconnected';
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = 'connected';
    } catch {
      dbStatus = 'disconnected';
    }

    res.json({
      ok: true,
      data: {
        status: dbStatus === 'connected' ? 'ok' : 'degraded',
        service: 'netcore-isp-api',
        version: env.APP_VERSION,
        hostingMode: env.HOSTING_MODE,
        db: dbStatus,
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Public bootstrap config (reads persisted CompanySettings + SystemAppearance with safe fallback)
  app.get('/admin/api/v1/public/bootstrap-config', async (_req: Request, res: Response) => {
    try {
      const [company, appearance] = await Promise.all([
        prisma.companySettings.findUnique({ where: { id: 'default' } }),
        prisma.systemAppearance.findUnique({ where: { id: 'default' } }),
      ]);

      res.json({
        ok: true,
        data: {
          company: company ?? {
            tradeName: 'NetCore ISP',
            legalName: 'NetCore ISP Cloud',
            logoLightUrl: null,
            logoDarkUrl: null,
            faviconUrl: null,
            currency: 'USD',
            locale: 'es',
          },
          appearance: appearance ?? DEFAULT_SYSTEM_APPEARANCE,
        },
      });
    } catch {
      res.json({
        ok: true,
        data: {
          company: {
            tradeName: 'NetCore ISP',
            legalName: 'NetCore ISP Cloud',
            logoLightUrl: null,
            logoDarkUrl: null,
            faviconUrl: null,
            currency: 'USD',
            locale: 'es',
          },
          appearance: DEFAULT_SYSTEM_APPEARANCE,
        },
      });
    }
  });

  // Core API v1 routes
  app.use('/admin/api/v1/public/setup', setupRouter);
  app.use('/admin/api/v1/auth', authRouter);
  app.use('/admin/api/v1/tenants', tenantsRouter);
  app.use('/admin/api/v1/settings', settingsRouter);
  app.use('/admin/api/v1/users', usersRouter);
  app.use('/admin/api/v1/roles', rolesRouter);
  app.use('/admin/api/v1/isp', ispRouter);
  app.use('/admin/api/v1/isp/maps', mapsRouter);
  app.use('/admin/api/v1/inbox', inboxRouter);
  app.use('/admin/api/v1/webhooks/octuvia', octuviaWebhookRouter);
  app.use('/admin/api/v1/portal', portalRouter);
  app.use('/admin/api/v1/system/updates', updatesRouter);

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: {
        code: 'NOT_FOUND',
        message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
      },
    });
  });

  // Uniform error handler (AppError, ZodError, Prisma errors)
  app.use(errorHandler);

  return app;
}
