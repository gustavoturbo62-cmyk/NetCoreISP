import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowLeft,
  BookOpen,
  Box,
  Check,
  LocateFixed,
  MapPin,
  MousePointer2,
  Pentagon,
  Ruler,
  Search,
  Spline,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import {
  calcPathLengthMeters,
  calcPolygonAreaSqMeters,
  FEATURE_CATEGORIES,
  formatArea,
  formatDistance,
  type CoverageMapDetail,
  type LatLngTuple,
  type MapFeatureItem,
} from './geoUtils';

type ActiveTool = 'select' | 'point' | 'line' | 'polygon' | 'ruler';
type BasemapKey = 'street' | 'satellite' | 'topo' | 'dark';

const TILE_LAYERS: Record<
  BasemapKey,
  { url: string; attribution: string; label: string; maxNativeZoom: number }
> = {
  street: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Street Map',
    label: 'Calle',
    maxNativeZoom: 16,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
    label: 'Satélite',
    maxNativeZoom: 15,
  },
  topo: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Topo',
    label: 'Topo',
    maxNativeZoom: 15,
  },
  dark: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri Dark Gray',
    label: 'Oscuro',
    maxNativeZoom: 15,
  },
};

function createPinIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'netcore-map-pin',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.45);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function buildGeoJsonCollection(features: MapFeatureItem[]) {
  const geoFeatures = features
    .map((f) => {
      if (
        f.type === 'POINT' &&
        Array.isArray(f.coordinates) &&
        typeof f.coordinates[0] === 'number'
      ) {
        const [lat, lng] = f.coordinates as LatLngTuple;
        return {
          type: 'Feature' as const,
          properties: { id: f.id, name: f.name, color: f.color },
          geometry: { type: 'Point' as const, coordinates: [lng, lat] },
        };
      }
      if (f.type === 'LINE' && Array.isArray(f.coordinates)) {
        const coords = (f.coordinates as LatLngTuple[]).map(([lat, lng]) => [lng, lat]);
        return {
          type: 'Feature' as const,
          properties: { id: f.id, name: f.name, color: f.color },
          geometry: { type: 'LineString' as const, coordinates: coords },
        };
      }
      if (f.type === 'POLYGON' && Array.isArray(f.coordinates)) {
        const ring = (f.coordinates as LatLngTuple[]).map(([lat, lng]) => [lng, lat]);
        if (ring.length >= 3) ring.push(ring[0]);
        return {
          type: 'Feature' as const,
          properties: { id: f.id, name: f.name, color: f.color },
          geometry: { type: 'Polygon' as const, coordinates: [ring] },
        };
      }
      return null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    type: 'FeatureCollection' as const,
    features: geoFeatures,
  };
}

export function MapEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [mapData, setMapData] = useState<CoverageMapDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [is3D, setIs3D] = useState(false);
  const [basemap, setBasemap] = useState<BasemapKey>('street');
  const [tool, setTool] = useState<ActiveTool>('select');

  // Draft geometry state
  const [draftPoints, setDraftPoints] = useState<LatLngTuple[]>([]);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState('tower');
  const [draftColor, setDraftColor] = useState('#2563EB');
  const [draftDesc, setDraftDesc] = useState('');
  const [savingFeature, setSavingFeature] = useState(false);

  // Library drawer state
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [libSearch, setLibSearch] = useState('');
  const [libFilter, setLibFilter] = useState<'ALL' | 'POINT' | 'LINE' | 'POLYGON'>('ALL');
  const [selectedFeature, setSelectedFeature] = useState<MapFeatureItem | null>(null);

  // Refs for Leaflet (2D) & MapLibre (3D)
  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const featuresGroupRef = useRef<L.LayerGroup | null>(null);
  const draftGroupRef = useRef<L.LayerGroup | null>(null);
  const currentBasemapRef = useRef<BasemapKey>('street');
  const viewStateRef = useRef<{ lat: number; lng: number; zoom: number }>({
    lat: -12.0464,
    lng: -77.0428,
    zoom: 13,
  });

  const map3DContainerRef = useRef<HTMLDivElement | null>(null);
  const map3DRef = useRef<maplibregl.Map | null>(null);
  const map3DLoadedRef = useRef(false);

  const loadMap = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ map: CoverageMapDetail }>(`/admin/api/v1/isp/maps/${id}`);
      setMapData(res.map);
      setBasemap(res.map.basemap);
      currentBasemapRef.current = res.map.basemap;
      viewStateRef.current = {
        lat: res.map.centerLat,
        lng: res.map.centerLng,
        zoom: res.map.defaultZoom,
      };
    } catch (err) {
      toast.error('Error cargando mapa', err instanceof Error ? err.message : 'Error');
      navigate('/maps');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    void loadMap();
  }, [loadMap]);

  const selectTool = (next: ActiveTool) => {
    setTool(next);
    setDraftPoints([]);
    setDraftName('');
    setDraftDesc('');
    if (next === 'point') {
      setDraftCategory('tower');
      setDraftColor('#2563EB');
    } else if (next === 'line') {
      setDraftCategory('fiber');
      setDraftColor('#F59E0B');
    } else if (next === 'polygon') {
      setDraftCategory('coverage');
      setDraftColor('#6366F1');
    }
  };

  // Initialize Leaflet 2D map once per map ID / 2D switch
  useEffect(() => {
    if (is3D || !mapData?.id || !leafletContainerRef.current) return;

    const container = leafletContainerRef.current;
    const map = L.map(container, {
      center: [viewStateRef.current.lat, viewStateRef.current.lng],
      zoom: viewStateRef.current.zoom,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomleft' }).addTo(map);

    const activeTile = TILE_LAYERS[currentBasemapRef.current];
    const tile = L.tileLayer(activeTile.url, {
      attribution: activeTile.attribution,
      maxZoom: 20,
      maxNativeZoom: activeTile.maxNativeZoom,
    }).addTo(map);

    const fGroup = L.layerGroup().addTo(map);
    const dGroup = L.layerGroup().addTo(map);

    map.on('moveend zoomend', () => {
      const c = map.getCenter();
      viewStateRef.current = { lat: c.lat, lng: c.lng, zoom: map.getZoom() };
    });

    leafletMapRef.current = map;
    tileLayerRef.current = tile;
    featuresGroupRef.current = fGroup;
    draftGroupRef.current = dGroup;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(container);

    const initTimer = window.setTimeout(() => map.invalidateSize({ animate: false }), 100);

    return () => {
      window.clearTimeout(initTimer);
      ro.disconnect();
      map.remove();
      leafletMapRef.current = null;
      tileLayerRef.current = null;
      featuresGroupRef.current = null;
      draftGroupRef.current = null;
    };
  }, [is3D, mapData?.id]);

  // Swap Leaflet tile layer ONLY when user changes basemap
  useEffect(() => {
    currentBasemapRef.current = basemap;
    if (is3D || !leafletMapRef.current) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    const activeTile = TILE_LAYERS[basemap];
    tileLayerRef.current = L.tileLayer(activeTile.url, {
      attribution: activeTile.attribution,
      maxZoom: 20,
      maxNativeZoom: activeTile.maxNativeZoom,
    }).addTo(leafletMapRef.current);
  }, [basemap, is3D]);

  // Handle Leaflet click events for drawing & ruler tools
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || is3D) return;

    const container = map.getContainer();
    container.style.cursor = tool === 'select' ? '' : 'crosshair';

    const onClick = (e: L.LeafletMouseEvent) => {
      const pt: LatLngTuple = [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))];
      if (tool === 'point') {
        setDraftPoints([pt]);
      } else if (tool === 'line' || tool === 'polygon' || tool === 'ruler') {
        setDraftPoints((prev) => [...prev, pt]);
      }
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
      container.style.cursor = '';
    };
  }, [tool, is3D, mapData?.id]);

  // Render saved features on Leaflet 2D (without ever touching tiles)
  useEffect(() => {
    const group = featuresGroupRef.current;
    if (!group || !mapData || is3D) return;

    group.clearLayers();

    for (const feat of mapData.features) {
      if (
        feat.type === 'POINT' &&
        Array.isArray(feat.coordinates) &&
        typeof feat.coordinates[0] === 'number'
      ) {
        const coords = feat.coordinates as LatLngTuple;
        const marker = L.marker(coords, { icon: createPinIcon(feat.color) });
        marker.bindTooltip(feat.name, { direction: 'top', offset: [0, -8] });
        marker.on('click', () => setSelectedFeature(feat));
        marker.addTo(group);
      } else if (feat.type === 'LINE' && Array.isArray(feat.coordinates)) {
        const pts = feat.coordinates as LatLngTuple[];
        const poly = L.polyline(pts, { color: feat.color, weight: 3.5, opacity: 0.92 });
        const len = feat.metrics?.lengthMeters ?? calcPathLengthMeters(pts);
        poly.bindTooltip(`${feat.name} · ${formatDistance(len)}`, { sticky: true });
        poly.on('click', () => setSelectedFeature(feat));
        poly.addTo(group);
      } else if (feat.type === 'POLYGON' && Array.isArray(feat.coordinates)) {
        const pts = feat.coordinates as LatLngTuple[];
        const area = feat.metrics?.areaSqMeters ?? calcPolygonAreaSqMeters(pts);
        const shape = L.polygon(pts, {
          color: feat.color,
          weight: 2,
          fillColor: feat.color,
          fillOpacity: 0.24,
        });
        shape.bindTooltip(`${feat.name} · ${formatArea(area)}`, { sticky: true });
        shape.on('click', () => setSelectedFeature(feat));
        shape.addTo(group);
      }
    }
  }, [mapData, is3D]);

  // Render live draft geometry & ruler on Leaflet 2D
  useEffect(() => {
    const group = draftGroupRef.current;
    if (!group || is3D) return;
    group.clearLayers();

    if (draftPoints.length === 0) return;

    const previewColor = tool === 'ruler' ? '#EF4444' : draftColor;

    for (const pt of draftPoints) {
      L.circleMarker(pt, {
        radius: 5,
        color: '#ffffff',
        weight: 2,
        fillColor: previewColor,
        fillOpacity: 1,
      }).addTo(group);
    }

    if ((tool === 'line' || tool === 'ruler') && draftPoints.length >= 2) {
      L.polyline(draftPoints, {
        color: previewColor,
        weight: 3,
        dashArray: tool === 'ruler' ? '6, 6' : undefined,
      }).addTo(group);
    } else if (tool === 'polygon' && draftPoints.length >= 2) {
      if (draftPoints.length >= 3) {
        L.polygon(draftPoints, {
          color: previewColor,
          weight: 2,
          dashArray: '5, 5',
          fillColor: previewColor,
          fillOpacity: 0.22,
        }).addTo(group);
      } else {
        L.polyline(draftPoints, { color: previewColor, weight: 2, dashArray: '5, 5' }).addTo(group);
      }
    }
  }, [draftPoints, tool, draftColor, is3D]);

  // Initialize stable MapLibre GL 3D Relieve View (recreates ONLY on is3D / basemap / mapId)
  useEffect(() => {
    if (!is3D || !mapData?.id || !map3DContainerRef.current) return;

    map3DLoadedRef.current = false;
    const activeTile = TILE_LAYERS[basemap];
    const safeZoom = Math.min(14, Math.max(5, viewStateRef.current.zoom - 1));

    const map3d = new maplibregl.Map({
      container: map3DContainerRef.current,
      center: [viewStateRef.current.lng, viewStateRef.current.lat],
      zoom: safeZoom,
      pitch: 58,
      bearing: -15,
      maxPitch: 75,
      maxZoom: 17,
      style: {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: [activeTile.url],
            tileSize: 256,
            maxzoom: activeTile.maxNativeZoom,
            attribution: activeTile.attribution,
          },
          terrainDem: {
            type: 'raster-dem',
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
            tileSize: 256,
            encoding: 'terrarium',
            maxzoom: 13,
          },
          hillshadeDem: {
            type: 'raster-dem',
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
            tileSize: 256,
            encoding: 'terrarium',
            maxzoom: 13,
          },
        },
        terrain: {
          source: 'terrainDem',
          exaggeration: 1.4,
        },
        layers: [
          {
            id: 'sky-bg',
            type: 'background',
            paint: {
              'background-color': '#0f172a',
            },
          },
          {
            id: 'basemap-layer',
            type: 'raster',
            source: 'basemap',
          },
          {
            id: 'hillshade-layer',
            type: 'hillshade',
            source: 'hillshadeDem',
            paint: {
              'hillshade-shadow-color': '#09090b',
              'hillshade-exaggeration': 0.3,
            },
          },
        ],
      },
    });

    map3d.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left');

    map3d.on('load', () => {
      map3DLoadedRef.current = true;
      map3d.addSource('isp-features', {
        type: 'geojson',
        data: buildGeoJsonCollection(mapData.features),
      });

      map3d.addLayer({
        id: 'isp-polygons-fill',
        type: 'fill',
        source: 'isp-features',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.3,
        },
      });

      map3d.addLayer({
        id: 'isp-lines',
        type: 'line',
        source: 'isp-features',
        filter: ['in', ['geometry-type'], ['literal', ['LineString', 'Polygon']]],
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.5,
        },
      });

      map3d.addLayer({
        id: 'isp-points',
        type: 'circle',
        source: 'isp-features',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 7,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      });
    });

    map3d.on('moveend zoomend', () => {
      const c = map3d.getCenter();
      viewStateRef.current = { lat: c.lat, lng: c.lng, zoom: Math.round(map3d.getZoom()) };
    });

    map3DRef.current = map3d;

    return () => {
      map3DLoadedRef.current = false;
      map3d.remove();
      map3DRef.current = null;
    };
  }, [is3D, basemap, mapData?.id]);

  // Smoothly update 3D GeoJSON without recreating the 3D map
  useEffect(() => {
    if (!is3D || !map3DLoadedRef.current || !map3DRef.current || !mapData) return;
    const src = map3DRef.current.getSource('isp-features') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(buildGeoJsonCollection(mapData.features));
    }
  }, [mapData?.features, is3D]);

  const handleSaveFeature = async () => {
    if (!mapData || !draftName.trim()) {
      toast.warning('Nombre requerido', 'Ingresa un nombre para el elemento.');
      return;
    }

    const type: 'POINT' | 'LINE' | 'POLYGON' =
      tool === 'point' ? 'POINT' : tool === 'line' ? 'LINE' : 'POLYGON';

    if (type === 'POINT' && draftPoints.length < 1) return;
    if (type === 'LINE' && draftPoints.length < 2) {
      toast.warning('Faltan puntos', 'Haz clic en al menos 2 puntos para trazar la línea.');
      return;
    }
    if (type === 'POLYGON' && draftPoints.length < 3) {
      toast.warning('Faltan vértices', 'Haz clic en al menos 3 puntos para cerrar el área.');
      return;
    }

    const coordinates = type === 'POINT' ? draftPoints[0] : draftPoints;
    const metrics =
      type === 'LINE'
        ? { lengthMeters: calcPathLengthMeters(draftPoints) }
        : type === 'POLYGON'
          ? { areaSqMeters: calcPolygonAreaSqMeters(draftPoints) }
          : undefined;

    setSavingFeature(true);
    try {
      const res = await apiRequest<{ feature: MapFeatureItem }>(
        `/admin/api/v1/isp/maps/${mapData.id}/features`,
        {
          method: 'POST',
          body: JSON.stringify({
            type,
            category: draftCategory,
            name: draftName.trim(),
            description: draftDesc.trim() || null,
            color: draftColor,
            coordinates,
            metrics,
          }),
        },
      );
      setMapData((prev) =>
        prev ? { ...prev, features: [res.feature, ...prev.features] } : prev,
      );
      toast.success('Elemento guardado', `"${res.feature.name}" agregado a la biblioteca.`);
      selectTool('select');
    } catch (err) {
      toast.error('Error guardando elemento', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingFeature(false);
    }
  };

  const handleDeleteFeature = async (feat: MapFeatureItem) => {
    if (!mapData) return;
    const ok = await confirm({
      title: `¿Eliminar "${feat.name}"?`,
      description: 'Este elemento se quitará permanentemente del mapa.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;

    await apiRequest(`/admin/api/v1/isp/maps/${mapData.id}/features/${feat.id}`, {
      method: 'DELETE',
    });
    setMapData((prev) =>
      prev ? { ...prev, features: prev.features.filter((f) => f.id !== feat.id) } : prev,
    );
    if (selectedFeature?.id === feat.id) setSelectedFeature(null);
    toast.info('Elemento eliminado');
  };

  const focusFeature = (feat: MapFeatureItem) => {
    setSelectedFeature(feat);
    if (
      feat.type === 'POINT' &&
      Array.isArray(feat.coordinates) &&
      typeof feat.coordinates[0] === 'number'
    ) {
      const [lat, lng] = feat.coordinates as LatLngTuple;
      if (is3D && map3DRef.current) {
        map3DRef.current.flyTo({ center: [lng, lat], zoom: 14, pitch: 58 });
      } else if (leafletMapRef.current) {
        leafletMapRef.current.flyTo([lat, lng], 16);
      }
    } else if (Array.isArray(feat.coordinates) && feat.coordinates.length > 0) {
      const pts = feat.coordinates as LatLngTuple[];
      if (is3D && map3DRef.current) {
        const [lat, lng] = pts[0];
        map3DRef.current.flyTo({ center: [lng, lat], zoom: 14, pitch: 58 });
      } else if (leafletMapRef.current) {
        leafletMapRef.current.fitBounds(L.latLngBounds(pts), { padding: [60, 60] });
      }
    }
  };

  const handleCenterAll = () => {
    if (!mapData) return;
    const allPts: LatLngTuple[] = [];
    for (const f of mapData.features) {
      if (f.type === 'POINT' && typeof f.coordinates[0] === 'number') {
        allPts.push(f.coordinates as LatLngTuple);
      } else if (Array.isArray(f.coordinates)) {
        allPts.push(...(f.coordinates as LatLngTuple[]));
      }
    }
    if (allPts.length === 0) {
      if (!is3D && leafletMapRef.current) {
        leafletMapRef.current.setView([mapData.centerLat, mapData.centerLng], mapData.defaultZoom);
      } else if (is3D && map3DRef.current) {
        map3DRef.current.flyTo({
          center: [mapData.centerLng, mapData.centerLat],
          zoom: Math.min(14, mapData.defaultZoom),
          pitch: 58,
        });
      }
      return;
    }
    if (!is3D && leafletMapRef.current) {
      leafletMapRef.current.fitBounds(L.latLngBounds(allPts), { padding: [60, 60] });
    } else if (is3D && map3DRef.current) {
      const [lat, lng] = allPts[0];
      map3DRef.current.flyTo({ center: [lng, lat], zoom: 14, pitch: 58 });
    }
  };

  const filteredLibrary = useMemo(() => {
    if (!mapData) return [];
    return mapData.features.filter((f) => {
      if (libFilter !== 'ALL' && f.type !== libFilter) return false;
      if (!libSearch.trim()) return true;
      return `${f.name} ${f.category} ${f.description ?? ''}`
        .toLowerCase()
        .includes(libSearch.trim().toLowerCase());
    });
  }, [mapData, libFilter, libSearch]);

  const liveRulerDistance = useMemo(
    () => (draftPoints.length >= 2 ? calcPathLengthMeters(draftPoints) : 0),
    [draftPoints],
  );

  const liveAreaSqM = useMemo(
    () => (draftPoints.length >= 3 ? calcPolygonAreaSqMeters(draftPoints) : 0),
    [draftPoints],
  );

  if (loading || !mapData) {
    return (
      <div className="h-[calc(100vh-3rem)] flex items-center justify-center">
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Cargando mapa de cobertura...
        </span>
      </div>
    );
  }

  return (
    <div
      className="relative isolate w-full h-[calc(100vh-2.6rem)] rounded-2xl border overflow-hidden"
      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* 2D Leaflet Canvas OR 3D MapLibre Terrain Canvas */}
      {!is3D ? (
        <div ref={leafletContainerRef} className="w-full h-full z-0" />
      ) : (
        <div ref={map3DContainerRef} className="w-full h-full z-0" />
      )}

      {/* TOP-LEFT FLOATING PILL */}
      <div
        className="absolute top-3 left-3 z-[400] flex items-center gap-2 rounded-xl border px-2.5 py-1.5 shadow-lg backdrop-blur-md max-w-[260px] sm:max-w-xs"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => navigate('/maps')}
          className="p-1 rounded-lg hover:opacity-80 cursor-pointer shrink-0"
          title="Volver a Mapas"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <p className="text-xs font-semibold truncate">{mapData.name}</p>
          <p className="text-[10px] font-mono-tech truncate" style={{ color: 'var(--text-muted)' }}>
            {mapData.features.length} elementos · {is3D ? '3D Relieve' : '2D Leaflet'}
          </p>
        </div>
      </div>

      {/* TOP-CENTER FLOATING DOCK */}
      <div
        className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] hidden lg:flex items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {(
          [
            { id: 'select', label: 'Seleccionar', icon: MousePointer2 },
            { id: 'point', label: 'Punto', icon: MapPin },
            { id: 'line', label: 'Línea', icon: Spline },
            { id: 'polygon', label: 'Área', icon: Pentagon },
            { id: 'ruler', label: 'Regla', icon: Ruler },
          ] as const
        ).map((item) => {
          const active = !is3D && tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={is3D && item.id !== 'select'}
              onClick={() => selectTool(item.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors disabled:opacity-35"
              style={{
                backgroundColor: active ? 'var(--brand-primary)' : 'transparent',
                color: active ? 'var(--brand-primary-foreground)' : 'var(--text-primary)',
              }}
              title={is3D && item.id !== 'select' ? 'Cambia a 2D para dibujar' : item.label}
            >
              <item.icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="h-5 w-px mx-1" style={{ backgroundColor: 'var(--border-subtle)' }} />

        <button
          type="button"
          onClick={handleCenterAll}
          className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
          title="Centrar vista"
        >
          <LocateFixed className="h-3.5 w-3.5" />
        </button>

        <select
          value={basemap}
          onChange={(e) => setBasemap(e.target.value as BasemapKey)}
          className="text-xs font-medium rounded-lg px-2 py-1.5 outline-none cursor-pointer"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
          aria-label="Mapa base"
        >
          <option value="street">Calle</option>
          <option value="satellite">Satélite</option>
          <option value="topo">Topográfico</option>
          <option value="dark">Oscuro</option>
        </select>

        <button
          type="button"
          onClick={() => {
            setIs3D((prev) => !prev);
            selectTool('select');
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
          style={{
            backgroundColor: is3D ? 'var(--brand-primary)' : 'var(--bg-canvas)',
            color: is3D ? 'var(--brand-primary-foreground)' : 'var(--text-primary)',
          }}
        >
          <Box className="h-3.5 w-3.5" />
          3D Relieve
        </button>
      </div>

      {/* TOP-RIGHT: Library Toggle */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setIs3D((prev) => !prev);
            selectTool('select');
          }}
          className="lg:hidden inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-semibold shadow-lg backdrop-blur-md cursor-pointer"
          style={{
            backgroundColor: is3D
              ? 'var(--brand-primary)'
              : 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
            borderColor: 'var(--border-subtle)',
            color: is3D ? 'var(--brand-primary-foreground)' : 'var(--text-primary)',
          }}
        >
          <Box className="h-3.5 w-3.5" />
          3D
        </button>
        <button
          type="button"
          onClick={() => setLibraryOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium shadow-lg backdrop-blur-md cursor-pointer"
          style={{
            backgroundColor: libraryOpen
              ? 'var(--brand-primary)'
              : 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
            borderColor: 'var(--border-subtle)',
            color: libraryOpen ? 'var(--brand-primary-foreground)' : 'var(--text-primary)',
          }}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Biblioteca</span>
        </button>
      </div>

      {/* FLOATING RULER PILL */}
      {tool === 'ruler' && !is3D && (
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[400] rounded-xl border px-4 py-2.5 shadow-xl backdrop-blur-md flex items-center gap-3"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 95%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Ruler className="h-4 w-4" style={{ color: '#EF4444' }} />
          <div className="text-xs">
            <span style={{ color: 'var(--text-muted)' }}>Distancia medida: </span>
            <span className="font-mono-tech font-semibold">
              {formatDistance(liveRulerDistance)}
            </span>
            <span className="text-[11px] ml-2" style={{ color: 'var(--text-muted)' }}>
              ({draftPoints.length} puntos)
            </span>
          </div>
          {draftPoints.length > 0 && (
            <button
              type="button"
              onClick={() => setDraftPoints([])}
              className="text-xs font-medium px-2 py-1 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              Limpiar
            </button>
          )}
        </div>
      )}

      {/* FLOATING COMPACT SAVE PANEL */}
      {(tool === 'point' || tool === 'line' || tool === 'polygon') && !is3D && (
        <div
          className="absolute bottom-4 left-14 z-[400] w-80 rounded-2xl border p-4 shadow-2xl backdrop-blur-md space-y-3"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 95%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">
              {tool === 'point'
                ? 'Nuevo Punto en Mapa'
                : tool === 'line'
                  ? `Nueva Línea (${formatDistance(liveRulerDistance)})`
                  : `Nueva Área (${formatArea(liveAreaSqM)})`}
            </span>
            <button
              type="button"
              onClick={() => selectTool('select')}
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {draftPoints.length === 0
              ? 'Haz clic sobre el mapa para marcar la ubicación.'
              : `${draftPoints.length} punto(s) marcado(s) en el mapa.`}
          </p>

          <input
            placeholder="Nombre (ej. Torre Norte / Troncal FO-01)"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          />

          <div className="grid grid-cols-3 gap-2">
            <select
              value={draftCategory}
              onChange={(e) => {
                setDraftCategory(e.target.value);
                const found = FEATURE_CATEGORIES.find((c) => c.id === e.target.value);
                if (found) setDraftColor(found.defaultColor);
              }}
              className="col-span-2 rounded-lg border px-2 py-1.5 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              {FEATURE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="color"
              value={draftColor}
              onChange={(e) => setDraftColor(e.target.value)}
              className="w-full h-8 rounded-lg border cursor-pointer p-0.5"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={draftPoints.length === 0}
              onClick={() => setDraftPoints((prev) => prev.slice(0, -1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Undo2 className="h-3.5 w-3.5" />
              Deshacer
            </button>
            <button
              type="button"
              disabled={savingFeature || draftPoints.length === 0 || !draftName.trim()}
              onClick={() => void handleSaveFeature()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              <Check className="h-3.5 w-3.5" />
              {savingFeature ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      )}

      {/* RIGHT COLLAPSIBLE FLOATING LIBRARY */}
      {libraryOpen && (
        <aside
          className="absolute top-14 right-3 bottom-3 z-[400] w-72 rounded-2xl border shadow-xl backdrop-blur-md flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="relative">
              <Search
                className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Buscar en este mapa..."
                className="w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              />
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['ALL', 'Todo'],
                  ['POINT', 'Puntos'],
                  ['LINE', 'Líneas'],
                  ['POLYGON', 'Áreas'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLibFilter(key)}
                  className="py-1 rounded-md text-[10px] font-medium cursor-pointer"
                  style={{
                    backgroundColor:
                      libFilter === key
                        ? 'color-mix(in srgb, var(--brand-primary) 15%, transparent)'
                        : 'var(--bg-canvas)',
                    color: libFilter === key ? 'var(--brand-primary)' : 'var(--text-muted)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredLibrary.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Sin elementos en esta vista
              </div>
            ) : (
              filteredLibrary.map((feat) => {
                const isSelected = selectedFeature?.id === feat.id;
                const metricText =
                  feat.type === 'LINE' && feat.metrics?.lengthMeters
                    ? formatDistance(feat.metrics.lengthMeters)
                    : feat.type === 'POLYGON' && feat.metrics?.areaSqMeters
                      ? formatArea(feat.metrics.areaSqMeters)
                      : feat.category;

                return (
                  <div
                    key={feat.id}
                    onClick={() => focusFeature(feat)}
                    className="rounded-xl border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    style={{
                      borderColor: isSelected ? 'var(--brand-primary)' : 'var(--border-subtle)',
                      backgroundColor: isSelected
                        ? 'color-mix(in srgb, var(--brand-primary) 10%, var(--bg-canvas))'
                        : 'var(--bg-canvas)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: feat.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{feat.name}</p>
                        <p
                          className="text-[10px] font-mono-tech truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {feat.type} · {metricText}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteFeature(feat);
                      }}
                      className="p-1 rounded-md opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                      style={{ color: 'var(--brand-danger)' }}
                      title="Eliminar elemento"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
