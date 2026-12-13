import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, ShieldAlert, LogIn, ExternalLink, Loader2 } from 'lucide-react';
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
  logoutSession,
  type AuthUser,
} from './auth';
import { TodaySessionPage } from './pages/TodaySessionPage';

type ManagerPageId = 'today';

const NAV_ITEMS: readonly SidebarNavItem<ManagerPageId>[] = [
  { id: 'today', label: 'جلسه‌ی امروز', icon: CalendarCheck },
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

export default function App() {
  const [activePage, setActivePage] = useState<ManagerPageId>('today');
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

    fetchCurrentUser()
      .then((me) => {
        if (!active) return;
        if (!me) {
          if (isProductionDomain) {
            window.location.href = getLoginRedirectUrl();
            return;
          }
          setAuthStatus('unauthenticated');
          return;
        }
        setUser(me);
        if (!isAllowedRole(me.role)) {
          setAuthStatus('forbidden');
          return;
        }
        setAuthStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        if (isProductionDomain) {
          window.location.href = getLoginRedirectUrl();
          return;
        }
        setAuthStatus('unauthenticated');
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLoginRedirect = () => {
    window.location.href = getLoginRedirectUrl();
  };

  const handleLogout = async () => {
    await logoutSession();
    showToast('از حساب کاربری خارج شدید', 'info');
    window.location.href = getLoginRedirectUrl();
  };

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
              برای دسترسی به جلسه‌ی امروز، لطفاً با حساب مدیر داخلی یا ادمین وارد شوید.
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

  return (
    <AppShell<ManagerPageId>
      panelTitle="مدیر داخلی"
      contentMaxWidthClass="max-w-[1440px]"
      user={{ name: displayName, roleLabel: user ? getRoleLabel(user.role) : undefined }}
      navItems={NAV_ITEMS}
      activeItemId={activePage}
      onNavigate={setActivePage}
      onLogout={handleLogout}
      toasts={toasts}
      onDismissToast={dismissToast}
    >
      {activePage === 'today' && <TodaySessionPage showToast={showToast} />}
    </AppShell>
  );
}
