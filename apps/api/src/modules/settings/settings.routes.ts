import { Router } from 'express';
import { z } from 'zod';
import {
  computeWcagForeground,
  DEFAULT_SYSTEM_APPEARANCE,
  systemAppearanceSchema,
} from '@netcore/shared';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requirePermission } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { decryptSecret, encryptSecret } from '../../utils/crypto.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';

const settingsRouter = Router();

const companySettingsSchema = z.object({
  legalName: z.string().trim().min(2).max(160),
  tradeName: z.string().trim().min(2).max(160),
  taxId: z.string().trim().max(60).optional().nullable(),
  logoLightUrl: z.string().trim().max(500).optional().nullable(),
  logoDarkUrl: z.string().trim().max(500).optional().nullable(),
  faviconUrl: z.string().trim().max(500).optional().nullable(),
  supportEmail: z.string().trim().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(50).optional().nullable(),
  website: z.string().trim().max(250).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  country: z.string().trim().min(2).max(4).default('CO'),
  timezone: z.string().trim().min(2).max(80).default('America/Bogota'),
  currency: z.string().trim().min(3).max(5).default('USD'),
  locale: z.string().trim().min(2).max(10).default('es'),
});

const apiConnectionCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
    .min(2)
    .max(60),
  name: z.string().trim().min(2).max(120),
  type: z
    .enum(['EMAIL_API', 'PAYMENT', 'WEBHOOK', 'MESSAGING', 'AI_PROVIDER', 'STORAGE', 'CUSTOM'])
    .default('CUSTOM'),
  baseUrl: z.string().trim().max(500).default(''),
  authType: z.enum(['bearer', 'api_key', 'basic', 'custom_header', 'none']).default('bearer'),
  authHeaderName: z.string().trim().max(80).optional().nullable(),
  apiKey: z.string().trim().optional().nullable(),
  apiSecret: z.string().trim().optional().nullable(),
  extraConfig: z.record(z.unknown()).optional().nullable(),
  isEnabled: z.boolean().default(true),
});

const apiConnectionUpdateSchema = apiConnectionCreateSchema.partial().omit({ slug: true });

settingsRouter.use(requireAuth);

// --- TAB 1: Company Settings ---

settingsRouter.get(
  '/company',
  requirePermission('settings.read'),
  asyncHandler(async (_req, res) => {
    const company = await prisma.companySettings.findUnique({ where: { id: 'default' } });
    sendSuccess(res, { company });
  }),
);

settingsRouter.put(
  '/company',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const body = companySettingsSchema.parse(req.body);
    const company = await prisma.companySettings.upsert({
      where: { id: 'default' },
      update: {
        ...body,
        supportEmail: body.supportEmail || null,
      },
      create: {
        id: 'default',
        ...body,
        supportEmail: body.supportEmail || null,
      },
    });

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'settings.company.updated',
      entity: 'CompanySettings',
      entityId: company.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { company });
  }),
);

// --- TAB 2: Global System Appearance (Light/Dark + WCAG + 6 Toast/Modal/Table styles) ---

settingsRouter.get(
  '/appearance',
  requirePermission('settings.read'),
  asyncHandler(async (_req, res) => {
    const appearance =
      (await prisma.systemAppearance.findUnique({ where: { id: 'default' } })) ??
      DEFAULT_SYSTEM_APPEARANCE;
    sendSuccess(res, { appearance });
  }),
);

settingsRouter.put(
  '/appearance',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const parsed = systemAppearanceSchema.parse(req.body);

    const lightPrimaryForeground = computeWcagForeground(parsed.lightPrimaryColor);
    const darkPrimaryForeground = computeWcagForeground(parsed.darkPrimaryColor);

    const appearance = await prisma.systemAppearance.upsert({
      where: { id: 'default' },
      update: {
        ...parsed,
        lightPrimaryForeground,
        darkPrimaryForeground,
      },
      create: {
        id: 'default',
        ...parsed,
        lightPrimaryForeground,
        darkPrimaryForeground,
      },
    });

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'settings.appearance.updated',
      entity: 'SystemAppearance',
      entityId: appearance.id,
      metadata: {
        presetName: appearance.presetName,
        toastStyle: appearance.toastStyle,
        modalStyle: appearance.modalStyle,
        tableStyle: appearance.tableStyle,
      },
      ipAddress: req.ip,
    });

    sendSuccess(res, { appearance });
  }),
);

settingsRouter.post(
  '/appearance/reset',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const appearance = await prisma.systemAppearance.upsert({
      where: { id: 'default' },
      update: DEFAULT_SYSTEM_APPEARANCE,
      create: { id: 'default', ...DEFAULT_SYSTEM_APPEARANCE },
    });

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'settings.appearance.reset',
      entity: 'SystemAppearance',
      entityId: appearance.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { appearance });
  }),
);

// --- TAB 3: Encrypted External API Connections ---

