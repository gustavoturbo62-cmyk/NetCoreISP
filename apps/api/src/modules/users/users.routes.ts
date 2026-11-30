import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requirePermission } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';
import { hashPassword } from '../../utils/password.js';

const usersRouter = Router();
const rolesRouter = Router();

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  dni: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'El DNI debe tener exactamente 8 dígitos'),
  password: z.string().min(8).max(128),
  roleId: z.string().min(1),
  isActive: z.boolean().default(true),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  dni: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'El DNI debe tener exactamente 8 dígitos')
    .optional(),
  roleId: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(128),
});

const createRoleSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]+$/, 'Solo minúsculas, números, guiones y guion bajo')
    .min(2)
    .max(50),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).optional().nullable(),
  permissions: z.array(z.string().trim().min(1)).default([]),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(250).optional().nullable(),
  permissions: z.array(z.string().trim().min(1)).optional(),
});

// ============================================================================
// USERS ROUTES (/admin/api/v1/users)
// ============================================================================

usersRouter.use(requireAuth);

usersRouter.get(
  '/',
  requirePermission('users.read'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || '').trim();

    const where = {
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(req.auth!.roleSlug !== 'superadmin' && req.tenantId
        ? { memberships: { some: { tenantId: req.tenantId } } }
        : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          dni: true,
          fullName: true,
          avatarUrl: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          role: { select: { id: true, slug: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    sendSuccess(res, { users }, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  }),
);

usersRouter.post(
  '/',
  requirePermission('users.create'),
  asyncHandler(async (req, res) => {
    const body = createUserSchema.parse(req.body);

    // Enforce SaaS Plan maxUsers quota for active tenant
    if (req.tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: req.tenantId },
        include: { plan: true, _count: { select: { memberships: true } } },
      });
      if (tenant?.plan && tenant._count.memberships >= tenant.plan.maxUsers) {
        throw new AppError(
          403,
          'PLAN_QUOTA_EXCEEDED',
          `Has alcanzado el límite de usuarios (${tenant.plan.maxUsers}) de tu plan ${tenant.plan.name}.`,
        );
      }
    }

    const passwordHash = await hashPassword(body.password);
    const pinHash = await hashPassword(body.dni);

    const user = await prisma.user.create({
      data: {
        fullName: body.fullName,
        email: body.email,
        dni: body.dni,
        passwordHash,
        pinHash,
        roleId: body.roleId,
        isActive: body.isActive,
        ...(req.tenantId
          ? {
              memberships: {
                create: {
                  tenantId: req.tenantId,
                  roleId: body.roleId,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        role: { select: { id: true, slug: true, name: true } },
        createdAt: true,
      },
    });

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'users.created',
      entity: 'User',
      entityId: user.id,
      metadata: { email: user.email, roleSlug: user.role.slug },
      ipAddress: req.ip,
    });

    sendSuccess(res, { user }, 201);
  }),
);

usersRouter.put(
  '/:id',
  requirePermission('users.update'),
  asyncHandler(async (req, res) => {
    const body = updateUserSchema.parse(req.body);
    const id = getParam(req.params.id);

    const pinHash = body.dni ? await hashPassword(body.dni) : undefined;

    const user = await prisma.user.update({
      where: { id },
      data: {
        ...body,
        ...(pinHash ? { pinHash } : {}),
      },
      select: {
        id: true,
        email: true,
        dni: true,
        fullName: true,
        isActive: true,
        role: { select: { id: true, slug: true, name: true } },
      },
    });

    if (body.roleId && req.tenantId) {
      await prisma.tenantMember.updateMany({
        where: { userId: id, tenantId: req.tenantId },
        data: { roleId: body.roleId },
      });
    }

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'users.updated',
      entity: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { user });
  }),
);

usersRouter.post(
  '/:id/reset-password',
  requirePermission('users.update'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const { newPassword } = resetPasswordSchema.parse(req.body);
    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: { passwordHash },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await recordAudit({
      tenantId: req.tenantId,
      userId: req.auth!.sub,
      action: 'users.password_reset',
      entity: 'User',
      entityId: id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { reset: true });
  }),
);

usersRouter.delete(
  '/:id',
  requirePermission('users.delete'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    if (id === req.auth!.sub) {
      throw new AppError(400, 'SELF_DELETE_FORBIDDEN', 'No puedes eliminar tu propia cuenta');
    }

    await prisma.user.delete({ where: { id } });
    sendSuccess(res, { deletedId: id });
  }),
);

// ============================================================================
// ROLES ROUTES (/admin/api/v1/roles)
// ============================================================================

rolesRouter.use(requireAuth);

rolesRouter.get(
  '/',
  requirePermission('roles.read'),
  asyncHandler(async (_req, res) => {
    const roles = await prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    sendSuccess(res, { roles });
  }),
);

rolesRouter.post(
  '/',
  requirePermission('roles.manage'),
  asyncHandler(async (req, res) => {
    const body = createRoleSchema.parse(req.body);
    const role = await prisma.role.create({
      data: {
        slug: body.slug,
        name: body.name,
        description: body.description ?? null,
        permissions: body.permissions,
        isSystem: false,
      },
    });
    sendSuccess(res, { role }, 201);
  }),
);

rolesRouter.put(
  '/:id',
  requirePermission('roles.manage'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const body = updateRoleSchema.parse(req.body);
    const existing = await prisma.role.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Rol no encontrado');
    }
    if (existing.slug === 'superadmin') {
      throw new AppError(
        403,
        'SYSTEM_ROLE_LOCKED',
        'El rol Super Administrador no puede modificarse',
      );
    }

    const role = await prisma.role.update({
      where: { id },
      data: body,
    });
    sendSuccess(res, { role });
  }),
);

rolesRouter.delete(
  '/:id',
  requirePermission('roles.manage'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const existing = await prisma.role.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Rol no encontrado');
    }
    if (existing.isSystem) {
      throw new AppError(403, 'SYSTEM_ROLE_LOCKED', 'No se pueden eliminar roles de sistema');
    }
    if (existing._count.users > 0) {
      throw new AppError(
        409,
        'ROLE_IN_USE',
        'Reasigna los usuarios de este rol antes de eliminarlo',
      );
    }

    await prisma.role.delete({ where: { id } });
    sendSuccess(res, { deletedId: id });
  }),
);

export { usersRouter, rolesRouter };
