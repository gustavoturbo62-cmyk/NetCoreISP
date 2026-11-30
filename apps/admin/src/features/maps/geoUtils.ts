export type LatLngTuple = [number, number];

export interface MapFeatureItem {
  id: string;
  mapId: string;
  type: 'POINT' | 'LINE' | 'POLYGON';
  category: string;
  name: string;
  description: string | null;
  color: string;
  coordinates: LatLngTuple | LatLngTuple[];
  metrics?: {
    lengthMeters?: number;
    areaSqMeters?: number;
  } | null;
  createdAt: string;
}

export interface CoverageMapDetail {
  id: string;
  name: string;
  description: string | null;
  zone: string | null;
  centerLat: number;
  centerLng: number;
  defaultZoom: number;
  basemap: 'street' | 'satellite' | 'dark' | 'topo';
  features: MapFeatureItem[];
}

export const FEATURE_CATEGORIES = [
  { id: 'tower', label: 'Torre / Nodo', defaultColor: '#2563EB' },
  { id: 'nap', label: 'Caja NAP / Splitter', defaultColor: '#10B981' },
  { id: 'fiber', label: 'Tendido Fibra / Enlace', defaultColor: '#F59E0B' },
  { id: 'coverage', label: 'Zona de Cobertura', defaultColor: '#6366F1' },
  { id: 'customer', label: 'Abonado / Cliente', defaultColor: '#EC4899' },
  { id: 'custom', label: 'Otro elemento', defaultColor: '#64748B' },
] as const;

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(a: LatLngTuple, b: LatLngTuple): number {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function calcPathLengthMeters(points: LatLngTuple[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Computes approximate geodesic polygon area in square meters (Shoelace on equirectangular projection).
 */
export function calcPolygonAreaSqMeters(points: LatLngTuple[]): number {
  if (points.length < 3) return 0;
  const avgLat = points.reduce((acc, p) => acc + p[0], 0) / points.length;
  const latFactor = 111320;
  const lngFactor = 111320 * Math.cos(toRad(avgLat));

  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const j = (i + 1) % points.length;
    const x1 = points[i][1] * lngFactor;
    const y1 = points[i][0] * latFactor;
    const x2 = points[j][1] * lngFactor;
    const y2 = points[j][0] * latFactor;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

export function formatArea(sqMeters: number): string {
  if (sqMeters >= 1_000_000) return `${(sqMeters / 1_000_000).toFixed(2)} km²`;
  if (sqMeters >= 10_000) return `${(sqMeters / 10_000).toFixed(2)} ha`;
  return `${Math.round(sqMeters)} m²`;
}
