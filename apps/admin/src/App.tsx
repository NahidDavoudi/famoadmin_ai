import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  BarChart3,
  Users,
  BookOpen,
  ClipboardList,
  CalendarClock,
  Newspaper,
  LineChart,
  Search,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import API from './lib/api';
import { FeatureApiProvider } from '@famo/feature-core';
import { adminFeatureApiAdapter } from './lib/feature-api-adapter';
import {
  AppShell,
  AccessDeniedCard,
  ActionButton,
  Modal,
  OuterTabGroupProvider,
  toPersianDigits,
  type ToastItem,
  type ToastType,
} from '@famo/ui';
import { ImpersonationModal } from './components/ImpersonationModal';
import type { NavGroupId, PageId, UserRole } from './types';
import { Sidebar } from './components/Sidebar';
import { PageTabs, type PageTabItem } from './components/PageTabs';
import { AdminOnlyGuard } from './components/AdminOnlyGuard';
import { ImpersonationBanner } from './components/ImpersonationBanner';
import { OverviewPage } from './pages/OverviewPage';
import { StudentsPage } from './pages/StudentsPage';
import { CoursesPage } from './pages/CoursesPage';
import { InstructorsPage } from './pages/InstructorsPage';
import { ExamsPage } from './pages/ExamsPage';
import { ExamEntryPage } from './pages/ExamEntryPage';
import { FilesPage } from './pages/FilesPage';
import { SupportersPage } from './pages/SupportersPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { BlogPage } from './pages/BlogPage';
import { ReportsPage } from './pages/ReportsPage';
import { ActivityLogsPage } from './pages/ActivityLogsPage';
import { AdmissionsPage } from './pages/AdmissionsPage';
import { TestimonialsPage } from './pages/TestimonialsPage';
import { TuitionPage } from './pages/TuitionPage';
import { InternalManagersPage } from './pages/InternalManagersPage';
import { SessionTemplatesPage } from './pages/SessionTemplatesPage';
import { TeacherCheckinsPage } from './pages/TeacherCheckinsPage';
import { LernitoSyncPage } from './pages/LernitoSyncPage';
import { AuthLoadingScreen } from './components/AuthLoadingScreen';
import { canAccessAdminOnlySections } from './lib/admissions-testimonials';
import {
  buildNavigationSearch,
  findGroupForPage,
  getFirstVisibleTabForGroup,
  getGroupConfig,
  getVisibleTabsForGroup,
  resolveRouteFromSearch,
  type ResolvedRoute,
} from './lib/navigation';

function getInitialRouteFromUrl(): ResolvedRoute {
  if (typeof window === 'undefined') {
    return {
      group: 'overview',
      section: 'overview',
      needsRedirect: false,
      canonicalSearch: '',
    };
  }
  return resolveRouteFromSearch(window.location.search);
}

