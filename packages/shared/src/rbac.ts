export const PERMISSION_MODULES = {
  dashboard: ['dashboard.read'],
  settings: ['settings.read', 'settings.write'],
  users: ['users.read', 'users.create', 'users.update', 'users.delete'],
  roles: ['roles.read', 'roles.manage'],
  tenants: ['tenants.read', 'tenants.manage'],
  system: ['system.update', 'audit.read'],
  ispRouters: ['isp.routers.read', 'isp.routers.write', 'isp.routers.execute'],
  ispPlans: ['isp.plans.read', 'isp.plans.write', 'isp.plans.delete'],
  ispCustomers: ['isp.customers.read', 'isp.customers.write', 'isp.customers.delete'],
  ispBilling: ['isp.billing.read', 'isp.billing.write', 'isp.billing.void'],
  ispTickets: ['isp.tickets.read', 'isp.tickets.write', 'isp.tickets.assign'],
} as const;

export type PermissionCode =
  (typeof PERMISSION_MODULES)[keyof typeof PERMISSION_MODULES][number];

export const ALL_PERMISSIONS: PermissionCode[] = Object.values(
  PERMISSION_MODULES,
).flat() as PermissionCode[];
