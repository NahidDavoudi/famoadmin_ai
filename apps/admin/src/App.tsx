import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ClipboardList, Search } from 'lucide-react';
import API from './lib/api';
import { FeatureApiProvider } from '@famo/feature-core';
import { adminFeatureApiAdapter } from './lib/feature-api-adapter';
import { AppShell, Modal, toPersianDigits, type ToastItem, type ToastType } from '@famo/ui';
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
  } | null>(null);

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

  // Handle impersonation exchange fragment on page load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    if (hash.startsWith('#/impersonation/exchange')) {
      const params = new URLSearchParams(hash.slice('#/impersonation/exchange?'.length));
      const code = params.get('code');
      if (code) {
        // Clean the hash immediately
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        // Exchange code for token
        API.impersonationExchange(code)
          .then((data) => {
            API.setImpersonationToken(data.token, {
              targetId: data.target.id,
              targetRole: data.target.role,
              panel: data.target.panel,
              expiresIn: data.expires_in,
            });
            setIsImpersonation(true);
            setImpersonationMeta({
              targetId: data.target.id,
              targetRole: data.target.role,
              panel: data.target.panel,
              expiresIn: data.expires_in,
            });
            showToast('ورود به حالت ایمپرسونیشن موفق بود', 'success');
          })
          .catch((err) => {
            showToast(err.message || 'تبدیل کد ایمپرسونیشن ناموفق بود', 'error');
          });
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const isProdHost =
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('famoacademy.ir');

    API.getMe()
      .then((u) => {
        if (!active) return;
        const authenticated = Boolean(u && (u.username || u.role || u.id));
        if (authenticated) {
          setIsAuthenticated(true);
          setUserRole(u?.role ? (u.role.toLowerCase() as UserRole) : null);
          setUsername(u?.full_name || u?.username || 'مدیر سیستم (فامو)');
          // Handle impersonation state from response
          if (u.impersonation) {
            setIsImpersonation(true);
            setImpersonationMeta({
              targetId: u.impersonation_target_id ?? 0,
              targetRole: u.impersonation_target_role ?? '',
              panel: u.impersonation_panel ?? '',
              expiresIn: u.token_exp ? Math.max(0, u.token_exp - Math.floor(Date.now() / 1000)) : 0,
            });
          } else {
            setIsImpersonation(false);
            setImpersonationMeta(null);
          }
        } else {
          setIsAuthenticated(false);
          setUserRole(null);
          setIsImpersonation(false);
          setImpersonationMeta(null);
          if (isProdHost) {
            window.location.href = API.getLoginRedirectUrl();
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setIsAuthenticated(false);
        setUserRole(null);
        setIsImpersonation(false);
        setImpersonationMeta(null);
        if (isProdHost) {
          window.location.href = API.getLoginRedirectUrl();
        }
      })
      .finally(() => {
        if (active) setAuthLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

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
    // Only admin users can start impersonation
    if (userRole !== 'admin') {
      showToast('فقط مدیران می‌توانند ایمپرسونیشن را آغاز کنند', 'error');
      return;
    }
    try {
      const data = await API.impersonationStart(targetId, targetPanel);
      // Navigate to exchange URL (opens in same tab)
      const exchangeUrl = API.getImpersonationExchangeBase(targetPanel) + data.fragment;
      window.location.href = exchangeUrl;
    } catch (err) {
      showToast(err.message || 'شروع ایمپرسونیشن ناموفق بود', 'error');
    }
  };

  const handleExitImpersonation = async () => {
    try {
      await API.impersonationExit();
      API.clearImpersonationToken();
      setIsImpersonation(false);
      setImpersonationMeta(null);
      showToast('از حالت ایمپرسونیشن خارج شدید', 'info');
      window.location.reload();
    } catch (err) {
      showToast('خطا در خروج از ایمپرسونیشن', 'error');
    }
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

  const showTabBar = visibleGroupTabs.length > 1;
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
        <InstructorsPage showToast={showToast} userRole={userRole} authLoaded={authLoaded} />
      )}
      {currentPage === 'internal_managers' && (
        <InternalManagersPage
          showToast={showToast}
          userRole={userRole}
          authLoaded={authLoaded}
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
      {currentPage === 'supporters' && <SupportersPage showToast={showToast} />}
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
            onStartImpersonation={handleStartImpersonation}
            onExitImpersonation={handleExitImpersonation}
            showToast={showToast}
            isAdmin={userRole === 'admin'}
          />
        }
        overlays={shortcutsModal}
        toasts={toasts}
        onDismissToast={dismissToast}
        panelId="admin"
      >
        {/* Impersonation Banner */}
        {isImpersonation && (
          <ImpersonationBanner
            onExit={handleExitImpersonation}
            showToast={showToast}
          />
        )}
        <PageTabs
          tabs={visibleGroupTabs}
          active={currentPage}
          onChange={navigateToPage}
          ariaLabel={`تب‌های ${getGroupConfig(activeGroup).label}`}
        />
        {showTabBar ? (
          <div role="tabpanel" aria-labelledby={`page-tab-${currentPage}`}>
            {pageContent}
          </div>
        ) : (
          pageContent
        )}
      </AppShell>
    </FeatureApiProvider>
  );
}
