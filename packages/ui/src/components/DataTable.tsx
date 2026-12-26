import React, { useId, useMemo } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import type { TableSortControls } from '../lib/table-sort';

export interface Column<T> {
  key: string;
  header: string;
  align?: 'right' | 'center' | 'left';
  widthClass?: string;
  headerClassName?: string;
  cellClassName?: string;
  /** Optional tooltip shown on column header */
  headerTooltip?: string;
  /** Desktop visibility & priority. 'desktop-only' is hidden in mobile cards */
  priority?: 'primary' | 'secondary' | 'desktop-only';
  /** If true, hides the entire column when all rows return empty/'-' for `value`/`rawValue` */
  hideWhenEmpty?: boolean;
  /** Optional raw value extractor used for `hideWhenEmpty` checks */
  value?: (row: T) => unknown;
  /** Alias for `value` used for `hideWhenEmpty` checks */
  rawValue?: (row: T) => unknown;
  /** Cell renderer */
  cell: (row: T, index: number) => React.ReactNode;
  /** Whether to show this field inside mobile card layout (default true unless priority === 'desktop-only') */
  mobileVisible?: boolean;
  /** Custom label for mobile card row (defaults to `header`) */
  mobileLabel?: string;
  /** Mark column as the primary title in mobile card layout */
  isMobileTitle?: boolean;
  /** Mark column as the actions row in mobile card layout */
  isAction?: boolean;
  /** Alias for `isAction` */
  isActions?: boolean;
  /** Enable server-side sorting on this column when `sortController`/`sortControls` is provided */
  sortable?: boolean;
  /** Sort parameter key sent to backend (enables sorting automatically when present in allowedKeys) */
  sortKey?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  /** Row array (primary prop) */
  data?: T[];
  /** Alias for `data` */
  rows?: T[];
  rowKey: (row: T, index: number) => string | number;
  ariaLabel?: string;
  tableAriaLabel?: string;
  loading?: boolean;
  emptyState?: React.ReactNode;
  emptyTitle?: string;
  emptySubtitle?: string;
  emptyIcon?: React.ReactNode;
  skeletonRows?: number;
  /** Enable compact density */
  compact?: boolean;
  /** Dedicated trailing actions column header */
  actionsHeader?: string;
  actionsHeaderClassName?: string;
  actionsCellClassName?: string;
  renderActions?: (row: T, index: number) => React.ReactNode;
  /** Optional mobile card custom renderer (overrides default stacked card) */
  renderMobileCard?: (row: T, index: number) => React.ReactNode;
  /** Alias for `renderMobileCard` */
  mobileCardRender?: (row: T, index: number) => React.ReactNode;
  /** Optional row click handler */
  onRowClick?: (row: T) => void;
  /** Optional className for outer wrapper */
  className?: string;
  /** Optional pagination bar */
  pagination?: {
    page: number;
    totalPages: number;
    total?: number;
    onPageChange: (nextPage: number) => void;
  };
  /** Optional server-side sorting controls (from `useTableSort`) */
  sortController?: TableSortControls<any>;
  /** Alias for `sortController` */
  sortControls?: TableSortControls<any>;
  /** Optional label for mobile sort bar (defaults to 'مرتب‌سازی:') */
  sortBarLabel?: string;
  /** Optional row className builder */
  rowClassName?: (row: T, index: number) => string;
}

/**
 * Pure helper to determine if an extracted value should be considered "empty".
 */
export function isValueEffectivelyEmpty(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' || trimmed === '-' || trimmed === '—' || trimmed === '---';
  }
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

/**
 * Pure helper to resolve which columns should remain visible based on `hideWhenEmpty`.
 */
export function resolveVisibleColumns<T>(columns: Column<T>[], rows: T[]): Column<T>[] {
  if (rows.length === 0) return columns;
  return columns.filter((col) => {
    if (!col.hideWhenEmpty) return true;
    const extractor = col.value ?? col.rawValue;
    if (!extractor) return true;
    return rows.some((row) => !isValueEffectivelyEmpty(extractor(row)));
  });
}

/**
 * Pure helper to check whether a single row's value for a column is empty (for mobile cards).
 */
