import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  ClipboardList,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Keyboard,
  LogIn,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import {
  AccessDeniedCard,
  ActionButton,
  AppShell,
  AuthLoadingScreen,
  Badge,
  ImpersonationBanner,
  Modal,
  OuterTabGroupProvider,
  type ImpersonationBannerMeta,
  PageTabs,
  type PageTabItem,
  type SidebarNavItem,
  type ToastItem,
  type ToastType,
} from '@famo/ui';
import { FeatureApiProvider, type PageId, type UserRole } from '@famo/feature-core';
import { AppointmentsPage, SessionTemplatesPage } from '@famo/feature-appointments';
import { DescriptiveExamsPage, ExamBuilderPage, ExamEntryPage, ExamsPage, FilesPage, OnlineExamsPage, ShelfPrintPage } from '@famo/feature-exams';
import { StudentsPage } from '@famo/feature-students';
import {
  APP_CONFIG,
  apiClient,
  getLoginRedirectUrl,
  logoutSession,
  redirectOnceToAuth,
  resolveInitialAuth,
  type AuthUserWithImpersonation,
} from './auth';
import { managerFeatureApiAdapter } from './lib/feature-api-adapter';
import { TodaySessionPage } from './pages/TodaySessionPage';
import { ExamTodayBoard } from './components/ExamTodayBoard';

export type ManagerGroupId = 'today' | 'appointments' | 'exams' | 'shelves' | 'students';
export type ManagerAppointmentTabId = 'appointments' | 'session_templates';
export type ManagerExamTabId = 'exams' | 'descriptive_exams' | 'exam_entry' | 'online_exams' | 'exam_builder' | 'files';
export type ManagerSectionId =
  | 'today'
  | ManagerAppointmentTabId
  | ManagerExamTabId
  | 'shelves'
  | 'students';

export const MANAGER_NAV_ITEMS: readonly SidebarNavItem<ManagerGroupId>[] = [
  { id: 'today', label: 'جلسه‌ی امروز', icon: CalendarCheck },
  { id: 'appointments', label: 'عملیات روزانه', icon: Clock },
  { id: 'exams', label: 'آزمون‌ها', icon: FileSpreadsheet },
  { id: 'shelves', label: 'اتوماسیون لرنیتو', icon: Printer },
  { id: 'students', label: 'دانش‌آموزان', icon: Users },
];

export function getManagerNavItems(role?: UserRole | string | null): readonly SidebarNavItem<ManagerGroupId>[] {
  if (String(role ?? '').trim().toLowerCase() === 'supporter') {
    return MANAGER_NAV_ITEMS.filter((item) => item.id === 'today' || item.id === 'exams');
  }
  return MANAGER_NAV_ITEMS;
}

export const MANAGER_APPOINTMENT_TABS: readonly PageTabItem<ManagerAppointmentTabId>[] = [
  { id: 'appointments', label: 'نوبت‌دهی هفتگی' },
  { id: 'session_templates', label: 'الگوهای حضور' },
];

export const MANAGER_EXAM_TABS: readonly PageTabItem<ManagerExamTabId>[] = [
  { id: 'exams', label: 'نتایج آزمون' },
  { id: 'descriptive_exams', label: 'نمرات تشریحی' },
  { id: 'exam_entry', label: 'ثبت نتایج' },
  { id: 'online_exams', label: 'آزمون آنلاین' },
  { id: 'exam_builder', label: 'ساخت آزمون' },
  { id: 'files', label: 'فایل‌ها' },
];

export interface ManagerResolvedRoute {
  group: ManagerGroupId;
  appointmentTab: ManagerAppointmentTabId;
  examTab: ManagerExamTabId;
}

const VALID_MANAGER_GROUPS: ReadonlySet<string> = new Set<ManagerGroupId>([
  'today',
  'appointments',
  'exams',
  'shelves',
  'students',
]);

