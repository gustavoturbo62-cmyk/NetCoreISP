import net from 'node:net';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requirePermission, requireTenant } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { encryptSecret } from '../../utils/crypto.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';

const ispRouter = Router();

ispRouter.use(requireAuth, requireTenant);

function testTcpReachability(host: string, port: number, timeoutMs = 3000): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, timeoutMs);

    socket.once('connect', () => {
      clearTimeout(timer);
      socket.end();
      resolve(true);
    });

    socket.once('error', () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(false);
    });
  });
}

// ============================================================================
// DASHBOARD KPIs
// ============================================================================

ispRouter.get(
  '/dashboard',
  requirePermission('dashboard.read'),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenantId!;
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [
      activeServices,
      cutServices,
      totalRouters,
      onlineRouters,
      openTickets,
      pendingInvoices,
      monthlyPayments,
      recentLogs,
    ] = await Promise.all([
      prisma.customerService.count({ where: { tenantId, status: 'ACTIVE' } }),
      prisma.customerService.count({ where: { tenantId, status: { in: ['CUT', 'SUSPENDED'] } } }),
      prisma.routerNode.count({ where: { tenantId, isActive: true } }),
      prisma.routerNode.count({ where: { tenantId, isActive: true, lastStatus: 'online' } }),
      prisma.supportTicket.count({
        where: { tenantId, status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] } },
      }),
      prisma.invoice.count({ where: { tenantId, status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] } } }),
      prisma.payment.aggregate({
        where: { tenantId, paidAt: { gte: monthStart } },
        _sum: { amountCents: true },
      }),
      prisma.networkActionLog.findMany({
        where: { tenantId },
        include: {
          routerNode: { select: { name: true, host: true } },
          customerService: {
            select: { customer: { select: { fullName: true, code: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    sendSuccess(res, {
      kpis: {
        activeServices,
        cutServices,
        totalRouters,
        onlineRouters,
        openTickets,
        pendingInvoices,
        monthlyRevenueCents: monthlyPayments._sum.amountCents ?? 0,
      },
      recentLogs,
    });
  }),
);

// ============================================================================
// ROUTERS MIKROTIK / ROUTEROS
// ============================================================================

const createRouterSchema = z.object({
  name: z.string().trim().min(2).max(120),
  host: z.string().trim().min(2).max(160),
  port: z.coerce.number().int().min(1).max(65535).default(8728),
  protocol: z.enum(['ROUTEROS_API', 'ROUTEROS_REST', 'RADIUS']).default('ROUTEROS_API'),
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(160),
  useTls: z.boolean().default(false),
  zone: z.string().trim().max(100).optional().nullable(),
});

ispRouter.get(
  '/routers',
  requirePermission('isp.routers.read'),
  asyncHandler(async (req, res) => {
    const routers = await prisma.routerNode.findMany({
      where: { tenantId: req.tenantId! },
      select: {
        id: true,
        name: true,
        host: true,
        port: true,
        protocol: true,
        username: true,
        useTls: true,
        zone: true,
        isActive: true,
        lastPingAt: true,
        lastStatus: true,
        _count: { select: { services: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(res, { routers });
  }),
);

ispRouter.post(
  '/routers',
  requirePermission('isp.routers.write'),
  asyncHandler(async (req, res) => {
    const body = createRouterSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { plan: true, _count: { select: { routers: true } } },
    });
    if (tenant?.plan && tenant._count.routers >= tenant.plan.maxRouters) {
      throw new AppError(
        403,
        'PLAN_QUOTA_EXCEEDED',
        `Límite de routers (${tenant.plan.maxRouters}) alcanzado en el plan ${tenant.plan.name}.`,
      );
    }

    const router = await prisma.routerNode.create({
      data: {
        tenantId,
        name: body.name,
        host: body.host,
        port: body.port,
        protocol: body.protocol,
        username: body.username,
        passwordEnc: encryptSecret(body.password),
        useTls: body.useTls,
        zone: body.zone ?? null,
      },
      select: {
        id: true,
        name: true,
        host: true,
        port: true,
        protocol: true,
        zone: true,
        isActive: true,
      },
    });

    await recordAudit({
      tenantId,
      userId: req.auth!.sub,
      action: 'isp.router.created',
      entity: 'RouterNode',
      entityId: router.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { router }, 201);
  }),
);

ispRouter.post(
  '/routers/:id/test',
  requirePermission('isp.routers.execute'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const tenantId = req.tenantId!;

    const router = await prisma.routerNode.findFirst({ where: { id, tenantId } });
    if (!router) throw new AppError(404, 'NOT_FOUND', 'Router no encontrado');

    const reachable = await testTcpReachability(router.host, router.port);
    const status = reachable ? 'online' : 'offline';

    await prisma.$transaction([
      prisma.routerNode.update({
        where: { id: router.id },
        data: { lastPingAt: new Date(), lastStatus: status },
      }),
      prisma.networkActionLog.create({
        data: {
          tenantId,
          routerNodeId: router.id,
          action: 'ping',
          status: reachable ? 'ok' : 'error',
          details: { host: router.host, port: router.port, protocol: router.protocol },
          errorMessage: reachable ? null : 'Puerto TCP inaccesible o timeout (3s)',
        },
      }),
    ]);

    sendSuccess(res, {
      status,
      message: reachable
        ? `Conexión TCP exitosa a ${router.host}:${router.port}`
        : `No se pudo alcanzar ${router.host}:${router.port}`,
    });
  }),
);

ispRouter.delete(
  '/routers/:id',
  requirePermission('isp.routers.write'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.routerNode.deleteMany({ where: { id, tenantId: req.tenantId! } });
    sendSuccess(res, { deletedId: id });
  }),
);

// ============================================================================
// INTERNET PLANS
// ============================================================================

const createPlanSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  downloadMbps: z.coerce.number().int().min(1).max(100000),
  uploadMbps: z.coerce.number().int().min(1).max(100000),
  priceCents: z.coerce.number().int().min(0),
  currency: z.string().trim().default('USD'),
  mikrotikProfile: z.string().trim().max(80).optional().nullable(),
  isPublic: z.boolean().default(true),
});

ispRouter.get(
  '/plans',
  requirePermission('isp.plans.read'),
  asyncHandler(async (req, res) => {
    const plans = await prisma.internetPlan.findMany({
      where: { tenantId: req.tenantId! },
      include: { _count: { select: { services: true } } },
      orderBy: { priceCents: 'asc' },
    });
    sendSuccess(res, { plans });
  }),
);

ispRouter.post(
  '/plans',
  requirePermission('isp.plans.write'),
  asyncHandler(async (req, res) => {
    const body = createPlanSchema.parse(req.body);
    const plan = await prisma.internetPlan.create({
      data: {
        tenantId: req.tenantId!,
        code: body.code,
        name: body.name,
        downloadMbps: body.downloadMbps,
        uploadMbps: body.uploadMbps,
        priceCents: body.priceCents,
        currency: body.currency,
        mikrotikProfile: body.mikrotikProfile || null,
        isPublic: body.isPublic,
      },
    });
    sendSuccess(res, { plan }, 201);
  }),
);

ispRouter.put(
  '/plans/:id',
  requirePermission('isp.plans.write'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const body = createPlanSchema.partial().parse(req.body);

    const existing = await prisma.internetPlan.findFirst({
      where: { id, tenantId: req.tenantId! },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Plan no encontrado');

    const plan = await prisma.internetPlan.update({
      where: { id: existing.id },
      data: {
        ...(body.code !== undefined ? { code: body.code } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.downloadMbps !== undefined ? { downloadMbps: body.downloadMbps } : {}),
        ...(body.uploadMbps !== undefined ? { uploadMbps: body.uploadMbps } : {}),
        ...(body.priceCents !== undefined ? { priceCents: body.priceCents } : {}),
        ...(body.currency !== undefined ? { currency: body.currency } : {}),
        ...(body.mikrotikProfile !== undefined
          ? { mikrotikProfile: body.mikrotikProfile || null }
          : {}),
        ...(body.isPublic !== undefined ? { isPublic: body.isPublic } : {}),
      },
    });

    sendSuccess(res, { plan });
  }),
);

ispRouter.delete(
  '/plans/:id',
  requirePermission('isp.plans.delete'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.internetPlan.deleteMany({ where: { id, tenantId: req.tenantId! } });
    sendSuccess(res, { deletedId: id });
  }),
);

// ============================================================================
// CUSTOMERS & SERVICES (INCLUDING SUSPEND / RECONNECT)
// ============================================================================

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  documentType: z.string().trim().default('CC'),
  documentNumber: z.string().trim().min(3).max(40),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().min(5).max(40),
  address: z.string().trim().min(3).max(250),
  internetPlanId: z.string().optional().nullable(),
  routerNodeId: z.string().optional().nullable(),
  assignedIp: z.string().trim().max(45).optional().nullable(),
  pppoeUsername: z.string().trim().max(80).optional().nullable(),
  billingDay: z.coerce.number().int().min(1).max(28).default(1),
});

ispRouter.get(
  '/customers',
  requirePermission('isp.customers.read'),
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const tenantId = req.tenantId!;

    const customers = await prisma.customer.findMany({
      where: {
        tenantId,
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
                { documentNumber: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        services: {
          include: {
            internetPlan: { select: { id: true, name: true, downloadMbps: true, uploadMbps: true, priceCents: true } },
            routerNode: { select: { id: true, name: true, host: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    sendSuccess(res, { customers });
  }),
);

ispRouter.post(
  '/customers',
  requirePermission('isp.customers.write'),
  asyncHandler(async (req, res) => {
    const body = createCustomerSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { plan: true, _count: { select: { customers: true } } },
    });
    if (tenant?.plan && tenant._count.customers >= tenant.plan.maxCustomers) {
      throw new AppError(
        403,
        'PLAN_QUOTA_EXCEEDED',
        `Límite de abonados (${tenant.plan.maxCustomers}) alcanzado en el plan ${tenant.plan.name}.`,
      );
    }

    const code = `CLI-${String((tenant?._count.customers ?? 0) + 1).padStart(4, '0')}`;

    const customer = await prisma.customer.create({
      data: {
        tenantId,
        code,
        fullName: body.fullName,
        documentType: body.documentType,
        documentNumber: body.documentNumber,
        email: body.email || null,
        phone: body.phone,
        whatsappPhone: body.phone,
        address: body.address,
        ...(body.internetPlanId
          ? {
              services: {
                create: {
                  tenantId,
                  internetPlanId: body.internetPlanId,
                  routerNodeId: body.routerNodeId || null,
                  assignedIp: body.assignedIp || null,
                  pppoeUsername: body.pppoeUsername || null,
                  billingDay: body.billingDay,
                  status: 'ACTIVE',
                  installedAt: new Date(),
                },
              },
            }
          : {}),
      },
      include: { services: true },
    });

    await recordAudit({
      tenantId,
      userId: req.auth!.sub,
      action: 'isp.customer.created',
      entity: 'Customer',
      entityId: customer.id,
      metadata: { code: customer.code },
      ipAddress: req.ip,
    });

    sendSuccess(res, { customer }, 201);
  }),
);

ispRouter.post(
  '/services/:id/suspend',
  requirePermission('isp.routers.execute'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const tenantId = req.tenantId!;

    const service = await prisma.customerService.findFirst({
      where: { id, tenantId },
      include: { routerNode: true },
    });
    if (!service) throw new AppError(404, 'NOT_FOUND', 'Servicio no encontrado');

    await prisma.$transaction([
      prisma.customerService.update({
        where: { id: service.id },
        data: { status: 'CUT', suspendedAt: new Date() },
      }),
      prisma.networkActionLog.create({
        data: {
          tenantId,
          routerNodeId: service.routerNodeId,
          customerServiceId: service.id,
          action: 'suspend',
          status: 'ok',
          details: {
            assignedIp: service.assignedIp,
            pppoeUsername: service.pppoeUsername,
            router: service.routerNode?.name ?? 'Sin router asignado',
          },
        },
      }),
    ]);

    sendSuccess(res, { serviceId: service.id, status: 'CUT' });
  }),
);

ispRouter.post(
  '/services/:id/reconnect',
  requirePermission('isp.routers.execute'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const tenantId = req.tenantId!;

    const service = await prisma.customerService.findFirst({
      where: { id, tenantId },
      include: { routerNode: true },
    });
    if (!service) throw new AppError(404, 'NOT_FOUND', 'Servicio no encontrado');

    await prisma.$transaction([
      prisma.customerService.update({
        where: { id: service.id },
        data: { status: 'ACTIVE', suspendedAt: null },
      }),
      prisma.networkActionLog.create({
        data: {
          tenantId,
          routerNodeId: service.routerNodeId,
          customerServiceId: service.id,
          action: 'reconnect',
          status: 'ok',
          details: {
            assignedIp: service.assignedIp,
            pppoeUsername: service.pppoeUsername,
            router: service.routerNode?.name ?? 'Sin router asignado',
          },
        },
      }),
    ]);

    sendSuccess(res, { serviceId: service.id, status: 'ACTIVE' });
  }),
);

ispRouter.put(
  '/customers/:id',
  requirePermission('isp.customers.write'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const body = createCustomerSchema.partial().parse(req.body);
    const tenantId = req.tenantId!;

    const existing = await prisma.customer.findFirst({
      where: { id, tenantId },
      include: { services: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Abonado no encontrado');

    const updated = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({
        where: { id: existing.id },
        data: {
          ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
          ...(body.documentType !== undefined ? { documentType: body.documentType } : {}),
          ...(body.documentNumber !== undefined ? { documentNumber: body.documentNumber } : {}),
          ...(body.email !== undefined ? { email: body.email || null } : {}),
          ...(body.phone !== undefined ? { phone: body.phone, whatsappPhone: body.phone } : {}),
          ...(body.address !== undefined ? { address: body.address } : {}),
        },
      });

      const primaryService = existing.services[0];
      if (body.internetPlanId) {
        if (primaryService) {
          await tx.customerService.update({
            where: { id: primaryService.id },
            data: {
              internetPlanId: body.internetPlanId,
              routerNodeId: body.routerNodeId !== undefined ? body.routerNodeId || null : undefined,
              assignedIp: body.assignedIp !== undefined ? body.assignedIp || null : undefined,
              pppoeUsername:
                body.pppoeUsername !== undefined ? body.pppoeUsername || null : undefined,
              ...(body.billingDay !== undefined ? { billingDay: body.billingDay } : {}),
            },
          });
        } else {
          await tx.customerService.create({
            data: {
              tenantId,
              customerId: existing.id,
              internetPlanId: body.internetPlanId,
              routerNodeId: body.routerNodeId || null,
              assignedIp: body.assignedIp || null,
              pppoeUsername: body.pppoeUsername || null,
              billingDay: body.billingDay ?? 1,
              status: 'ACTIVE',
              installedAt: new Date(),
            },
          });
        }
      } else if (primaryService && (body.routerNodeId !== undefined || body.assignedIp !== undefined)) {
        await tx.customerService.update({
          where: { id: primaryService.id },
          data: {
            ...(body.routerNodeId !== undefined ? { routerNodeId: body.routerNodeId || null } : {}),
            ...(body.assignedIp !== undefined ? { assignedIp: body.assignedIp || null } : {}),
          },
        });
      }

      return customer;
    });

    await recordAudit({
      tenantId,
      userId: req.auth!.sub,
      action: 'isp.customer.updated',
      entity: 'Customer',
      entityId: updated.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { customer: updated });
  }),
);

ispRouter.delete(
  '/customers/:id',
  requirePermission('isp.customers.delete'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.customer.deleteMany({ where: { id, tenantId: req.tenantId! } });
    sendSuccess(res, { deletedId: id });
  }),
);

// ============================================================================
// BILLING: INVOICES & PAYMENTS (WITH AUTO-RECONNECT)
// ============================================================================

const recordPaymentSchema = z.object({
  invoiceId: z.string().min(1),
  amountCents: z.coerce.number().int().min(1),
  method: z.enum(['cash', 'bank_transfer', 'stripe', 'wompi', 'mercadopago']).default('cash'),
  reference: z.string().trim().max(120).optional().nullable(),
});

ispRouter.get(
  '/invoices',
  requirePermission('isp.billing.read'),
  asyncHandler(async (req, res) => {
    const invoices = await prisma.invoice.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        customer: { select: { id: true, code: true, fullName: true } },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    sendSuccess(res, { invoices });
  }),
);

ispRouter.post(
  '/invoices/generate-batch',
  requirePermission('isp.billing.write'),
  asyncHandler(async (req, res) => {
    const tenantId = req.tenantId!;
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const dueDate = new Date(now.getFullYear(), now.getMonth(), 10);
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;

    const activeServices = await prisma.customerService.findMany({
      where: { tenantId, status: { in: ['ACTIVE', 'SUSPENDED', 'CUT'] } },
      include: { customer: true, internetPlan: true },
    });

    let createdCount = 0;
    for (const svc of activeServices) {
      const invoiceNumber = `FAC-${ym}-${svc.customer.code}`;
      const existing = await prisma.invoice.findUnique({
        where: { tenantId_invoiceNumber: { tenantId, invoiceNumber } },
      });
      if (existing) continue;

      await prisma.invoice.create({
        data: {
          tenantId,
          customerId: svc.customerId,
          invoiceNumber,
          periodStart,
          periodEnd,
          dueDate,
          subtotalCents: svc.internetPlan.priceCents,
          taxCents: 0,
          totalCents: svc.internetPlan.priceCents,
          status: 'PENDING',
          items: [
            {
              description: `Servicio Internet — ${svc.internetPlan.name} (${svc.internetPlan.downloadMbps}/${svc.internetPlan.uploadMbps} Mbps)`,
              amountCents: svc.internetPlan.priceCents,
            },
          ],
        },
      });
      createdCount += 1;
    }

    sendSuccess(res, { createdCount }, 201);
  }),
);

ispRouter.post(
  '/payments',
  requirePermission('isp.billing.write'),
  asyncHandler(async (req, res) => {
    const body = recordPaymentSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const invoice = await prisma.invoice.findFirst({
      where: { id: body.invoiceId, tenantId },
    });
    if (!invoice) throw new AppError(404, 'NOT_FOUND', 'Factura no encontrada');

    const nextPaid = invoice.paidCents + body.amountCents;
    const nextStatus = nextPaid >= invoice.totalCents ? 'PAID' : 'PARTIAL';

    const [payment] = await prisma.$transaction([
      prisma.payment.create({
        data: {
          tenantId,
          invoiceId: invoice.id,
          amountCents: body.amountCents,
          method: body.method,
          reference: body.reference || null,
          recordedById: req.auth!.sub,
        },
      }),
      prisma.invoice.update({
        where: { id: invoice.id },
        data: { paidCents: nextPaid, status: nextStatus },
      }),
    ]);

    // Auto-reconnect suspended/cut services if customer has no overdue/pending invoices left
    let reconnectedCount = 0;
    if (nextStatus === 'PAID') {
      const remainingUnpaid = await prisma.invoice.count({
        where: {
          tenantId,
          customerId: invoice.customerId,
          status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] },
        },
      });
      if (remainingUnpaid === 0) {
        const reconnected = await prisma.customerService.updateMany({
          where: { tenantId, customerId: invoice.customerId, status: { in: ['CUT', 'SUSPENDED'] } },
          data: { status: 'ACTIVE', suspendedAt: null },
        });
        reconnectedCount = reconnected.count;
      }
    }

    sendSuccess(res, { payment, invoiceStatus: nextStatus, reconnectedCount }, 201);
  }),
);

// ============================================================================
// SUPPORT TICKETS
// ============================================================================

const createTicketSchema = z.object({
  customerId: z.string().min(1),
  category: z.enum(['outage', 'slow_speed', 'installation', 'billing', 'other']).default('outage'),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(3).max(2000),
});

ispRouter.get(
  '/tickets',
  requirePermission('isp.tickets.read'),
  asyncHandler(async (req, res) => {
    const tickets = await prisma.supportTicket.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        customer: { select: { id: true, code: true, fullName: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    sendSuccess(res, { tickets });
  }),
);

ispRouter.post(
  '/tickets',
  requirePermission('isp.tickets.write'),
  asyncHandler(async (req, res) => {
    const body = createTicketSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const count = await prisma.supportTicket.count({ where: { tenantId } });
    const ticketNumber = `TKT-${String(count + 1).padStart(4, '0')}`;

    const ticket = await prisma.supportTicket.create({
      data: {
        tenantId,
        ticketNumber,
        customerId: body.customerId,
        category: body.category,
        priority: body.priority,
        subject: body.subject,
        messages: {
          create: {
            senderType: 'staff',
            senderId: req.auth!.sub,
            body: body.message,
          },
        },
      },
      include: { customer: true, messages: true },
    });

    sendSuccess(res, { ticket }, 201);
  }),
);

ispRouter.patch(
  '/tickets/:id/status',
  requirePermission('isp.tickets.write'),
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const { status } = z
      .object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED']) })
      .parse(req.body);

    await prisma.supportTicket.updateMany({
      where: { id, tenantId: req.tenantId! },
      data: { status },
    });

    sendSuccess(res, { id, status });
  }),
);

export { ispRouter };
