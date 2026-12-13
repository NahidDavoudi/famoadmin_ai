import React, { useMemo } from 'react';
import {
  BarChart3,
  Users,
  BookOpen,
  School,
  ClipboardList,
  Pencil,
  Upload,
  Headset,
  CalendarClock,
  Newspaper,
  LineChart,
  History,
  TrendingUp,
  Award,
  MessageSquareQuote,
  Wallet,
  UserCog,
  CalendarDays,
  QrCode,
} from 'lucide-react';
import { Sidebar as SharedSidebar, toPersianDigits, type SidebarNavItem } from '@famo/ui';
import type { PageId, UserRole } from '../types';
import { canAccessAdminOnlySections } from '../lib/admissions-testimonials';
import { canAccessTuition } from '../lib/tuition';

interface SidebarProps {
  currentPage: PageId;
  username: string;
  userRole?: UserRole | null;
  authLoaded?: boolean;
  pendingTestimonialsCount?: number;
  isOpenMobile: boolean;
  onNavigate: (page: PageId) => void;
  onToggleMobile: () => void;
  onCloseMobile: () => void;
  onOpenShortcuts: () => void;
  onLogout: () => void | Promise<void>;
}

const ADMIN_NAV_ITEMS: {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  tuitionAccess?: boolean;
}[] = [
  { id: 'overview', label: 'داشبورد', icon: BarChart3 },
  { id: 'students', label: 'دانش‌آموزان', icon: Users },
  { id: 'appointments', label: 'نوبت‌دهی هفتگی', icon: CalendarClock },
  { id: 'courses', label: 'دوره‌ها و اشتراک‌ها', icon: BookOpen },
  { id: 'tuition', label: 'مدیریت شهریه', icon: Wallet, tuitionAccess: true },
  { id: 'instructors', label: 'اساتید', icon: School },
  { id: 'internal_managers', label: 'کاربران مدیر داخلی', icon: UserCog, adminOnly: true },
  { id: 'session_templates', label: 'الگوهای حضور', icon: CalendarDays, adminOnly: true },
  { id: 'teacher_checkins', label: 'ورود مدرسین', icon: QrCode, adminOnly: true },
  { id: 'exams', label: 'نتایج آزمون', icon: ClipboardList },
  { id: 'exam_entry', label: 'ثبت نتایج', icon: Pencil },
  { id: 'files', label: 'فایل‌های آزمون', icon: Upload },
  { id: 'supporters', label: 'پشتیبان‌ها و تخصیص', icon: Headset },
  { id: 'admissions', label: 'قبولی‌ها', icon: Award, adminOnly: true },
  { id: 'testimonials', label: 'نظرات', icon: MessageSquareQuote, adminOnly: true },
  { id: 'blog', label: 'وبلاگ', icon: Newspaper },
  { id: 'reports', label: 'گزارش‌ها', icon: LineChart },
  { id: 'analytics', label: 'تحلیل پیشرفته آزمون', icon: TrendingUp },
  { id: 'activity_logs', label: 'لاگ فعالیت‌ها', icon: History },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  username,
  userRole,
  authLoaded = true,
  pendingTestimonialsCount = 0,
  isOpenMobile,
  onNavigate,
  onToggleMobile,
  onCloseMobile,
  onOpenShortcuts,
  onLogout,
}) => {
  const activeNavId: PageId = currentPage === 'blog-editor' ? 'blog' : currentPage;
  const isAdmin = authLoaded && canAccessAdminOnlySections(userRole);
  const hasTuitionAccess = authLoaded && canAccessTuition(userRole);

  const visibleNavItems = useMemo<SidebarNavItem<PageId>[]>(() => {
    return ADMIN_NAV_ITEMS.filter((item) => {
      if (item.adminOnly) return isAdmin;
      if (item.tuitionAccess) return hasTuitionAccess;
      return true;
    }).map((item) => {
      if (item.id === 'testimonials' && pendingTestimonialsCount > 0) {
        return {
          id: item.id,
          label: item.label,
          icon: item.icon,
          badgeCount: pendingTestimonialsCount,
          badgeTestId: 'sidebar-testimonials-pending-badge',
          badgeAriaLabel: `${toPersianDigits(pendingTestimonialsCount)} نظر در انتظار بررسی`,
        };
      }
      return {
        id: item.id,
        label: item.label,
        icon: item.icon,
      };
    });
  }, [isAdmin, hasTuitionAccess, pendingTestimonialsCount]);

  return (
    <SharedSidebar
      panelTitle="پنل مدیریت فامو"
      brandMonogram="ف"
      user={{ name: username }}
      navItems={visibleNavItems}
      activeItemId={activeNavId}
      isOpenMobile={isOpenMobile}
      onNavigate={onNavigate}
      onToggleMobile={onToggleMobile}
      onCloseMobile={onCloseMobile}
      onOpenShortcuts={onOpenShortcuts}
      onLogout={onLogout}
      navAriaLabel="منوی اصلی پنل مدیریت"
    />
  );
};
