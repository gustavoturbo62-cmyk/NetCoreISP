import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  Check,
  ChevronsUpDown,
  CreditCard,
  DownloadCloud,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Router,
  Search,
  Settings,
  Sun,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from '../../providers/AuthProvider';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';
import { useSystemConfig } from '../../providers/SystemConfigProvider';
import { CommandPalette } from '../ui/CommandPalette';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'General',
    items: [{ label: 'Resumen', to: '/', icon: LayoutDashboard, end: true }],
  },
  {
    title: 'Operación ISP',
    items: [
      { label: 'Clientes', to: '/customers', icon: Users },
      { label: 'Planes de Internet', to: '/plans', icon: Wifi },
      { label: 'Routers MikroTik', to: '/routers', icon: Network },
      { label: 'Facturación y Pagos', to: '/billing', icon: CreditCard },
      { label: 'Tickets Soporte', to: '/tickets', icon: LifeBuoy },
    ],
  },
  {
    title: 'Plataforma',
    items: [
      { label: 'Empresas ISP', to: '/tenants', icon: Building2 },
      { label: 'Configuración', to: '/settings', icon: Settings },
      { label: 'Actualizador', to: '/settings/updates', icon: DownloadCloud },
    ],
  },
];

function getInitials(name?: string | null): string {
  if (!name) return 'NC';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function AdminShell() {
  const navigate = useNavigate();
  const { user, activeTenant, memberships, logout, switchTenant } = useAuth();
  const { company, isDark, toggleTheme } = useSystemConfig();
  const confirm = useConfirm();
  const toast = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tenantMenuOpen, setTenantMenuOpen] = useState(false);
  const tenantDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!tenantMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (tenantDropdownRef.current && !tenantDropdownRef.current.contains(e.target as Node)) {
        setTenantMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [tenantMenuOpen]);

  const handleLogout = async () => {
    const accepted = await confirm({
      title: '¿Cerrar sesión?',
      description: 'Se revocará tu sesión actual en este navegador.',
      confirmLabel: 'Cerrar sesión',
      cancelLabel: 'Seguir aquí',
    });
    if (!accepted) return;
    await logout();
    toast.info('Sesión cerrada', 'Has salido del panel administrativo.');
    navigate('/login', { replace: true });
  };

  const handleTenantChange = async (tenantId: string) => {
    setTenantMenuOpen(false);
    if (tenantId === activeTenant?.id) return;
    try {
      await switchTenant(tenantId);
      toast.success('Empresa cambiada', 'El contexto operativo se actualizó correctamente.');
    } catch (err) {
      toast.error('No se pudo cambiar', err instanceof Error ? err.message : 'Error inesperado');
    }
  };

  const renderSidebarInner = (isMobile = false) => {
    const expanded = !collapsed || isMobile;

    return (
      <div className="flex flex-col h-full select-none">
        {/* Top Brand + Collapse */}
        <div
          className="h-13 px-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-foreground)',
              }}
            >
              <Router className="h-4 w-4" />
            </div>
            {expanded && (
              <span className="font-semibold text-sm tracking-tight truncate">
                {company.tradeName}
              </span>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg cursor-pointer"
              aria-label="Cerrar menú"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
              title={collapsed ? 'Expandir barra' : 'Colapsar barra'}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Modern Multi-Tenant Switcher Card */}
        <div className="px-2.5 pt-3 pb-2 space-y-2 shrink-0" ref={tenantDropdownRef}>
          <div className="relative">
            <button
              type="button"
              onClick={() => setTenantMenuOpen((prev) => !prev)}
              className="w-full rounded-xl border p-2 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: tenantMenuOpen ? 'var(--brand-primary)' : 'var(--border-subtle)',
              }}
              title={activeTenant?.name ?? 'Empresa ISP'}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-semibold font-mono-tech shrink-0"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--brand-primary) 15%, transparent)',
                    color: 'var(--brand-primary)',
                  }}
                >
                  {getInitials(activeTenant?.name ?? company.tradeName)}
                </div>
                {expanded && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {activeTenant?.name ?? company.tradeName}
                    </p>
                    <p
                      className="text-[10px] font-mono-tech truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {activeTenant?.slug ? `tenant · ${activeTenant.slug}` : 'Multi-Tenant ISP'}
                    </p>
                  </div>
                )}
              </div>
              {expanded && (
                <ChevronsUpDown
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                />
              )}
            </button>

            {tenantMenuOpen && (
              <div
                className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl border shadow-xl p-1.5 space-y-1 min-w-[210px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Empresas ISP
                </div>
                {memberships.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Sin empresas adicionales
                  </div>
                ) : (
                  memberships.map((m) => {
                    const isCurrent = m.tenant.id === activeTenant?.id;
                    return (
                      <button
                        key={m.tenant.id}
                        type="button"
                        onClick={() => void handleTenantChange(m.tenant.id)}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-xs cursor-pointer transition-colors"
                        style={{
                          backgroundColor: isCurrent
                            ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                            : 'transparent',
                          color: isCurrent ? 'var(--brand-primary)' : 'var(--text-primary)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{m.tenant.name}</div>
                          <div
                            className="text-[10px] font-mono-tech truncate"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {m.tenant.slug}
                          </div>
                        </div>
                        {isCurrent && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
                <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setTenantMenuOpen(false);
                      setMobileOpen(false);
                      navigate('/tenants');
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    Administrar empresas ISP
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Search (⌘K) inside Sidebar */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={`w-full rounded-lg border py-1.5 flex items-center ${
              expanded ? 'justify-between px-2.5' : 'justify-center px-1.5'
            } text-xs cursor-pointer transition-opacity hover:opacity-90`}
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-canvas)',
              color: 'var(--text-muted)',
            }}
            title="Búsqueda rápida (Ctrl+K)"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0" />
              {expanded && <span>Buscar...</span>}
            </span>
            {expanded && <kbd className="font-mono-tech text-[10px] opacity-75">⌘K</kbd>}
          </button>
        </div>

        {/* Scrollable Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {expanded && (
                <div
                  className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {group.title}
                </div>
              )}
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  title={!expanded ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center ${
                      expanded ? 'gap-2.5 px-2.5' : 'justify-center px-2'
                    } py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? '' : 'opacity-80 hover:opacity-100'
                    }`
                  }
                  style={({ isActive }) => ({
                    backgroundColor: isActive
                      ? 'color-mix(in srgb, var(--brand-primary) 13%, transparent)'
                      : 'transparent',
                    color: isActive ? 'var(--brand-primary)' : 'var(--text-primary)',
                  })}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {expanded && <span className="truncate">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* Modern User Profile + Theme Switcher + Logout Card (Fixed Bottom) */}
        <div
          className="p-2.5 border-t shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="rounded-xl border p-2.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className={`flex items-center ${expanded ? 'gap-2.5' : 'justify-center'}`}>
              <div
                className="h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
                title={user?.fullName ?? 'Usuario'}
              >
                {getInitials(user?.fullName)}
              </div>
              {expanded && user && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{user.fullName}</p>
                  <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {user.role.name}
                  </p>
                </div>
              )}
            </div>

            {expanded ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-opacity hover:opacity-85"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  {isDark ? 'Claro' : 'Oscuro'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-opacity hover:opacity-85"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--brand-danger) 35%, var(--border-subtle))',
                    backgroundColor: 'color-mix(in srgb, var(--brand-danger) 8%, var(--bg-surface))',
                    color: 'var(--brand-danger)',
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Salir
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                  title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                >
                  {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--brand-danger)',
                  }}
                  title="Cerrar sesión"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex">
      {/* Fixed-height Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col h-screen border-r shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[70px]' : 'w-64'
        }`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {renderSidebarInner(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden bg-black/50 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-68 h-full border-r"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarInner(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area — Full Width, No Desktop Header Bar, Independent Scroll */}
      <div className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden">
        {/* Compact Mobile-only Trigger Bar */}
        <div
          className="md:hidden h-12 border-b px-3 flex items-center justify-between shrink-0"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 text-xs font-medium px-2.5 py-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <Menu className="h-4 w-4" />
            Menú
          </button>
          <span className="text-xs font-semibold truncate">{activeTenant?.name ?? company.tradeName}</span>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
            aria-label="Buscar"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </div>

        <main className="flex-1 overflow-y-auto w-full px-4 sm:px-6 py-5">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
