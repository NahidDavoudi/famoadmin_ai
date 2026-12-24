import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Users,
  BookOpen,
  ClipboardList,
  CalendarClock,
  Newspaper,
  LineChart,
  UserCog,
} from 'lucide-react';
import { Sidebar as SharedSidebar, toPersianDigits, type SidebarNavItem } from '@famo/ui';
import type { NavGroupId, UserRole } from '../types';
import { getVisibleNavGroups } from '../lib/navigation';

interface SidebarProps {
  activeGroup: NavGroupId;
  username: string;
  userRole?: UserRole | null;
  authLoaded?: boolean;
  pendingTestimonialsCount?: number;
  isOpenMobile: boolean;
  onNavigateGroup: (groupId: NavGroupId) => void;
  onToggleMobile: () => void;
  onCloseMobile: () => void;
  onOpenShortcuts: () => void;
  onLogout: () => void | Promise<void>;
  /** Desktop collapse state (synced from AppShell) */
  isCollapsedDesktop?: boolean;
  /** Toggle desktop collapse (synced from AppShell) */
  onToggleCollapsedDesktop?: () => void;
  /** Impersonation state */
  isImpersonation?: boolean;
  impersonationMeta?: { targetId: number; targetRole: string; panel: string; expiresIn: number } | null;
  /** Callback to open impersonation start dialog */
  onOpenImpersonation?: () => void;
  /** Callback to exit impersonation */
  onExitImpersonation?: () => Promise<void>;
  /** Whether the current user is admin (needed for impersonation UI) */
  isAdmin?: boolean;
}

const GROUP_ICONS: Record<NavGroupId, React.ComponentType<{ className?: string }>> = {
  overview: BarChart3,
  people: Users,
  'courses-tuition': BookOpen,
  exams: ClipboardList,
  'daily-ops': CalendarClock,
  'site-content': Newspaper,
  monitoring: LineChart,
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeGroup,
  username,
  userRole,
  authLoaded = true,
  pendingTestimonialsCount = 0,
  isOpenMobile,
  onNavigateGroup,
  onToggleMobile,
  onCloseMobile,
  onOpenShortcuts,
  onLogout,
  isCollapsedDesktop = false,
  onToggleCollapsedDesktop,
  isImpersonation = false,
  impersonationMeta,
  onOpenImpersonation,
  onExitImpersonation,
  isAdmin = false,
}) => {
  const visibleNavItems = useMemo<SidebarNavItem<NavGroupId>[]>(() => {
    return getVisibleNavGroups(userRole, authLoaded).map((group) => {
      const baseItem: SidebarNavItem<NavGroupId> = {
        id: group.id,
        label: group.label,
        icon: GROUP_ICONS[group.id],
        children:
          group.visibleTabs.length > 1
            ? group.visibleTabs.map((tab) => ({ id: tab.id, label: tab.label }))
            : undefined,
      };

      if (group.id === 'site-content' && pendingTestimonialsCount > 0) {
        return {
          ...baseItem,
          badgeCount: pendingTestimonialsCount,
          badgeTestId: 'sidebar-testimonials-pending-badge',
          badgeAriaLabel: `${toPersianDigits(pendingTestimonialsCount)} نظر در انتظار بررسی`,
        };
      }

      return baseItem;
    });
  }, [userRole, authLoaded, pendingTestimonialsCount]);

  // Footer extra for impersonation actions
  const footerExtra = React.useMemo(() => {
    if (isImpersonation && impersonationMeta && onExitImpersonation) {
      return (
        <div className="border-t border-white/10 p-3 space-y-2">
          <div className="text-xs text-white/60 text-center">
            حالت ورود موقت فعال است
          </div>
          <button
            type="button"
            onClick={onExitImpersonation}
            className="w-full px-3 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors cursor-pointer"
          >
            خروج از ورود موقت
          </button>
        </div>
      );
    }

    // Only show impersonation start button for admin users
    if (!isImpersonation && isAdmin && onOpenImpersonation) {
      return (
        <div className="border-t border-white/10 p-3 space-y-2">
          <div className="text-xs text-white/60 text-center">
            دسترسی موقت به پنل‌ها
          </div>
          <button
            type="button"
            onClick={onOpenImpersonation}
            className="w-full px-3 py-2 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserCog className="w-4 h-4" aria-hidden="true" />
            <span>ورود موقت به پنل کاربر</span>
          </button>
        </div>
      );
    }

    return undefined;
  }, [isImpersonation, impersonationMeta, onOpenImpersonation, onExitImpersonation, isAdmin]);

  return (
    <SharedSidebar
      panelTitle="پنل مدیریت فامو"
      brandMonogram="ف"
      user={{ name: username }}
      navItems={visibleNavItems}
      activeItemId={activeGroup}
      isOpenMobile={isOpenMobile}
      onNavigate={onNavigateGroup}
      onToggleMobile={onToggleMobile}
      onCloseMobile={onCloseMobile}
      onOpenShortcuts={onOpenShortcuts}
      onLogout={onLogout}
      navAriaLabel="منوی اصلی پنل مدیریت"
      isCollapsedDesktop={isCollapsedDesktop}
      onToggleCollapsedDesktop={onToggleCollapsedDesktop}
      footerExtra={footerExtra}
    />
  );
};
