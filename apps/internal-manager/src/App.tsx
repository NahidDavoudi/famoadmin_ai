import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  LogIn,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ActionButton,
  AppShell,
  Badge,
  PageTabs,
  type PageTabItem,
  type SidebarNavItem,
  type ToastItem,
  type ToastType,
} from '@famo/ui';
import { FeatureApiProvider, type PageId, type UserRole } from '@famo/feature-core';
import { AppointmentsPage } from '@famo/feature-appointments';
import { ExamEntryPage, ExamsPage, FilesPage } from '@famo/feature-exams';
import { StudentsPage } from '@famo/feature-students';
import { TuitionPage } from '@famo/feature-tuition';
import {
  APP_CONFIG,
  getLoginRedirectUrl,
  logoutSession,
  redirectOnceToAuth,
  resolveInitialAuth,
  subscribeForbidden,
  type AuthUser,
} from './auth';
import { managerFeatureApiAdapter } from './lib/feature-api-adapter';
import { TodaySessionPage } from './pages/TodaySessionPage';

export type ManagerGroupId = 'today' | 'appointments' | 'exams' | 'tuition' | 'students';
export type ManagerExamTabId = 'exams' | 'exam_entry' | 'files';

export const MANAGER_NAV_ITEMS: readonly SidebarNavItem<ManagerGroupId>[] = [
  { id: 'today', label: 'جلسه‌ی امروز', icon: CalendarCheck },
  { id: 'appointments', label: 'نوبت‌دهی', icon: Clock },
  { id: 'exams', label: 'آزمون‌ها', icon: FileSpreadsheet },
  { id: 'tuition', label: 'شهریه', icon: Wallet },
  { id: 'students', label: 'دانش‌آموزان', icon: Users },
];

