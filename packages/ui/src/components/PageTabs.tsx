import React, { createContext, useContext, useEffect, useRef } from 'react';
import { toPersianDigits } from '../lib/jalali';

const OuterTabGroupContext = createContext(false);

export interface OuterTabGroupProviderProps {
  value?: boolean;
  children: React.ReactNode;
}

/**
 * Signals to child page components that an outer group header and connected
 * tab bar are already rendered above them, so child pages should render a
 * compact contextual sub-header instead of duplicating a top-level `<h1>`.
 */
export function OuterTabGroupProvider({
  value = true,
  children,
}: OuterTabGroupProviderProps) {
  return (
    <OuterTabGroupContext.Provider value={value}>
      {children}
    </OuterTabGroupContext.Provider>
  );
}

/** Returns true when rendered inside an outer shell tab group (`App.tsx`). */
export function useHasOuterTabGroup(): boolean {
  return useContext(OuterTabGroupContext);
}

export interface PageTabItem<TId extends string = string> {
  id: TId;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  badgeAriaLabel?: string;
  badgeTestId?: string;
}

export interface PageTabsProps<TId extends string = string> {
  tabs: readonly PageTabItem<TId>[];
  active: TId;
  onChange: (tabId: TId) => void;
  ariaLabel?: string;
  className?: string;
  /** Unique prefix for tab DOM ids / aria-labelledby pairing when multiple tab bars coexist */
  idPrefix?: string;
  /** Visual variant: 'primary' for main section tabs, 'sub' for nested tabs inside a panel */
  variant?: 'primary' | 'sub';
  /** Optional content rendered directly below the active tab in a seamlessly connected white panel */
  children?: React.ReactNode;
  /** Optional extra classes on the connected `<div role="tabpanel">` wrapper when `children` is supplied */
  panelClassName?: string;
}

export function PageTabs<TId extends string = string>({
  tabs,
  active,
  onChange,
  ariaLabel = 'تب‌های بخش',
  className = '',
  idPrefix = 'page-tab',
  variant = 'primary',
  children,
  panelClassName = '',
}: PageTabsProps<TId>) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = tabRefs.current[active];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  }, [active]);

  if (tabs.length <= 1) {
    return children ? <>{children}</> : null;
  }

  const isSub = variant === 'sub';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    // In RTL layout, ArrowLeft moves visually forward (next tab) and ArrowRight moves backward (prev tab)
    if (e.key === 'ArrowLeft') {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowRight') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex === null) return;
    e.preventDefault();
    const targetTab = tabs[nextIndex];
    if (!targetTab) return;
    tabRefs.current[targetTab.id]?.focus();
    if (targetTab.id !== active) {
      onChange(targetTab.id);
    }
  };

  const railShellClasses = isSub
    ? 'bg-slate-100/95 border border-b-0 border-slate-200/90 rounded-t-xl pt-1.5 px-2 sm:px-3'
    : 'bg-slate-200/70 border border-b-0 border-slate-200/90 rounded-t-2xl pt-2 px-2 sm:px-3';

  const panelClasses = isSub
    ? `bg-white border border-t-0 border-slate-200/90 rounded-b-xl p-3.5 sm:p-5 print:border-0 print:p-0 print:bg-transparent ${panelClassName}`.trim()
    : `bg-white border border-t-0 border-slate-200/90 rounded-b-2xl shadow-xs p-4 sm:p-6 print:border-0 print:shadow-none print:p-0 print:bg-transparent ${panelClassName}`.trim();

  const tabRail = (
    <div
      dir="rtl"
      className={`no-print ${railShellClasses} ${children ? '' : 'mb-0'} ${className}`.trim()}
    >
      <div
        className="overflow-x-auto scroll-smooth"
        style={{ scrollbarWidth: 'none' }}
      >
        <div
          role="tablist"
          aria-label={ariaLabel}
          className="relative flex items-end gap-1 sm:gap-1.5 min-w-full w-max"
        >
          {/* Baseline hairline spanning full scrollable tab track width */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-slate-200/95 z-0"
          />
          {tabs.map((tab, index) => {
            const isActive = tab.id === active;
            const badgeCount = tab.badgeCount ?? 0;
            const showBadge = badgeCount > 0;
            const Icon = tab.icon;

            const buttonSizeClasses = isSub
              ? 'min-h-11 sm:min-h-[40px] px-3 sm:px-4 py-2 text-xs sm:text-sm rounded-t-lg'
              : 'min-h-11 px-3.5 sm:px-5 py-2.5 text-xs sm:text-sm rounded-t-xl';

            const stateClasses = isActive
              ? 'z-10 bg-white text-primary font-bold border border-slate-200/90 border-b-0 shadow-[inset_0_2.5px_0_0_var(--ds-color-primary)]'
              : 'z-0 mb-px bg-slate-100/90 hover:bg-white/80 text-slate-600 hover:text-slate-900 border border-slate-300/85 border-b-0 font-medium';

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`${idPrefix}-${tab.id}`}
                type="button"
                role="tab"
                data-tab={tab.id}
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onChange(tab.id)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`relative whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary rounded-b-none ${buttonSizeClasses} ${stateClasses}`}
              >
                {Icon && (
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-primary' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{tab.label}</span>
                {showBadge && (
                  <span
                    data-testid={tab.badgeTestId}
                    aria-label={tab.badgeAriaLabel}
                    className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      isActive
                        ? 'bg-amber-400 text-slate-900'
                        : 'bg-amber-400 text-slate-900 shadow-xs'
                    }`}
                  >
                    {toPersianDigits(badgeCount > 99 ? '99+' : badgeCount)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  if (!children) {
    return tabRail;
  }

  return (
    <div dir="rtl" className="w-full">
      {tabRail}
      <div
        role="tabpanel"
        aria-labelledby={`${idPrefix}-${active}`}
        className={panelClasses}
      >
        {children}
      </div>
    </div>
  );
}
