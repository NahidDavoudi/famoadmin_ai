import React, { useState } from 'react';
import {
  Sidebar,
  readSidebarCollapsedPreference,
  writeSidebarCollapsedPreference,
  type PanelUser,
  type SidebarNavItem,
} from './Sidebar';
import { ToastStack, type ToastItem } from './ToastStack';

export interface AppShellProps<TId extends string = string> {
  /** Optional custom sidebar node; when omitted, AppShell renders `@famo/ui`'s `<Sidebar />` from props below */
  sidebar?: React.ReactNode;
  /** Panel title passed to the built-in Sidebar */
  panelTitle?: string;
  brandMonogram?: string;
  brandLogoSrc?: string;
  /** Signed-in user info passed to the built-in Sidebar */
  user?: PanelUser | string | null;
  /** Navigation items passed to the built-in Sidebar */
  navItems?: readonly SidebarNavItem<TId>[];
  activeItemId?: TId;
  onNavigate?: (itemId: TId) => void;
  onLogout?: () => void | Promise<void>;
  onOpenShortcuts?: () => void;
  navAriaLabel?: string;
  footerExtra?: React.ReactNode;
  /** Controlled mobile drawer state (optional; managed internally when omitted) */
  isOpenMobile?: boolean;
  onToggleMobile?: () => void;
  onCloseMobile?: () => void;
  /** Main page content */
  children: React.ReactNode;
  /** Max-width utility class for the inner page container (defaults to `max-w-7xl`) */
  contentMaxWidthClass?: string;
  /** Padding utility classes for the inner page container (defaults to `p-4 md:p-8`) */
  contentPaddingClass?: string;
  /** Optional modals or overlays rendered at shell root */
  overlays?: React.ReactNode;
  /** Optional persistent banner rendered flush at the top of the main content area */
  topBanner?: React.ReactNode;
  /** Optional toast notifications rendered in bottom-right ToastStack */
  toasts?: ToastItem[];
  onDismissToast?: (id: string) => void;
  /** Optional shell container id (defaults to `mainPanel`) */
  id?: string;
  className?: string;
  /** Optional controlled desktop sidebar collapse (managed internally when omitted) */
  isDesktopCollapsed?: boolean;
  onToggleDesktopCollapsed?: () => void;
  /** Optional panel identifier for isolated sidebar collapse storage */
  panelId?: string;
  /**
   * Focus mode for desktop sidebar: keeps main content margin locked to the
   * collapsed rail width, opens sidebar as an overlay, and auto-collapses when
   * clicking empty space / pressing Escape / navigating.
   */
  focusSidebarMode?: boolean;
}

/**
 * Shared RTL application layout shell for Famo panels (Admin, Internal Manager, Teacher).
 * Accepts declarative `panelTitle`, `navItems`, `user`, and `onLogout` props (or a custom `sidebar` node).
 */
export function AppShell<TId extends string = string>({
  sidebar,
  panelTitle,
  brandMonogram,
  brandLogoSrc,
  user,
  navItems,
  activeItemId,
  onNavigate,
  onLogout,
  onOpenShortcuts,
  navAriaLabel,
  footerExtra,
  isOpenMobile,
  onToggleMobile,
  onCloseMobile,
  children,
  contentMaxWidthClass = 'max-w-7xl',
  contentPaddingClass = 'p-4 md:p-8',
  overlays,
  topBanner,
  toasts,
  onDismissToast,
  id = 'mainPanel',
  className = '',
  isDesktopCollapsed: isDesktopCollapsedProp,
  onToggleDesktopCollapsed,
  panelId,
  focusSidebarMode = false,
}: AppShellProps<TId>) {
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);
  const [internalCollapsed, setInternalCollapsed] = useState(() =>
    focusSidebarMode ? true : readSidebarCollapsedPreference(panelId)
  );

  const mobileOpen = isOpenMobile ?? internalMobileOpen;
  const handleToggleMobile = onToggleMobile ?? (() => setInternalMobileOpen((v) => !v));
  const handleCloseMobile = onCloseMobile ?? (() => setInternalMobileOpen(false));

  const isDesktopCollapsed = isDesktopCollapsedProp ?? internalCollapsed;
  const handleToggleDesktopCollapsed =
    onToggleDesktopCollapsed ??
    (() =>
      setInternalCollapsed((prev) => {
        const next = !prev;
        if (!focusSidebarMode) {
          writeSidebarCollapsedPreference(next, panelId);
        }
        return next;
      }));

  const renderedSidebar =
    sidebar ??
    (navItems && activeItemId !== undefined && onNavigate ? (
      <Sidebar
        panelTitle={panelTitle}
        brandMonogram={brandMonogram}
        brandLogoSrc={brandLogoSrc}
        user={user}
        navItems={navItems}
        activeItemId={activeItemId}
        isOpenMobile={mobileOpen}
        onNavigate={onNavigate}
        onToggleMobile={handleToggleMobile}
        onCloseMobile={handleCloseMobile}
        onOpenShortcuts={onOpenShortcuts}
        onLogout={onLogout}
        navAriaLabel={navAriaLabel}
        footerExtra={footerExtra}
        isCollapsedDesktop={isDesktopCollapsed}
        onToggleCollapsedDesktop={handleToggleDesktopCollapsed}
        focusSidebarMode={focusSidebarMode}
      />
    ) : null);

  // If a custom sidebar is provided (and it's a valid ReactElement), inject collapse state
  // so it stays in sync with the main content margin and localStorage persistence.
  const sidebarWithCollapse = (() => {
    if (!sidebar) return renderedSidebar;
    // React.ReactNode can be string/number/etc.; only clone if it's a ReactElement
    if (React.isValidElement(sidebar)) {
      return React.cloneElement<{ isCollapsedDesktop?: boolean; onToggleCollapsedDesktop?: () => void }>(sidebar, {
        isCollapsedDesktop: isDesktopCollapsed,
        onToggleCollapsedDesktop: handleToggleDesktopCollapsed,
      });
    }
    // Fallback: render as-is (string, number, fragment, etc.) — cannot inject props
    return sidebar;
  })();

  return (
    <div id={id} className={`min-h-screen flex bg-surface ${className}`.trim()} dir="rtl">
      {sidebarWithCollapse}

      <main
        className={`flex-1 min-w-0 ${
          focusSidebarMode || isDesktopCollapsed ? 'md:mr-[76px]' : 'md:mr-72'
        } pt-16 md:pt-0 ${focusSidebarMode ? '' : 'transition-[margin] duration-200 ease-out'}`}
      >
        {topBanner}
        <div className={`${contentPaddingClass} mx-auto ${contentMaxWidthClass}`}>{children}</div>
      </main>

      {overlays}

      {toasts && onDismissToast && (
        <ToastStack toasts={toasts} onDismiss={onDismissToast} />
      )}
    </div>
  );
}
