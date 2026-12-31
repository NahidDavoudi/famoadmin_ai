import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Loader2,
  LogOut,
  Menu,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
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
  /** Brand logo image URL rendered inside the sidebar brand badge (defaults to `/logo.webp`) */
  brandLogoSrc?: string;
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
  /** Desktop-only collapsed (icon rail) mode, controlled by AppShell */
  isCollapsedDesktop?: boolean;
  /** Toggle desktop collapse (rendered only when provided) */
  onToggleCollapsedDesktop?: () => void;
  /**
   * Focus mode for desktop: expands sidebar as a floating overlay above content
   * with a click-outside backdrop, auto-collapses on navigation/Escape.
   */
  focusSidebarMode?: boolean;
}

/** localStorage key persisting the desktop collapse preference across panels */
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'famo_sidebar_collapsed_v1';

export function readSidebarCollapsedPreference(panelId?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const key = panelId ? `famo_sidebar_collapsed_v1_${panelId}` : SIDEBAR_COLLAPSED_STORAGE_KEY;
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsedPreference(collapsed: boolean, panelId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = panelId ? `famo_sidebar_collapsed_v1_${panelId}` : SIDEBAR_COLLAPSED_STORAGE_KEY;
    window.localStorage.setItem(key, collapsed ? '1' : '0');
  } catch {
    // ignore storage errors (private mode / quota)
  }
}

export function Sidebar<TId extends string = string>({
  panelTitle,
  brandTitle,
  brandMonogram = 'ف',
  brandLogoSrc = '/logo.webp',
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
  isCollapsedDesktop = false,
  onToggleCollapsedDesktop,
  focusSidebarMode = false,
}: SidebarProps<TId>) {
  const [loggingOut, setLoggingOut] = useState(false);
  const collapsed = isCollapsedDesktop;

  useEffect(() => {
    const hasOpenMobile = isOpenMobile;
    const hasOpenFocusDesktop = focusSidebarMode && !collapsed && Boolean(onToggleCollapsedDesktop);
    if (!hasOpenMobile && !hasOpenFocusDesktop) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (hasOpenMobile) {
        onCloseMobile();
      } else if (hasOpenFocusDesktop && onToggleCollapsedDesktop) {
        onToggleCollapsedDesktop();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpenMobile, focusSidebarMode, collapsed, onCloseMobile, onToggleCollapsedDesktop]);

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
        className="md:hidden fixed top-0 right-0 left-0 min-h-14 pt-[env(safe-area-inset-top)] z-40 bg-primary-800 text-white flex items-center justify-between px-4 shadow-md border-b border-white/10"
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

      {/* Desktop Focus Mode Overlay (click outside to auto-collapse) */}
      {focusSidebarMode && !collapsed && onToggleCollapsedDesktop && (
        <div
          id="sidebarFocusOverlay"
          aria-hidden="true"
          onClick={onToggleCollapsedDesktop}
          className="hidden md:block fixed inset-0 bg-slate-950/20 backdrop-blur-[1px] z-40"
        />
      )}

      {/* Sidebar */}
      <aside
        id="sidebar"
        className={`fixed top-0 right-0 bottom-0 z-50 bg-primary-800 text-slate-100 flex flex-col transition-[width,transform,box-shadow] duration-200 ease-out shadow-xl ${
          focusSidebarMode && !collapsed ? 'md:shadow-2xl' : 'md:shadow-none'
        } ${
          collapsed ? 'md:w-[76px]' : 'w-64 md:w-72'
        } ${isOpenMobile ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`}
      >
        <div
          className={`border-b border-white/10 shrink-0 ${
            collapsed ? 'px-2 py-4' : 'p-6'
          } flex flex-col items-center gap-2`}
        >
          <div
            className={`w-full ${collapsed ? '' : 'flex items-center justify-between gap-3'}`}
          >
            <div
              className={`min-w-0 ${collapsed ? 'flex justify-center' : 'flex items-center gap-3'}`}
            >
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${
                  brandLogoSrc
                    ? 'bg-white/10 border border-white/15 p-1'
                    : 'bg-white/95 shadow-md'
                }`}
              >
                {brandLogoSrc ? (
                  <img
                    src={brandLogoSrc}
                    alt={resolvedTitle ? `لوگوی ${resolvedTitle}` : 'لوگوی فامو'}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-2xl font-bold text-primary">{brandMonogram}</span>
                )}
              </div>
              {!collapsed && (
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
              )}
            </div>
            {!collapsed && onToggleCollapsedDesktop && (
              <button
                type="button"
                onClick={onToggleCollapsedDesktop}
                aria-expanded={true}
                aria-controls="sidebar"
                aria-label="جمع کردن منوی کنار"
                title="جمع کردن منو"
                className="hidden md:inline-flex w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <PanelRightClose className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {collapsed && onToggleCollapsedDesktop && (
            <button
              type="button"
              onClick={onToggleCollapsedDesktop}
              aria-expanded={false}
              aria-controls="sidebar"
              aria-label="باز کردن منوی کنار"
              title="باز کردن منو"
              className="hidden md:inline-flex w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <PanelRightOpen className="w-4.5 h-4.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className="p-3 flex-1 min-h-0 overflow-y-auto space-y-1" aria-label={resolvedNavAriaLabel}>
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
                  if (focusSidebarMode && !collapsed && onToggleCollapsedDesktop) {
                    onToggleCollapsedDesktop();
                  }
                }}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-colors cursor-pointer relative focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  collapsed ? 'justify-center px-0' : ''
                } ${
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
                <span className="relative shrink-0">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {collapsed && showBadge && (
                    <span
                      data-testid={item.badgeTestId}
                      aria-label={item.badgeAriaLabel}
                      className="absolute -top-1.5 -left-1.5 min-w-4 h-4 px-1 rounded-full bg-amber-400 text-slate-900 text-[9px] font-bold flex items-center justify-center tabular-nums shadow-xs"
                    >
                      {toPersianDigits(badgeCount > 99 ? '99+' : badgeCount)}
                    </span>
                  )}
                </span>
                {!collapsed && (
                  <span className="whitespace-nowrap flex-1 text-right">{item.label}</span>
                )}
                {!collapsed && showBadge && (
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

        {(footerExtra || onLogout || onToggleCollapsedDesktop) && (
          <div
            className={`border-t border-white/10 space-y-2 shrink-0 ${
              collapsed ? 'px-2 py-4 flex flex-col items-center' : 'p-4'
            }`}
          >
            {footerExtra}
            {onLogout && (
              <button
                id="logoutBtn"
                type="button"
                disabled={loggingOut}
                aria-busy={loggingOut}
                aria-label={collapsed ? logoutLabel : undefined}
                title={collapsed ? logoutLabel : undefined}
                onClick={handleLogoutClick}
                className={`flex items-center gap-3 py-3 rounded-xl text-sm font-medium text-red-300 hover:bg-red-500/20 hover:text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                  collapsed ? 'w-11 justify-center px-0' : 'w-full px-4'
                }`}
              >
                {loggingOut ? (
                  <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
                )}
                {!collapsed && <span>{loggingOut ? loggingOutLabel : logoutLabel}</span>}
              </button>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
