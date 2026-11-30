import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  Layers,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plus,
  Search,
  Spline,
  Trash2,
} from 'lucide-react';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface MapCardItem {
  id: string;
  name: string;
  description: string | null;
  zone: string | null;
  centerLat: number;
  centerLng: number;
  defaultZoom: number;
  basemap: 'street' | 'satellite' | 'dark' | 'topo';
  updatedAt: string;
  counts: {
    total: number;
    points: number;
    lines: number;
    polygons: number;
  };
}

export function MapsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [maps, setMaps] = useState<MapCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [zone, setZone] = useState('');
  const [description, setDescription] = useState('');
  const [centerLat, setCenterLat] = useState('-12.0464');
  const [centerLng, setCenterLng] = useState('-77.0428');
  const [defaultZoom, setDefaultZoom] = useState('13');
  const [basemap, setBasemap] = useState<'street' | 'satellite' | 'dark' | 'topo'>('street');

  const loadMaps = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ maps: MapCardItem[] }>('/admin/api/v1/isp/maps');
      setMaps(data.maps);
    } catch (err) {
      toast.error('Error cargando mapas', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadMaps();
  }, [loadMaps]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setZone('');
    setDescription('');
    setCenterLat('-12.0464');
    setCenterLng('-77.0428');
    setDefaultZoom('13');
    setBasemap('street');
    setDrawerOpen(true);
  };

  const openEdit = (m: MapCardItem) => {
    setEditingId(m.id);
    setName(m.name);
    setZone(m.zone ?? '');
    setDescription(m.description ?? '');
    setCenterLat(String(m.centerLat));
    setCenterLng(String(m.centerLng));
    setDefaultZoom(String(m.defaultZoom));
    setBasemap(m.basemap);
    setDrawerOpen(true);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      toast.warning('Sin geolocalización', 'Tu navegador no soporta ubicación automática.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenterLat(pos.coords.latitude.toFixed(6));
        setCenterLng(pos.coords.longitude.toFixed(6));
        toast.info('Ubicación detectada', 'Coordenadas actualizadas.');
      },
      () => toast.warning('Ubicación bloqueada', 'Ingresa las coordenadas manualmente.'),
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      name,
      zone: zone || null,
      description: description || null,
      centerLat: Number(centerLat),
      centerLng: Number(centerLng),
      defaultZoom: Number(defaultZoom),
      basemap,
    };

    try {
      if (editingId) {
        await apiRequest(`/admin/api/v1/isp/maps/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Mapa actualizado');
      } else {
        const res = await apiRequest<{ map: { id: string } }>('/admin/api/v1/isp/maps', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Mapa creado', 'Abriendo editor de cobertura...');
        setDrawerOpen(false);
        navigate(`/maps/${res.map.id}`);
        return;
      }
      setDrawerOpen(false);
      await loadMaps();
    } catch (err) {
      toast.error('Error guardando mapa', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = async (m: MapCardItem) => {
    const ok = await confirm({
      title: `¿Eliminar el mapa "${m.name}"?`,
      description: `Se eliminarán sus ${m.counts.total} elementos (puntos, líneas y áreas de cobertura).`,
      confirmLabel: 'Eliminar mapa',
      destructive: true,
    });
    if (!ok) return;
    await apiRequest(`/admin/api/v1/isp/maps/${m.id}`, { method: 'DELETE' });
    toast.info('Mapa eliminado');
    await loadMaps();
  };

  const filtered = maps.filter((m) =>
    `${m.name} ${m.zone ?? ''} ${m.description ?? ''}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Mapas y Cobertura</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Diseña mapas ligeros con torres, cajas NAP, tendido de fibra, áreas de cobertura y vista
            3D de relieve.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar mapa..."
              className="rounded-lg border pl-8 pr-3 py-1.5 text-xs outline-none w-48 sm:w-56"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
              }}
            />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo Mapa
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 rounded-2xl border animate-pulse"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-2xl border py-14 px-6 text-center space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="mx-auto h-11 w-11 rounded-xl flex items-center justify-center"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
              color: 'var(--brand-primary)',
            }}
          >
            <MapIcon className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-semibold">Aún no tienes mapas de cobertura</h2>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
            Crea tu primer mapa interactivo para trazar rutas de fibra, ubicar torres/NAPs, medir
            enlaces con regla y analizar el relieve en 3D.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--brand-primary-foreground)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Crear primer mapa
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((m) => (
            <article
              key={m.id}
              className="rounded-2xl border overflow-hidden flex flex-col justify-between transition-all hover:shadow-md group"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {/* Subtle Topographic Visual Header */}
              <div
                onClick={() => navigate(`/maps/${m.id}`)}
                className="h-28 p-4 flex flex-col justify-between relative cursor-pointer border-b"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                  backgroundImage:
                    'radial-gradient(color-mix(in srgb, var(--brand-primary) 24%, transparent) 1px, transparent 1px)',
                  backgroundSize: '14px 14px',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase px-2 py-0.5 rounded-full border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <Layers className="h-3 w-3" style={{ color: 'var(--brand-primary)' }} />
                    {m.basemap}
                  </span>
                  {m.zone && (
                    <span
                      className="text-[10px] font-medium px-2 py-0.5 rounded-full truncate max-w-[140px]"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--brand-primary) 13%, transparent)',
                        color: 'var(--brand-primary)',
                      }}
                    >
                      {m.zone}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono-tech" style={{ color: 'var(--text-muted)' }}>
                  <span>
                    {m.centerLat.toFixed(4)}, {m.centerLng.toFixed(4)}
                  </span>
                  <span>z{m.defaultZoom}</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-1">
                  <h2
                    onClick={() => navigate(`/maps/${m.id}`)}
                    className="text-sm font-semibold tracking-tight cursor-pointer hover:underline"
                  >
                    {m.name}
                  </h2>
                  <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                    {m.description || 'Mapa operativo de red y cobertura ISP.'}
                  </p>
                </div>

                {/* Element Counts */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div
                    className="rounded-lg py-1.5 px-1 border"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <div className="text-xs font-semibold font-mono-tech flex items-center justify-center gap-1">
                      <MapPin className="h-3 w-3" style={{ color: 'var(--brand-primary)' }} />
                      {m.counts.points}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Puntos
                    </div>
                  </div>
                  <div
                    className="rounded-lg py-1.5 px-1 border"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <div className="text-xs font-semibold font-mono-tech flex items-center justify-center gap-1">
                      <Spline className="h-3 w-3" style={{ color: '#F59E0B' }} />
                      {m.counts.lines}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Líneas
                    </div>
                  </div>
                  <div
                    className="rounded-lg py-1.5 px-1 border"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <div className="text-xs font-semibold font-mono-tech flex items-center justify-center gap-1">
                      <Compass className="h-3 w-3" style={{ color: 'var(--brand-accent)' }} />
                      {m.counts.polygons}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Áreas
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(`/maps/${m.id}`)}
                    className="flex-1 py-1.5 px-3 text-xs font-medium rounded-lg cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--brand-primary-foreground)',
                    }}
                  >
                    Abrir Mapa
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                    title="Editar mapa"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m)}
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
                    title="Eliminar mapa"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <OffCanvas
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Editar Mapa de Cobertura' : 'Nuevo Mapa de Cobertura'}
        description="Configura la ubicación inicial y el estilo base del mapa ligero."
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="coverage-map-form"
              className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              {editingId ? 'Guardar cambios' : 'Crear y abrir'}
            </button>
          </>
        }
      >
        <form id="coverage-map-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Nombre del mapa</label>
            <input
              required
              placeholder="Ej. Cobertura Fibra Sector Norte"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Zona / Ciudad (opcional)</label>
            <input
              placeholder="Ej. Lima Norte / Cusco"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Descripción</label>
            <textarea
              rows={2}
              placeholder="Notas sobre nodos, troncales o alcance del mapa..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>

          <div className="pt-2 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Coordenadas iniciales</span>
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="text-[11px] font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Usar mi ubicación
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  Latitud
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={centerLat}
                  onChange={(e) => setCenterLat(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  Longitud
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={centerLng}
                  onChange={(e) => setCenterLng(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  Zoom inicial (3–20)
                </label>
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={defaultZoom}
                  onChange={(e) => setDefaultZoom(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                  Mapa base
                </label>
                <select
                  value={basemap}
                  onChange={(e) =>
                    setBasemap(e.target.value as 'street' | 'satellite' | 'dark' | 'topo')
                  }
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <option value="street">Calle (OSM)</option>
                  <option value="satellite">Satélite</option>
                  <option value="topo">Topográfico</option>
                  <option value="dark">Oscuro</option>
                </select>
              </div>
            </div>
          </div>
        </form>
      </OffCanvas>
    </div>
  );
}
