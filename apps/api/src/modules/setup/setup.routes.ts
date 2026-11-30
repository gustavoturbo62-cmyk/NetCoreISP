import { Router } from 'express';
import { z } from 'zod';
import { ALL_PERMISSIONS, DEFAULT_SYSTEM_APPEARANCE } from '@netcore/shared';
import { prisma } from '../../config/prisma.js';
import { AppError, asyncHandler, sendSuccess } from '../../utils/http.js';
import { hashPassword } from '../../utils/password.js';
import { recordAudit } from '../../utils/audit.js';

const setupRouter = Router();

const completeSetupSchema = z.object({
  fullName: z.string().trim().min(2, 'Nombre completo requerido').max(120),
  email: z.string().trim().email('Correo inválido').toLowerCase(),
  dni: z
    .string()
    .trim()
    .regex(/^\d{8}$/, 'El DNI debe tener exactamente 8 dígitos')
    .optional()
    .or(z.literal('')),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128),
  companyName: z.string().trim().min(2, 'Nombre de empresa requerido').max(120),
  tenantSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'El slug solo permite minúsculas, números y guiones')
    .min(2)
    .max(50)
    .optional(),
  defaultThemeMode: z.enum(['LIGHT', 'DARK', 'SYSTEM']).default('SYSTEM'),
});

setupRouter.get(
  '/status',
  asyncHandler(async (_req, res) => {
    try {
      const userCount = await prisma.user.count();
      sendSuccess(res, {
        dbConnected: true,
        needsSetup: userCount === 0,
      });
    } catch {
      sendSuccess(res, {
        dbConnected: false,
        needsSetup: true,
      });
    }
  }),
);

setupRouter.post(
  '/complete',
  asyncHandler(async (req, res) => {
    const body = completeSetupSchema.parse(req.body);

    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
      throw new AppError(
        403,
        'SETUP_ALREADY_COMPLETED',
        'El asistente de instalación inicial ya fue completado y está bloqueado permanentemente.',
      );
    }

    const passwordHash = await hashPassword(body.password);
    const pinHash = body.dni ? await hashPassword(body.dni) : null;
    const derivedSlug =
      body.tenantSlug ||
      body.companyName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      'principal';

    const result = await prisma.$transaction(async (tx) => {
      const countInsideTx = await tx.user.count();
      if (countInsideTx > 0) {
        throw new AppError(403, 'SETUP_ALREADY_COMPLETED', 'La instalación ya fue completada.');
      }

      const superadminRole = await tx.role.upsert({
        where: { slug: 'superadmin' },
        update: { permissions: ALL_PERMISSIONS, isSystem: true },
        create: {
          slug: 'superadmin',
          name: 'Super Administrador',
          description: 'Acceso total a la plataforma, tenants, configuración y actualizador.',
          permissions: ALL_PERMISSIONS,
          isSystem: true,
        },
      });

      const enterprisePlan = await tx.plan.upsert({
        where: { code: 'enterprise' },
        update: {},
        create: {
          code: 'enterprise',
          name: 'ISP Enterprise',
          priceMonthly: 19900,
          maxUsers: 100,
          maxCustomers: 25000,
          maxRouters: 100,
          features: {
            customBranding: true,
            customDomain: true,
            autoCutMikrotik: true,
            whatsappNotifications: true,
          },
        },
      });

      const user = await tx.user.create({
        data: {
          email: body.email,
          dni: body.dni || null,
          fullName: body.fullName,
          passwordHash,
          pinHash,
          roleId: superadminRole.id,
          isActive: true,
        },
      });

      const tenant = await tx.tenant.create({
        data: {
          slug: derivedSlug,
          name: body.companyName,
          planId: enterprisePlan.id,
          isActive: true,
          memberships: {
            create: {
              userId: user.id,
              roleId: superadminRole.id,
            },
          },
          subscription: {
            create: {
              provider: 'manual',
              status: 'active',
            },
          },
        },
      });

      await tx.companySettings.upsert({
        where: { id: 'default' },
        update: {
          legalName: body.companyName,
          tradeName: body.companyName,
        },
        create: {
          id: 'default',
          legalName: body.companyName,
          tradeName: body.companyName,
        },
      });

      await tx.systemAppearance.upsert({
        where: { id: 'default' },
        update: {
          defaultThemeMode: body.defaultThemeMode,
        },
        create: {
          id: 'default',
          ...DEFAULT_SYSTEM_APPEARANCE,
          defaultThemeMode: body.defaultThemeMode,
        },
      });

      return { user, tenant };
    });

    await recordAudit({
      tenantId: result.tenant.id,
      userId: result.user.id,
      action: 'setup.completed',
      entity: 'System',
      ipAddress: req.ip,
    });

    sendSuccess(
      res,
      {
        message: 'Instalación completada. Ya puedes iniciar sesión en /admin/login.',
        user: {
          id: result.user.id,
          email: result.user.email,
          fullName: result.user.fullName,
        },
        tenant: {
          id: result.tenant.id,
          slug: result.tenant.slug,
          name: result.tenant.name,
        },
      },
      201,
    );
  }),
);

export { setupRouter };
