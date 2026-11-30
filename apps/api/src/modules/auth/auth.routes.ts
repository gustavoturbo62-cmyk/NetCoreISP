import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { sha256Hex } from '../../utils/crypto.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';
import {
  clearRefreshCookie,
  generateRefreshToken,
  getRefreshTokenExpiryDate,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  signAccessToken,
} from '../../utils/jwt.js';
import { verifyPassword } from '../../utils/password.js';

const authRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: {
      code: 'TOO_MANY_AUTH_ATTEMPTS',
      message: 'Demasiados intentos de acceso. Espera unos minutos e intenta nuevamente.',
    },
  },
});

const loginSchema = z.object({
  email: z.string().trim().email('Correo inválido').toLowerCase(),
  password: z.string().min(1, 'Contraseña requerida'),
  deviceLabel: z.string().trim().max(100).optional(),
});

const loginPinSchema = z.object({
  pin: z.string().regex(/^\d{6,8}$/, 'El PIN debe tener entre 6 y 8 dígitos'),
  deviceLabel: z.string().trim().max(100).optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Correo inválido').toLowerCase(),
});

authRouter.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email: body.email },
      include: {
        role: true,
        memberships: {
          include: {
            tenant: { select: { id: true, slug: true, name: true, isActive: true } },
            role: { select: { id: true, slug: true, name: true, permissions: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Tu cuenta está desactivada. Contacta al administrador.');
    }

    const activeMembership = user.memberships.find((m) => m.tenant.isActive) ?? null;
    const effectiveRole = activeMembership?.role ?? user.role;
    const activeTenantId = activeMembership?.tenant.id ?? null;

    const rawRefresh = generateRefreshToken();
    const tokenHash = sha256Hex(rawRefresh);

    await prisma.refreshToken.create({
      data: {
        tokenHash,
        userId: user.id,
        deviceLabel: body.deviceLabel ?? null,
        userAgent: req.get('user-agent') ?? null,
        ipAddress: req.ip ?? null,
        expiresAt: getRefreshTokenExpiryDate(),
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      roleId: effectiveRole.id,
      roleSlug: user.role.slug === 'superadmin' ? 'superadmin' : effectiveRole.slug,
      tenantId: activeTenantId,
      permissions: user.role.slug === 'superadmin' ? user.role.permissions : effectiveRole.permissions,
    });

    setRefreshCookie(res, rawRefresh);

    await recordAudit({
      tenantId: activeTenantId,
      userId: user.id,
      action: 'auth.login',
      entity: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        role: {
          id: user.role.id,
          slug: user.role.slug,
          name: user.role.name,
        },
        permissions:
          user.role.slug === 'superadmin' ? user.role.permissions : effectiveRole.permissions,
      },
      activeTenant: activeMembership?.tenant ?? null,
      memberships: user.memberships.map((m) => ({
        tenant: m.tenant,
        role: { id: m.role.id, slug: m.role.slug, name: m.role.name },
      })),
    });
  }),
);

authRouter.post(
  '/login-pin',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = loginPinSchema.parse(req.body);

    const candidates = await prisma.user.findMany({
      where: { isActive: true, pinHash: { not: null } },
      include: {
        role: true,
        memberships: {
          include: {
            tenant: { select: { id: true, slug: true, name: true, isActive: true } },
            role: { select: { id: true, slug: true, name: true, permissions: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    let matchedUser: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (candidate.pinHash && (await verifyPassword(body.pin, candidate.pinHash))) {
        matchedUser = candidate;
        break;
      }
    }

    if (!matchedUser) {
      throw new AppError(401, 'INVALID_PIN', 'PIN incorrecto o no asignado a ningún operador');
    }

    const activeMembership = matchedUser.memberships.find((m) => m.tenant.isActive) ?? null;
    const effectiveRole = activeMembership?.role ?? matchedUser.role;
    const activeTenantId = activeMembership?.tenant.id ?? null;

    const rawRefresh = generateRefreshToken();
    const tokenHash = sha256Hex(rawRefresh);

    await prisma.refreshToken.create({
      data: {
        tokenHash,
        userId: matchedUser.id,
        deviceLabel: body.deviceLabel ?? 'Acceso por PIN',
        userAgent: req.get('user-agent') ?? null,
        ipAddress: req.ip ?? null,
        expiresAt: getRefreshTokenExpiryDate(),
      },
    });

    await prisma.user.update({
      where: { id: matchedUser.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = signAccessToken({
      sub: matchedUser.id,
      email: matchedUser.email,
      roleId: effectiveRole.id,
      roleSlug: matchedUser.role.slug === 'superadmin' ? 'superadmin' : effectiveRole.slug,
      tenantId: activeTenantId,
      permissions:
        matchedUser.role.slug === 'superadmin'
          ? matchedUser.role.permissions
          : effectiveRole.permissions,
    });

    setRefreshCookie(res, rawRefresh);

    await recordAudit({
      tenantId: activeTenantId,
      userId: matchedUser.id,
      action: 'auth.login_pin',
      entity: 'User',
      entityId: matchedUser.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      accessToken,
      user: {
        id: matchedUser.id,
        email: matchedUser.email,
        fullName: matchedUser.fullName,
        avatarUrl: matchedUser.avatarUrl,
        role: {
          id: matchedUser.role.id,
          slug: matchedUser.role.slug,
          name: matchedUser.role.name,
        },
        permissions:
          matchedUser.role.slug === 'superadmin'
            ? matchedUser.role.permissions
            : effectiveRole.permissions,
      },
      activeTenant: activeMembership?.tenant ?? null,
      memberships: matchedUser.memberships.map((m) => ({
        tenant: m.tenant,
        role: { id: m.role.id, slug: m.role.slug, name: m.role.name },
      })),
    });
  }),
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      throw new AppError(401, 'NO_REFRESH_TOKEN', 'No hay sesión activa para renovar');
    }

    const tokenHash = sha256Hex(rawToken);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            role: true,
            memberships: {
              include: {
                tenant: { select: { id: true, slug: true, name: true, isActive: true } },
                role: { select: { id: true, slug: true, name: true, permissions: true } },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    if (!stored) {
      clearRefreshCookie(res);
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Sesión inválida');
    }

    // Reuse detection: if a previously revoked refresh token is presented again, revoke all user sessions
    if (stored.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearRefreshCookie(res);
      throw new AppError(
        401,
        'REFRESH_TOKEN_REUSED',
        'Se detectó reutilización de sesión. Por seguridad se cerraron todas tus sesiones.',
      );
    }

    if (stored.expiresAt < new Date() || !stored.user.isActive) {
      clearRefreshCookie(res);
      throw new AppError(401, 'REFRESH_EXPIRED', 'La sesión ha expirado');
    }

    // Rotate refresh token
    const nextRaw = generateRefreshToken();
    const nextHash = sha256Hex(nextRaw);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date(), lastUsedAt: new Date() },
      }),
      prisma.refreshToken.create({
        data: {
          tokenHash: nextHash,
          userId: stored.userId,
          deviceLabel: stored.deviceLabel,
          userAgent: req.get('user-agent') ?? stored.userAgent,
          ipAddress: req.ip ?? stored.ipAddress,
          expiresAt: getRefreshTokenExpiryDate(),
        },
      }),
    ]);

    const activeMembership = stored.user.memberships.find((m) => m.tenant.isActive) ?? null;
    const effectiveRole = activeMembership?.role ?? stored.user.role;
    const activeTenantId = activeMembership?.tenant.id ?? null;

    const accessToken = signAccessToken({
      sub: stored.user.id,
      email: stored.user.email,
      roleId: effectiveRole.id,
      roleSlug: stored.user.role.slug === 'superadmin' ? 'superadmin' : effectiveRole.slug,
      tenantId: activeTenantId,
      permissions:
        stored.user.role.slug === 'superadmin'
          ? stored.user.role.permissions
          : effectiveRole.permissions,
    });

    setRefreshCookie(res, nextRaw);
    sendSuccess(res, { accessToken });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawToken) {
      const tokenHash = sha256Hex(rawToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearRefreshCookie(res);
    sendSuccess(res, { loggedOut: true });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.sub },
      include: {
        role: true,
        memberships: {
          include: {
            tenant: { select: { id: true, slug: true, name: true, isActive: true } },
            role: { select: { id: true, slug: true, name: true, permissions: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, 'UNAUTHORIZED', 'Usuario no válido o inactivo');
    }

    const activeTenant =
      user.memberships.find((m) => m.tenant.id === req.auth!.tenantId)?.tenant ??
      user.memberships[0]?.tenant ??
      null;

    sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        totpEnabled: user.totpEnabled,
        role: { id: user.role.id, slug: user.role.slug, name: user.role.name },
        permissions: req.auth!.permissions,
      },
      activeTenant,
      memberships: user.memberships.map((m) => ({
        tenant: m.tenant,
        role: { id: m.role.id, slug: m.role.slug, name: m.role.name },
      })),
    });
  }),
);

authRouter.get(
  '/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessions = await prisma.refreshToken.findMany({
      where: {
        userId: req.auth!.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        deviceLabel: true,
        userAgent: true,
        ipAddress: true,
        lastUsedAt: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { lastUsedAt: 'desc' },
    });

    sendSuccess(res, { sessions });
  }),
);

authRouter.delete(
  '/sessions/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    if (id === 'all') {
      await prisma.refreshToken.updateMany({
        where: { userId: req.auth!.sub, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearRefreshCookie(res);
      sendSuccess(res, { revoked: 'all' });
      return;
    }

    const updated = await prisma.refreshToken.updateMany({
      where: { id, userId: req.auth!.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (updated.count === 0) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sesión no encontrada o ya revocada');
    }

    sendSuccess(res, { revokedId: id });
  }),
);

authRouter.post(
  '/forgot-password',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = forgotPasswordSchema.parse(req.body);

    const emailConnection = await prisma.apiConnection.findFirst({
      where: { type: 'EMAIL_API', isEnabled: true },
    });

    await recordAudit({
      action: 'auth.forgot_password_requested',
      entity: 'User',
      metadata: { email: body.email, emailProviderConfigured: Boolean(emailConnection) },
      ipAddress: req.ip,
    });

    sendSuccess(res, {
      message:
        'Si el correo existe en el sistema y hay una conexión de correo configurada, enviaremos las instrucciones de recuperación.',
    });
  }),
);

export { authRouter };
