# Plan de Construcción SaaS — NetCore ISP (Plataforma Multi-Tenant para ISPs)

> **Stack**: TypeScript (strict) · Node.js + Express · PostgreSQL (Prisma ORM) · React + Vite + Tailwind CSS
> **Enrutamiento**: `/` (Landing + Portal del Cliente) · `/admin` (Panel Admin ISP & SaaS) · `/admin/api` (Backend REST API)
> **Modelo**: Multi-Tenant (`tenantId` + Planes/Suscripciones) · **Despliegue**: Dual cPanel & VPS · **Actualizaciones**: GitHub In-App (Zero-Data-Loss)

---

## Resumen Ejecutivo y Alcance

- **Alcance inicial**: **Core SaaS + Suite ISP Completa** (Clientes/Abonados, Planes de Internet, Facturación y Pagos, Integración MikroTik/RouterOS y Cortes Automáticos, Mesa de Tickets de Soporte y Portal del Cliente).
- **Dominio del negocio**: Plataforma SaaS moderna para administrar proveedores de servicios de internet (WISP / Fibra FTTH / ISP), permitiendo gestionar infraestructura de red, ciclo de facturación, suspensiones automáticas por mora y autoservicio de abonados.
- **Base visual (`DESIGN.md`)**: **Minimalista Moderno (estilo Linear / Vercel)** — alto contraste, superficies limpias con bordes sutiles de 1px, jerarquía tipográfica clara y soporte nativo independiente para modo claro y modo oscuro.
- **Modelo de tenencia**: **Multi-Tenant** con aislamiento estricto por fila (`tenantId`) en PostgreSQL compartido (compatible con cPanel y VPS), resolución por subdominio/dominio personalizado y planes SaaS con cuotas.
- **Objetivo de entrega**: Aplicación lista para producción con asistente de instalación (`/admin/setup`), login adaptativo, RBAC visual, configuración global personalizable (6 estilos de toasts, modales y tablas responsive), actualizador seguro desde GitHub sin pérdida de datos y despliegue dual cPanel/VPS.

---

## Fase 1 — Arquitectura, `DESIGN.md`, Enrutamiento y Arranque Local (DX)

### 1.1 Diagrama de Arquitectura y Enrutamiento

```mermaid
flowchart LR
  User["Cliente ISP / Admin / Superadmin"] --> Proxy["Nginx (VPS) o Apache + Passenger (cPanel)"]
  Proxy -->|"/"| Web["Frontend + Portal del Cliente (apps/web)"]
  Proxy -->|"/admin"| Admin["Panel Admin ISP SPA (apps/admin)"]
  Proxy -->|"/admin/api/*"| API["Node.js + TS REST API (apps/api)"]
  API --> DB[("PostgreSQL (Prisma + Tenant Isolation)")]
  API --> Routers["Routers MikroTik / RouterOS (API / REST)"]
  API --> ExtAPIs["Conexiones API Externas (Email, Pagos, WhatsApp)"]
  API --> GitHub["GitHub Releases / Repo (In-App Updater)"]
```

### 1.2 Contrato de Enrutamiento

| Ruta Pública | Aplicación | Propósito |
| :--- | :--- | :--- |
| `https://tudominio.com/` | `apps/web` (Vite SPA, `base: '/'`) | Sitio público del ISP + **Portal del Cliente** (estado de servicio, facturas, pagos y tickets). |
| `https://tudominio.com/admin` | `apps/admin` (Vite SPA, `base: '/admin/'`) | Panel operativo del ISP, gestión Multi-Tenant, configuración global y actualizador. |
| `https://tudominio.com/admin/api/*` | `apps/api` (Express + TypeScript) | API REST v1 (`/admin/api/v1/*`), healthcheck (`/admin/api/health`) y webhooks de pagos. |

> En modo Multi-Tenant, los subdominios (`isp-norte.tudominio.com/`) o dominios propios (`miisp.com/`) resuelven automáticamente el `Tenant` y cargan su branding (`CompanySettings` + `SystemAppearance`).

### 1.3 Estructura del Monorepo (npm workspaces)

```text
ISPSISTEMA/
├── DESIGN.md                      # Guía visual base (Linear/Vercel, tokens claro/oscuro)
├── PLAN_CONSTRUCCION_SAAS.md      # Este documento técnico maestro
├── docker-compose.yml             # PostgreSQL 16 local para desarrollo
├── package.json                   # Workspaces + script unificado `npm run dev` y `npm run build`
├── .env.example                   # Plantilla de variables validadas con Zod
├── packages/
│   └── shared/                    # Schemas Zod, tipos DTO, utilidades WCAG y constantes RBAC
├── apps/
│   ├── api/                       # Backend Node.js + Express + Prisma + Workers ISP
│   │   ├── prisma/                # schema.prisma, migrations/, seed.ts
│   │   └── src/
│   │       ├── config/            # env.ts (Zod), logger.ts (Pino), prisma.ts (tenant extension)
│   │       ├── middlewares/       # auth, rbac, tenantResolver, maintenance, errorHandler
│   │       ├── modules/           # setup, auth, settings, users, roles, tenants, updates, isp/*
│   │       └── jobs/              # Cron de facturación, recordatorios y cortes MikroTik
│   ├── admin/                     # Panel Administrativo (React + Vite + Tailwind, base: /admin/)
│   │   └── src/
│   │       ├── providers/         # SystemConfigProvider, GlobalToastProvider, ConfirmModalProvider
│   │       ├── components/ui/     # GlobalDataTable (6 estilos), CommandPalette (⌘K), Skeletons
│   │       └── features/          # setup, auth, dashboard, isp/*, settings, tenants, updates
│   └── web/                       # Sitio Público + Portal del Cliente (React + Vite + Tailwind)
└── .github/workflows/             # CI/CD: typecheck, tests y empaquetado de Releases para cPanel/VPS
```

