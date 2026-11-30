# DESIGN.md — NetCore ISP (Línea Base Visual)

> **Dirección Estética**: Minimalista Moderno (inspirado en Linear y Vercel) — alto contraste, precisión técnica para operación ISP, bordes hairline de `1px`, superficies limpias y soporte nativo independiente para **Modo Claro** y **Modo Oscuro**.

---

## 1. Principios Visuales

1. **Claridad operativa primero**: Cada pantalla prioriza el estado de red, clientes, facturación y tickets sin ruido decorativo ni gradientes artificiales.
2. **Doble modo independiente**: Los colores de marca y fondos (`canvas` y `surface`) se configuran por separado para **Modo Claro** y **Modo Oscuro** desde `/admin/settings` y se hidratan antes del montaje de React (anti-FOUC).
3. **Contraste WCAG garantizado**: Todo color primario calcula automáticamente su `--brand-primary-foreground` (`#FFFFFF` si la relación de contraste ≥ 4.5:1, o `#0F172A` en caso contrario).
4. **Cero scroll horizontal**: Todas las tablas de datos utilizan `<GlobalDataTable />` con transformación responsive a tarjetas apiladas o filas colapsables en móvil y tablet.

---

## 2. Tokens Iniciales (`SystemAppearance` Factory Defaults)

### Modo Claro (`:root`)
| Token CSS | Valor Default | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | Fondo general de la aplicación |
| `--bg-surface` | `#FFFFFF` | Tarjetas, tablas, modales y sidebar |
| `--border-subtle` | `#E2E8F0` | Bordes hairline `1px` |
| `--text-primary` | `#0F172A` | Títulos y texto principal |
| `--text-muted` | `#64748B` | Etiquetas secundarias y metadatos |
| `--brand-primary` | `#2563EB` | Acciones primarias y elementos activos |
| `--brand-primary-foreground` | `#FFFFFF` | Texto sobre `--brand-primary` (auto WCAG) |
| `--brand-secondary` | `#0F172A` | Acciones secundarias |
| `--brand-accent` | `#10B981` | Estados Online / Pagado / Conectado |
| `--brand-danger` | `#EF4444` | Cortes, morosidad crítica y acciones destructivas |

### Modo Oscuro (`.dark`)
| Token CSS | Valor Default | Uso |
| :--- | :--- | :--- |
| `--bg-canvas` | `#09090B` | Fondo general estilo Linear/Vercel |
| `--bg-surface` | `#111215` | Tarjetas, tablas, modales y sidebar |
| `--border-subtle` | `#27272A` | Bordes hairline `1px` en oscuro |
| `--text-primary` | `#F4F4F5` | Títulos y texto principal |
| `--text-muted` | `#A1A1AA` | Etiquetas secundarias y metadatos |
| `--brand-primary` | `#6366F1` | Acciones primarias y foco |
| `--brand-primary-foreground` | `#FFFFFF` | Texto sobre `--brand-primary` (auto WCAG) |
| `--brand-secondary` | `#E2E8F0` | Acciones secundarias |
| `--brand-accent` | `#34D399` | Estados Online / Pagado / Conectado |
| `--brand-danger` | `#F87171` | Cortes, morosidad crítica y acciones destructivas |

---

## 3. Tipografía y Geometría

- **Fuente UI**: `Inter`, fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
- **Fuente Monoespaciada**: `JetBrains Mono`, fallback `ui-monospace, SFMono-Regular, monospace` (obligatoria para direcciones IP, MAC, velocidades Mbps, números de factura y logs de actualización).
- **Escalas configurables**: `compact` (13px base), `normal` (14px base), `comfortable` (15px base).
- **Radio base**: `--radius-base: 0.75rem` (tarjetas y modales `0.75rem`, botones e inputs `0.5rem`).

---

## 4. Patrones de Componentes Globales

- **Toasts (6 estilos)**: `MINIMAL`, `FILLED`, `GLASS`, `BORDERED`, `PILL_FLOATING`, `ACCENT_BAR`.
- **Modales de Confirmación (6 estilos)**: `CLEAN`, `CENTERED_ICON`, `DESTRUCTIVE_BANNER`, `GLASS`, `MINIMAL_BORDER`, `SPLIT_ACTION`.
- **Tablas Responsive (6 estilos)**: `MINIMAL_CLEAN`, `STRIPED_SOFT`, `BORDERED_GRID`, `CARD_ROWS`, `COMPACT_DENSE`, `ELEVATED_MODERN`.
- **Indicadores ISP**: Badges compactos con punto de estado (`Online`, `Suspendido`, `Cortado`, `Pendiente`, `Vencida`) y `tabular-nums` en montos y anchos de banda.
