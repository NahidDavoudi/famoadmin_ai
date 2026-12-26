import React, { useEffect, useState } from 'react';
import { AlertCircle, Clock, LogOut } from 'lucide-react';
import { toPersianDigits } from '../lib/jalali';

export interface ImpersonationBannerMeta {
  targetId: number;
  targetRole: string;
  panel: string;
  expiresIn?: number;
  expiresAt?: number;
  targetName?: string | null;
}

export interface ImpersonationBannerProps {
  meta: ImpersonationBannerMeta | null;
  tokenExp?: number | null;
  onExit: () => Promise<void> | void;
  onExpired?: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  student: 'دانش‌آموز',
  supporter: 'پشتیبان',
  teacher: 'مدرس',
  internal_manager: 'مدیر داخلی',
};

function computeRemainingSeconds(meta: ImpersonationBannerMeta | null, tokenExp?: number | null): number {
  if (!meta) return 0;
  if (typeof tokenExp === 'number' && Number.isFinite(tokenExp) && tokenExp > 0) {
    return Math.max(0, Math.ceil(tokenExp - Date.now() / 1000));
  }
  if (typeof meta.expiresAt === 'number' && Number.isFinite(meta.expiresAt) && meta.expiresAt > 0) {
    return Math.max(0, Math.ceil((meta.expiresAt - Date.now()) / 1000));
  }
  return Math.max(0, Math.floor(meta.expiresIn ?? 0));
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return toPersianDigits(`${m}:${s.toString().padStart(2, '0')}`);
}

export const ImpersonationBanner: React.FC<ImpersonationBannerProps> = ({
  meta,
  tokenExp = null,
  onExit,
  onExpired,
}) => {
  const [timeLeft, setTimeLeft] = useState<number>(() => computeRemainingSeconds(meta, tokenExp));
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    setTimeLeft(computeRemainingSeconds(meta, tokenExp));
    setExiting(false);
  }, [meta, tokenExp]);

  useEffect(() => {
    if (!meta) return;
    let expiredFired = false;

    const tick = () => {
      const next = computeRemainingSeconds(meta, tokenExp);
      setTimeLeft(next);
      if (next <= 0 && !expiredFired) {
        expiredFired = true;
        onExpired?.();
      }
    };

    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [meta, tokenExp, onExpired]);

  if (!meta) return null;

  const handleExit = async () => {
    if (exiting) return;
    setExiting(true);
    try {
      await onExit();
    } catch {
      setExiting(false);
    }
  };

  return (
    <div
      className="sticky top-0 z-30 bg-amber-50/95 backdrop-blur-sm border-b border-amber-200 px-4 py-2.5"
      role="alert"
      aria-live="polite"
      dir="rtl"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
            <AlertCircle className="w-5 h-5 text-amber-600" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-900">
              ورود موقت به پنل کاربر فعال است (با دسترسی این کاربر)
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              {ROLE_LABELS[meta.targetRole] || meta.targetRole}
              {meta.targetName ? ` (${meta.targetName})` : ''} · شناسه کاربر:{' '}
              <span className="font-mono font-medium">{toPersianDigits(meta.targetId)}</span> · پنل:{' '}
              <span className="font-mono font-medium">{meta.panel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-mono tabular-nums">{formatCountdown(timeLeft)}</span>
            <span className="text-amber-600">مانده</span>
          </div>

          <button
            type="button"
            onClick={handleExit}
            disabled={exiting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-1"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exiting ? 'در حال خروج...' : 'خروج از ورود موقت'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