export const MANAGER_EXAM_TABS: readonly PageTabItem<ManagerExamTabId>[] = [
  { id: 'exams', label: 'نتایج آزمون' },
  { id: 'exam_entry', label: 'ثبت نتایج' },
  { id: 'files', label: 'فایل‌ها' },
];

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
  const [activeGroup, setActiveGroup] = useState<ManagerGroupId>('today');
  const [activeExamTab, setActiveExamTab] = useState<ManagerExamTabId>('exams');
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

  // Any HTTP 403 from the API switches cleanly to "دسترسی ندارید" without redirecting
  useEffect(() => {
    return subscribeForbidden(() => {
      setAuthStatus('forbidden');
    });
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

    resolveInitialAuth()
      .then((result) => {
        if (!active) return;
        if (result.status === 'forbidden') {
          setUser(result.user);
          setAuthStatus('forbidden');
          return;
        }
        if (result.status === 'unauthenticated') {
          if (isProductionDomain) {
            redirectOnceToAuth();
            return;
          }
          setAuthStatus('unauthenticated');
          return;
        }
        setUser(result.user);
        setAuthStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        if (isProductionDomain) {
          redirectOnceToAuth();
          return;
        }
        setAuthStatus('unauthenticated');
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLoginRedirect = () => {
    window.location.assign(getLoginRedirectUrl());
  };

  const handleLogout = async () => {
    await logoutSession();
    showToast('از حساب کاربری خارج شدید', 'info');
    window.location.assign(getLoginRedirectUrl());
  };

  const handleExamPageNavigate = useCallback((page: PageId) => {
    if (page === 'exam_entry') {
      setActiveGroup('exams');
      setActiveExamTab('exam_entry');
    } else if (page === 'exams') {
      setActiveGroup('exams');
      setActiveExamTab('exams');
    } else if (page === 'files') {
      setActiveGroup('exams');
      setActiveExamTab('files');
    } else if (page === 'students') {
      setActiveGroup('students');
    } else if (page === 'tuition') {
      setActiveGroup('tuition');
    } else if (page === 'appointments') {
      setActiveGroup('appointments');
    }
  }, []);

  if (authStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-6" dir="rtl">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-8 py-6 flex items-center gap-3 text-slate-600 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-accent" aria-hidden="true" />
          <span>در حال بررسی نشست کاربری...</span>
        </div>
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-6" dir="rtl">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm max-w-md w-full p-8 text-center space-y-5">
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-slate-800">مدیر داخلی</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              برای دسترسی به پنل عملیات روزانه، لطفاً با حساب مدیر داخلی یا ادمین وارد شوید.
            </p>
          </div>
          <ActionButton
            variant="primary"
            fullWidth
            icon={<LogIn className="w-4 h-4" />}
            onClick={handleLoginRedirect}
          >
            ورود به حساب کاربری
          </ActionButton>
        </div>
      </div>
    );
  }

  if (authStatus === 'forbidden') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-6" dir="rtl">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm max-w-md w-full p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-slate-800">دسترسی ندارید</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              حساب کاربری شما مجوز ورود به بخش <strong>مدیر داخلی</strong> را ندارد. این بخش فقط
              برای نقش‌های مدیر داخلی و ادمین در دسترس است.
            </p>
          </div>
          {user && (
            <div className="bg-slate-50 rounded-xl border border-slate-200/80 px-4 py-3 text-xs text-slate-600 flex items-center justify-between">
              <span>حساب فعلی: {user.full_name || user.username}</span>
              <Badge variant="neutral">{getRoleLabel(user.role)}</Badge>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <ActionButton
              variant="primary"
              fullWidth
              icon={<LogIn className="w-4 h-4" />}
              onClick={handleLogout}
            >
              ورود با حساب دیگر
            </ActionButton>
            <ActionButton
              variant="secondary"
              fullWidth
              icon={<ExternalLink className="w-4 h-4" />}
              onClick={() => {
                window.location.href = APP_CONFIG.mainSiteUrl;
              }}
            >
              بازگشت به سایت
            </ActionButton>
          </div>
        </div>
      </div>
    );
  }

  const displayName = user?.full_name || user?.username || 'مدیر داخلی';
  const effectiveRole = normalizeUserRole(user?.role);
  const contentMaxWidthClass =
    activeGroup === 'today' || (activeGroup === 'exams' && activeExamTab === 'exam_entry')
      ? 'max-w-[1440px]'
      : 'max-w-7xl';

  return (
    <FeatureApiProvider adapter={managerFeatureApiAdapter}>
      <AppShell<ManagerGroupId>
        panelTitle="مدیر داخلی"
        contentMaxWidthClass={contentMaxWidthClass}
        user={{ name: displayName, roleLabel: user ? getRoleLabel(user.role) : undefined }}
        navItems={MANAGER_NAV_ITEMS}
        activeItemId={activeGroup}
        onNavigate={setActiveGroup}
        onLogout={handleLogout}
        toasts={toasts}
        onDismissToast={dismissToast}
      >
        {activeGroup === 'today' && <TodaySessionPage showToast={showToast} />}

        {activeGroup === 'appointments' && <AppointmentsPage showToast={showToast} />}

        {activeGroup === 'exams' && (
          <>
            <PageTabs<ManagerExamTabId>
              tabs={MANAGER_EXAM_TABS}
              active={activeExamTab}
              onChange={setActiveExamTab}
              ariaLabel="تب‌های بخش آزمون‌ها"
            />
            <div role="tabpanel" aria-labelledby={`page-tab-${activeExamTab}`}>
              {activeExamTab === 'exams' && (
                <ExamsPage
                  showToast={showToast}
                  onNavigate={handleExamPageNavigate}
                  userRole={effectiveRole}
                />
              )}
              {activeExamTab === 'exam_entry' && <ExamEntryPage showToast={showToast} />}
              {activeExamTab === 'files' && (
                <FilesPage showToast={showToast} userRole={effectiveRole} />
              )}
            </div>
          </>
        )}

        {activeGroup === 'tuition' && (
          <TuitionPage showToast={showToast} userRole={effectiveRole} authLoaded={true} />
        )}

        {activeGroup === 'students' && (
          <StudentsPage showToast={showToast} userRole={effectiveRole} authLoaded={true} />
        )}
      </AppShell>
    </FeatureApiProvider>
  );
}
