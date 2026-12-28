import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Loader2,
  RefreshCw,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ConfirmModal, toPersianDigits, type ToastType } from '@famo/ui';
import { apiClient } from '../auth';
import { ReferralStudentCard } from '../components/ReferralStudentCard';
import { TeacherStatusBar } from '../components/TeacherStatusBar';
import {
  formatIranTime,
  formatJalaliDateLabel,
  getIranTodayIso,
  normalizeTeacherReferralsResponse,
  normalizeTutoringMeResponse,
  normalizeTutoringStatus,
  readTodayCachedCheckin,
  resolveReferralActionError,
  saveTodayCachedCheckin,
  type TeacherCheckinState,
  type TeacherReferralItem,
  type TeacherReferralsSnapshot,
  type TeacherTutoringStatus,
} from '../lib/teacher-panel';

const POLL_INTERVAL_MS = 12_000;

export interface MyClassesPageProps {
  isOnline: boolean;
  knownCheckin: TeacherCheckinState | null;
  onCheckinObserved: (state: TeacherCheckinState | null) => void;
  onOpenCheckinPage: () => void;
  onOpenStudentQuestions?: (referral: TeacherReferralItem) => void;
  showToast: (message: string, type?: ToastType) => void;
}

export const MyClassesPage: React.FC<MyClassesPageProps> = ({
  isOnline,
  knownCheckin,
  onCheckinObserved,
  onOpenCheckinPage,
  onOpenStudentQuestions,
  showToast,
}) => {
  const [snapshot, setSnapshot] = useState<TeacherReferralsSnapshot | null>(null);
  const [tutoringStatus, setTutoringStatus] = useState<TeacherTutoringStatus | null>(null);
  const [savingStatus, setSavingStatus] = useState<TeacherTutoringStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [busyReferralId, setBusyReferralId] = useState<number | null>(null);
  const [confirmEndTarget, setConfirmEndTarget] = useState<TeacherReferralItem | null>(null);
  const [endingConfirmed, setEndingConfirmed] = useState(false);

  const isFetchingRef = useRef(false);
  const wasOfflineRef = useRef(!isOnline);
  const knownInstructorIdRef = useRef<number | null>(null);

  const fetchTutoringStatus = useCallback(async () => {
    if (!isOnline) return;
    try {
      const { data } = await apiClient.tutoring.me();
      const parsed = normalizeTutoringMeResponse(data);
      if (parsed.status) {
        setTutoringStatus(parsed.status);
      }
      if (parsed.classroom?.instructor_id && !knownInstructorIdRef.current) {
        knownInstructorIdRef.current = parsed.classroom.instructor_id;
      }
    } catch {
      // Teacher may not have an assigned tutoring classroom status row yet; ignore silently.
    }
  }, [isOnline]);

  const fetchReferrals = useCallback(
    async (mode: 'initial' | 'manual' | 'poll' = 'poll') => {
      if (!isOnline) {
        if (mode === 'initial') setLoading(false);
        return;
      }
      if (isFetchingRef.current && mode === 'poll') return;

      isFetchingRef.current = true;
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);

      try {
        const { data } = await apiClient.referrals.teacherList();
        const normalized = normalizeTeacherReferralsResponse(data, {
          currentInstructorId: knownInstructorIdRef.current,
        });

        if (normalized.instructor_id) {
          knownInstructorIdRef.current = normalized.instructor_id;
        }

        setSnapshot(normalized);
        setLoadError(null);
        setLastUpdatedAt(normalized.server_time || new Date().toISOString());

        if (normalized.tutoring_status) {
          setTutoringStatus(normalized.tutoring_status);
        }

        if (normalized.checkin) {
          onCheckinObserved(normalized.checkin);
          if (normalized.checkin.checked_in) {
            saveTodayCachedCheckin({
              checked_in_at: normalized.checkin.checked_in_at,
              method: normalized.checkin.method,
            });
          }
        }
      } catch (err) {
        const resolved = resolveReferralActionError(err);
        if (mode === 'initial' || mode === 'manual') {
          setLoadError(resolved.message);
        }
        if (mode === 'manual') {
          showToast(resolved.message, 'error');
        }
      } finally {
        isFetchingRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isOnline, onCheckinObserved, showToast]
  );

  // Initial load
  useEffect(() => {
    void fetchReferrals('initial');
    void fetchTutoringStatus();
  }, [fetchReferrals, fetchTutoringStatus]);

  // 12-second polling paused when tab is hidden; immediate refresh on tab return
  useEffect(() => {
    if (!isOnline) return;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetchReferrals('poll');
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && navigator.onLine) {
        void fetchReferrals('poll');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchReferrals, isOnline]);

  // Automatic refresh when connection returns
  useEffect(() => {
    if (wasOfflineRef.current && isOnline) {
      void fetchReferrals('manual');
      void fetchTutoringStatus();
    }
    wasOfflineRef.current = !isOnline;
  }, [fetchReferrals, fetchTutoringStatus, isOnline]);

  const effectiveCheckin = useMemo<TeacherCheckinState | null>(() => {
    if (snapshot?.checkin?.checked_in) return snapshot.checkin;
    if (knownCheckin?.checked_in) return knownCheckin;
    const cached = readTodayCachedCheckin();
    if (cached?.checked_in) return cached;
    return snapshot?.checkin ?? knownCheckin ?? null;
  }, [knownCheckin, snapshot?.checkin]);

  const handleChangeStatus = async (next: TeacherTutoringStatus) => {
    if (!isOnline || savingStatus !== null) return;
    setSavingStatus(next);
    try {
      const { data } = await apiClient.tutoring.setStatus({ status: next });
      const confirmed = normalizeTutoringStatus(
        data && typeof data === 'object' ? (data as { status?: unknown }).status : null
      );
      setTutoringStatus(confirmed ?? next);
      const label =
        next === 'ready' ? 'آماده' : next === 'break' ? 'استراحت' : 'غایب';
      showToast(`وضعیت شما به «${label}» تغییر کرد.`, 'success');
    } catch (err) {
      const resolved = resolveReferralActionError(err);
      showToast(resolved.message, 'error');
    } finally {
      setSavingStatus(null);
    }
  };

  const handleStartReferral = async (referral: TeacherReferralItem) => {
    if (!isOnline || busyReferralId !== null) return;
    setBusyReferralId(referral.id);
    setConflictBanner(null);

    try {
      await apiClient.referrals.start(referral.id);
      showToast(`رفع اشکال ${referral.student_name} شروع شد.`, 'success');
      if (onOpenStudentQuestions) {
        onOpenStudentQuestions(referral);
        return;
      }
      await fetchReferrals('poll');
    } catch (err) {
      const resolved = resolveReferralActionError(err);
      if (resolved.isConflict) {
        setConflictBanner(resolved.message);
        showToast(resolved.message, 'error');
        await fetchReferrals('poll');
      } else {
        showToast(resolved.message, 'error');
      }
    } finally {
      setBusyReferralId(null);
    }
  };

  const handleConfirmEndReferral = async () => {
    if (!confirmEndTarget || !isOnline || endingConfirmed) return;
    const target = confirmEndTarget;
    setEndingConfirmed(true);
    setBusyReferralId(target.id);
    setConflictBanner(null);

    try {
      await apiClient.referrals.end(target.id);
      setConfirmEndTarget(null);
      showToast(`رفع اشکال ${target.student_name} با موفقیت پایان یافت.`, 'success');
      await fetchReferrals('poll');
    } catch (err) {
      const resolved = resolveReferralActionError(err);
      setConfirmEndTarget(null);
      if (resolved.isConflict) {
        setConflictBanner(resolved.message);
        await fetchReferrals('poll');
      }
      showToast(resolved.message, 'error');
    } finally {
      setEndingConfirmed(false);
      setBusyReferralId(null);
    }
  };

  const todayIso = snapshot?.session?.session_date || getIranTodayIso();
  const todayJalali = formatJalaliDateLabel(todayIso);
  const sessionClosed = snapshot?.session?.status === 'closed';
  const sections = snapshot?.sections ?? [];

  return (
    <div className="space-y-4">
      {/* Offline Banner (Disables all buttons, no offline queue) */}
      {!isOnline && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-4 flex items-start gap-3"
        >
          <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5 text-sm">
            <p className="font-bold">اتصال اینترنت قطع است</p>
            <p className="text-xs text-amber-900 leading-relaxed">
              تا زمان برقراری مجدد ارتباط، دکمه‌ها غیرفعال هستند و درخواستی در صف ذخیره نمی‌شود.
            </p>
          </div>
        </div>
      )}

      {/* Page Header + Manual Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-primary">کلاس‌های من</h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 mt-1 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>{todayJalali}</span>
            </span>
            {lastUpdatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>آخرین به‌روزرسانی: {formatIranTime(lastUpdatedAt)}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!isOnline || refreshing}
          aria-busy={refreshing}
          onClick={() => void fetchReferrals('manual')}
          aria-label="به‌روزرسانی دستی"
          className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-[0.98] text-slate-800 text-sm font-bold inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <RefreshCw
            className={`w-4 h-4 text-accent shrink-0 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>به‌روزرسانی</span>
        </button>
      </div>

      {/* Today Check-in Status + Teacher Ready/Break/Absent Control */}
      <TeacherStatusBar
        checkin={effectiveCheckin}
        tutoringStatus={tutoringStatus}
        savingStatus={savingStatus}
        isOnline={isOnline}
        onChangeStatus={handleChangeStatus}
        onOpenCheckinPage={onOpenCheckinPage}
      />

      {/* HTTP 409 Conflict Banner */}
      {conflictBanner && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 text-red-950 rounded-2xl p-4 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-bold">امکان شروع رفع اشکال نیست</p>
              <p className="text-xs text-red-900 leading-relaxed">{conflictBanner}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="بستن هشدار"
            onClick={() => setConflictBanner(null)}
            className="min-h-[44px] min-w-[44px] -m-2 rounded-xl flex items-center justify-center text-red-700 hover:bg-red-100 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Session Closed Notice */}
      {sessionClosed && (
        <div className="bg-slate-100 border border-slate-300 text-slate-800 rounded-2xl p-4 text-sm font-medium">
          جلسه‌ی امروز بسته شده است و نمایش اطلاعات فقط به‌صورت خواندنی است.
        </div>
      )}

      {/* Main Classroom Sections */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 flex flex-col items-center justify-center gap-3 text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-accent" aria-hidden="true" />
          <span className="text-sm font-medium">در حال دریافت لیست ارجاعات امروز...</span>
        </div>
      ) : loadError && sections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-red-200 p-6 text-center space-y-4">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">خطا در دریافت اطلاعات</p>
            <p className="text-sm text-slate-600">{loadError}</p>
          </div>
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => void fetchReferrals('manual')}
            className="min-h-[48px] px-5 rounded-xl bg-accent text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>تلاش مجدد</span>
          </button>
        </div>
      ) : sections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {snapshot?.session
              ? 'هنوز کلاسی یا ارجاعی برای امروز ثبت نشده است'
              : 'جلسه‌ی امروز هنوز شروع نشده است'}
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            به محض اینکه مدیر داخلی دانش‌آموزی را به کلاس‌های شما ارجاع دهد، به‌صورت خودکار در این
            صفحه نمایش داده می‌شود.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map(({ classroom, referrals }) => {
            const activeCount = referrals.filter(
              (r) => r.status === 'referred' || r.status === 'in_progress'
            ).length;

            return (
              <section
                key={classroom.classroom_id}
                data-classroom-id={classroom.classroom_id}
                aria-label={`کلاس ${classroom.name}`}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
                    <h2 className="text-lg font-extrabold text-slate-900 truncate">
                      {classroom.name}
                    </h2>
                    {classroom.field && (
                      <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                        · {classroom.field}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 tabular-nums">
                    <Users className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    <span>{toPersianDigits(referrals.length)} شاگرد</span>
                    {activeCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-accent font-bold">
                          {toPersianDigits(activeCount)} در انتظار / جاری
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {referrals.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-5 text-center text-sm text-slate-500">
                    هنوز دانش‌آموزی به کلاس {classroom.name} ارجاع داده نشده است.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {referrals.map((referral) => (
                      <ReferralStudentCard
                        key={referral.id}
                        referral={referral}
                        sessionClosed={sessionClosed}
                        isOnline={isOnline}
                        isBusy={busyReferralId === referral.id}
                        onStart={handleStartReferral}
                        onRequestEnd={setConfirmEndTarget}
                        onOpenQuestions={onOpenStudentQuestions}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal for Ending an In-Progress Referral */}
      <ConfirmModal
        isOpen={Boolean(confirmEndTarget)}
        title="پایان رفع اشکال"
        message={
          confirmEndTarget
            ? `آیا از ثبت پایان رفع اشکال «${confirmEndTarget.student_name}» در کلاس «${confirmEndTarget.classroom_name}» مطمئن هستید؟`
            : ''
        }
        confirmText="بله، پایان رفع اشکال"
        cancelText="انصراف"
        variant="primary"
        loading={endingConfirmed}
        confirmDisabled={!isOnline}
        onConfirm={handleConfirmEndReferral}
        onCancel={() => {
          if (!endingConfirmed) setConfirmEndTarget(null);
        }}
      />
    </div>
  );
};
