import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requireTenant } from '../../middlewares/auth.js';
import { recordAudit } from '../../utils/audit.js';
import { AppError, asyncHandler, getParam, sendSuccess } from '../../utils/http.js';

const mapsRouter = Router();

mapsRouter.use(requireAuth, requireTenant);

const createMapSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).optional().nullable(),
  zone: z.string().trim().max(120).optional().nullable(),
  centerLat: z.coerce.number().min(-90).max(90).default(-12.0464),
  centerLng: z.coerce.number().min(-180).max(180).default(-77.0428),
  defaultZoom: z.coerce.number().int().min(3).max(20).default(13),
  basemap: z.enum(['street', 'satellite', 'dark', 'topo']).default('street'),
});

const updateMapSchema = createMapSchema.partial();

const createFeatureSchema = z.object({
  type: z.enum(['POINT', 'LINE', 'POLYGON']),
  category: z.string().trim().max(50).default('custom'),
  name: z.string().trim().min(1).max(140),
  description: z.string().trim().max(500).optional().nullable(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default('#2563EB'),
  coordinates: z.unknown(),
  metrics: z.record(z.unknown()).optional().nullable(),
});

const updateFeatureSchema = createFeatureSchema.partial().omit({ type: true });

mapsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const maps = await prisma.coverageMap.findMany({
      where: { tenantId: req.tenantId! },
      include: {
        features: { select: { id: true, type: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formatted = maps.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      zone: m.zone,
      centerLat: m.centerLat,
      centerLng: m.centerLng,
      defaultZoom: m.defaultZoom,
      basemap: m.basemap,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      counts: {
        total: m.features.length,
        points: m.features.filter((f) => f.type === 'POINT').length,
        lines: m.features.filter((f) => f.type === 'LINE').length,
        polygons: m.features.filter((f) => f.type === 'POLYGON').length,
      },
    }));

    sendSuccess(res, { maps: formatted });
  }),
);

mapsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createMapSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const map = await prisma.coverageMap.create({
      data: {
        tenantId,
        name: body.name,
        description: body.description || null,
        zone: body.zone || null,
        centerLat: body.centerLat,
        centerLng: body.centerLng,
        defaultZoom: body.defaultZoom,
        basemap: body.basemap,
      },
    });

    await recordAudit({
      tenantId,
      userId: req.auth!.sub,
      action: 'isp.map.created',
      entity: 'CoverageMap',
      entityId: map.id,
      ipAddress: req.ip,
    });

    sendSuccess(res, { map }, 201);
  }),
);

mapsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const map = await prisma.coverageMap.findFirst({
      where: { id, tenantId: req.tenantId! },
      include: {
        features: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!map) throw new AppError(404, 'NOT_FOUND', 'Mapa no encontrado');
    sendSuccess(res, { map });
  }),
);

mapsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    const body = updateMapSchema.parse(req.body);

    const existing = await prisma.coverageMap.findFirst({
      where: { id, tenantId: req.tenantId! },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Mapa no encontrado');

    const map = await prisma.coverageMap.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description || null } : {}),
        ...(body.zone !== undefined ? { zone: body.zone || null } : {}),
        ...(body.centerLat !== undefined ? { centerLat: body.centerLat } : {}),
        ...(body.centerLng !== undefined ? { centerLng: body.centerLng } : {}),
        ...(body.defaultZoom !== undefined ? { defaultZoom: body.defaultZoom } : {}),
        ...(body.basemap !== undefined ? { basemap: body.basemap } : {}),
      },
    });

    sendSuccess(res, { map });
  }),
);

mapsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = getParam(req.params.id);
    await prisma.coverageMap.deleteMany({ where: { id, tenantId: req.tenantId! } });
    sendSuccess(res, { deletedId: id });
  }),
);

// --- Map Features (Points, Lines, Polygons) ---

mapsRouter.post(
  '/:id/features',
  asyncHandler(async (req, res) => {
    const mapId = getParam(req.params.id);
    const body = createFeatureSchema.parse(req.body);
    const tenantId = req.tenantId!;

    const map = await prisma.coverageMap.findFirst({ where: { id: mapId, tenantId } });
    if (!map) throw new AppError(404, 'NOT_FOUND', 'Mapa no encontrado');

    const feature = await prisma.mapFeature.create({
      data: {
        tenantId,
        mapId: map.id,
        type: body.type,
        category: body.category,
        name: body.name,
        description: body.description || null,
        color: body.color,
        coordinates: body.coordinates as object,
        metrics: body.metrics ? (body.metrics as object) : undefined,
      },
    });

    sendSuccess(res, { feature }, 201);
  }),
);

mapsRouter.put(
  '/:id/features/:featureId',
  asyncHandler(async (req, res) => {
    const mapId = getParam(req.params.id);
    const featureId = getParam(req.params.featureId, 'featureId');
    const body = updateFeatureSchema.parse(req.body);

    const existing = await prisma.mapFeature.findFirst({
      where: { id: featureId, mapId, tenantId: req.tenantId! },
    });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Elemento de mapa no encontrado');

    const feature = await prisma.mapFeature.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.description !== undefined ? { description: body.description || null } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.coordinates !== undefined ? { coordinates: body.coordinates as object } : {}),
        ...(body.metrics !== undefined
          ? { metrics: (body.metrics ?? undefined) as object | undefined }
          : {}),
      },
    });

    sendSuccess(res, { feature });
  }),
);

mapsRouter.delete(
  '/:id/features/:featureId',
  asyncHandler(async (req, res) => {
    const mapId = getParam(req.params.id);
    const featureId = getParam(req.params.featureId, 'featureId');
    await prisma.mapFeature.deleteMany({
      where: { id: featureId, mapId, tenantId: req.tenantId! },
    });
    sendSuccess(res, { deletedId: featureId });
  }),
);

export { mapsRouter };