settingsRouter.get(
  '/api-connections',
  requirePermission('settings.read'),
  asyncHandler(async (req, res) => {
    const connections = await prisma.apiConnection.findMany({
      where: {
        OR: [{ tenantId: null }, ...(req.tenantId ? [{ tenantId: req.tenantId }] : [])],
      },
      orderBy: { createdAt: 'desc' },
    });

    // Never expose raw encrypted secrets to the client
    const safeConnections = connections.map((c) => ({
      id: c.id,
      tenantId: c.tenantId,
      slug: c.slug,
      name: c.name,
      type: c.type,
      baseUrl: c.baseUrl,
      authType: c.authType,
      authHeaderName: c.authHeaderName,
      hasApiKey: Boolean(c.apiKeyEnc),
      hasApiSecret: Boolean(c.apiSecretEnc),
      extraConfig: c.extraConfig,
      isEnabled: c.isEnabled,
      lastTestedAt: c.lastTestedAt,
      lastTestStatus: c.lastTestStatus,
      updatedAt: c.updatedAt,
    }));

    sendSuccess(res, { connections: safeConnections });
  }),
);

settingsRouter.post(
  '/api-connections',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const body = apiConnectionCreateSchema.parse(req.body);

    const created = await prisma.apiConnection.create({
      data: {
        tenantId: req.tenantId ?? null,
        slug: body.slug,
        name: body.name,
        type: body.type,
        baseUrl: body.baseUrl,
        authType: body.authType,
        authHeaderName: body.authHeaderName ?? null,
        apiKeyEnc: body.apiKey ? encryptSecret(body.apiKey) : null,
        apiSecretEnc: body.apiSecret ? encryptSecret(body.apiSecret) : null,
        extraConfig: body.extraConfig ? (body.extraConfig as object) : undefined,
        isEnabled: body.isEnabled,
      },
    });

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'settings.api_connection.created',
      entity: 'ApiConnection',
      entityId: created.id,
      metadata: { slug: created.slug, type: created.type },
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        connection: {
          id: created.id,
          slug: created.slug,
          name: created.name,
          type: created.type,
          baseUrl: created.baseUrl,
          authType: created.authType,
          hasApiKey: Boolean(created.apiKeyEnc),
          hasApiSecret: Boolean(created.apiSecretEnc),
          isEnabled: created.isEnabled,
        },
      },
      201,
    );
  }),
);

settingsRouter.put(
  '/api-connections/:id',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const body = apiConnectionUpdateSchema.parse(req.body);
    const id = getParam(req.params.id);

    const existing = await prisma.apiConnection.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Conexión API no encontrada');
    }

    const updated = await prisma.apiConnection.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.baseUrl !== undefined ? { baseUrl: body.baseUrl } : {}),
        ...(body.authType !== undefined ? { authType: body.authType } : {}),
        ...(body.authHeaderName !== undefined ? { authHeaderName: body.authHeaderName } : {}),
        ...(body.apiKey ? { apiKeyEnc: encryptSecret(body.apiKey) } : {}),
        ...(body.apiSecret ? { apiSecretEnc: encryptSecret(body.apiSecret) } : {}),
        ...(body.extraConfig !== undefined
          ? { extraConfig: (body.extraConfig ?? undefined) as object | undefined }
          : {}),
        ...(body.isEnabled !== undefined ? { isEnabled: body.isEnabled } : {}),
      },
    });

    sendSuccess(res, {
      connection: {
        id: updated.id,
        slug: updated.slug,
        name: updated.name,
        type: updated.type,
        baseUrl: updated.baseUrl,
        isEnabled: updated.isEnabled,
        hasApiKey: Boolean(updated.apiKeyEnc),
        hasApiSecret: Boolean(updated.apiSecretEnc),
      },
    });
  }),
);

settingsRouter.delete(
  '/api-connections/:id',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.apiConnection.delete({ where: { id } });
    sendSuccess(res, { deletedId: id });
  }),
);

settingsRouter.post(
  '/api-connections/:id/test',
  requirePermission('settings.write'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const conn = await prisma.apiConnection.findUnique({ where: { id } });
    if (!conn) {
      throw new AppError(404, 'NOT_FOUND', 'Conexión API no encontrada');
    }

    if (!conn.baseUrl) {
      throw new AppError(400, 'MISSING_BASE_URL', 'La conexión no tiene una URL base configurada');
    }

    const headers: Record<string, string> = {};
    if (conn.apiKeyEnc) {
      const apiKey = decryptSecret(conn.apiKeyEnc);
      if (conn.authType === 'bearer') {
        headers.Authorization = `Bearer ${apiKey}`;
      } else if (conn.authType === 'api_key') {
        headers[conn.authHeaderName || 'X-API-Key'] = apiKey;
      } else if (conn.authType === 'custom_header' && conn.authHeaderName) {
        headers[conn.authHeaderName] = apiKey;
      }
    }

    let ok = false;
    let statusCode = 0;
    let message = 'Conexión verificada correctamente';

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(conn.baseUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      statusCode = response.status;
      ok = response.status >= 200 && response.status < 500;
      if (!ok) {
        message = `El servidor externo respondió con estado HTTP ${response.status}`;
      }
    } catch (err) {
      ok = false;
      message = err instanceof Error ? err.message : 'No se pudo conectar al host externo';
    }

    await prisma.apiConnection.update({
      where: { id: conn.id },
      data: {
        lastTestedAt: new Date(),
        lastTestStatus: ok ? 'ok' : 'error',
      },
    });

    sendSuccess(res, {
      status: ok ? 'ok' : 'error',
      statusCode,
      message,
    });
  }),
);

// --- TAB 5: Audit Logs ---

settingsRouter.get(
  '/audit-logs',
  requirePermission('audit.read'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where = req.auth!.roleSlug === 'superadmin' ? {} : { tenantId: req.tenantId ?? null };

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    sendSuccess(res, { logs }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  }),
);

export { settingsRouter };