### 1.4 Línea Base Visual (`DESIGN.md` — Minimalista Moderno)

El archivo `DESIGN.md` en la raíz define los tokens iniciales que alimentan `SystemAppearance`:
- **Modo Claro (default)**: Canvas `#F8FAFC`, Surface `#FFFFFF`, Borde `#E2E8F0`, Texto primario `#0F172A`, Primario `#2563EB` (foreground WCAG `#FFFFFF`), Acento `#10B981`, Peligro `#EF4444`.
- **Modo Oscuro (estilo Linear/Vercel)**: Canvas `#09090B`, Surface `#111215`, Surface elevada `#18181B`, Borde `#27272A`, Texto primario `#F4F4F5`, Primario `#6366F1` (foreground WCAG `#FFFFFF`), Acento `#34D399`, Peligro `#F87171`.
- **Tipografía**: `Inter` (UI) y `JetBrains Mono` (IPs, MACs, velocidades Mbps, códigos de factura y logs).
- **Componentes**: Radio base `0.75rem`, bordes hairline `1px`, badges de estado semánticos con punto indicador (`Online`, `Suspendido`, `Cortado`, `Pagada`, `Vencida`) y cero sombras pesadas.

### 1.5 Arranque Local en 1 Comando (DX)

- `docker compose up -d` levanta PostgreSQL 16 local (o usa una instancia local existente en `.env`).
- `npm run dev` (via `concurrently`) inicia en paralelo:
  - `apps/api` en `http://localhost:3001`
  - `apps/admin` en `http://localhost:5174/admin/` (con proxy de Vite `/admin/api` -> `http://localhost:3001`)
  - `apps/web` en `http://localhost:5173/` (con proxy de Vite `/admin/api` -> `http://localhost:3001`)
- **Cero problemas de CORS en desarrollo** y recarga en caliente en los 3 workspaces.

---

## Fase 2 — Base de Datos (PostgreSQL + Prisma)

### 2.1 Diagrama Entidad-Relación (Core + Multi-Tenant + Suite ISP)

```mermaid
erDiagram
  Plan ||--o{ Tenant : subscribes
  Tenant ||--o| Subscription : has
  Tenant ||--o{ TenantMember : includes
  User ||--o{ TenantMember : belongs
  Role ||--o{ User : assigns
  User ||--o{ RefreshToken : owns
  User ||--o{ AuditLog : records
  User ||--o{ SystemUpdateLog : triggers

  Tenant ||--o{ RouterNode : manages
  Tenant ||--o{ InternetPlan : offers
  Tenant ||--o{ Customer : serves
  Customer ||--o{ CustomerService : contracts
  InternetPlan ||--o{ CustomerService : defines
  RouterNode ||--o{ CustomerService : provisions
  Customer ||--o{ Invoice : billed
  Invoice ||--o{ Payment : settles
  Customer ||--o{ SupportTicket : opens
  SupportTicket ||--o{ TicketMessage : contains
```

### 2.2 Modelos Core, Multi-Tenant y Configuración Global

