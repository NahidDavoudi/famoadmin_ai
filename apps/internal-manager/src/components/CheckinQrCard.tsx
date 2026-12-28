import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Maximize2,
  Minimize2,
  QrCode,
  RefreshCw,
  Clock,
  WifiOff,
  Lock,
} from 'lucide-react';
import { ActionButton, Badge, toPersianDigits } from '@famo/ui';
import { APP_CONFIG, apiClient } from '../auth';
import {
  DEFAULT_QR_PERIOD_SECONDS,
  formatDateJalaliPersian,
  normalizeCheckinQrResponse,
  type CheckinQrData,
} from '../lib/daily-session';

export interface CheckinQrCardProps {
  sessionId: number;
  sessionDate: string;
  isSessionClosed: boolean;
  isOffline: boolean;
}

export const CheckinQrCard: React.FC<CheckinQrCardProps> = ({
  sessionId,
  sessionDate,
  isSessionClosed,
  isOffline,
}) => {
  const [qrData, setQrData] = useState<CheckinQrData | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(DEFAULT_QR_PERIOD_SECONDS);
  const periodSeconds = qrData?.period_seconds ?? DEFAULT_QR_PERIOD_SECONDS;
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const fetchingRef = useRef(false);

  const fetchQr = useCallback(async () => {
    if (isSessionClosed || isOffline || fetchingRef.current) return;
    fetchingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.dailySessions.checkinQr(sessionId);
      const parsed = normalizeCheckinQrResponse(res.data, sessionId, APP_CONFIG.teacherUrl);
      if (!parsed) {
        setError('پاسخ معتبر برای کد QR از سرور دریافت نشد');
        return;
      }
      setQrData(parsed);
      setSecondsLeft(parsed.expires_in);
      const dataUrl = await QRCode.toDataURL(parsed.qr_payload, {
        width: 400,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
      setQrImageUrl(dataUrl);
    } catch (err) {
      setError((err as Error).message || 'خطا در دریافت کد QR ورود مدرسین');
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [sessionId, isSessionClosed, isOffline]);

  // Initial fetch & re-fetch when coming back online
  useEffect(() => {
    if (!isSessionClosed && !isOffline) {
      fetchQr();
    }
  }, [fetchQr, isSessionClosed, isOffline]);

  // 1-second countdown synced with server QR rotation (pauses when tab hidden)
  useEffect(() => {
    if (isSessionClosed || isOffline) return;

    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void fetchQr();
          return periodSeconds;
        }
        return prev - 1;
      });
    };

    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [fetchQr, isSessionClosed, isOffline, periodSeconds]);

  // Immediately refresh QR when tab returns to foreground
  useEffect(() => {
    if (typeof document === 'undefined' || isSessionClosed || isOffline) return;
    const onVisibilityChange = () => {
      if (!document.hidden) {
        void fetchQr();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [fetchQr, isSessionClosed, isOffline]);

  // Escape key exits fullscreen overlay
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / periodSeconds) * 100));

  const renderQrBody = (large: boolean) => {
    if (isSessionClosed) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center text-slate-500 gap-2">
          <Lock className="w-8 h-8 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold">جلسه بسته شده است</p>
          <p className="text-xs text-slate-400">کد QR ورود برای جلسه‌ی بسته‌شده غیرفعال است.</p>
        </div>
      );
    }

    if (isOffline) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center text-amber-700 gap-2">
          <WifiOff className="w-8 h-8" aria-hidden="true" />
          <p className="text-sm font-semibold">اتصال شبکه قطع است</p>
          <p className="text-xs text-amber-600">
            پس از برقراری اینترنت، کد QR به‌صورت خودکار تازه‌سازی می‌شود.
          </p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-3">
        <div
          className={`relative rounded-2xl border-2 border-slate-200 bg-white p-3 flex items-center justify-center shadow-xs ${
            large ? 'w-72 h-72 sm:w-96 sm:h-96' : 'w-44 h-44 sm:w-48 sm:h-48'
          }`}
        >
          {qrImageUrl ? (
            <img
              src={qrImageUrl}
              alt="کد QR ورود مدرسین"
              className="w-full h-full object-contain rounded-lg"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-400 text-xs">
              <QrCode className="w-10 h-10 animate-pulse" aria-hidden="true" />
              <span>{loading ? 'در حال دریافت QR...' : 'آماده نیست'}</span>
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-600 text-center">{error}</p>
        )}

        <div className="w-full max-w-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 font-medium">
              <Clock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>اعتبار کد فعلی</span>
            </span>
            <span className="font-bold tabular-nums text-slate-800">
              {toPersianDigits(secondsLeft)} ثانیه
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-primary transition-[width] duration-700 ease-linear rounded-full"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-800">QR ورود مدرسین</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {!isSessionClosed && (
              <>
                <ActionButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void fetchQr()}
                  disabled={loading || isOffline}
                  className="p-2"
                  title="تازه‌سازی دستی کد QR"
                  aria-label="تازه‌سازی دستی کد QR"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </ActionButton>
                <ActionButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsFullscreen(true)}
                  disabled={!qrData || isOffline}
                  icon={<Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
                  className="px-2.5 py-1.5 text-xs"
                >
                  تمام‌صفحه
                </ActionButton>
              </>
            )}
          </div>
        </div>

        {renderQrBody(false)}

        <p className="text-[11px] text-slate-400 text-center">
          هر ۱ دقیقه همگام با سرور به‌روزرسانی می‌شود
        </p>
      </section>

      {/* Fullscreen QR Overlay */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نمایش تمام‌صفحه کد QR ورود مدرسین"
          className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-between p-6 sm:p-10"
          dir="rtl"
        >
          <div className="w-full max-w-3xl flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-primary flex items-center gap-2">
                <QrCode className="w-6 h-6 text-primary" aria-hidden="true" />
                <span>اسکن ورود مدرسین</span>
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                جلسه‌ی روزانه تاریخ {formatDateJalaliPersian(sessionDate)}
              </p>
            </div>
            <ActionButton
              type="button"
              variant="secondary"
              onClick={() => setIsFullscreen(false)}
              icon={<Minimize2 className="w-4 h-4" aria-hidden="true" />}
              className="px-4 py-2.5"
            >
              بستن تمام‌صفحه
            </ActionButton>
          </div>

          <div className="flex flex-col items-center justify-center gap-5 my-auto">
            {renderQrBody(true)}
            <Badge variant="info" size="md">
              مدرسین با دوربین گوشی این کد را اسکن کنند
            </Badge>
          </div>

          <div className="text-xs text-slate-400">
            برای خروج کلید Esc را فشار دهید
          </div>
        </div>
      )}
    </>
  );
};
