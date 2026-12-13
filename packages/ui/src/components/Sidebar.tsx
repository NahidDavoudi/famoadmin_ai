import React, { useState } from 'react';
import { Keyboard, Loader2, LogOut, Menu } from 'lucide-react';
import { toPersianDigits } from '../lib/jalali';

export interface PanelUser {
  name: string;
  roleLabel?: string;
}

export interface SidebarNavSubItem<TId extends string = string> {
  id: TId;
  label: string;
}

export interface SidebarNavItem<TId extends string = string> {
  id: TId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Optional nested sub-items belonging to this navigation group */
  children?: readonly SidebarNavSubItem<string>[];
  /** Optional numeric badge count displayed on the item (hidden when <= 0) */
  badgeCount?: number;
  /** Optional accessible label for the badge */
  badgeAriaLabel?: string;
  /** Optional data-testid for the badge */
  badgeTestId?: string;
}

export interface SidebarProps<TId extends string = string> {
  /** Panel title rendered in the mobile header and desktop sidebar brand block */
  panelTitle?: string;
  /** Backwards-compatible alias for `panelTitle` */
  brandTitle?: string;
  brandMonogram?: string;
  /** Signed-in user display info (name + optional roleLabel) */
  user?: PanelUser | string | null;
  /** Backwards-compatible alias for `user` */
  subtitle?: string;
  navItems: readonly SidebarNavItem<TId>[];
  activeItemId: TId;
  isOpenMobile: boolean;
  onNavigate: (itemId: TId) => void;
  onToggleMobile: () => void;
  onCloseMobile: () => void;
  onOpenShortcuts?: () => void;
  onLogout?: () => void | Promise<void>;
  navAriaLabel?: string;
  logoutLabel?: string;
  loggingOutLabel?: string;
  footerExtra?: React.ReactNode;
}

export function Sidebar<TId extends string = string>({
  panelTitle,
  brandTitle,
  brandMonogram = 'ف',
  user,
  subtitle,
  navItems,
  activeItemId,
  isOpenMobile,
  onNavigate,
  onToggleMobile,
  onCloseMobile,
  onOpenShortcuts,
  onLogout,
  navAriaLabel,
  logoutLabel = 'خروج از حساب',
  loggingOutLabel = 'در حال خروج...',
  footerExtra,
}: SidebarProps<TId>) {
  const [loggingOut, setLoggingOut] = useState(false);

  const resolvedTitle = panelTitle ?? brandTitle ?? '';
  const resolvedUserName =
    typeof user === 'string' ? user : user?.name ?? subtitle ?? '';
  const resolvedUserRole =
    typeof user === 'object' && user !== null ? user.roleLabel : undefined;
  const resolvedNavAriaLabel =
    navAriaLabel ?? (resolvedTitle ? `منوی اصلی ${resolvedTitle}` : 'منوی اصلی');

  const handleLogoutClick = async () => {
    if (!onLogout || loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      {/* Mobile Header */}
      <header
        id="mobileHeader"
        className="md:hidden fixed top-0 right-0 left-0 h-14 z-40 bg-primary-800 text-white flex items-center justify-between px-4 shadow-md border-b border-white/10"
      >
        <button
          id="mobileMenuBtn"
          type="button"
          onClick={onToggleMobile}
          aria-label="منو"
          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
        <span className="font-bold text-base">{resolvedTitle}</span>
        {onOpenShortcuts ? (
          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="کلیدهای میانبر"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Keyboard className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : (
          <span className="w-10 h-10" aria-hidden="true" />
        )}
      </header>

      {/* Mobile Overlay */}
      {isOpenMobile && (
        <div
          id="sidebarOverlay"
          onClick={onCloseMobile}
          className="md:hidden fixed inset-0 bg-black/50 backdrop-blur-xs z-40"
        />
      )}

      {/* Sidebar */}
      <aside
        id="sidebar"
        className={`fixed top-0 right-0 bottom-0 z-50 w-64 md:w-72 bg-primary-800 text-slate-100 flex flex-col transition-transform duration-300 ease-out shadow-xl md:shadow-none ${
          isOpenMobile ? 'translate-x-0' : 'translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-white/95 w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-md">
                <span className="text-2xl font-bold text-primary">{brandMonogram}</span>
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-base text-white truncate">{resolvedTitle}</h2>
                {resolvedUserName && (
                  <p id="desktopUsername" className="text-xs text-white/70 truncate mt-0.5">
                    {resolvedUserRole
                      ? `${resolvedUserName} · ${resolvedUserRole}`
                      : resolvedUserName}
                  </p>
                )}
              </div>
            </div>
            {onOpenShortcuts && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                title="کلیدهای میانبر (؟)"
                aria-label="کلیدهای میانبر"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <Keyboard className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <nav className="p-3 flex-1 overflow-y-auto space-y-1" aria-label={resolvedNavAriaLabel}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeItemId === item.id ||
              Boolean(item.children?.some((child) => child.id === activeItemId));
            const badgeCount = item.badgeCount ?? 0;
            const showBadge = badgeCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                data-page={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-colors cursor-pointer relative ${
                  isActive
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute right-0 top-2 bottom-2 w-1 bg-white rounded-l-full"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap flex-1 text-right">{item.label}</span>
                {showBadge && (
                  <span
                    data-testid={item.badgeTestId}
                    aria-label={item.badgeAriaLabel}
                    className="min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-slate-900 text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums shadow-xs"
                  >
                    {toPersianDigits(badgeCount > 99 ? '99+' : badgeCount)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {(footerExtra || onLogout) && (
          <div className="p-4 border-t border-white/10 space-y-2">
            {footerExtra}
            {onLogout && (
              <button
                id="logoutBtn"
                type="button"
                disabled={loggingOut}
                aria-busy={loggingOut}
                onClick={handleLogoutClick}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-300 hover:bg-red-500/20 hover:text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loggingOut ? (
                  <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
                )}
                <span>{loggingOut ? loggingOutLabel : logoutLabel}</span>
              </button>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