export default function App() {
  const [initialRoute] = useState<ResolvedRoute>(getInitialRouteFromUrl);
  const [activeGroup, setActiveGroup] = useState<NavGroupId>(initialRoute.group);
  const [currentPage, setCurrentPage] = useState<PageId>(initialRoute.section);
  const [username, setUsername] = useState<string>('مدیر سیستم (فامو)');
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingTestimonialsCount, setPendingTestimonialsCount] = useState<number>(0);
  // Impersonation state
  const [isImpersonation, setIsImpersonation] = useState(false);
  const [impersonationMeta, setImpersonationMeta] = useState<{
    targetId: number;
    targetRole: string;
    panel: string;
    expiresIn: number;
    expiresAt?: number;
    targetName?: string | null;
  } | null>(null);
  const [impersonationTokenExp, setImpersonationTokenExp] = useState<number | null>(null);
  const [isImpersonateModalOpen, setIsImpersonateModalOpen] = useState(false);

  const studentSearchRef = useRef<HTMLInputElement | null>(null);

  // Redirect legacy ?tab=<old> URLs to ?tab=<group>&section=<tab> via replaceState while preserving page params
  useEffect(() => {
    if (typeof window === 'undefined' || !initialRoute.needsRedirect) return;
    const nextUrl = `${window.location.pathname}${initialRoute.canonicalSearch}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [initialRoute]);

  const navigateToPage = useCallback((nextPage: PageId) => {
    const nextGroup = findGroupForPage(nextPage).id;
    setActiveGroup(nextGroup);
    setCurrentPage((prev) => {
      if (typeof window !== 'undefined' && prev !== nextPage) {
        const nextSearch = buildNavigationSearch(
          window.location.search,
          nextGroup,
          nextPage,
          true
        );
        const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
      }
      return nextPage;
    });
  }, []);

  const navigateToGroup = useCallback(
    (groupId: NavGroupId) => {
      const visibleInGroup = getVisibleTabsForGroup(groupId, userRole, authLoaded);
      if (visibleInGroup.length === 0) return;

      if (activeGroup === groupId && visibleInGroup.some((t) => t.id === currentPage)) {
        return;
      }

      const targetTab = getFirstVisibleTabForGroup(groupId, userRole, authLoaded);
      if (targetTab) {
        navigateToPage(targetTab);
      }
    },
    [activeGroup, authLoaded, currentPage, navigateToPage, userRole]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const resolved = resolveRouteFromSearch(window.location.search);
      if (resolved.needsRedirect) {
        const nextUrl = `${window.location.pathname}${resolved.canonicalSearch}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
      }
      setActiveGroup(resolved.group);
      setCurrentPage(resolved.section);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const filtered = prev.filter((t) => t.message !== message);
      return [...filtered.slice(-2), { id, message, type }];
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
    const isProdHost =
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('famoacademy.ir');

    const bootstrapAuth = async () => {
      if (typeof window !== 'undefined') {
        const hash = window.location.hash || '';
        if (hash.startsWith('#/impersonation/exchange')) {
          const qIdx = hash.indexOf('?');
          const params = qIdx >= 0 ? new URLSearchParams(hash.slice(qIdx + 1)) : new URLSearchParams();
          const code = (params.get('code') || '').trim();
          window.history.replaceState(
            window.history.state,
            document.title,
            window.location.pathname + window.location.search
          );
          if (code) {
            try {
              const ex = await API.impersonationExchange(code);
              if (!active) return;
              API.setImpersonationToken(ex.token, {
                targetId: ex.target.id,
                targetRole: ex.target.role,
                panel: ex.target.panel,
                expiresIn: ex.expires_in,
                expiresAt: Date.now() + Math.max(0, Number(ex.expires_in || 0)) * 1000,
              });
              showToast('ورود موقت به پنل کاربر با موفقیت انجام شد', 'success');
            } catch (err) {
              if (!active) return;
              API.clearImpersonationToken();
              showToast((err as Error)?.message || 'ورود موقت به پنل کاربر ناموفق بود', 'error');
            }
          }
        }
      }

      try {
        const u = await API.getMe();
        if (!active) return;
        const authenticated = Boolean(u && (u.username || u.role || u.id));
        if (authenticated && u) {
          setIsAuthenticated(true);
          setUserRole(u.role ? (u.role.toLowerCase() as UserRole) : null);
          setUsername(u.full_name || u.username || 'مدیر سیستم (فامو)');
          if (u.impersonation) {
            const existingMeta = API.getImpersonationMeta();
            const targetId = u.impersonation_target_id ?? existingMeta?.targetId ?? u.id;
            const targetRole = u.impersonation_target_role ?? existingMeta?.targetRole ?? u.role;
            const panel = u.impersonation_panel ?? existingMeta?.panel ?? 'admin';
            const tokenExp = typeof u.token_exp === 'number' ? u.token_exp : null;
            const expiresAt = tokenExp
              ? tokenExp * 1000
              : (existingMeta?.expiresAt ?? Date.now() + 900_000);
            const expiresIn = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
            setIsImpersonation(true);
            setImpersonationTokenExp(tokenExp);
            setImpersonationMeta({
              targetId,
              targetRole,
              panel,
              expiresIn,
              expiresAt,
              targetName: u.full_name || u.username || null,
            });
          } else {
            setIsImpersonation(false);
            setImpersonationMeta(null);
            setImpersonationTokenExp(null);
          }
        } else {
          setIsAuthenticated(false);
          setUserRole(null);
          setIsImpersonation(false);
          setImpersonationMeta(null);
          setImpersonationTokenExp(null);
          if (isProdHost) {
            window.location.href = API.getLoginRedirectUrl();
          }
        }
      } catch {
        if (!active) return;
        setIsAuthenticated(false);
        setUserRole(null);
        setIsImpersonation(false);
        setImpersonationMeta(null);
        setImpersonationTokenExp(null);
        if (isProdHost) {
          window.location.href = API.getLoginRedirectUrl();
        }
      } finally {
        if (active) setAuthLoaded(true);
      }
    };

    void bootstrapAuth();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Keep Sidebar & PageTabs pending testimonials badge synchronized for admin users
  useEffect(() => {
    if (!authLoaded || !isAuthenticated || !canAccessAdminOnlySections(userRole)) {
      setPendingTestimonialsCount(0);
      return;
    }
    let cancelled = false;
    API.getTestimonialsPendingCount()
      .then((count) => {
        if (!cancelled) setPendingTestimonialsCount(count);
      })
      .catch(() => {
        // Ignore silent badge-fetch failures (handled explicitly on TestimonialsPage)
      });
    return () => {
      cancelled = true;
    };
  }, [authLoaded, isAuthenticated, userRole]);

  // Global keyboard shortcuts ('/' to focus search, '?' to open shortcuts modal)
  useEffect(() => {
    if (!isAuthenticated) return;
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
        if (currentPage !== 'students') {
          navigateToPage('students');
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
  }, [currentPage, isAuthenticated, navigateToPage]);

  const handleLogout = async () => {
    await API.logout();
    showToast('از حساب کاربری خارج شدید', 'info');
    window.location.href = API.getLoginRedirectUrl();
  };

  const handleStartImpersonation = async (targetId: number, targetPanel: string) => {
    // Only non-impersonating admin users can start impersonation
    if (userRole !== 'admin' || isImpersonation) {
      showToast('فقط مدیر کل در نشست عادی می‌تواند وارد پنل کاربر دیگر شود', 'error');
      return;
    }
    try {
      const data = await API.impersonationStart(targetId, targetPanel);
      const exchangeBase = API.getImpersonationExchangeBase(targetPanel);
      // Same-origin exchange avoids SPA hash-only no-reload trap
      if (typeof window !== 'undefined' && exchangeBase === window.location.origin) {
        const ex = await API.impersonationExchange(data.code);
        API.setImpersonationToken(ex.token, {
          targetId: ex.target.id,
          targetRole: ex.target.role,
          panel: ex.target.panel,
          expiresIn: ex.expires_in,
          expiresAt: Date.now() + Math.max(0, Number(ex.expires_in || 0)) * 1000,
          targetName: data.target?.name || null,
        });
        window.location.reload();
        return;
      }
      window.location.href = exchangeBase + data.fragment;
    } catch (err) {
      showToast((err as Error).message || 'ورود موقت به پنل کاربر ناموفق بود', 'error');
    }
  };

  const handleExitImpersonation = async () => {
    try {
      await API.impersonationExit();
      API.clearImpersonationToken();
      setIsImpersonation(false);
      setImpersonationMeta(null);
      setImpersonationTokenExp(null);
      showToast('از حالت ورود موقت خارج شدید', 'info');
      window.location.reload();
    } catch {
      showToast('خطا در خروج از حالت ورود موقت', 'error');
    }
  };

  const handleImpersonationExpired = () => {
    showToast('مهلت ورود موقت به پایان رسید', 'error');
    API.clearImpersonationToken();
    setIsImpersonation(false);
    setImpersonationMeta(null);
    setImpersonationTokenExp(null);
    window.location.reload();
  };

  const visibleGroupTabs = useMemo<PageTabItem<PageId>[]>(() => {
    return getVisibleTabsForGroup(activeGroup, userRole, authLoaded).map((tab) => {
      if (tab.id === 'testimonials' && pendingTestimonialsCount > 0) {
        return {
          id: tab.id,
          label: tab.label,
          badgeCount: pendingTestimonialsCount,
          badgeTestId: 'tab-testimonials-pending-badge',
          badgeAriaLabel: `${toPersianDigits(pendingTestimonialsCount)} نظر در انتظار بررسی`,
        };
      }
      return {
        id: tab.id,
        label: tab.label,
      };
    });
  }, [activeGroup, authLoaded, pendingTestimonialsCount, userRole]);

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

  const impersonateModal = (
    <ImpersonationModal
      isOpen={isImpersonateModalOpen}
      onClose={() => setIsImpersonateModalOpen(false)}
      onStart={handleStartImpersonation}
    />
  );

  const canStartImpersonation = authLoaded && userRole === 'admin' && !isImpersonation;
  const isProdHost =
    typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');

  if (!authLoaded) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return (
      <AuthLoadingScreen
        message={isProdHost ? undefined : 'برای دسترسی به پنل مدیریت ابتدا وارد حساب کاربری شوید'}
        loginUrl={isProdHost ? null : API.getLoginRedirectUrl()}
      />
    );
  }

  // Supporter and other non-admin roles must not enter the admin panel.
  // They only have access to the internal-manager panel.
  if (isAuthenticated && userRole !== 'admin') {
    return (
      <AccessDeniedCard
        fullScreen
        title="دسترسی ندارید"
        description="پنل مدیریت فقط برای نقش مدیر سیستم در دسترس است. پشتیبان‌ها به پنل مدیر داخلی دسترسی دارند."
        actions={
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            <ActionButton
              variant="secondary"
              icon={<LogOut className="w-4 h-4" />}
              onClick={handleLogout}
            >
              خروج از حساب
            </ActionButton>
            <ActionButton
              variant="outline"
              icon={<ExternalLink className="w-4 h-4" />}
              onClick={() => {
                const isLocalFamo =
                  typeof window !== 'undefined' &&
                  (window.location.hostname === 'famo.localhost' ||
                    window.location.hostname.endsWith('.famo.localhost'));
                window.location.href = isLocalFamo
                  ? 'https://manager.famo.localhost'
                  : 'https://manager.famoacademy.ir';
              }}
            >
              رفتن به پنل مدیر داخلی
            </ActionButton>
          </div>
        }
      />
    );
  }

  const showTabBar = visibleGroupTabs.length > 1;
  const activeGroupConfig = getGroupConfig(activeGroup);
  const GROUP_HEADER_META: Record<
    NavGroupId,
    { icon: React.ComponentType<{ className?: string }>; subtitle?: string }
  > = {
    overview: { icon: BarChart3 },
    people: { icon: Users, subtitle: 'مدیریت دانش‌آموزان، پشتیبان‌ها، اساتید و مدیران داخلی' },
    'courses-tuition': { icon: BookOpen, subtitle: 'تعریف دوره‌ها، ثبت‌نام دانش‌آموزان و مدیریت شهریه' },
    exams: { icon: ClipboardList, subtitle: 'نتایج آزمون‌ها، ثبت نمره و مدیریت فایل‌های کارنامه' },
    'daily-ops': { icon: CalendarClock, subtitle: 'برنامه‌ریزی نوبت‌های هفتگی و الگوهای حضور' },
    'site-content': { icon: Newspaper, subtitle: 'مدیریت قبولی‌ها، نظرات کاربران و مطالب وبلاگ' },
    monitoring: { icon: LineChart, subtitle: 'گزارش فعالیت‌ها، حضور مدرسین، همگام‌سازی و آمار' },
  };
  const groupMeta = GROUP_HEADER_META[activeGroup];
  const GroupHeaderIcon = groupMeta.icon;
  const pageContent = (
    <>
      {currentPage === 'overview' && (
        <OverviewPage showToast={showToast} onNavigate={navigateToPage} />
      )}
      {currentPage === 'students' && (
        <StudentsPage
          showToast={showToast}
          searchInputRef={studentSearchRef}
          userRole={userRole}
          authLoaded={authLoaded}
          onImpersonateStudent={
            canStartImpersonation
              ? async (student) => {
                  if (student.user_id && Number(student.user_id) > 0) {
                    await handleStartImpersonation(Number(student.user_id), 'dash');
                  }
                }
              : undefined
          }
        />
      )}
      {currentPage === 'appointments' && (
        <AppointmentsPage showToast={showToast} userRole={userRole} />
      )}
      {currentPage === 'courses' && (
        <CoursesPage showToast={showToast} userRole={userRole} />
      )}
      {currentPage === 'tuition' && (
        <TuitionPage showToast={showToast} userRole={userRole} authLoaded={authLoaded} />
      )}
      {currentPage === 'instructors' && (
        <InstructorsPage
          showToast={showToast}
          userRole={userRole}
          authLoaded={authLoaded}
          onImpersonateInstructor={
            canStartImpersonation
              ? async (instructor) => {
                  if (instructor.user_id && Number(instructor.user_id) > 0) {
                    await handleStartImpersonation(Number(instructor.user_id), 'teacher');
                  }
                }
              : undefined
          }
        />
      )}
      {currentPage === 'internal_managers' && (
        <InternalManagersPage
          showToast={showToast}
          userRole={userRole}
          authLoaded={authLoaded}
          onImpersonateManager={
            canStartImpersonation
              ? async (manager) => {
                  const uid = Number(manager.user_id || manager.id);
                  if (uid > 0) {
                    await handleStartImpersonation(uid, 'manager');
                  }
                }
              : undefined
          }
        />
      )}
      {currentPage === 'session_templates' && (
        <SessionTemplatesPage
          showToast={showToast}
          userRole={userRole}
          authLoaded={authLoaded}
        />
      )}
      {currentPage === 'teacher_checkins' && (
        <TeacherCheckinsPage
          showToast={showToast}
          userRole={userRole}
          authLoaded={authLoaded}
        />
      )}
      {currentPage === 'lernito_sync' && (
        <LernitoSyncPage showToast={showToast} userRole={userRole} authLoaded={authLoaded} />
      )}
      {currentPage === 'exams' && (
        <ExamsPage
          showToast={showToast}
          onNavigate={navigateToPage}
          userRole={userRole}
        />
      )}
      {currentPage === 'exam_entry' && <ExamEntryPage showToast={showToast} />}
      {currentPage === 'files' && <FilesPage showToast={showToast} userRole={userRole} />}
      {currentPage === 'supporters' && (
        <SupportersPage
          showToast={showToast}
          onImpersonateSupporter={
            canStartImpersonation
              ? async (supporter) => {
                  if (supporter.user_id && Number(supporter.user_id) > 0) {
                    await handleStartImpersonation(Number(supporter.user_id), 'manager');
                  }
                }
              : undefined
          }
        />
      )}
      {currentPage === 'admissions' && (
        <AdmissionsPage showToast={showToast} userRole={userRole} authLoaded={authLoaded} />
      )}
      {currentPage === 'testimonials' && (
        <TestimonialsPage
          showToast={showToast}
          userRole={userRole}
          authLoaded={authLoaded}
          onPendingCountChange={setPendingTestimonialsCount}
        />
      )}
      {currentPage === 'blog' &&
        (canAccessAdminOnlySections(userRole) ? (
          <BlogPage showToast={showToast} />
        ) : (
          <AdminOnlyGuard />
        ))}
      {currentPage === 'reports' && <ReportsPage showToast={showToast} />}
      {currentPage === 'activity_logs' && <ActivityLogsPage showToast={showToast} />}
    </>
  );

  return (
    <FeatureApiProvider adapter={adminFeatureApiAdapter}>
      <AppShell
        contentMaxWidthClass={currentPage === 'exam_entry' ? 'max-w-[1440px]' : 'max-w-7xl'}
        contentPaddingClass={currentPage === 'appointments' ? 'px-2 pt-2 pb-4 md:p-8' : undefined}
        sidebar={
          <Sidebar
            activeGroup={activeGroup}
            username={username}
            userRole={userRole}
            authLoaded={authLoaded}
            pendingTestimonialsCount={pendingTestimonialsCount}
            isOpenMobile={isMobileSidebarOpen}
            onNavigateGroup={navigateToGroup}
            onToggleMobile={() => setIsMobileSidebarOpen((v) => !v)}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
            onLogout={handleLogout}
            isImpersonation={isImpersonation}
            impersonationMeta={impersonationMeta}
            onOpenImpersonation={() => setIsImpersonateModalOpen(true)}
            onExitImpersonation={handleExitImpersonation}
            isAdmin={userRole === 'admin'}
          />
        }
        overlays={
          <>
            {shortcutsModal}
            {impersonateModal}
          </>
        }
        topBanner={
          isImpersonation ? (
            <ImpersonationBanner
              meta={impersonationMeta}
              tokenExp={impersonationTokenExp}
              onExit={handleExitImpersonation}
              onExpired={handleImpersonationExpired}
              showToast={showToast}
            />
          ) : undefined
        }
        toasts={toasts}
        onDismissToast={dismissToast}
        panelId="admin"
      >
        {showTabBar && (
          <header className={`no-print ${currentPage === 'appointments' ? 'mb-2.5 md:mb-5' : 'mb-5'}`}>
            <h1 className="text-xl sm:text-2xl font-bold text-primary flex items-center gap-2.5">
              <GroupHeaderIcon className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>{activeGroupConfig.label}</span>
            </h1>
            {groupMeta.subtitle && (
              <p className={`text-xs sm:text-sm text-slate-500 mt-1 ${currentPage === 'appointments' ? 'hidden md:block' : ''}`}>{groupMeta.subtitle}</p>
            )}
          </header>
        )}
        <OuterTabGroupProvider value={showTabBar}>
          <PageTabs
            tabs={visibleGroupTabs}
            active={currentPage}
            onChange={navigateToPage}
            ariaLabel={`تب‌های ${activeGroupConfig.label}`}
            barePanelMobile={currentPage === 'appointments'}
          >
            {pageContent}
          </PageTabs>
        </OuterTabGroupProvider>
      </AppShell>
    </FeatureApiProvider>
  );
}
