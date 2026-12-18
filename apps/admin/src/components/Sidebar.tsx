import React, { useMemo } from 'react';
import {
  BarChart3,
  Users,
  BookOpen,
  ClipboardList,
  CalendarClock,
  Newspaper,
  LineChart,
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
    />
  );
};