Incluye todos los modelos base de la arquitectura:
- **Multi-Tenant**: `Tenant` (`slug`, `name`, `customDomain`, `isActive`, `planId`), `TenantMember` (`tenantId`, `userId`, `roleId`), `Plan` (`code`, `name`, `priceMonthly`, `maxUsers`, `maxCustomers`, `maxRouters`, `features`), `Subscription` (`provider`, `externalCustomerId`, `externalSubId`, `status`, `currentPeriodEnd`).
- **Identidad y RBAC**: `Role` (`slug`, `name`, `permissions: String[]`, `isSystem`), `User` (`email`, `passwordHash`, `fullName`, `avatarUrl`, `roleId`, `isActive`, `totpSecretEnc`, `totpEnabled`, `lastLoginAt`), `RefreshToken` (`tokenHash`, `deviceLabel`, `userAgent`, `ipAddress`, `expiresAt`, `revokedAt`), `AuditLog`.
- **Configuración Global** (con soporte `tenantId` opcional: `null` = defaults globales de plataforma, valor = override del Tenant si su `Plan` lo permite):
  - `CompanySettings`: `legalName`, `tradeName`, `taxId`, `logoLightUrl`, `logoDarkUrl`, `faviconUrl`, `supportEmail`, `phone`, `website`, `address`, `country`, `timezone`, `currency`, `locale`.
  - `SystemAppearance`: `presetName`, `defaultThemeMode`, `allowUserThemeToggle`, colores y fondos independientes para modo claro (`lightPrimaryColor`, `lightPrimaryForeground`, `lightSecondaryColor`, `lightAccentColor`, `lightDangerColor`, `lightBackgroundColor`, `lightSurfaceColor`) y modo oscuro (`darkPrimaryColor`, `darkPrimaryForeground`, `darkSecondaryColor`, `darkAccentColor`, `darkDangerColor`, `darkBackgroundColor`, `darkSurfaceColor`), `borderRadius`, `fontFamily`, `fontScale`, `toastStyle` (6 estilos), `toastPosition`, `toastDurationMs`, `toastShowProgress`, `modalStyle` (6 estilos), `modalBackdrop`, `modalAnimation`, `tableStyle` (6 estilos), `tableMobileLayout`.
  - `ApiConnection`: `slug`, `name`, `type` (`EMAIL_API | PAYMENT | WEBHOOK | AI_PROVIDER | STORAGE | MESSAGING | CUSTOM`), `baseUrl`, `authType`, `authHeaderName`, `apiKeyEnc` (`AES-256-GCM`), `apiSecretEnc`, `extraConfig`, `isEnabled`, `lastTestedAt`, `lastTestStatus`.
- **Actualizador GitHub**: `SystemUpdateConfig` (`repoUrl`, `branch`, `strategy`, `githubTokenEnc`, `autoBackupDb`, `runMigrations`) y `SystemUpdateLog` (`fromVersion`, `toVersion`, `status`, `backupPath`, `outputLog`, `startedAt`, `finishedAt`).

### 2.3 Modelos de Dominio ISP (Aislados por `tenantId`)

```prisma
enum RouterProtocol {
  ROUTEROS_API
  ROUTEROS_REST
  RADIUS
}

enum ProvisioningMode {
  PPPOE
  SIMPLE_QUEUE
  DHCP_LEASE
  HOTSPOT
}

enum ServiceStatus {
  ACTIVE
  SUSPENDED
  CUT
  CANCELLED
}

enum InvoiceStatus {
  PENDING
  PARTIAL
  PAID
  OVERDUE
  VOID
}

enum TicketStatus {
  OPEN
  IN_PROGRESS
  WAITING_CUSTOMER
  RESOLVED
  CLOSED
}

model RouterNode {
  id               String           @id @default(cuid())
  tenantId         String
  name             String           // Ej. "RB5009 Nodo Norte"
  host             String           // IP o DDNS
  port             Int              @default(8728)
  protocol         RouterProtocol   @default(ROUTEROS_API)
  username         String
  passwordEnc      String           // Cifrado con AES-256-GCM
  useTls           Boolean          @default(false)
  zone             String?          // Zona o torre
  isActive         Boolean          @default(true)
  lastPingAt       DateTime?
  lastStatus       String?          // online | offline | auth_error
  services         CustomerService[]
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt

  @@index([tenantId])
}

model InternetPlan {
  id               String            @id @default(cuid())
  tenantId         String
  code             String
  name             String            // Ej. "Fibra Hogar 100 Mbps"
  downloadMbps     Int
  uploadMbps       Int
  priceCents       Int
  currency         String            @default("USD")
  mikrotikProfile  String?           // Perfil PPPoE / Queue padre
  burstLimit       String?
  isPublic         Boolean           @default(true)
  isActive         Boolean           @default(true)
  services         CustomerService[]
  createdAt        DateTime          @default(now())
  updatedAt        DateTime          @updatedAt

  @@unique([tenantId, code])
  @@index([tenantId])
}

model Customer {
  id               String            @id @default(cuid())
  tenantId         String
  code             String            // Código único de abonado (ej. CLI-0001)
  fullName         String
  documentType     String            @default("CC") // CC | NIT | RUC | DNI | PASSPORT
  documentNumber   String
  email            String?
  phone            String
  whatsappPhone    String?
  address          String
  latitude         Float?
  longitude        Float?
  portalPasswordHash String?         // Acceso al Portal del Cliente en "/"
  isActive         Boolean           @default(true)
  services         CustomerService[]
  invoices         Invoice[]
  tickets          SupportTicket[]
  createdAt        DateTime          @default(now())
  updatedAt        DateTime          @updatedAt

  @@unique([tenantId, code])
  @@index([tenantId, documentNumber])
}

model CustomerService {
  id               String           @id @default(cuid())
  tenantId         String
  customerId       String
  customer         Customer         @relation(fields: [customerId], references: [id], onDelete: Cascade)
  internetPlanId   String
  internetPlan     InternetPlan     @relation(fields: [internetPlanId], references: [id])
  routerNodeId     String?
  routerNode       RouterNode?      @relation(fields: [routerNodeId], references: [id], onDelete: SetNull)
  provisioningMode ProvisioningMode @default(PPPOE)
  pppoeUsername    String?
  pppoePasswordEnc String?
  assignedIp       String?
  macAddress       String?
  billingDay       Int              @default(1)  // Día de generación de factura (1-28)
  graceDays        Int              @default(5)  // Días antes de corte automático
  status           ServiceStatus    @default(ACTIVE)
  installedAt      DateTime?
  suspendedAt      DateTime?
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt

  @@index([tenantId, status])
  @@index([customerId])
}

model Invoice {
  id               String        @id @default(cuid())
  tenantId         String
  customerId       String
  customer         Customer      @relation(fields: [customerId], references: [id], onDelete: Cascade)
  invoiceNumber    String
  periodStart      DateTime
  periodEnd        DateTime
  dueDate          DateTime
  subtotalCents    Int
  taxCents         Int           @default(0)
  totalCents       Int
  paidCents        Int           @default(0)
  status           InvoiceStatus @default(PENDING)
  items            Json          // Detalle de conceptos (plan, reconexión, recargo)
  payments         Payment[]
  createdAt        DateTime      @default(now())
  updatedAt        DateTime      @updatedAt

  @@unique([tenantId, invoiceNumber])
  @@index([tenantId, status, dueDate])
}

model Payment {
  id               String   @id @default(cuid())
  tenantId         String
  invoiceId        String
  invoice          Invoice  @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  amountCents      Int
  method           String   // cash | bank_transfer | stripe | wompi | mercadopago
  reference        String?
  recordedById     String?
  paidAt           DateTime @default(now())
  createdAt        DateTime @default(now())

  @@index([tenantId, paidAt])
}

model SupportTicket {
  id               String          @id @default(cuid())
  tenantId         String
  ticketNumber     String
  customerId       String
  customer         Customer        @relation(fields: [customerId], references: [id], onDelete: Cascade)
  assignedToId     String?
  category         String          // outage | slow_speed | installation | billing | other
  priority         String          @default("normal") // low | normal | high | urgent
  status           TicketStatus    @default(OPEN)
  subject          String
  messages         TicketMessage[]
  createdAt        DateTime        @default(now())
  updatedAt        DateTime        @updatedAt

  @@unique([tenantId, ticketNumber])
  @@index([tenantId, status])
}

model TicketMessage {
  id               String        @id @default(cuid())
  ticketId         String
  senderType       String        // staff | customer
  senderId         String?
  body             String        @db.Text
  isInternalNote   Boolean       @default(false)
  createdAt        DateTime      @default(now())

  @@index([ticketId, createdAt])
}
```

