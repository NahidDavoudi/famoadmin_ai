import React, { useEffect, useRef } from 'react';
import { toPersianDigits } from '../lib/jalali';

export interface PageTabItem<TId extends string = string> {
  id: TId;
  label: string;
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
}

export function PageTabs<TId extends string = string>({
  tabs,
  active,
  onChange,
  ariaLabel = 'تب‌های بخش',
  className = '',
}: PageTabsProps<TId>) {
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = tabRefs.current[active];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [active]);

  if (tabs.length <= 1) {
    return null;
  }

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

  return (
    <div
      dir="rtl"
      className={`mb-5 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-1.5 ${className}`.trim()}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex items-center gap-1.5 overflow-x-auto scroll-smooth"
        style={{ scrollbarWidth: 'none' }}
      >
        {tabs.map((tab, index) => {
          const isActive = tab.id === active;
          const badgeCount = tab.badgeCount ?? 0;
          const showBadge = badgeCount > 0;

          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`page-tab-${tab.id}`}
              type="button"
              role="tab"
              data-tab={tab.id}
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm whitespace-nowrap shrink-0 flex items-center gap-2 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                isActive
                  ? 'bg-primary text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
              }`}
            >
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
  );
}
