import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Save, Shield, Trash2 } from 'lucide-react';
import { PERMISSION_MODULES } from '@netcore/shared';
import { GlobalDataTable, type DataTableColumn } from '../../components/ui/GlobalDataTable';
import { OffCanvas } from '../../components/ui/OffCanvas';
import { apiRequest } from '../../lib/api';
import { useConfirm } from '../../providers/ConfirmModalProvider';
import { useToast } from '../../providers/GlobalToastProvider';

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  dni: string | null;
  isActive: boolean;
  role: { id: string; slug: string; name: string };
}

interface RoleItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  permissions: string[];
  isSystem: boolean;
}

const MODULE_LABELS: Record<string, string> = {
  dashboard: 'Resumen / Dashboard',
  settings: 'Configuración Global',
  users: 'Usuarios',
  roles: 'Roles y Permisos',
  tenants: 'Multi-Tenant (Empresas ISP)',
  system: 'Sistema y Actualizador',
  ispRouters: 'ISP — Routers MikroTik',
  ispPlans: 'ISP — Planes de Internet',
  ispCustomers: 'ISP — Clientes y Servicios',
  ispBilling: 'ISP — Facturación y Pagos',
  ispTickets: 'ISP — Tickets de Soporte',
};

export function UsersRolesTab() {
  const toast = useToast();
  const confirm = useConfirm();

  const [subtab, setSubtab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Create User form
  const [showUserForm, setShowUserForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [dni, setDni] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');

  // Selected Role for visual RBAC matrix
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [rolePermsDraft, setRolePermsDraft] = useState<string[]>([]);
  const [savingRole, setSavingRole] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, rRes] = await Promise.all([
        apiRequest<{ users: UserRow[] }>(
          `/admin/api/v1/users?search=${encodeURIComponent(search)}`,
        ),
        apiRequest<{ roles: RoleItem[] }>('/admin/api/v1/roles'),
      ]);
      setUsers(uRes.users);
      setRoles(rRes.roles);
      if (!roleId && rRes.roles[0]) setRoleId(rRes.roles[0].id);
      if (!selectedRoleId && rRes.roles[0]) {
        const firstEditable = rRes.roles.find((r) => r.slug !== 'superadmin') ?? rRes.roles[0];
        setSelectedRoleId(firstEditable.id);
        setRolePermsDraft(firstEditable.permissions);
      }
    } catch (err) {
      toast.error('Error cargando usuarios/roles', err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, [search, roleId, selectedRoleId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/api/v1/users', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, dni, password, roleId }),
      });
      toast.success(
        'Usuario creado',
        `${fullName} ya puede ingresar con su correo o con su DNI (${dni}).`,
      );
      setFullName('');
      setEmail('');
      setDni('');
      setPassword('');
      setShowUserForm(false);
      await loadData();
    } catch (err) {
      toast.error('Error creando usuario', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleToggleUser = async (user: UserRow) => {
    try {
      await apiRequest(`/admin/api/v1/users/${user.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      toast.info(user.isActive ? 'Usuario desactivado' : 'Usuario activado');
      await loadData();
    } catch (err) {
      toast.error('Error actualizando', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDeleteUser = async (user: UserRow) => {
    const ok = await confirm({
      title: `¿Eliminar a ${user.fullName}?`,
      description: 'Esta acción elimina la cuenta y revoca todas sus sesiones.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/admin/api/v1/users/${user.id}`, { method: 'DELETE' });
      toast.info('Usuario eliminado');
      await loadData();
    } catch (err) {
      toast.error('Error eliminando', err instanceof Error ? err.message : 'Error');
    }
  };

  const selectedRole = roles.find((r) => r.id === selectedRoleId);

  const togglePerm = (perm: string) => {
    if (selectedRole?.slug === 'superadmin') return;
    setRolePermsDraft((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleSaveRolePerms = async () => {
    if (!selectedRole || selectedRole.slug === 'superadmin') return;
    setSavingRole(true);
    try {
      await apiRequest(`/admin/api/v1/roles/${selectedRole.id}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: rolePermsDraft }),
      });
      toast.success('Permisos guardados', `Matriz RBAC actualizada para ${selectedRole.name}.`);
      await loadData();
    } catch (err) {
      toast.error('Error guardando rol', err instanceof Error ? err.message : 'Error');
    } finally {
      setSavingRole(false);
    }
  };

  const userColumns: DataTableColumn<UserRow>[] = [
    {
      key: 'fullName',
      header: 'Usuario',
      mobilePrimary: true,
      sortable: true,
      render: (u) => (
        <div>
          <div className="font-medium">{u.fullName}</div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {u.email}
          </div>
        </div>
      ),
    },
    {
      key: 'dni',
      header: 'DNI (PIN)',
      render: (u) => (
        <span className="font-mono-tech text-xs" style={{ color: u.dni ? 'var(--text-primary)' : 'var(--text-muted)' }}>
          {u.dni ?? 'Sin DNI'}
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Rol RBAC',
      render: (u) => (
        <span
          className="px-2 py-0.5 rounded-md border text-[11px] font-medium"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
        >
          {u.role.name}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Estado',
      render: (u) => (
        <button
          type="button"
          onClick={() => void handleToggleUser(u)}
          className="px-2 py-0.5 rounded-full text-[11px] font-medium cursor-pointer"
          style={{
            backgroundColor: u.isActive
              ? 'color-mix(in srgb, var(--brand-accent) 15%, transparent)'
              : 'color-mix(in srgb, var(--brand-danger) 15%, transparent)',
            color: u.isActive ? 'var(--brand-accent)' : 'var(--brand-danger)',
          }}
        >
          {u.isActive ? 'Activo' : 'Inactivo'}
        </button>
      ),
    },
    {
      key: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (u) => (
        <button
          type="button"
          onClick={() => void handleDeleteUser(u)}
          className="p-1.5 rounded-lg border cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--brand-danger)' }}
          aria-label="Eliminar usuario"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubtab('users')}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
          style={{
            borderColor: subtab === 'users' ? 'var(--brand-primary)' : 'var(--border-subtle)',
            backgroundColor:
              subtab === 'users'
                ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                : 'var(--bg-surface)',
          }}
        >
          Usuarios ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setSubtab('roles')}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
          style={{
            borderColor: subtab === 'roles' ? 'var(--brand-primary)' : 'var(--border-subtle)',
            backgroundColor:
              subtab === 'roles'
                ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                : 'var(--bg-surface)',
          }}
        >
          Matriz de Roles y Permisos ({roles.length})
        </button>
      </div>

      {subtab === 'users' ? (
        <div className="space-y-4">
          <OffCanvas
            open={showUserForm}
            onClose={() => setShowUserForm(false)}
            title="Nuevo Usuario"
            description="Crea una cuenta operativa y asígnale su rol RBAC en la empresa activa."
            footer={
              <>
                <button
                  type="button"
                  onClick={() => setShowUserForm(false)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="new-user-form"
                  className="px-4 py-2 text-xs font-medium rounded-lg cursor-pointer"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--brand-primary-foreground)',
                  }}
                >
                  Guardar usuario
                </button>
              </>
            }
          >
            <form id="new-user-form" onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Nombre completo</label>
                <input
                  required
                  placeholder="Ej. Laura Gómez"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Correo electrónico</label>
                <input
                  required
                  type="email"
                  placeholder="tecnico@tu-isp.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Contraseña (mínimo 8 caracteres)
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  DNI (8 dígitos — se usa como PIN de acceso)
                </label>
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="\d{8}"
                  maxLength={8}
                  placeholder="Ej. 72345678"
                  value={dni}
                  onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="w-full rounded-lg border px-3 py-2 text-xs font-mono-tech outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Rol RBAC</label>
                <select
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </form>
          </OffCanvas>

          <GlobalDataTable
            columns={userColumns}
            data={users}
            loading={loading}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar por nombre o correo..."
            exportFilename="usuarios-isp"
            toolbarExtra={
              <button
                type="button"
                onClick={() => setShowUserForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo Usuario
              </button>
            }
          />
        </div>
      ) : (
        <div
          className="rounded-xl border p-5 space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Shield className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
              {roles.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoleId(r.id);
                    setRolePermsDraft(r.permissions);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer"
                  style={{
                    borderColor:
                      selectedRoleId === r.id ? 'var(--brand-primary)' : 'var(--border-subtle)',
                    backgroundColor:
                      selectedRoleId === r.id
                        ? 'color-mix(in srgb, var(--brand-primary) 12%, transparent)'
                        : 'var(--bg-canvas)',
                  }}
                >
                  {r.name}
                </button>
              ))}
            </div>

            {selectedRole && selectedRole.slug !== 'superadmin' && (
              <button
                type="button"
                disabled={savingRole}
                onClick={() => void handleSaveRolePerms()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--brand-primary-foreground)',
                }}
              >
                <Save className="h-3.5 w-3.5" />
                {savingRole ? 'Guardando...' : 'Guardar matriz'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.entries(PERMISSION_MODULES).map(([moduleKey, perms]) => (
              <div
                key={moduleKey}
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-canvas)',
                }}
              >
                <div className="text-xs font-semibold">
                  {MODULE_LABELS[moduleKey] ?? moduleKey}
                </div>
                <div className="space-y-1.5">
                  {perms.map((perm) => {
                    const checked =
                      selectedRole?.slug === 'superadmin' || rolePermsDraft.includes(perm);
                    return (
                      <label
                        key={perm}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={selectedRole?.slug === 'superadmin'}
                          onChange={() => togglePerm(perm)}
                          className="rounded"
                        />
                        <span className="font-mono-tech text-[11px]">{perm}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