### 2.4 Guardrails Multi-Tenant y Seed Idempotente

- **Prisma Client Extension**: Extiende Prisma con `withTenant(tenantId)` para inyectar automáticamente `where: { tenantId }` y `data.tenantId` en todos los modelos del dominio ISP, haciendo estructuralmente imposible la fuga de datos entre empresas ISP.
- **Middleware de Cuotas**: Verifica `Plan.maxUsers`, `Plan.maxCustomers` y `Plan.maxRouters` antes de crear registros.
- **Seed Idempotente (`prisma/seed.ts`)**: Crea roles de sistema (`superadmin`, `isp_admin`, `technician`, `billing_staff`, `support`), planes SaaS iniciales (`starter`, `pro`, `enterprise`), `CompanySettings` y `SystemAppearance` por defecto sin sobrescribir cambios existentes.

---

## Fase 3 — Backend API (`/admin/api`), Autenticación Moderna, RBAC y Motor ISP

### 3.1 Contrato Uniforme y Seguridad

- **Envelope JSON estándar**:
  - Éxito: `{ "ok": true, "data": { ... }, "meta"?: { "page": 1, "limit": 20, "total": 120 } }`
  - Error: `{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details"?: [...] } }`
- **Autenticación Moderna**:
  - Contraseñas con **Argon2id** (fallback bcrypt).
  - **Access Token JWT** de vida corta (15 min) con `{ sub, roleId, tenantId, permissions }`.
  - **Refresh Token** en cookie `HttpOnly; Secure; SameSite=Lax; Path=/admin/api/v1/auth` con rotación en cada uso y detección de reutilización.
  - Gestión de sesiones activas (listar dispositivos/IPs y revocar sesión individual o todas).
  - Recuperación de contraseña mediante la `ApiConnection` de tipo `EMAIL_API` activa (Resend/SendGrid).
  - Soporte opcional de **2FA TOTP** con secreto cifrado (`AES-256-GCM`).
- **Seguridad HTTP & Observabilidad**: `helmet`, `cors` estricto por `CORS_ORIGIN`, `express-rate-limit` (especialmente en `/auth/login` y `/setup`), validación de payloads con **Zod**, `app.set('trust proxy', 1)`, y **Pino** (`pino-http`) con redacción automática de `authorization`, `cookie` y contraseñas.
- **RBAC Granular**: Middleware `requirePermission('isp.customers.write')`, `requirePermission('isp.routers.execute')`, `requirePermission('settings.write')`, `requirePermission('system.update')`.

