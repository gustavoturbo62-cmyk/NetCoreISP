import { useState } from 'react';
import { Building2, Palette, Plug, ShieldCheck, Users } from 'lucide-react';
import { ApiConnectionsTab } from './ApiConnectionsTab';
import { AppearanceSettingsTab } from './AppearanceSettingsTab';
import { CompanySettingsTab } from './CompanySettingsTab';
import { SecurityTab } from './SecurityTab';
import { UsersRolesTab } from './UsersRolesTab';

const TABS = [
  { id: 'company', label: 'Empresa', icon: Building2 },
  { id: 'appearance', label: 'Personalización', icon: Palette },
  { id: 'apis', label: 'Conexiones API', icon: Plug },
  { id: 'users', label: 'Usuarios y Roles', icon: Users },
  { id: 'security', label: 'Seguridad', icon: ShieldCheck },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<TabId>('appearance');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Configuración Global</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Identidad de marca, tema claro/oscuro independiente, estilos globales de UI, APIs y RBAC.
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
      {activeTab === 'appearance' && <AppearanceSettingsTab />}
      {activeTab === 'apis' && <ApiConnectionsTab />}
      {activeTab === 'users' && <UsersRolesTab />}
      {activeTab === 'security' && <SecurityTab />}
    </div>
  );
}
