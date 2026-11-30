import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Inbox,
  Search,
} from 'lucide-react';
import type { SystemAppearanceConfig } from '@netcore/shared';
import { useSystemConfig } from '../../providers/SystemConfigProvider';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  mobilePrimary?: boolean;
  csvValue?: (row: T) => string;
  render: (row: T) => ReactNode;
}

interface GlobalDataTableProps<T extends { id: string }> {
  columns: DataTableColumn<T>[];
  data: T[];
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  exportFilename?: string;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  styleOverride?: SystemAppearanceConfig['tableStyle'];
  mobileLayoutOverride?: SystemAppearanceConfig['tableMobileLayout'];
  toolbarExtra?: ReactNode;
}

export function GlobalDataTable<T extends { id: string }>({
  columns,
  data,
  loading = false,
  emptyTitle = 'Sin registros',
  emptyDescription = 'Aún no hay datos para mostrar en esta vista.',
  searchable = true,
  searchPlaceholder = 'Buscar...',
  searchValue,
  onSearchChange,
  exportFilename,
  page = 1,
  totalPages = 1,
  onPageChange,
  styleOverride,
  mobileLayoutOverride,
  toolbarExtra,
}: GlobalDataTableProps<T>) {
  const { appearance } = useSystemConfig();
  const activeStyle = styleOverride ?? appearance.tableStyle;
  const mobileLayout = mobileLayoutOverride ?? appearance.tableMobileLayout;

  const [internalSearch, setInternalSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const effectiveSearch = searchValue !== undefined ? searchValue : internalSearch;

  const processedData = useMemo(() => {
    let rows = [...data];
    if (!onSearchChange && effectiveSearch.trim()) {
      const q = effectiveSearch.trim().toLowerCase();
      rows = rows.filter((row) =>
        columns.some((col) => {
          const val = col.csvValue
            ? col.csvValue(row)
            : String((row as Record<string, unknown>)[col.key] ?? '');
          return val.toLowerCase().includes(q);
        }),
      );
    }

    if (sortKey) {
      rows.sort((a, b) => {
        const va = String((a as Record<string, unknown>)[sortKey] ?? '').toLowerCase();
        const vb = String((b as Record<string, unknown>)[sortKey] ?? '').toLowerCase();
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      });
    }
    return rows;
  }, [data, columns, effectiveSearch, onSearchChange, sortKey, sortDir]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExportCsv = () => {
    const headerRow = columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');
    const bodyRows = processedData.map((row) =>
      columns
        .map((c) => {
          const raw = c.csvValue
            ? c.csvValue(row)
            : String((row as Record<string, unknown>)[c.key] ?? '');
          return `"${raw.replace(/"/g, '""')}"`;
        })
        .join(','),
    );
    const csv = [headerRow, ...bodyRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFilename || 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isCompact = activeStyle === 'COMPACT_DENSE';
  const isBordered = activeStyle === 'BORDERED_GRID';
  const isStriped = activeStyle === 'STRIPED_SOFT';
  const isCardRows = activeStyle === 'CARD_ROWS';
  const isElevated = activeStyle === 'ELEVATED_MODERN';

  const cellPad = isCompact ? 'px-3 py-2' : 'px-4 py-3';
  const primaryCol = columns.find((c) => c.mobilePrimary) ?? columns[0];
  const secondaryCols = columns.filter((c) => c.key !== primaryCol?.key);

  return (
    <div className="space-y-3 w-full max-w-full overflow-x-hidden">
      {(searchable || exportFilename || toolbarExtra) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {searchable ? (
            <div className="relative flex-1 max-w-xs">
              <Search
                className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={effectiveSearch}
                onChange={(e) => {
                  if (onSearchChange) onSearchChange(e.target.value);
                  else setInternalSearch(e.target.value);
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border pl-8 pr-3 py-1.5 text-xs outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              />
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 flex-wrap">
            {toolbarExtra}
            {exportFilename && (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={processedData.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-40"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div
          className="rounded-xl border p-4 space-y-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-9 rounded-lg animate-pulse"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
          ))}
        </div>
      ) : processedData.length === 0 ? (
        <div
          className="rounded-xl border py-10 px-4 text-center space-y-1.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Inbox className="h-6 w-6 mx-auto" style={{ color: 'var(--text-muted)' }} />
          <p className="text-sm font-medium">{emptyTitle}</p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {emptyDescription}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table (md+) — Zero horizontal scroll via w-full & smart wrapping */}
          <div
            className={`hidden md:block w-full ${
              isCardRows
                ? ''
                : `rounded-xl border overflow-hidden ${isElevated ? 'shadow-md' : ''}`
            }`}
            style={
              isCardRows
                ? undefined
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }
            }
          >
            {isCardRows ? (
              <div className="space-y-2">
                {processedData.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border px-4 py-3 grid gap-3 items-center"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {columns.map((col) => (
                      <div key={col.key} className="min-w-0">
                        <div
                          className="text-[10px] uppercase tracking-wider mb-0.5"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {col.header}
                        </div>
                        <div className="text-xs break-words">{col.render(row)}</div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: isElevated
                        ? 'color-mix(in srgb, var(--brand-primary) 6%, var(--bg-canvas))'
                        : 'var(--bg-canvas)',
                    }}
                  >
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className={`${cellPad} text-[11px] font-semibold uppercase tracking-wider ${
                          isBordered ? 'border-r last:border-r-0' : ''
                        } ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''}`}
                        style={{
                          color: 'var(--text-muted)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {col.sortable ? (
                          <button
                            type="button"
                            onClick={() => handleSort(col.key)}
                            className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                          >
                            {col.header}
                            {sortKey === col.key &&
                              (sortDir === 'asc' ? (
                                <ArrowUp className="h-3 w-3" />
                              ) : (
                                <ArrowDown className="h-3 w-3" />
                              ))}
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {processedData.map((row, idx) => (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0 transition-colors"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor:
                          isStriped && idx % 2 === 1
                            ? 'color-mix(in srgb, var(--bg-canvas) 65%, transparent)'
                            : 'transparent',
                      }}
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={`${cellPad} text-xs align-middle break-words ${
                            isBordered ? 'border-r last:border-r-0' : ''
                          } ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''}`}
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile & Tablet (< md) — Stacked Cards or Collapsible Rows (Zero horizontal scroll) */}
          <div className="md:hidden space-y-2.5">
            {processedData.map((row) => {
              const isExpanded = Boolean(expandedIds[row.id]);
              return (
                <div
                  key={row.id}
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {mobileLayout === 'collapsible-rows' && primaryCol ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }))
                        }
                        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="text-xs font-medium min-w-0 break-words">
                          {primaryCol.render(row)}
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0" />
                        )}
                      </button>
                      {isExpanded && (
                        <div
                          className="pt-2.5 border-t space-y-2"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          {secondaryCols.map((col) => (
                            <div
                              key={col.key}
                              className="flex items-start justify-between gap-3 text-xs"
                            >
                              <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                                {col.header}
                              </span>
                              <div className="text-right break-words min-w-0">
                                {col.render(row)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      {columns.map((col) => (
                        <div
                          key={col.key}
                          className="flex items-start justify-between gap-3 text-xs"
                        >
                          <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                            {col.header}
                          </span>
                          <div className="text-right break-words min-w-0">{col.render(row)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {onPageChange && totalPages > 1 && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Página {page} de {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