export function resolveManagerRouteFromSearch(search: string): ManagerResolvedRoute {
  const params = new URLSearchParams(search);
  const rawTab = (params.get('tab') || '').trim();
  const rawSection = (params.get('section') || '').trim();

  let group: ManagerGroupId = 'today';
  let appointmentTab: ManagerAppointmentTabId = 'appointments';
  let examTab: ManagerExamTabId = 'exams';

  if (rawTab === 'session_templates') {
    group = 'appointments';
    appointmentTab = 'session_templates';
  } else if (rawTab === 'descriptive_exams' || rawTab === 'exam_entry' || rawTab === 'online_exams' || rawTab === 'exam_builder' || rawTab === 'files') {
    group = 'exams';
    examTab = rawTab;
  } else if (rawTab === 'exams' && rawSection === 'shelves') {
    group = 'shelves';
  } else if (VALID_MANAGER_GROUPS.has(rawTab)) {
    group = rawTab as ManagerGroupId;
  }

  if (group === 'appointments' && (rawSection === 'appointments' || rawSection === 'session_templates')) {
    appointmentTab = rawSection;
  }
  if (
    group === 'exams' &&
    (rawSection === 'exams' || rawSection === 'descriptive_exams' || rawSection === 'exam_entry' || rawSection === 'online_exams' || rawSection === 'exam_builder' || rawSection === 'files')
  ) {
    examTab = rawSection;
  }

  return { group, appointmentTab, examTab };
}