export function isRowColumnEmpty<T>(col: Column<T>, row: T): boolean {
  const extractor = col.value ?? col.rawValue;
  if (!extractor) return false;
  return isValueEffectivelyEmpty(extractor(row));
}

/**
 * Pure helper to resolve alignment class for table headers.
 */
export function getTableHeaderAlignClass(align?: 'right' | 'center' | 'left'): string {
  if (align === 'center') return 'text-center';
  if (align === 'left') return 'text-left';
  return 'text-right';
}

/**
 * Pure helper to resolve alignment class for table body cells.
 */
export function getTableCellAlignClass(align?: 'right' | 'center' | 'left'): string {
  if (align === 'center') return 'text-center';
  if (align === 'left') return 'text-left';
  return 'text-right';
}

/**
 * Resolves the sort key for a column when server-side sorting is active.
 */
export function resolveColumnSortKey<T>(
  col: Column<T>,
  sortControls?: TableSortControls<any>
): string | null {
  if (!sortControls) return null;
  if (!col.sortKey && !col.sortable) return null;
  const candidate = col.sortKey || col.key;
  return sortControls.allowedKeys.includes(candidate) ? candidate : null;
}

/**
 * Builds the Persian tooltip / accessible hint for a sortable column header.
 */
export function getSortHeaderTooltip(
  label: string,
  active: boolean,
  order: 'asc' | 'desc'
): string {
  if (!active) return `مرتب‌سازی بر اساس ${label}`;
  return order === 'asc'
    ? `مرتب‌شده بر اساس ${label} (صعودی) — کلیک برای نزولی`
    : `مرتب‌شده بر اساس ${label} (نزولی) — کلیک برای صعودی`;
}

