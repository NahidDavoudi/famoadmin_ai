import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Loader2,
  LogIn,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import {
  ActionButton,
  AppShell,
  Badge,
  type SidebarNavItem,
  type ToastItem,
  type ToastType,
} from '@famo/ui';
import {
  APP_CONFIG,
  fetchCurrentUser,
  getLoginRedirectUrl,
  isAllowedRole,
  isProductionDomain,
  logoutSession,
  type AuthUser,
} from './auth';
import {
  clearTodayCachedCheckin,
  extractAndScrubCheckinParams,
  readTodayCachedCheckin,
  type ParsedCheckinParams,
  type TeacherCheckinState,
} from './lib/teacher-panel';
import { CheckinPage } from './pages/CheckinPage';
import { MyClassesPage } from './pages/MyClassesPage';

type TeacherPageId = 'classes' | 'checkin';

const NAV_ITEMS: readonly SidebarNavItem<TeacherPageId>[] = [
  { id: 'classes', label: 'کلاس‌های من', icon: BookOpen },
  { id: 'checkin', label: 'ورود', icon: QrCode },
];

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'forbidden';

function getRoleLabel(role?: string | null): string {
  switch ((role || '').toLowerCase()) {
    case 'admin':
      return 'مدیر سیستم';
    case 'internal_manager':
      return 'مدیر داخلی';
    case 'teacher':
      return 'مدرس';
    case 'supporter':
      return 'پشتیبان';
    case 'student':
      return 'دانش‌آموز';
    default:
      return role || 'کاربر';
  }
}

function resolvePageFromPath(pathname: string): TeacherPageId {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  if (normalized === '/checkin' || normalized.endsWith('/checkin')) {
    return 'checkin';
  }
  return 'classes';
}

