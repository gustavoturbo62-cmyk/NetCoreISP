-- CreateEnum
CREATE TYPE "MapFeatureType" AS ENUM ('POINT', 'LINE', 'POLYGON');

-- CreateTable
CREATE TABLE "CoverageMap" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "zone" TEXT,
    "centerLat" DOUBLE PRECISION NOT NULL DEFAULT -12.0464,
    "centerLng" DOUBLE PRECISION NOT NULL DEFAULT -77.0428,
    "defaultZoom" INTEGER NOT NULL DEFAULT 13,
    "basemap" TEXT NOT NULL DEFAULT 'street',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoverageMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MapFeature" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mapId" TEXT NOT NULL,
    "type" "MapFeatureType" NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'custom',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#2563EB',
    "coordinates" JSONB NOT NULL,
    "metrics" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MapFeature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoverageMap_tenantId_idx" ON "CoverageMap"("tenantId");

-- CreateIndex
CREATE INDEX "MapFeature_tenantId_mapId_idx" ON "MapFeature"("tenantId", "mapId");

-- AddForeignKey
ALTER TABLE "CoverageMap" ADD CONSTRAINT "CoverageMap_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MapFeature" ADD CONSTRAINT "MapFeature_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MapFeature" ADD CONSTRAINT "MapFeature_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "CoverageMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
