import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { isApiError } from '@famo/api-client';
import { toPersianDigits, type ToastType } from '@famo/ui';
import { apiClient } from '../auth';
import {
  buildCheckinAuditEntry,
  classifyCheckinError,
  classifyCheckinResponse,
  formatIranTime,
  formatJalaliDateLabel,
  getIranTodayIso,
  logCheckinAttempt,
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
  teacherName: string;
  knownCheckin: TeacherCheckinState | null;
  onCheckinConfirmed: (state: TeacherCheckinState) => void;
  isOnline: boolean;
  onGoToClasses: () => void;
  showToast: (message: string, type?: ToastType) => void;
}

export const CheckinPage: React.FC<CheckinPageProps> = ({
  pendingQrParams,
  onConsumePendingQr,
  teacherName,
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

  // Guard against duplicate clicks or re-submitting the same QR token
  const submittingRef = useRef(false);
  const submittedKeyRef = useRef<string | null>(null);
  const loggedInvalidKeyRef = useRef<string | null>(null);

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

  // GET NEVER triggers POST /api/v1/checkin.
  // If QR query params arrived malformed/incomplete, reject immediately without any POST.
  useEffect(() => {
    if (!pendingQrParams || !pendingQrParams.hasParams) return;
    if (pendingQrParams.valid) {
      // Clear any previous outcome when a fresh valid confirmation link is opened
      setOutcome(null);
      return;
    }

    const invalidKey = `invalid:${pendingQrParams.daily_session_id ?? 'none'}`;
    if (loggedInvalidKeyRef.current === invalidKey) return;
    loggedInvalidKeyRef.current = invalidKey;

    const invalidOutcome: CheckinOutcome = {
      kind: 'invalid_params',
      title: 'کد نامعتبر است',
      message:
        'اطلاعات لازم در لینک QR یافت نشد یا نامعتبر است. لطفاً کد QR نمایش‌داده‌شده روی صفحه‌ی مدیر داخلی را دوباره با دوربین گوشی اسکن کنید.',
      checked_in_at: null,
      method: null,
    };
    logCheckinAttempt(
      buildCheckinAuditEntry(invalidOutcome, pendingQrParams.daily_session_id, null)
    );
    setOutcome(invalidOutcome);
    onConsumePendingQr();
  }, [onConsumePendingQr, pendingQrParams]);

  // If opened directly from nav menu (no active QR confirmation), fetch today's current status (GET only)
  useEffect(() => {
    if (!pendingQrParams?.hasParams && !outcome && isOnline) {
      void refreshTodayStatus();
    }
  }, [isOnline, outcome, pendingQrParams?.hasParams, refreshTodayStatus]);

  // Explicit user confirmation click -> POST /api/v1/checkin (cookie auth + X-Auth-Mode header + JSON body)
  const handleConfirmCheckin = useCallback(async () => {
    if (
      !pendingQrParams ||
      !pendingQrParams.valid ||
      !pendingQrParams.daily_session_id ||
      !pendingQrParams.token
    ) {
      return;
    }

    const dedupeKey = `${pendingQrParams.daily_session_id}:${pendingQrParams.token}`;
    if (submittingRef.current || submittedKeyRef.current === dedupeKey) {
      return;
    }

    if (!isOnline) {
      const offlineOutcome: CheckinOutcome = {
        kind: 'error',
        title: 'اتصال اینترنت قطع است',
        message: 'در حالت آفلاین امکان ثبت ورود وجود ندارد. پس از برقراری اینترنت دوباره تلاش کنید.',
        checked_in_at: null,
        method: null,
      };
      logCheckinAttempt({
        event: 'teacher_checkin_rejected',
        reason: 'offline',
        daily_session_id: pendingQrParams.daily_session_id,
        http_status: 0,
        timestamp: new Date().toISOString(),
      });
      showToast(offlineOutcome.title, 'error');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setOutcome(null);

    const sessionId = pendingQrParams.daily_session_id;
    const payload = {
      daily_session_id: sessionId,
      token: pendingQrParams.token,
    };

    try {
      const res = await apiClient.checkins.qrCheckin(payload);
      submittedKeyRef.current = dedupeKey;

      const result = classifyCheckinResponse(res.status, res.data);
      logCheckinAttempt(buildCheckinAuditEntry(result, sessionId, res.status));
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
      showToast(result.title, result.kind === 'already_checked_in' ? 'info' : 'success');
      onConsumePendingQr();
    } catch (err) {
      const httpStatus = isApiError(err) ? err.status : null;
      const result = classifyCheckinError(err);
      logCheckinAttempt(buildCheckinAuditEntry(result, sessionId, httpStatus));

      if (result.kind === 'already_checked_in') {
        submittedKeyRef.current = dedupeKey;
        const confirmedState: TeacherCheckinState = {
          checked_in: true,
          method: result.method ?? 'qr',
          checked_in_at: result.checked_in_at ?? statusSnapshot?.checked_in_at ?? null,
        };
        setStatusSnapshot(confirmedState);
        saveTodayCachedCheckin({
          checked_in_at: confirmedState.checked_in_at,
          method: confirmedState.method,
        });
        onCheckinConfirmed(confirmedState);
        setOutcome(result);
        showToast(result.title, 'info');
        onConsumePendingQr();
      } else if (httpStatus === 0) {
        // Network error before reaching the server: keep pending confirmation so teacher can retry
        showToast(result.title, 'error');
      } else {
        submittedKeyRef.current = dedupeKey;
        setOutcome(result);
        showToast(result.title, result.kind === 'expired' ? 'info' : 'error');
        onConsumePendingQr();
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [
    isOnline,
    onCheckinConfirmed,
    onConsumePendingQr,
    pendingQrParams,
    showToast,
    statusSnapshot?.checked_in_at,
  ]);

  const handleCancelConfirmation = () => {
    onConsumePendingQr();
    onGoToClasses();
  };

  const effectiveCheckedIn = Boolean(statusSnapshot?.checked_in);
  const hasPendingConfirmation = Boolean(
    pendingQrParams?.hasParams && pendingQrParams.valid && pendingQrParams.daily_session_id
  );
  const todayJalali = formatJalaliDateLabel(getIranTodayIso());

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
        <h1 className="text-xl sm:text-2xl font-bold text-primary">ورود مدرس</h1>
        <p className="text-xs text-slate-600 mt-1">
          ثبت حضور روزانه از طریق اسکن کد QR پویا با دوربین گوشی
        </p>
      </div>

      {/* Confirmation Screen (GET only renders confirmation — POST happens ONLY on button click) */}
      {hasPendingConfirmation && !outcome && (
        <section
          aria-live="polite"
          className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-accent/10 text-accent border border-accent/20 flex items-center justify-center">
              <UserCheck className="w-8 h-8" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-slate-900">تایید ثبت ورود</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                برای ثبت نهایی حضور خود در این جلسه، دکمه‌ی «ثبت ورود» را بزنید.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">مدرس</span>
              <span className="font-bold text-slate-900 truncate">{teacherName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">شماره جلسه</span>
              <span className="font-bold text-slate-900 tabular-nums">
                جلسه {toPersianDigits(pendingQrParams?.daily_session_id ?? 0)}
              </span>
            </div>
            {todayJalali && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>تاریخ امروز</span>
                </span>
                <span className="font-semibold text-slate-800 tabular-nums">{todayJalali}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={!isOnline || submitting}
              onClick={() => void handleConfirmCheckin()}
              className="w-full min-h-[52px] px-4 rounded-xl bg-accent hover:bg-accent/90 active:scale-[0.98] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                  <span>در حال ثبت ورود...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>ثبت ورود</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleCancelConfirmation}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold inline-flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
            >
              انصراف و بازگشت به کلاس‌های من
            </button>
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
            ) : outcome.kind === 'not_found_or_forbidden' ? (
              <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-700 border border-red-200 flex items-center justify-center">
                <ShieldAlert className="w-9 h-9" aria-hidden="true" />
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
            {(outcome.kind === 'success' || outcome.kind === 'already_checked_in') &&
              outcome.checked_in_at && (
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 tabular-nums">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>ساعت ثبت: {formatIranTime(outcome.checked_in_at)}</span>
                </p>
              )}
            {outcome.kind === 'expired' && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                کد QR هر ۳۰ ثانیه به‌روزرسانی می‌شود. اگر ورود به حساب زمان برده، کافی است دوربین
                گوشی را دوباره روی کد QR جدید بگیرید.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToClasses}
            className="w-full min-h-[48px] px-4 rounded-xl bg-accent hover:bg-accent/90 active:scale-[0.98] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1"
          >
            <span>رفتن به کلاس‌های من</span>
            <ArrowRight className="w-5 h-5 rotate-180 shrink-0" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Direct Visit (No Active QR Confirmation or Result) */}
      {!hasPendingConfirmation && !submitting && !outcome && (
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
                    ? 'قبلاً ثبت شده (ورود دستی)'
                    : 'قبلاً ثبت شده (ورود با QR)'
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
                <li>لینک نمایش‌داده‌شده را باز کنید و دکمه‌ی «ثبت ورود» را لمس کنید.</li>
                <li>کد QR هر ۳۰ ثانیه به‌روزرسانی می‌شود؛ در صورت انقضا کافی است دوباره اسکن کنید.</li>
              </ol>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onGoToClasses}
              className="w-full min-h-[48px] px-4 rounded-xl bg-accent hover:bg-accent/90 active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1"
            >
              <span>مشاهده کلاس‌های من</span>
            </button>
            <button
              type="button"
              disabled={!isOnline || refreshingStatus}
              onClick={() => void refreshTodayStatus()}
              className="w-full sm:w-auto min-h-[48px] px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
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
