import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  RefreshCw,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { ToastType } from '@famo/ui';
import { apiClient } from '../auth';
import {
  classifyCheckinError,
  classifyCheckinResponse,
  formatIranTime,
  normalizeTeacherReferralsResponse,
  readTodayCachedCheckin,
  saveTodayCachedCheckin,
  type CheckinOutcome,
  type ParsedCheckinParams,
  type TeacherCheckinState,
} from '../lib/teacher-panel';

export interface CheckinPageProps {
  /** In-memory QR params extracted from `/checkin?...` (already scrubbed from browser URL). */
  pendingQrParams: ParsedCheckinParams | null;
  onConsumePendingQr: () => void;
  knownCheckin: TeacherCheckinState | null;
  onCheckinConfirmed: (state: TeacherCheckinState) => void;
  isOnline: boolean;
  onGoToClasses: () => void;
  showToast: (message: string, type?: ToastType) => void;
}

export const CheckinPage: React.FC<CheckinPageProps> = ({
  pendingQrParams,
  onConsumePendingQr,
  knownCheckin,
  onCheckinConfirmed,
  isOnline,
  onGoToClasses,
  showToast,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<CheckinOutcome | null>(null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [statusSnapshot, setStatusSnapshot] = useState<TeacherCheckinState | null>(
    () => knownCheckin ?? readTodayCachedCheckin()
  );

  // Guard against React StrictMode double-invoking POST /checkin for the exact same token
  const submittedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (knownCheckin?.checked_in) {
      setStatusSnapshot(knownCheckin);
    }
  }, [knownCheckin]);

  const refreshTodayStatus = useCallback(async () => {
    if (!isOnline) return;
    setRefreshingStatus(true);
    try {
      const { data } = await apiClient.referrals.teacherList();
      const parsed = normalizeTeacherReferralsResponse(data);
      if (parsed.checkin) {
        setStatusSnapshot(parsed.checkin);
        onCheckinConfirmed(parsed.checkin);
        if (parsed.checkin.checked_in) {
          saveTodayCachedCheckin({
            checked_in_at: parsed.checkin.checked_in_at,
            method: parsed.checkin.method,
          });
        }
      }
    } catch {
      // ignore passive status refresh failures on direct visit
    } finally {
      setRefreshingStatus(false);
    }
  }, [isOnline, onCheckinConfirmed]);

  // Execute POST /api/v1/checkin automatically when QR params were extracted from `/checkin?...`
  useEffect(() => {
    if (!pendingQrParams || !pendingQrParams.hasParams) return;

    const dedupeKey = `${pendingQrParams.daily_session_id ?? 'none'}:${pendingQrParams.token ?? 'none'}`;
    if (submittedKeyRef.current === dedupeKey) return;
    submittedKeyRef.current = dedupeKey;

    if (!pendingQrParams.valid || !pendingQrParams.daily_session_id || !pendingQrParams.token) {
      setOutcome({
        kind: 'invalid_params',
        title: 'لینک QR ناقص است',
        message:
          'اطلاعات لازم در کد QR یافت نشد. لطفاً کد QR نمایش‌داده‌شده روی صفحه‌ی مدیر داخلی را دوباره اسکن کنید.',
        checked_in_at: null,
        method: null,
      });
      onConsumePendingQr();
      return;
    }

    if (!isOnline) {
      setOutcome({
        kind: 'error',
        title: 'اتصال اینترنت قطع است',
        message:
          'در حالت آفلاین امکان ثبت ورود وجود ندارد. پس از برقراری اینترنت، کد QR را دوباره اسکن کنید.',
        checked_in_at: null,
        method: null,
      });
      onConsumePendingQr();
      return;
    }

    let active = true;
    const payload = {
      daily_session_id: pendingQrParams.daily_session_id,
      token: pendingQrParams.token,
    };

    setSubmitting(true);
    setOutcome(null);

    apiClient.checkins
      .qrCheckin(payload)
      .then((res) => {
        if (!active) return;
        const result = classifyCheckinResponse(res.status, res.data);
        setOutcome(result);

        const confirmedState: TeacherCheckinState = {
          checked_in: true,
          method: result.method ?? 'qr',
          checked_in_at: result.checked_in_at ?? new Date().toISOString(),
        };
        setStatusSnapshot(confirmedState);
        saveTodayCachedCheckin({
          checked_in_at: confirmedState.checked_in_at,
          method: confirmedState.method,
        });
        onCheckinConfirmed(confirmedState);
        showToast(result.title, 'success');
      })
      .catch((err) => {
        if (!active) return;
        const result = classifyCheckinError(err);
        setOutcome(result);
        showToast(result.title, result.kind === 'expired' ? 'info' : 'error');
      })
      .finally(() => {
        if (active) setSubmitting(false);
        onConsumePendingQr();
      });

    return () => {
      active = false;
    };
  }, [isOnline, onCheckinConfirmed, onConsumePendingQr, pendingQrParams, showToast]);

  // If opened directly from nav menu (no QR token in flight), fetch today's current status
  useEffect(() => {
    if (!pendingQrParams?.hasParams && !outcome && isOnline) {
      void refreshTodayStatus();
    }
  }, [isOnline, outcome, pendingQrParams?.hasParams, refreshTodayStatus]);

  const effectiveCheckedIn = Boolean(statusSnapshot?.checked_in);

  return (
    <div className="space-y-4 max-w-xl mx-auto">
      {!isOnline && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-4 flex items-start gap-3"
        >
          <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5 text-sm">
            <p className="font-bold">اتصال اینترنت قطع است</p>
            <p className="text-xs text-amber-900 leading-relaxed">
              برای ثبت ورود با QR نیاز به اتصال فعال اینترنت دارید.
            </p>
          </div>
        </div>
      )}

      <div>
        <h1 className="text-xl font-extrabold text-slate-900">ورود مدرس</h1>
        <p className="text-xs text-slate-600 mt-1">
          ثبت حضور روزانه از طریق اسکن کد QR پویا روی صفحه‌ی مدیر داخلی
        </p>
      </div>

      {/* Processing QR Check-in */}
      {submitting && (
        <section
          aria-live="polite"
          className="bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-accent/10 text-accent flex items-center justify-center mx-auto">
            <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-slate-900">در حال ثبت ورود...</h2>
            <p className="text-sm text-slate-600">لطفاً چند لحظه صبر کنید.</p>
          </div>
        </section>
      )}

      {/* QR Check-in Result Card */}
      {!submitting && outcome && (
        <section
          role="status"
          aria-live="polite"
          className={`bg-white rounded-2xl border p-6 text-center space-y-5 ${
            outcome.kind === 'success' || outcome.kind === 'already_checked_in'
              ? 'border-emerald-200'
              : outcome.kind === 'expired'
                ? 'border-amber-300'
                : 'border-red-200'
          }`}
        >
          <div className="flex justify-center">
            {outcome.kind === 'success' || outcome.kind === 'already_checked_in' ? (
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
              </div>
            ) : outcome.kind === 'expired' ? (
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
                <AlertTriangle className="w-9 h-9" aria-hidden="true" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-700 border border-red-200 flex items-center justify-center">
                <XCircle className="w-9 h-9" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-extrabold text-slate-900">{outcome.title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{outcome.message}</p>
            {outcome.kind === 'expired' && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                اگر پیش از این صفحه وارد حساب کاربری شدید، ممکن است زمان ورود بیش از ۳۰ ثانیه طول
                کشیده باشد و کد QR عوض شده باشد. کافی است دوربین گوشی را دوباره روی QR بگیرید.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToClasses}
            className="w-full min-h-[48px] px-4 rounded-xl bg-accent hover:bg-accent/90 active:scale-[0.98] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>رفتن به کلاس‌های من</span>
            <ArrowRight className="w-5 h-5 rotate-180 shrink-0" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Direct Visit (No Active QR Submission Result) */}
      {!submitting && !outcome && (
        <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-5">
          <div className="flex items-start gap-3">
            {effectiveCheckedIn ? (
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" aria-hidden="true" />
              </div>
            )}
            <div className="space-y-1 min-w-0">
              <h2 className="text-base font-extrabold text-slate-900">
                {effectiveCheckedIn
                  ? statusSnapshot?.method === 'manual'
                    ? 'ورود امروز شما ثبت شده است (دستی)'
                    : 'ورود امروز شما ثبت شده است (QR)'
                  : 'ورود امروز هنوز ثبت نشده است'}
              </h2>
              <p className="text-sm text-slate-600 tabular-nums">
                {effectiveCheckedIn && statusSnapshot?.checked_in_at
                  ? `ساعت ثبت ورود: ${formatIranTime(statusSnapshot.checked_in_at)}`
                  : effectiveCheckedIn
                    ? 'حضور شما در جلسه‌ی امروز تایید شده است.'
                    : 'برای ثبت ورود، کد QR روی صفحه‌ی مدیر داخلی را با دوربین گوشی اسکن کنید.'}
              </p>
            </div>
          </div>

          {!effectiveCheckedIn && (
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <QrCode className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <span>راهنمای ثبت ورود با QR</span>
              </div>
              <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>دوربین گوشی را روبه‌روی کد QR نمایش‌داده‌شده در میز مدیر داخلی بگیرید.</li>
                <li>لینک بازشده به‌طور خودکار حضور شما را ثبت و نتیجه را نمایش می‌دهد.</li>
                <li>کد QR هر ۳۰ ثانیه به‌روزرسانی می‌شود؛ در صورت انقضا کافی است دوباره اسکن کنید.</li>
              </ol>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onGoToClasses}
              className="w-full min-h-[48px] px-4 rounded-xl bg-accent hover:bg-accent/90 active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>مشاهده کلاس‌های من</span>
            </button>
            <button
              type="button"
              disabled={!isOnline || refreshingStatus}
              onClick={() => void refreshTodayStatus()}
              className="w-full sm:w-auto min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <RefreshCw
                className={`w-4 h-4 text-accent shrink-0 ${refreshingStatus ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>بررسی مجدد</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