export default function App() {
  const [activePage, setActivePage] = useState<TeacherPageId>(() =>
    typeof window !== 'undefined' ? resolvePageFromPath(window.location.pathname) : 'classes'
  );
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingQrParams, setPendingQrParams] = useState<ParsedCheckinParams | null>(null);
  const [knownCheckin, setKnownCheckin] = useState<TeacherCheckinState | null>(() =>
    readTodayCachedCheckin()
  );

  // Preserve exact initial URL (including `/checkin?daily_session_id=...&token=...`) for auth redirect
  const initialHrefRef = useRef<string>(
    typeof window !== 'undefined' ? window.location.href : APP_CONFIG.appUrl
  );

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Online / offline detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync browser Back/Forward with 2-page state
  useEffect(() => {
    const handlePopState = () => {
      const nextPage = resolvePageFromPath(window.location.pathname);
      setActivePage(nextPage);
      if (nextPage === 'checkin' && authStatus === 'authenticated') {
        const extracted = extractAndScrubCheckinParams(window.location);
        if (extracted.hasParams) {
          setPendingQrParams(extracted);
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authStatus]);

  // Auth verification + immediate QR token scrubbing once authenticated
  useEffect(() => {
    let active = true;
    const previewView =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('view')
        : null;

    if (!isProductionDomain && previewView === 'forbidden') {
      setAuthStatus('forbidden');
      return;
    }

    fetchCurrentUser()
      .then((me) => {
        if (!active) return;

        if (!me) {
          if (isProductionDomain) {
            window.location.href = getLoginRedirectUrl(initialHrefRef.current);
            return;
          }
          setAuthStatus('unauthenticated');
          return;
        }

        setUser(me);

        if (!isAllowedRole(me.role)) {
          // Scrub any QR token from the URL even when rejecting a non-teacher role
          if (typeof window !== 'undefined') {
            extractAndScrubCheckinParams(window.location);
          }
          setAuthStatus('forbidden');
          return;
        }

        // Authenticated teacher: immediately read & scrub `/checkin` QR query params from URL
        if (typeof window !== 'undefined') {
          const onCheckinRoute = resolvePageFromPath(window.location.pathname) === 'checkin';
          const extracted = extractAndScrubCheckinParams(window.location);
          if (extracted.hasParams) {
            setPendingQrParams(extracted);
            setActivePage('checkin');
          } else if (onCheckinRoute) {
            setActivePage('checkin');
          }
        }

        setAuthStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        if (isProductionDomain) {
          window.location.href = getLoginRedirectUrl(initialHrefRef.current);
          return;
        }
        setAuthStatus('unauthenticated');
      });

    return () => {
      active = false;
    };
  }, []);

  const navigateTo = useCallback((page: TeacherPageId) => {
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const targetPath = page === 'checkin' ? '/checkin' : '/';
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, []);

  const handleLoginRedirect = () => {
    window.location.href = getLoginRedirectUrl(initialHrefRef.current);
  };

  const handleLogout = async () => {
    clearTodayCachedCheckin();
    await logoutSession();
    showToast('از حساب کاربری خارج شدید', 'info');
    window.location.href = getLoginRedirectUrl(APP_CONFIG.appUrl);
  };

  const handleConsumePendingQr = useCallback(() => {
    setPendingQrParams(null);
  }, []);

  const handleCheckinObserved = useCallback((state: TeacherCheckinState | null) => {
    if (!state) return;
    setKnownCheckin((prev) => {
      if (state.checked_in) return state;
      return prev?.checked_in ? prev : state;
    });
  }, []);

  if (authStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-6" dir="rtl">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-6 py-5 flex items-center gap-3 text-slate-600 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-accent" aria-hidden="true" />
          <span>در حال بررسی نشست کاربری...</span>
        </div>
      </div>
    );
  }

  if (authStatus === 'forbidden') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4 sm:p-6" dir="rtl">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm max-w-md w-full p-6 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-slate-900">دسترسی ندارید</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              این پنل فقط برای نقش <strong>مدرس</strong> فعال است. در صورت نیاز با حساب مدرس وارد
              شوید.
            </p>
          </div>
          {user && (
            <div className="bg-slate-50 rounded-xl border border-slate-200/80 px-4 py-3 text-xs text-slate-600 flex items-center justify-between gap-2">
              <span className="truncate">حساب فعلی: {user.full_name || user.username}</span>
              <Badge variant="neutral">{getRoleLabel(user.role)}</Badge>
            </div>
          )}
          <div className="flex flex-col gap-2.5 pt-1">
            <ActionButton
              variant="primary"
              fullWidth
              className="min-h-[48px]"
              icon={<LogIn className="w-4 h-4" />}
              onClick={handleLogout}
            >
              ورود با حساب دیگر
            </ActionButton>
            <ActionButton
              variant="secondary"
              fullWidth
              className="min-h-[48px]"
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

  if (authStatus === 'unauthenticated') {
    const isCheckinAttempt = activePage === 'checkin';
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4 sm:p-6" dir="rtl">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm max-w-md w-full p-6 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center mx-auto">
            {isCheckinAttempt ? (
              <QrCode className="w-7 h-7" aria-hidden="true" />
            ) : (
              <LogIn className="w-7 h-7" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-slate-900">ورود به پنل مدرس</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isCheckinAttempt
                ? 'برای ثبت حضور با کد QR ابتدا وارد حساب مدرس خود شوید. پس از ورود به همین صفحه برگردانده می‌شوید.'
                : 'برای مشاهده کلاس‌ها و دانش‌آموزان ارجاع‌شده وارد حساب مدرس خود شوید.'}
            </p>
          </div>
          <ActionButton
            variant="primary"
            fullWidth
            className="min-h-[48px]"
            icon={<LogIn className="w-4 h-4" />}
            onClick={handleLoginRedirect}
          >
            ورود از طریق فامو
          </ActionButton>
        </div>
      </div>
    );
  }

  const displayName = user?.full_name || user?.username || 'مدرس';

  return (
    <AppShell<TeacherPageId>
      panelTitle="مدرس"
      user={{ name: displayName, roleLabel: getRoleLabel(user?.role) }}
      navItems={NAV_ITEMS}
      activeItemId={activePage}
      onNavigate={navigateTo}
      onLogout={handleLogout}
      toasts={toasts}
      onDismissToast={dismissToast}
      contentMaxWidthClass="max-w-5xl"
    >
      {activePage === 'checkin' ? (
        <CheckinPage
          pendingQrParams={pendingQrParams}
          onConsumePendingQr={handleConsumePendingQr}
          teacherName={displayName}
          knownCheckin={knownCheckin}
          onCheckinConfirmed={handleCheckinObserved}
          isOnline={isOnline}
          onGoToClasses={() => navigateTo('classes')}
          showToast={showToast}
        />
      ) : (
        <MyClassesPage
          isOnline={isOnline}
          knownCheckin={knownCheckin}
          onCheckinObserved={handleCheckinObserved}
          onOpenCheckinPage={() => navigateTo('checkin')}
          showToast={showToast}
        />
      )}
    </AppShell>
  );
}