### 3.2 Mapa de Endpoints (`/admin/api/v1`)

| Módulo | Método | Endpoint | Permiso / Acceso | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| **Sistema** | `GET` | `/admin/api/health` | Público | Estado de PostgreSQL, versión actual y uptime. |
| **Setup** | `GET/POST` | `/admin/api/v1/public/setup/status`, `/complete` | Público (1 vez) | Verifica `User.count() === 0`; crea primer `SUPERADMIN` + Tenant inicial y se bloquea. |
| **Branding** | `GET` | `/admin/api/v1/public/bootstrap-config` | Público | Retorna logo, nombre y `SystemAppearance` del Tenant (o global) para anti-FOUC. |
| **Auth** | `POST` | `/admin/api/v1/auth/login`, `/refresh`, `/logout`, `/forgot-password` | Público / Auth | Flujo completo de autenticación y rotación de tokens. |
| **Sesiones** | `GET/DELETE` | `/admin/api/v1/auth/sessions`, `/sessions/:id` | Auth | Listar y revocar sesiones activas por dispositivo. |
| **Config** | `GET/PUT` | `/admin/api/v1/settings/company`, `/appearance` | `settings.read/write` | Datos de empresa, logos, colores/fondos claro-oscuro, tipografía, 6 toasts/modals/tablas. |
| **Config** | `POST` | `/admin/api/v1/settings/appearance/reset` | `settings.write` | Restaura la apariencia a valores de fábrica (`DESIGN.md`). |
| **APIs** | `CRUD + POST` | `/admin/api/v1/settings/api-connections`, `/:id/test` | `settings.read/write` | Integraciones cifradas (`AES-256-GCM`) y prueba en vivo de conexión. |
| **Usuarios** | `CRUD + POST` | `/admin/api/v1/users`, `/:id/reset-password` | `users.manage` | Gestión de usuarios, roles, estado activo y reseteo de clave. |
| **Roles** | `CRUD` | `/admin/api/v1/roles` | `roles.manage` | Roles personalizados y matriz de permisos RBAC. |
| **Tenants** | `CRUD + POST` | `/admin/api/v1/tenants`, `/tenants/switch` | `tenants.manage` | Administración de empresas ISP, planes SaaS y cambio de contexto. |
| **ISP Red** | `CRUD + POST` | `/admin/api/v1/isp/routers`, `/:id/test`, `/:id/sync` | `isp.routers.*` | Gestión de routers MikroTik/RouterOS, prueba de conexión y sincronización. |
| **ISP Planes** | `CRUD` | `/admin/api/v1/isp/plans` | `isp.plans.*` | Planes de velocidad (Mbps, precio, perfil MikroTik). |
| **ISP Clientes**| `CRUD` | `/admin/api/v1/isp/customers`, `/isp/services` | `isp.customers.*` | Alta de abonados, contratos de servicio e historial. |
| **Cortes** | `POST` | `/admin/api/v1/isp/services/:id/suspend`, `/reconnect` | `isp.routers.execute` | Corte o reconexión inmediata en MikroTik (Address-List / PPPoE disable) + log. |
| **Facturación**| `CRUD + POST` | `/admin/api/v1/isp/invoices`, `/generate-batch`, `/payments` | `isp.billing.*` | Facturación masiva mensual, registro de pagos y reconexión automática al pagar. |
| **Soporte** | `CRUD + POST` | `/admin/api/v1/isp/tickets`, `/:id/messages` | `isp.tickets.*` | Mesa de ayuda con notas internas y respuestas al abonado. |
| **Portal** | `GET/POST` | `/admin/api/v1/portal/me`, `/invoices`, `/tickets` | Customer JWT | Autoservicio para abonados del ISP en `/`. |
| **Updater** | `GET/POST` | `/admin/api/v1/system/updates/check`, `/apply`, `/logs` | `system.update` | Actualizador seguro desde GitHub (exclusivo `SUPERADMIN`). |

### 3.3 Automatizaciones ISP (Background Jobs)

- **Generación de facturas**: Cron diario que emite facturas a los servicios cuyo `billingDay` coincide con el día actual.
- **Recordatorios de pago**: Envía avisos vía `ApiConnection` (Email / WhatsApp) 3 días antes del vencimiento.
- **Corte automático por mora**: Suspende en MikroTik servicios con facturas vencidas pasados sus `graceDays`, registrando el evento en auditoría.
- **Reconexión instantánea**: Al registrarse un pago (manual o webhook de pasarela) que cubre el saldo vencido, dispara automáticamente la reconexión en el `RouterNode` asignado.

---

## Fase 4 — Asistente de Instalación (`/admin/setup`), Login Moderno, Shell Admin y Portal (`/`)

### 4.1 First-Run Setup Wizard (`/admin/setup`)

