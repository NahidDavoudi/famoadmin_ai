import React, { useId, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { ActionButton } from './FormControls';
import { Modal, type ModalSize } from './Modal';
import { toPersianDigits } from '../lib/jalali';

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  /** Text search value. Omit together with `onSearchChange` when a view has no text search. */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  /** Called on Enter press in the search field. */
  onSearchSubmit?: () => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  searchInputId?: string;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;

  /** Number of active modal filters shown as a badge on the filter button. */
  activeCount?: number;
  /** Title displayed in the filter modal header. */
  modalTitle?: string;
  /** Optional subtitle displayed in the filter modal header. */
  modalSubtitle?: string;
  modalSize?: ModalSize;
  /** Accessible name for the filter trigger button. */
  filterButtonAriaLabel?: string;
  /** Show text label beside the filter icon on sm+ screens (default: false — compact icon button with tooltip). */
  showFilterLabel?: boolean;
  filterLabel?: string;

  /** Filter controls rendered inside the modal body. */
  children?: React.ReactNode;
  /** Called when the user confirms filters in the modal. */
  onApply?: () => void;
  /** Called when the user clears all filters. */
  onReset?: () => void;
  applyLabel?: string;
  resetLabel?: string;
  loading?: boolean;

  /** Optional content rendered before the filter button when there is no search input (e.g. week picker). */
  startSlot?: React.ReactNode;
  /** Optional compact actions rendered beside the filter trigger button (e.g. refresh, print, stats toggle). */
  endSlot?: React.ReactNode;

  /** Active filter pills displayed in a wrapping row strictly when non-empty. */
  activeChips?: ActiveFilterChip[];

  /** Optional controlled modal open state. */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  /** Extra classes for the outer container. */
  className?: string;
  /** Hide outer card chrome when nested inside another white panel. */
  bare?: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = 'جستجو...',
  searchAriaLabel = 'جستجو',
  searchInputId,
  searchInputRef,
  activeCount = 0,
  modalTitle = 'فیلترها',
  modalSubtitle,
  modalSize = 'md',
  filterButtonAriaLabel = 'باز کردن فیلترها',
  showFilterLabel = false,
  filterLabel = 'فیلترها',
  children,
  onApply,
  onReset,
  applyLabel = 'اعمال فیلتر',
  resetLabel = 'پاک کردن همه',
  loading = false,
  startSlot,
  endSlot,
  activeChips = [],
  isOpen: controlledOpen,
  onOpenChange,
  className = '',
  bare = false,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const formId = useId();
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  const hasSearch = typeof onSearchChange === 'function';
  const hasModal = Boolean(children);
  const hasActive = activeCount > 0;
  const normalizedChips = activeChips.filter(Boolean);

  const handleApplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApply?.();
    setOpen(false);
  };

  const handleResetClick = () => {
    onReset?.();
  };

  const wrapperClass = bare
    ? `space-y-2.5 ${className}`
    : `bg-white rounded-2xl border border-slate-200/80 shadow-xs p-2.5 sm:p-3 space-y-2.5 ${className}`;

  return (
    <div className={wrapperClass}>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        {hasSearch && (
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id={searchInputId}
              type="search"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange?.(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && onSearchSubmit) {
                  e.preventDefault();
                  onSearchSubmit();
                }
              }}
              placeholder={searchPlaceholder}
              aria-label={searchAriaLabel}
              className="w-full min-h-[42px] ps-9 pe-9 py-2 rounded-xl border border-slate-200 bg-slate-50/60 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus:bg-white focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/25"
            />
            {(searchValue ?? '').length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange?.('');
                  if (onSearchSubmit) {
                    setTimeout(() => onSearchSubmit(), 0);
                  }
                }}
                aria-label="پاک کردن عبارت جستجو"
                className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 absolute end-1.5 top-1/2 -translate-y-1/2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {!hasSearch && startSlot && <div className="flex-1 min-w-0">{startSlot}</div>}

        <div className="flex items-center gap-2 shrink-0 ms-auto">
          {hasModal && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-label={
                hasActive
                  ? `${filterButtonAriaLabel} (${toPersianDigits(activeCount)} فیلتر فعال)`
                  : filterButtonAriaLabel
              }
              title={modalTitle}
              className={`relative min-h-[42px] min-w-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                hasActive
                  ? 'bg-primary/5 border-primary/40 text-primary hover:bg-primary/10'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              {showFilterLabel && <span className="hidden sm:inline">{filterLabel}</span>}
              {hasActive && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-bold tabular-nums">
                  {toPersianDigits(activeCount)}
                </span>
              )}
            </button>
          )}
          {endSlot}
        </div>
      </div>

      {normalizedChips.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100"
          role="list"
          aria-label="فیلترهای فعال"
        >
          {normalizedChips.map((chip) => (
            <span
              key={chip.key}
              role="listitem"
              className="inline-flex items-center gap-1 ps-2.5 pe-1 py-1 rounded-lg bg-primary/5 border border-primary/20 text-primary text-xs font-medium max-w-full"
            >
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`حذف فیلتر ${chip.label}`}
                className="w-5 h-5 rounded-md inline-flex items-center justify-center hover:bg-primary/15 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          {onReset && (
            <button
              type="button"
              onClick={handleResetClick}
              className="px-2 py-1 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50"
            >
              {resetLabel}
            </button>
          )}
        </div>
      )}

      {hasModal && (
        <Modal
          isOpen={open}
          onClose={() => setOpen(false)}
          title={modalTitle}
          subtitle={modalSubtitle}
          icon={<SlidersHorizontal className="w-5 h-5" aria-hidden="true" />}
          size={modalSize}
          footer={
            <div className="flex items-center gap-2.5">
              <ActionButton
                type="submit"
                form={formId}
                loading={loading}
                loadingText="در حال اعمال..."
                className="flex-1 py-2.5 px-4"
              >
                {applyLabel}
              </ActionButton>
              {onReset && (
                <ActionButton
                  type="button"
                  variant="secondary"
                  disabled={!hasActive || loading}
                  onClick={handleResetClick}
                  className="py-2.5 px-4 whitespace-nowrap"
                >
                  {resetLabel}
                </ActionButton>
              )}
            </div>
          }
        >
          <form
            id={formId}
            noValidate
            onSubmit={handleApplySubmit}
            className="space-y-4"
          >
            {children}
          </form>
        </Modal>
      )}
    </div>
  );
};
