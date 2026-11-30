import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  DownloadCloud,
  Globe,
  Palette,
  Plug,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { TenantsPage } from '../tenants/TenantsPage';
import { SystemUpdatesPage } from '../updates/SystemUpdatesPage';
import { ApiConnectionsTab } from './ApiConnectionsTab';
import { AppearanceSettingsTab } from './AppearanceSettingsTab';
import { CompanySettingsTab } from './CompanySettingsTab';
import { SecurityTab } from './SecurityTab';
import { UsersRolesTab } from './UsersRolesTab';

const TABS = [
  { id: 'company', label: 'Empresa', icon: Building2 },
  { id: 'tenants', label: 'Empresas ISP', icon: Globe },
  { id: 'appearance', label: 'Personalización', icon: Palette },
  { id: 'apis', label: 'Conexiones API', icon: Plug },
  { id: 'users', label: 'Usuarios y Roles', icon: Users },
  { id: 'security', label: 'Seguridad', icon: ShieldCheck },
  { id: 'updates', label: 'Actualizador', icon: DownloadCloud },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isValidTab(value: string | null): value is TabId {
  return TABS.some((t) => t.id === value);
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab');
  const activeTab: TabId = isValidTab(paramTab) ? paramTab : 'appearance';

  const setActiveTab = (tab: TabId) => {
    setSearchParams({ tab }, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Configuración Global</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Empresa, multi-tenant ISP, apariencia claro/oscuro, APIs, RBAC, seguridad y actualizador.
        </p>
      </div>

      <div
        className="flex items-center gap-1.5 flex-wrap border-b pb-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active
                  ? 'color-mix(in srgb, var(--brand-primary) 13%, transparent)'
                  : 'transparent',
                color: active ? 'var(--brand-primary)' : 'var(--text-muted)',
              }}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'company' && <CompanySettingsTab />}
      {activeTab === 'tenants' && <TenantsPage embedded />}
      {activeTab === 'appearance' && <AppearanceSettingsTab />}
      {activeTab === 'apis' && <ApiConnectionsTab />}
      {activeTab === 'users' && <UsersRolesTab />}
      {activeTab === 'security' && <SecurityTab />}
      {activeTab === 'updates' && <SystemUpdatesPage embedded />}
    </div>
  );
}