- Se activa automáticamente **solo** cuando `GET /admin/api/v1/public/setup/status` devuelve `{ needsSetup: true }` (`User.count() === 0`).
- **Paso 1 — Diagnóstico**: Verifica conexión a PostgreSQL, variables críticas y permisos de escritura en `uploads/` y `backups/`.
- **Paso 2 — Cuenta Superadmin**: Crea el primer usuario `SUPERADMIN` y el primer `Tenant` ISP.
- **Paso 3 — Identidad Inicial**: Nombre comercial de la empresa, logo inicial y selección rápida de tema (Claro / Oscuro / Sistema).
- Al finalizar, el endpoint `/setup/complete` se **autobloquea permanentemente** (retorna `403/404`) y redirige a `/admin/login`.

### 4.2 Login Moderno Adaptativo

- Hereda automáticamente logo (claro/oscuro según tema activo), colores y tipografía desde `bootstrap-config`.
- Validación inline con Zod, botón mostrar/ocultar contraseña, manejo limpio de expiración de sesión (reintento silencioso con `/refresh` antes de redirigir) y guardas de ruta por permiso RBAC.

### 4.3 Shell del Panel Admin (`/admin`)

- **Sidebar colapsable** con agrupación clara:
  - *Resumen* (Dashboard KPIs: clientes activos/cortados, recaudo del mes, tickets abiertos, estado de routers)
  - *Operación ISP* (Clientes, Servicios, Planes de Internet)
  - *Red y Routers* (Nodos MikroTik, Estado de Conexiones, Logs de Cortes)
  - *Facturación* (Facturas, Pagos, Morosidad)
  - *Soporte* (Tickets)
  - *Multi-Tenant* (Empresas ISP y Suscripciones — solo `SUPERADMIN`)
  - *Configuración* (`/admin/settings` y `/admin/settings/updates`)
- **Command Palette (`Ctrl+K` / `⌘K`)**: Búsqueda instantánea de abonados por nombre/documento/IP, facturas, tickets y navegación rápida.
- **Estados consistentes**: *Skeletons* de carga en tablas/tarjetas y *empty states* accionables en todas las vistas.

### 4.4 Frontend Público y Portal del Cliente (`/`)

- **Landing del ISP**: Muestra los planes públicos (`InternetPlan.isPublic = true`), cobertura y datos de contacto del Tenant.
- **Portal del Cliente**: Acceso para abonados con su documento/correo y contraseña para consultar su velocidad contratada, estado del enlace (`Activo` / `Cortado`), descargar facturas, pagar en línea y abrir o responder tickets de soporte.

---

## Fase 5 — Módulo de Configuración Global (`/admin/settings`)

### 5.1 Pestañas y Capacidades

| Pestaña | Campos y Capacidades |
| :--- | :--- |
| **1. Datos de la Empresa** | Razón social, nombre comercial, NIT/RUC/RFC, subida de logo claro, logo oscuro y favicon, correo de soporte, teléfono, dirección, país, moneda, zona horaria e idioma. |
| **2. Personalización Global** | **Modo Claro / Oscuro / Sistema** (anti-FOUC) con **colores configurables por separado para modo claro y modo oscuro** (primario, secundario, acento, peligro) + **cálculo automático de contraste WCAG** (`--brand-primary-foreground`). **Fondos configurables independientes** (`canvas` y `surface`) para ambos modos. Tipografía (Google Fonts / System UI) y escala. **6 estilos de Modales de Confirmación**, **6 estilos de Toasts modernos**, **6 estilos de Tabla globales responsive sin scroll horizontal**, presets rápidos, vista previa en vivo y botón *"Restaurar valores por defecto"*. |
| **3. Conexiones API** | Gestión centralizada de integraciones externas (Email: Resend/SendGrid; Pagos: Stripe/Wompi/MercadoPago; WhatsApp/SMS; Webhooks/n8n; S3) con URL base, tipo de autenticación, claves cifradas (`AES-256-GCM`), interruptor activar/desactivar y botón **"Probar conexión"**. |
| **4. Usuarios y Roles** | Creación y edición de usuarios (nombre, correo, contraseña/invitación, rol RBAC), activar/desactivar cuentas, restablecer contraseñas y subvista de **Roles y Permisos** con **matriz visual de checkboxes por módulo** (`ver`, `crear`, `editar`, `eliminar`, `ejecutar`). |
| **5. Seguridad y Sesiones** | Listado de sesiones activas con revocación por dispositivo, política de contraseñas, configuración 2FA TOTP y visor filtrable de `AuditLog`. |

### 5.2 Detalle de Componentes Globales Personalizables (6 + 6 + 6)

1. **Anti-FOUC y WCAG Automático**:
   - Un `<script>` inline en `index.html` lee `localStorage['saas_theme_cache_v1']` y aplica variables CSS antes de montar React.
   - Al elegir `lightPrimaryColor` o `darkPrimaryColor`, se calcula la luminancia relativa $L$: si el contraste contra `#FFFFFF` es $\ge 4.5$, el texto del botón será `#FFFFFF`; de lo contrario `#0F172A`.
