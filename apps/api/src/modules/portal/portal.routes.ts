import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';

const portalRouter = Router();

const lookupSchema = z.object({
  documentNumber: z.string().trim().min(3),
  customerCode: z.string().trim().toUpperCase().min(3),
});

const portalTicketSchema = z.object({
  documentNumber: z.string().trim().min(3),
  customerCode: z.string().trim().toUpperCase().min(3),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(5).max(2000),
});

portalRouter.get(
  '/public-plans',
  asyncHandler(async (_req, res) => {
    const plans = await prisma.internetPlan.findMany({
      where: { isPublic: true, isActive: true },
      select: {
        id: true,
        code: true,
        name: true,
        downloadMbps: true,
        uploadMbps: true,
        priceCents: true,
        currency: true,
      },
      orderBy: { priceCents: 'asc' },
      take: 12,
    });
    sendSuccess(res, { plans });
  }),
);

portalRouter.get(
  '/customer/:code',
  asyncHandler(async (req, res) => {
    const code = getParam(req.params.code, 'code').trim().toUpperCase();

    const customer = await prisma.customer.findFirst({
      where: { code, isActive: true },
      select: {
        id: true,
        code: true,
        fullName: true,
        documentType: true,
        documentNumber: true,
        phone: true,
        address: true,
        createdAt: true,
        tenant: {
          select: {
            name: true,
            slug: true,
          },
        },
        services: {
          select: {
            id: true,
            status: true,
            assignedIp: true,
            billingDay: true,
            installedAt: true,
            internetPlan: {
              select: {
                code: true,
                name: true,
                downloadMbps: true,
                uploadMbps: true,
                priceCents: true,
                currency: true,
              },
            },
            routerNode: {
              select: {
                name: true,
                zone: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            dueDate: true,
            totalCents: true,
            paidCents: true,
            status: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 8,
        },
        tickets: {
          select: {
            id: true,
            ticketNumber: true,
            subject: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!customer) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', `No se encontró la ficha del cliente ${code}`);
    }

    sendSuccess(res, { customer });
  }),
);

portalRouter.post(
  '/lookup',
  asyncHandler(async (req, res) => {
    const { documentNumber, customerCode } = lookupSchema.parse(req.body);

    const customer = await prisma.customer.findFirst({
      where: { documentNumber, code: customerCode, isActive: true },
      select: {
        id: true,
        code: true,
        fullName: true,
        address: true,
        services: {
          select: {
            id: true,
            status: true,
            assignedIp: true,
            billingDay: true,
            internetPlan: {
              select: { name: true, downloadMbps: true, uploadMbps: true, priceCents: true, currency: true },
            },
          },
        },
        invoices: {
          select: {
            id: true,
            invoiceNumber: true,
            dueDate: true,
            totalCents: true,
            paidCents: true,
            status: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 6,
        },
        tickets: {
          select: {
            id: true,
            ticketNumber: true,
            subject: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!customer) {
      throw new AppError(
        404,
        'CUSTOMER_NOT_FOUND',
        'No encontramos un abonado con ese número de documento y código de cliente.',
      );
    }

    sendSuccess(res, { customer });
  }),
);

portalRouter.post(
  '/tickets',
  asyncHandler(async (req, res) => {
    const body = portalTicketSchema.parse(req.body);
    const customer = await prisma.customer.findFirst({
      where: { documentNumber: body.documentNumber, code: body.customerCode, isActive: true },
    });
    if (!customer) {
      throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Datos de abonado inválidos');
    }

    const count = await prisma.supportTicket.count({ where: { tenantId: customer.tenantId } });
    const ticketNumber = `TKT-${String(count + 1).padStart(4, '0')}`;

    const ticket = await prisma.supportTicket.create({
      data: {
        tenantId: customer.tenantId,
        ticketNumber,
        customerId: customer.id,
        category: 'outage',
        priority: 'normal',
        subject: body.subject,
        messages: {
          create: {
            senderType: 'customer',
            senderId: customer.id,
            body: body.message,
          },
        },
      },
    });

    sendSuccess(res, { ticket }, 201);
  }),
);

export { portalRouter };