export function DataTable<T>({
  columns,
  data,
  rows: rowsProp,
  rowKey,
  ariaLabel,
  tableAriaLabel,
  loading = false,
  emptyState,
  emptyTitle = 'موردی یافت نشد',
  emptySubtitle,
  emptyIcon,
  skeletonRows = 5,
  compact = false,
  actionsHeader = 'عملیات',
  actionsHeaderClassName = '',
  actionsCellClassName = '',
  renderActions,
  renderMobileCard,
  mobileCardRender,
  onRowClick,
  className = '',
  pagination,
  sortController,
  sortControls: sortControlsProp,
  sortBarLabel = 'مرتب‌سازی:',
  rowClassName,
}: DataTableProps<T>) {
  const items = data ?? rowsProp ?? [];
  const activeSort = sortController ?? sortControlsProp;
  const customMobileCard = renderMobileCard ?? mobileCardRender;
  const resolvedAriaLabel = tableAriaLabel || ariaLabel;
  const mobileSortSelectId = useId();

  const visibleColumns = useMemo(() => resolveVisibleColumns(columns, items), [columns, items]);

  const cellPad = compact ? 'px-3 py-2.5' : 'px-4 py-3.5';
  const headPad = compact ? 'px-3 py-2.5' : 'px-4 py-3.5';

  const alignClass = (align?: 'right' | 'center' | 'left') => getTableCellAlignClass(align);

  if (loading) {
    return (
      <div className={`w-full overflow-hidden rounded-2xl ${className}`.trim()}>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm" aria-label={resolvedAriaLabel}>
            <thead>
              <tr className="bg-primary-800 text-white text-xs">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`${headPad} font-semibold whitespace-nowrap ${alignClass(col.align)} ${
                      col.widthClass || ''
                    } ${col.headerClassName || ''}`}
                  >
                    {col.header}
                  </th>
                ))}
                {renderActions && (
                  <th
                    className={`${headPad} font-semibold whitespace-nowrap text-center ${actionsHeaderClassName}`}
                  >
                    {actionsHeader}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {Array.from({ length: skeletonRows }).map((_, rIdx) => (
                <tr key={rIdx} className="animate-pulse">
                  {columns.map((col) => (
                    <td key={col.key} className={cellPad}>
                      <div className="h-4 bg-slate-200/70 rounded-lg w-3/4 max-w-[160px]" />
                    </td>
                  ))}
                  {renderActions && (
                    <td className={cellPad}>
                      <div className="h-4 bg-slate-200/70 rounded-lg w-16 mx-auto" />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="md:hidden divide-y divide-slate-100 p-3 space-y-3">
          {Array.from({ length: Math.min(skeletonRows, 4) }).map((_, rIdx) => (
            <div key={rIdx} className="p-4 rounded-xl border border-slate-100 animate-pulse space-y-2.5">
              <div className="h-4 bg-slate-200/80 rounded-lg w-1/2" />
              <div className="h-3 bg-slate-100 rounded-lg w-3/4" />
              <div className="h-3 bg-slate-100 rounded-lg w-2/3" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    if (emptyState) {
      return <div className={className}>{emptyState}</div>;
    }
    return (
      <div className={`p-12 text-center ${className}`.trim()}>
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          {emptyIcon || <Inbox className="w-6 h-6" />}
        </div>
        <p className="text-sm font-bold text-slate-700">{emptyTitle}</p>
        {emptySubtitle && <p className="text-xs text-slate-400 mt-1">{emptySubtitle}</p>}
      </div>
    );
  }

  const titleCol =
    visibleColumns.find((c) => c.isMobileTitle) ||
    visibleColumns.find((c) => c.priority === 'primary') ||
    visibleColumns[0];
  const actionsCol = visibleColumns.find((c) => c.isAction || c.isActions);
  const detailCols = visibleColumns.filter(
    (c) =>
      c.key !== titleCol?.key &&
      c.key !== actionsCol?.key &&
      c.mobileVisible !== false &&
      c.priority !== 'desktop-only'
  );

  const hasSortOptions = Boolean(activeSort && activeSort.options.length > 0);

  const handleRowKeyDown = (e: React.KeyboardEvent, row: T) => {
    if (!onRowClick) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target !== e.currentTarget &&
      target.closest('button, a, input, select, textarea, [role="button"], [role="menuitem"]')
    ) {
      return;
    }
    e.preventDefault();
    onRowClick(row);
  };

  return (
    <div className={`w-full overflow-hidden rounded-2xl ${className}`.trim()}>
      {/* Mobile Sort Bar */}
      {hasSortOptions && activeSort && (
        <div className="md:hidden px-3 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex items-center gap-2">
          <label
            htmlFor={mobileSortSelectId}
            className="text-xs font-semibold text-slate-500 whitespace-nowrap"
          >
            {sortBarLabel}
          </label>
          <select
            id={mobileSortSelectId}
            aria-label="مرتب‌سازی بر اساس"
            value={activeSort.sort}
            onChange={(e) => activeSort.setSortKey(e.target.value)}
            className="flex-1 min-w-0 min-h-11 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus:border-primary"
          >
            {activeSort.options.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => activeSort.toggleDirection()}
            title={activeSort.order === 'asc' ? 'صعودی — تغییر به نزولی' : 'نزولی — تغییر به صعودی'}
            aria-label={activeSort.order === 'asc' ? 'جهت مرتب‌سازی صعودی' : 'جهت مرتب‌سازی نزولی'}
            className="inline-flex items-center gap-1 min-w-11 min-h-11 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-primary hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {activeSort.order === 'asc' ? (
              <>
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>صعودی</span>
              </>
            ) : (
              <>
                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>نزولی</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm border-collapse" aria-label={resolvedAriaLabel}>
          <thead>
            <tr className="text-white text-xs">
              {visibleColumns.map((col) => {
                const sortKey = resolveColumnSortKey(col, activeSort);
                const isActiveSort = Boolean(sortKey && activeSort && activeSort.sort === sortKey);
                const ariaSort = sortKey && activeSort ? activeSort.getAriaSort(sortKey) : undefined;
                const justifyClass =
                  col.align === 'center'
                    ? 'justify-center'
                    : col.align === 'left'
                      ? 'justify-end'
                      : 'justify-start';

                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    title={!sortKey ? col.headerTooltip : undefined}
                    className={`sticky top-0 z-10 bg-primary-800 ${headPad} font-semibold whitespace-nowrap ${alignClass(col.align)} ${
                      col.widthClass || ''
                    } ${col.headerClassName || ''}`}
                  >
                    {sortKey && activeSort ? (
                      <button
                        type="button"
                        onClick={() => activeSort.toggleSort(sortKey)}
                        title={
                          col.headerTooltip ||
                          getSortHeaderTooltip(col.header, isActiveSort, activeSort.order)
                        }
                        className={`inline-flex items-center gap-1.5 w-full ${justifyClass} cursor-pointer select-none rounded-md px-1 py-0.5 -mx-1 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                          isActiveSort ? 'text-white font-bold' : 'text-white/90 hover:text-white'
                        }`}
                      >
                        <span>{col.header}</span>
                        <span className="inline-flex items-center shrink-0" aria-hidden="true">
                          {isActiveSort ? (
                            activeSort.order === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-amber-300" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-amber-300" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-white/45" />
                          )}
                        </span>
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {renderActions && (
                <th
                  scope="col"
                  className={`sticky top-0 z-10 bg-primary-800 ${headPad} font-semibold whitespace-nowrap text-center ${actionsHeaderClassName}`}
                >
                  {actionsHeader}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
                className={`transition-colors hover:bg-slate-50/90 ${
                  onRowClick
                    ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50'
                    : ''
                } ${rowClassName ? rowClassName(row, idx) : ''}`}
              >
                {visibleColumns.map((col) => (
                  <td
                    key={col.key}
                    className={`${cellPad} ${alignClass(col.align)} ${col.cellClassName || ''}`}
                  >
                    {col.cell(row, idx)}
                  </td>
                ))}
                {renderActions && (
                  <td className={`${cellPad} ${actionsCellClassName}`}>
                    {renderActions(row, idx)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Card Layout */}
      <div className="md:hidden divide-y divide-slate-100">
        {items.map((row, idx) => {
          if (customMobileCard) {
            return (
              <div
                key={rowKey(row, idx)}
                role={onRowClick ? 'button' : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
                className={`p-4 ${
                  onRowClick
                    ? 'cursor-pointer active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50'
                    : ''
                } ${rowClassName ? rowClassName(row, idx) : ''}`}
              >
                {customMobileCard(row, idx)}
              </div>
            );
          }
          return (
            <div
              key={rowKey(row, idx)}
              role={onRowClick ? 'button' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
              className={`p-4 space-y-2.5 ${
                onRowClick
                  ? 'cursor-pointer active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50'
                  : ''
              } ${rowClassName ? rowClassName(row, idx) : ''}`}
            >
              {titleCol && (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 font-bold text-slate-800 text-sm">
                    {titleCol.cell(row, idx)}
                  </div>
                </div>
              )}

              {detailCols.length > 0 && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                  {detailCols.map((col) => {
                    if (col.hideWhenEmpty && isRowColumnEmpty(col, row)) return null;
                    return (
                      <div key={col.key} className="min-w-0">
                        <span className="text-[11px] text-slate-400 block">
                          {col.mobileLabel || col.header}
                        </span>
                        <div className="text-slate-700 font-medium mt-0.5 break-words">
                          {col.cell(row, idx)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {(actionsCol || renderActions) && (
                <div className="pt-2.5 mt-1 border-t border-slate-100 flex items-center justify-end gap-1.5 flex-wrap">
                  {actionsCol ? actionsCol.cell(row, idx) : renderActions?.(row, idx)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination Bar */}
      {pagination && pagination.totalPages > 1 && (
        <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            صفحه <strong className="text-slate-800 tabular-nums">{pagination.page}</strong> از{' '}
            <strong className="text-slate-800 tabular-nums">{pagination.totalPages}</strong>
            {typeof pagination.total === 'number' && (
              <span className="text-slate-400 mr-2 tabular-nums">({pagination.total} مورد)</span>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              className="inline-flex items-center gap-1 min-h-11 md:min-h-0 px-3 py-2 md:py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>قبلی</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              className="inline-flex items-center gap-1 min-h-11 md:min-h-0 px-3 py-2 md:py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span>بعدی</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