2. **6 Estilos de Toasts Modernos (`GlobalToastProvider`)**:
   - `MINIMAL`, `FILLED`, `GLASS`, `BORDERED`, `PILL_FLOATING`, `ACCENT_BAR` + posición, duración, barra de progreso y botón *"Probar Toast"*.
3. **6 Estilos de Modales de Confirmación (`ConfirmModalProvider` + `useConfirm()`)**:
   - `CLEAN`, `CENTERED_ICON`, `DESTRUCTIVE_BANNER`, `GLASS`, `MINIMAL_BORDER`, `SPLIT_ACTION` + backdrop (`blur | dim`), animación (`scale | slide-up | fade`) y botón *"Probar Modal"*.
4. **6 Estilos de Tabla Globales 100% Responsive sin Scroll Horizontal (`<GlobalDataTable />`)**:
   - `MINIMAL_CLEAN`, `STRIPED_SOFT`, `BORDERED_GRID`, `CARD_ROWS`, `COMPACT_DENSE`, `ELEVATED_MODERN`.
   - Incluye búsqueda, ordenamiento y paginación *server-side*, exportación CSV, skeletons y estados vacíos.
   - **Cero scroll horizontal**: En móvil/tablet transforma automáticamente las filas en tarjetas apiladas (`stacked-cards`) o filas colapsables (`collapsible-rows`), garantizando lectura perfecta en cualquier pantalla.

---

## Fase 6 — Actualizador del Sistema desde GitHub (`/admin/settings/updates`)

Panel exclusivo para `SUPERADMIN` (`system.update`) que permite actualizar la aplicación desde GitHub **sin perder ni alterar la base de datos PostgreSQL**.

### 6.1 Garantías de Cero Pérdida de Datos

1. **Base de datos protegida**: Nunca ejecuta `prisma migrate reset` ni SQL destructivo.
   - **Modo por defecto (`runMigrations: false`)**: Actualización **solo de código** (la base de datos permanece intacta).
   - **Modo migraciones aditivas (`runMigrations: true`)**: Ejecuta únicamente `npx prisma migrate deploy` para aplicar nuevas migraciones pendientes de forma segura.
2. **Backup previo automático**: Ejecuta `pg_dump "$DATABASE_URL" > $BACKUPS_DIR/pre-update-<timestamp>.sql` antes de tocar cualquier archivo.
3. **Archivos persistentes intactos**: `.env`, `uploads/` y `backups/` residen fuera de los directorios reemplazables (`dist/` y `public_html/`) y están en `.gitignore`.
4. **Bloqueo y seguridad**: Requiere modal de confirmación, crea `tmp/update.lock` contra ejecuciones concurrentes y usa únicamente comandos fijos validados (sin inyección de shell).

### 6.2 Estrategia Híbrida Dual (cPanel + VPS)

- **Estrategia A — GitHub Releases Precompilado (Recomendada para cPanel / VPS con poca RAM)**:
  - Descarga `saas-release-vX.Y.Z.tar.gz` generado por GitHub Actions (soporta repos privados mediante PAT cifrado en `SystemUpdateConfig`), verifica `SHA-256`, extrae en staging y reemplaza atómicamente `api/dist`, `public_html/` y `public_html/admin/` preservando `.htaccess`, `.env` y `uploads/`.
- **Estrategia B — `git pull` + Build (Ideal para VPS >= 2GB RAM)**:
  - Guarda `PREVIOUS_SHA`, ejecuta `git fetch` + `git reset --hard origin/<branch>`, `npm ci && npm run build` y sincroniza los builds de `web` y `admin`.

### 6.3 Pipeline de Ejecución y Rollback Automático

1. **Check (`GET /updates/check`)**: Compara `version.json` local contra GitHub y muestra versión disponible y changelog.
2. **Pre-Flight**: Verifica ausencia de `tmp/update.lock`, salud de PostgreSQL y espacio en disco > 200 MB.
3. **Modo Mantenimiento ON**: Crea `tmp/maintenance.flag` (devuelve HTTP `503` amigable a usuarios mientras `/admin` consulta el progreso en vivo).
4. **Backup + Swap de Código (+ `prisma migrate deploy` opcional)**.
5. **Reinicio Limpio**: `pm2 reload saas-api --update-env` (VPS) o `touch tmp/restart.txt` (cPanel Passenger).
6. **Verificación y Rollback**: Consulta `GET /admin/api/health` (hasta 5 reintentos). Si responde `200 OK`, desactiva mantenimiento y registra `SUCCESS` en `SystemUpdateLog`; si falla, restaura la versión anterior, reinicia y marca `ROLLED_BACK`.

---

## Fase 7 — Despliegue Dual (cPanel y VPS), CI/CD y Operación (Day-2 Ops)

### 7.1 Opción A: VPS (Ubuntu + Nginx + PM2 + Certbot SSL)

