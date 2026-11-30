import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requirePermission } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { AppError, asyncHandler, sendSuccess } from '../../utils/http.js';
import { signAccessToken } from '../../utils/jwt.js';

const tenantsRouter = Router();

const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones')
    .min(2)
    .max(50),
  customDomain: z.string().trim().toLowerCase().optional().nullable(),
  planCode: z.string().trim().default('pro'),
});

const switchTenantSchema = z.object({
  tenantId: z.string().min(1),
});

tenantsRouter.use(requireAuth);

tenantsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (req.auth!.roleSlug === 'superadmin') {
      const tenants = await prisma.tenant.findMany({
        include: {
          plan: true,
          subscription: true,
          _count: { select: { customers: true, routers: true, memberships: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      sendSuccess(res, { tenants });
      return;
    }

    const memberships = await prisma.tenantMember.findMany({
      where: { userId: req.auth!.sub },
      include: {
        tenant: {
          include: {
            plan: true,
            subscription: true,
            _count: { select: { customers: true, routers: true, memberships: true } },
          },
        },
      },
    });

    sendSuccess(res, { tenants: memberships.map((m) => m.tenant) });
  }),
);

tenantsRouter.post(
  '/',
  requirePermission('tenants.manage'),
  asyncHandler(async (req, res) => {
    const body = createTenantSchema.parse(req.body);

    const plan = await prisma.plan.findUnique({ where: { code: body.planCode } });
    if (!plan) {
      throw new AppError(404, 'PLAN_NOT_FOUND', `Plan SaaS no encontrado: ${body.planCode}`);
    }

    const tenant = await prisma.tenant.create({
      data: {
        name: body.name,
        slug: body.slug,
        customDomain: body.customDomain || null,
        planId: plan.id,
        isActive: true,
        memberships: {
          create: {
            userId: req.auth!.sub,
            roleId: req.auth!.roleId,
          },
        },
        subscription: {
          create: {
            provider: 'manual',
            status: 'active',
          },
        },
      },
      include: { plan: true, subscription: true },
    });

    await recordAudit({
      tenantId: tenant.id,
      userId: req.auth!.sub,
      action: 'tenant.created',
      entity: 'Tenant',
      entityId: tenant.id,
      metadata: { slug: tenant.slug, planCode: plan.code },
      ipAddress: req.ip,
    });

    sendSuccess(res, { tenant }, 201);
  }),
);

tenantsRouter.post(
  '/switch',
  asyncHandler(async (req, res) => {
    const { tenantId } = switchTenantSchema.parse(req.body);

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant || !tenant.isActive) {
      throw new AppError(404, 'TENANT_NOT_FOUND', 'Empresa ISP no encontrada o inactiva');
    }

    let roleId = req.auth!.roleId;
    let roleSlug = req.auth!.roleSlug;
    let permissions = req.auth!.permissions;

    if (req.auth!.roleSlug !== 'superadmin') {
      const membership = await prisma.tenantMember.findUnique({
        where: { tenantId_userId: { tenantId, userId: req.auth!.sub } },
        include: { role: true },
      });

      if (!membership) {
        throw new AppError(403, 'FORBIDDEN', 'No perteneces a esta empresa ISP');
      }

      roleId = membership.role.id;
      roleSlug = membership.role.slug;
      permissions = membership.role.permissions;
    }

    const accessToken = signAccessToken({
      sub: req.auth!.sub,
      email: req.auth!.email,
      roleId,
      roleSlug,
      tenantId: tenant.id,
      permissions,
    });

    sendSuccess(res, {
      accessToken,
      activeTenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
    });
  }),
);

export { tenantsRouter };
