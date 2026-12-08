import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CreditCard,
  DownloadCloud,
  LayoutDashboard,
  LifeBuoy,
  Map,
  MessageSquare,
  Network,
  Search,
  Settings,
  Users,
  Wifi,
} from 'lucide-react';

interface CommandItem {
  label: string;
  group: string;
  to: string;
  icon: typeof LayoutDashboard;
}

const COMMANDS: CommandItem[] = [
  { label: 'Panel de Resumen (Dashboard)', group: 'General', to: '/', icon: LayoutDashboard },
  { label: 'Clientes y Abonados ISP', group: 'Operación ISP', to: '/customers', icon: Users },
  { label: 'Planes de Internet', group: 'Operación ISP', to: '/plans', icon: Wifi },
  { label: 'Routers MikroTik y Cortes', group: 'Red', to: '/routers', icon: Network },
  { label: 'Mapas y Cobertura (2D / 3D)', group: 'Red', to: '/maps', icon: Map },
  { label: 'Facturación y Pagos', group: 'Finanzas', to: '/billing', icon: CreditCard },
  { label: 'Bandeja Omnicanal (WhatsApp, FB, IG, TikTok)', group: 'Comunicación', to: '/inbox', icon: MessageSquare },
  { label: 'Tickets de Soporte', group: 'Soporte', to: '/tickets', icon: LifeBuoy },
  {
    label: 'Empresas ISP (Multi-Tenant)',
    group: 'Configuración',
    to: '/settings?tab=tenants',
    icon: Building2,
  },
  { label: 'Configuración Global y Apariencia', group: 'Configuración', to: '/settings', icon: Settings },
  {
    label: 'Actualizador desde GitHub',
    group: 'Configuración',
    to: '/settings?tab=updates',
    icon: DownloadCloud,
  },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = COMMANDS.filter((item) =>
    `${item.label} ${item.group}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2.5 px-4 py-3 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir a módulo, clientes, routers, configuración..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <kbd
            className="text-[11px] font-mono-tech px-1.5 py-0.5 rounded border"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Sin resultados para “{query}”
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  navigate(item.to);
                  setQuery('');
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer hover:opacity-85"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
              >
                <span className="flex items-center gap-2.5 font-medium">
                  <item.icon className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                  {item.label}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