export function buildManagerNavigationSearch(
  group: ManagerGroupId,
  section?: ManagerSectionId
): string {
  const params = new URLSearchParams();
  if (group !== 'today') {
    params.set('tab', group);
  }
  if (group === 'appointments' && section && section !== 'appointments') {
    params.set('section', section);
  } else if (group === 'exams' && section && section !== 'exams') {
    params.set('section', section);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function getInitialRoute(): ManagerResolvedRoute {
  if (typeof window === 'undefined') {
    return { group: 'today', appointmentTab: 'appointments', examTab: 'exams' };
  }
  return resolveManagerRouteFromSearch(window.location.search);
}

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'forbidden';

function getRoleLabel(role?: string | null): string {
  switch ((role || '').toLowerCase()) {
    case 'admin':
      return 'مدیر سیستم';
    case 'internal_manager':
      return 'مدیر داخلی';
    case 'supporter':
      return 'پشتیبان';
    case 'teacher':
      return 'مدرس';
    case 'student':
      return 'دانش‌آموز';
    default:
      return role || 'کاربر';
  }
}

function normalizeUserRole(role?: string | null): UserRole | null {
  const normalized = (role || '').trim().toLowerCase();
  if (
    normalized === 'admin' ||
    normalized === 'internal_manager' ||
    normalized === 'supporter' ||
    normalized === 'teacher' ||
    normalized === 'student'
  ) {
    return normalized;
  }
  return null;
}

export default function App() {
  const [initialRoute] = useState<ManagerResolvedRoute>(getInitialRoute);
  const [activeGroup, setActiveGroup] = useState<ManagerGroupId>(initialRoute.group);
  const [activeAppointmentTab, setActiveAppointmentTab] = useState<ManagerAppointmentTabId>(
    initialRoute.appointmentTab
  );
  const [activeExamTab, setActiveExamTab] = useState<ManagerExamTabId>(initialRoute.examTab);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUserWithImpersonation | null>(null);
  const [impersonationMeta, setImpersonationMeta] = useState<ImpersonationBannerMeta | null>(null);
  const [impersonationTokenExp, setImpersonationTokenExp] = useState<number | null>(null);
  const effectiveRole = normalizeUserRole(user?.role);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const studentSearchRef = useRef<HTMLInputElement | null>(null);

  const syncRouteToUrl = useCallback((group: ManagerGroupId, section?: ManagerSectionId) => {
    if (typeof window === 'undefined') return;
    const nextSearch = buildManagerNavigationSearch(group, section);
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, []);

  const navigateToGroup = useCallback(
    (nextGroup: ManagerGroupId) => {
      if (effectiveRole === 'supporter' && nextGroup !== 'today' && nextGroup !== 'exams') return;
      setActiveGroup(nextGroup);
      if (nextGroup === 'appointments') {
        syncRouteToUrl(nextGroup, activeAppointmentTab);
      } else if (nextGroup === 'exams') {
        syncRouteToUrl(nextGroup, activeExamTab);
      } else {
        syncRouteToUrl(nextGroup);
      }
    },
    [activeAppointmentTab, activeExamTab, effectiveRole, syncRouteToUrl]
  );

  const handleSelectAppointmentTab = useCallback(
    (nextTab: ManagerAppointmentTabId) => {
      setActiveAppointmentTab(nextTab);
      syncRouteToUrl('appointments', nextTab);
    },
    [syncRouteToUrl]
  );

  const handleSelectExamTab = useCallback(
    (nextTab: ManagerExamTabId) => {
      if (effectiveRole === 'supporter' && nextTab !== 'exams' && nextTab !== 'descriptive_exams') return;
      setActiveExamTab(nextTab);
      syncRouteToUrl('exams', nextTab);
    },
    [effectiveRole, syncRouteToUrl]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const resolved = resolveManagerRouteFromSearch(window.location.search);
      setActiveGroup(resolved.group);
      setActiveAppointmentTab(resolved.appointmentTab);
      setActiveExamTab(resolved.examTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const deduped = prev.filter((t) => t.message !== message);
      return [...deduped.slice(-2), { id, message, type }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let active = true;
    const isProductionDomain =
      typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');
    const previewView =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('view') : null;

    if (!isProductionDomain && previewView === 'forbidden') {
      setAuthStatus('forbidden');
      return;
    }

    const bootstrapAuth = async () => {
      try {
        const exchangeResult = await apiClient.consumeImpersonationHash();
        if (!active) return;
        if (exchangeResult.handled && !exchangeResult.ok) {
          showToast('تبدیل کد ایمپرسونیشن ناموفق بود', 'error');
        } else if (exchangeResult.handled && exchangeResult.ok) {
          showToast('ورود به حالت ایمپرسونیشن موفق بود', 'success');
        }

        const result = await resolveInitialAuth();
        if (!active) return;
        if (result.status === 'forbidden') {
          setUser(result.user);
          setImpersonationMeta(null);
          setImpersonationTokenExp(null);
          setAuthStatus('forbidden');
          return;
        }
        if (result.status === 'unauthenticated') {
          setImpersonationMeta(null);
          setImpersonationTokenExp(null);
          if (isProductionDomain) {
            redirectOnceToAuth();
            return;
          }
          setAuthStatus('unauthenticated');
          return;
        }
        setUser(result.user);
        if (result.user.impersonation) {
          const existing = apiClient.getImpersonationMeta();
          setImpersonationTokenExp(typeof result.user.token_exp === 'number' ? result.user.token_exp : null);
          setImpersonationMeta({
            targetId: result.user.impersonation_target_id ?? existing?.targetId ?? result.user.id,
            targetRole: result.user.impersonation_target_role ?? existing?.targetRole ?? result.user.role,
            panel: result.user.impersonation_panel ?? existing?.panel ?? 'manager',
            expiresIn: existing?.expiresIn ?? 900,
            expiresAt: existing?.expiresAt,
            targetName: result.user.full_name || result.user.username || null,
          });
        } else {
          setImpersonationMeta(null);
          setImpersonationTokenExp(null);
        }
        setAuthStatus('authenticated');
      } catch {
        if (!active) return;
        if (isProductionDomain) {
          redirectOnceToAuth();
          return;
        }
        setAuthStatus('unauthenticated');
      }
    };

    void bootstrapAuth();

    return () => {
      active = false;
    };
  }, []);

  // Global keyboard shortcuts ('/' to focus student search, '?' to open shortcuts modal)
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const isInput =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable);

      if (isInput) return;

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (activeGroup !== 'students') {
          navigateToGroup('students');
          setTimeout(() => studentSearchRef.current?.focus(), 80);
        } else {
          studentSearchRef.current?.focus();
        }
      } else if ((e.key === '?' || e.key === '؟') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setIsShortcutsOpen(true);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeGroup, authStatus, navigateToGroup]);

  const handleExitImpersonation = useCallback(async () => {
    await apiClient.exitImpersonation();
    setImpersonationMeta(null);
    setImpersonationTokenExp(null);
    showToast('از حالت ایمپرسونیشن خارج شدید', 'info');
    window.location.reload();
  }, [showToast]);

  const handleImpersonationExpired = useCallback(() => {
    showToast('نشست ایمپرسونیشن منقضی شد', 'error');
    apiClient.clearImpersonationToken();
    setImpersonationMeta(null);
    setImpersonationTokenExp(null);
    window.location.reload();
  }, [showToast]);

  const handleLogout = async () => {
    if (apiClient.isImpersonationMode()) {
      await handleExitImpersonation();
      return;
    }
    await logoutSession();
    showToast('از حساب کاربری خارج شدید', 'info');
    window.location.assign(getLoginRedirectUrl());
  };

  const handleExamPageNavigate = useCallback(
    (page: PageId) => {
      if (effectiveRole === 'supporter' && page !== 'exams') {
        return;
      }
      if (page === 'exam_entry') {
        setActiveGroup('exams');
        setActiveExamTab('exam_entry');
        syncRouteToUrl('exams', 'exam_entry');
      } else if (page === 'exams') {
        setActiveGroup('exams');
        setActiveExamTab('exams');
        syncRouteToUrl('exams', 'exams');
      } else if (page === 'files') {
        setActiveGroup('exams');
        setActiveExamTab('files');
        syncRouteToUrl('exams', 'files');
      } else if (page === 'students') {
        setActiveGroup('students');
        syncRouteToUrl('students');
      } else if (page === 'appointments') {
        setActiveGroup('appointments');
        setActiveAppointmentTab('appointments');
        syncRouteToUrl('appointments', 'appointments');
      } else if (page === 'session_templates') {
        setActiveGroup('appointments');
        setActiveAppointmentTab('session_templates');
        syncRouteToUrl('appointments', 'session_templates');
      }
    },
    [effectiveRole, syncRouteToUrl]
  );

  const isProdHost =
    typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');

  if (authStatus === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (authStatus === 'unauthenticated') {
    return (
      <AuthLoadingScreen
        message={
          isProdHost
            ? undefined
            : 'برای دسترسی به پنل مدیر داخلی ابتدا وارد حساب کاربری شوید'
        }
        loginUrl={isProdHost ? null : getLoginRedirectUrl()}
      />
    );
  }

  if (authStatus === 'forbidden') {
    return (
      <AccessDeniedCard
        fullScreen
        title="دسترسی ندارید"
        description="حساب کاربری شما مجوز ورود به پنل مدیر داخلی را ندارد. این بخش فقط برای نقش‌های مدیر داخلی و ادمین در دسترس است."
        actions={
          <div className="w-full space-y-4">
            {user && (
              <div className="bg-slate-50 rounded-xl border border-slate-200/80 px-4 py-3 text-xs text-slate-600 flex items-center justify-between">
                <span>حساب فعلی: {user.full_name || user.username}</span>
                <Badge variant="neutral">{getRoleLabel(user.role)}</Badge>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <ActionButton
                variant="primary"
                icon={<LogIn className="w-4 h-4" />}
                onClick={handleLogout}
              >
                ورود با حساب دیگر
              </ActionButton>
              <ActionButton
                variant="secondary"
                icon={<ExternalLink className="w-4 h-4" />}
                onClick={() => {
                  window.location.href = APP_CONFIG.mainSiteUrl;
                }}
              >
                بازگشت به سایت
              </ActionButton>
            </div>
          </div>
        }
      />
    );
  }

  const displayName = user?.full_name || user?.username || 'مدیر داخلی';
  const contentMaxWidthClass =
    (effectiveRole !== 'supporter' && (activeGroup === 'today' || activeGroup === 'shelves')) ||
    (activeGroup === 'exams' && activeExamTab === 'exam_entry')
      ? 'max-w-[1440px]'
      : 'max-w-7xl';
  const visibleGroup: ManagerGroupId =
    effectiveRole === 'supporter' && activeGroup !== 'today' && activeGroup !== 'exams'
      ? 'exams'
      : activeGroup;
  const visibleExamTab: ManagerExamTabId =
    effectiveRole === 'supporter' && activeExamTab !== 'exams' && activeExamTab !== 'descriptive_exams'
      ? 'exams'
      : activeExamTab;
  const visibleNavItems = getManagerNavItems(effectiveRole);

  const shortcutsModal = (
    <Modal
      isOpen={isShortcutsOpen}
      onClose={() => setIsShortcutsOpen(false)}
      title="کلیدهای میانبر"
      subtitle="راهنمای دکمه‌های سریع پنل مدیریت"
      icon={<Keyboard className="w-5 h-5" />}
      footer={
        <button
          type="button"
          onClick={() => setIsShortcutsOpen(false)}
          className="w-full py-2.5 px-4 rounded-xl bg-slate-100 text-slate-700 font-semibold text-sm hover:bg-slate-200 transition-colors cursor-pointer"
        >
          بستن
        </button>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/60">
          <h4 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-primary" />
            <span>کلیدهای عمومی</span>
          </h4>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-600">بستن هر پنجره مودال</dt>
              <dd className="font-mono text-primary font-semibold">Esc</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">نمایش این راهنما</dt>
              <dd className="font-mono text-primary font-semibold">?</dd>
            </div>
          </dl>
        </div>

        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/60">
          <h4 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-primary" />
            <span>ثبت نتایج آزمون</span>
          </h4>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-600">ذخیره سریع نتایج</dt>
              <dd className="font-mono text-primary font-semibold">Ctrl + S</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600">افزودن ردیف درس جدید</dt>
              <dd className="font-mono text-primary font-semibold">Enter</dd>
            </div>
          </dl>
        </div>

        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/60">
          <h4 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
            <Search className="w-4 h-4 text-primary" />
            <span>جستجو و فیلتر</span>
          </h4>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-600">فوکوس بر جستجوی دانش‌آموز</dt>
              <dd className="font-mono text-primary font-semibold">/</dd>
            </div>
          </dl>
        </div>
      </div>
    </Modal>
  );

  return (
    <FeatureApiProvider adapter={managerFeatureApiAdapter}>
      <AppShell<ManagerGroupId>
        panelTitle="پنل مدیر داخلی فامو"
        contentMaxWidthClass={contentMaxWidthClass}
        contentPaddingClass={
          visibleGroup === 'appointments' && activeAppointmentTab === 'appointments'
            ? 'px-2 pt-2 pb-4 md:p-8'
            : undefined
        }
        user={{ name: displayName, roleLabel: user ? getRoleLabel(user.role) : undefined }}
        navItems={visibleNavItems}
        activeItemId={visibleGroup}
        onNavigate={navigateToGroup}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onLogout={handleLogout}
        overlays={shortcutsModal}
        topBanner={
          impersonationMeta ? (
            <ImpersonationBanner
              meta={impersonationMeta}
              tokenExp={impersonationTokenExp}
              onExit={handleExitImpersonation}
              onExpired={handleImpersonationExpired}
            />
          ) : undefined
        }
        toasts={toasts}
        onDismissToast={dismissToast}
        panelId="internal-manager"
      >
        {visibleGroup === 'today' &&
          (effectiveRole === 'supporter' ? (
            <ExamTodayBoard showToast={showToast} />
          ) : (
            <TodaySessionPage showToast={showToast} />
          ))}

        {visibleGroup === 'appointments' && (
          <>
            <header className={`no-print ${activeAppointmentTab === 'appointments' ? 'mb-2.5 md:mb-5' : 'mb-5'}`}>
              <h1 className="text-xl sm:text-2xl font-bold text-primary flex items-center gap-2.5">
                <Clock className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>عملیات روزانه</span>
              </h1>
              <p className={`text-xs sm:text-sm text-slate-500 mt-1 ${activeAppointmentTab === 'appointments' ? 'hidden md:block' : ''}`}>
                نوبت‌دهی هفتگی و تنظیم الگوهای حضور و کلاس‌ها
              </p>
            </header>
            <OuterTabGroupProvider value={true}>
              <PageTabs<ManagerAppointmentTabId>
                tabs={MANAGER_APPOINTMENT_TABS}
                active={activeAppointmentTab}
                onChange={handleSelectAppointmentTab}
                ariaLabel="تب‌های عملیات روزانه"
                barePanelMobile={activeAppointmentTab === 'appointments'}
              >
                {activeAppointmentTab === 'appointments' && (
                  <AppointmentsPage showToast={showToast} userRole={effectiveRole} />
                )}
                {activeAppointmentTab === 'session_templates' && (
                  <SessionTemplatesPage
                    showToast={showToast}
                    userRole={effectiveRole}
                    authLoaded={true}
                  />
                )}
              </PageTabs>
            </OuterTabGroupProvider>
          </>
        )}

        {visibleGroup === 'exams' && (() => {
          const visibleExamTabs =
            effectiveRole === 'supporter'
              ? MANAGER_EXAM_TABS.filter((t) => t.id === 'exams' || t.id === 'descriptive_exams')
              : MANAGER_EXAM_TABS;
          const hasExamTabBar = visibleExamTabs.length > 1;
          return (
            <>
              {hasExamTabBar && (
                <header className="no-print mb-5">
                  <h1 className="text-xl sm:text-2xl font-bold text-primary flex items-center gap-2.5">
                    <FileSpreadsheet className="w-6 h-6 shrink-0" aria-hidden="true" />
                    <span>آزمون‌ها</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    نتایج آزمون‌ها، ثبت نمره و مدیریت فایل‌های کارنامه
                  </p>
                </header>
              )}
              <OuterTabGroupProvider value={hasExamTabBar}>
                <PageTabs<ManagerExamTabId>
                  tabs={visibleExamTabs}
                  active={visibleExamTab}
                  onChange={handleSelectExamTab}
                  ariaLabel="تب‌های بخش آزمون‌ها"
                >
                  {visibleExamTab === 'exams' && (
                    <ExamsPage
                      showToast={showToast}
                      onNavigate={handleExamPageNavigate}
                      userRole={effectiveRole}
                    />
                  )}
                  {visibleExamTab === 'descriptive_exams' && (
                    <DescriptiveExamsPage showToast={showToast} />
                  )}
                  {visibleExamTab === 'exam_entry' && <ExamEntryPage showToast={showToast} />}
                  {visibleExamTab === 'online_exams' && <OnlineExamsPage showToast={showToast} />}
                  {visibleExamTab === 'exam_builder' && <ExamBuilderPage showToast={showToast} />}
                  {visibleExamTab === 'files' && (
                    <FilesPage showToast={showToast} userRole={effectiveRole} />
                  )}
                </PageTabs>
              </OuterTabGroupProvider>
            </>
          );
        })()}

        {visibleGroup === 'shelves' && effectiveRole !== 'supporter' && (
          <ShelfPrintPage showToast={showToast} userRole={effectiveRole} />
        )}

        {visibleGroup === 'students' && effectiveRole !== 'supporter' && (
          <StudentsPage
            showToast={showToast}
            searchInputRef={studentSearchRef}
            userRole={effectiveRole}
            authLoaded={true}
          />
        )}
      </AppShell>
    </FeatureApiProvider>
  );
}