- **PM2 (`ecosystem.config.cjs`)**: Ejecuta `apps/api/dist/server.js` en modo cluster (`PORT=3001`, `HOSTING_MODE=vps`).
- **Nginx (`/etc/nginx/sites-available/tudominio.com`)**:
  - `location /admin/api/` -> `proxy_pass http://127.0.0.1:3001/admin/api/;`
  - `location ^~ /admin` -> `alias /var/www/saas/admin; try_files $uri $uri/ /admin/index.html;`
  - `location /` -> `root /var/www/saas/web; try_files $uri $uri/ /index.html;`
  - SSL automático con `sudo certbot --nginx -d tudominio.com -d *.tudominio.com`.

### 7.2 Opción B: cPanel (Node.js App Selector + PostgreSQL + `.htaccess`)

1. Crear base de datos y usuario en **PostgreSQL Databases** -> configurar `DATABASE_URL`.
2. Configurar **Setup Node.js App (Phusion Passenger)**:
   - Application root: `/home/<usuario>/saas-api`
   - Application URL: `tudominio.com/admin/api`
   - Startup file: `dist/server.js`
   - Variables de entorno: `NODE_ENV=production`, `HOSTING_MODE=cpanel`, `UPLOADS_DIR=/home/<usuario>/saas-uploads`, `BACKUPS_DIR=/home/<usuario>/saas-backups`, secretos JWT y `APP_ENCRYPTION_KEY`.
3. Publicar builds estáticos: `apps/web/dist/*` en `public_html/` y `apps/admin/dist/*` en `public_html/admin/`.
4. Reglas `.htaccess`:
   - `public_html/.htaccess`: Excluye `^admin(/.*)?$` y redirige rutas SPA a `index.html`.
   - `public_html/admin/.htaccess`: Excluye `^api(/.*)?$` y redirige rutas SPA del panel a `/admin/index.html`.

### 7.3 CI/CD (GitHub Actions) y Backups Automáticos

- **GitHub Actions (`.github/workflows/release.yml`)**: En cada push a `main` o tag `v*`, ejecuta `typecheck`, `lint`, tests, compila `web`, `admin` y `api`, y publica `saas-release-vX.Y.Z.tar.gz` + `SHA256SUMS` en GitHub Releases (consumido directamente por el actualizador en cPanel/VPS).
- **Backups Cron**: Tarea diaria (`0 3 * * *`) ejecutando `pg_dump "$DATABASE_URL" | gzip > $BACKUPS_DIR/db-$(date +%F).sql.gz` con retención automática de 14 días.

---

## Fase 8 — Backlog Ejecutable por Sprints y Checklist de Verificación

| Fase / Sprint | Entregable Principal | Criterio de Verificación |
| :--- | :--- | :--- |
| **Fase 1** | Monorepo (`web`, `admin`, `api`, `shared`) + `DESIGN.md` + `docker-compose.yml` + `npm run dev` | `npm run build` exitoso en los 3 workspaces y proxy local `/admin/api` sin errores CORS. |
| **Fase 2** | `schema.prisma` (Core + Multi-Tenant + ISP) + migración inicial + `seed.ts` | `prisma migrate deploy` y `seed` idempotente sin errores; aislamiento `tenantId` verificado. |
| **Fase 3** | API REST, Auth (Argon2id + JWT/Refresh cookie), RBAC, Multi-Tenant y `/admin/api/health` | Login, rotación de refresh token, revocación de sesiones y `200 OK` en `/admin/api/health`. |
| **Fase 4** | Wizard `/admin/setup`, Login adaptativo, Shell Admin (`⌘K`, sidebar) y base Portal (`/`) | `/admin/setup` crea `SUPERADMIN` + Tenant inicial y se autobloquea; deep links sin 404. |
| **Fase 5** | Módulo `/admin/settings` (5 pestañas) + `<GlobalDataTable />` + 6 Toasts/Modals/Tablas | Colores/fondos claro-oscuro con contraste WCAG, 6 estilos responsive sin scroll horizontal y matriz RBAC persistente. |
| **Fase 6** | Suite ISP Completa (Routers MikroTik, Planes, Clientes, Facturación/Pagos, Cortes, Tickets y Portal) | Creación de cliente/plan/factura, registro de pago, prueba de router y flujo de corte/reconexión auditado. |
| **Fase 7** | Actualizador GitHub In-App (`/admin/settings/updates`) | Actualiza versión de código conservando 100% de los datos en PostgreSQL y registra `SystemUpdateLog`. |
| **Fase 8** | Artefactos de despliegue VPS (Nginx/PM2), cPanel (`.htaccess`), GitHub Actions y Cron backups | Release automatizado en GitHub Actions, HTTPS verificado y backup `pg_dump` probado. |

---

> **Siguiente paso**: Indícame si deseas ajustar algún módulo o detalle del plan, o escribe **"Ejecuta la Fase 1"** para comenzar a construir la arquitectura, el monorepo y `DESIGN.md` directamente en tu proyecto.
