import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { ALL_PERMISSIONS, DEFAULT_SYSTEM_APPEARANCE } from '@netcore/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Iniciando seed idempotente de NetCore ISP...');

  // 1. Roles de sistema (RBAC)
  const roles = [
    {
      slug: 'superadmin',
      name: 'Super Administrador',
      description: 'Acceso total a la plataforma, tenants, configuración y actualizador GitHub.',
      permissions: ALL_PERMISSIONS,
      isSystem: true,
    },
    {
      slug: 'isp_admin',
      name: 'Administrador ISP',
      description: 'Gestión integral del ISP: red, planes, clientes, facturación, soporte y equipo.',
      permissions: ALL_PERMISSIONS.filter(
        (p) => p !== 'system.update' && p !== 'tenants.manage',
      ),
      isSystem: true,
    },
    {
      slug: 'technician',
      name: 'Técnico de Red / NOC',
      description: 'Operación de routers MikroTik, aprovisionamiento, cortes/reconexiones y tickets.',
      permissions: [
        'dashboard.read',
        'isp.routers.read',
        'isp.routers.write',
        'isp.routers.execute',
        'isp.plans.read',
        'isp.customers.read',
        'isp.tickets.read',
        'isp.tickets.write',
      ],
      isSystem: true,
    },
    {
      slug: 'billing_staff',
      name: 'Facturación y Cobranza',
      description: 'Emisión de facturas, registro de pagos y consulta de abonados.',
      permissions: [
        'dashboard.read',
        'isp.plans.read',
        'isp.customers.read',
        'isp.customers.write',
        'isp.billing.read',
        'isp.billing.write',
      ],
      isSystem: true,
    },
    {
      slug: 'support',
      name: 'Soporte al Cliente',
      description: 'Atención de tickets, consultas de abonados y seguimiento de incidencias.',
      permissions: [
        'dashboard.read',
        'isp.customers.read',
        'isp.billing.read',
        'isp.tickets.read',
        'isp.tickets.write',
        'isp.tickets.assign',
      ],
      isSystem: true,
    },
  ];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { slug: role.slug },
      update: {
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        isSystem: role.isSystem,
      },
      create: role,
    });
  }

  // 2. Planes SaaS Multi-Tenant
  const plans = [
    {
      code: 'starter',
      name: 'ISP Starter',
      priceMonthly: 2900,
      maxUsers: 5,
      maxCustomers: 300,
      maxRouters: 3,
      features: {
        customBranding: true,
        customDomain: false,
        autoCutMikrotik: true,
        whatsappNotifications: false,
      },
    },
    {
      code: 'pro',
      name: 'ISP Pro',
      priceMonthly: 7900,
      maxUsers: 20,
      maxCustomers: 2000,
      maxRouters: 15,
      features: {
        customBranding: true,
        customDomain: true,
        autoCutMikrotik: true,
        whatsappNotifications: true,
      },
    },
    {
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
        prioritySupport: true,
      },
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        priceMonthly: plan.priceMonthly,
        maxUsers: plan.maxUsers,
        maxCustomers: plan.maxCustomers,
        maxRouters: plan.maxRouters,
        features: plan.features,
      },
      create: plan,
    });
  }

  // 3. Configuración Global por defecto (CompanySettings)
  await prisma.companySettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      legalName: 'NetCore ISP Cloud S.A.S.',
      tradeName: 'NetCore ISP',
      country: 'CO',
      timezone: 'America/Bogota',
      currency: 'USD',
      locale: 'es',
    },
  });

  // 4. Apariencia Global por defecto (SystemAppearance alineada con DESIGN.md)
  await prisma.systemAppearance.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      ...DEFAULT_SYSTEM_APPEARANCE,
    },
  });

  // 5. Configuración del Actualizador GitHub
  await prisma.systemUpdateConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      repoUrl: '',
      branch: 'main',
      strategy: 'release',
      autoBackupDb: true,
      runMigrations: false,
    },
  });

  console.log('Seed completado con éxito (roles, planes SaaS, empresa, apariencia y updater).');
}

main()
  .catch((err) => {
    console.error('Error ejecutando seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
