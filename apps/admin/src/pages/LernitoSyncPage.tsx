import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, CloudCog, CircleAlert } from 'lucide-react';
import { isApiError } from '@famo/api-client';
import { ActionButton, Badge, toPersianDigits, formatGregorianToJalali } from '@famo/ui';
import { famoApiClient } from '../lib/api-client';
import { normalizeLernitoShelf } from '../lib/exam-curriculum';
import { canAccessAdminOnlySections } from '../lib/admissions-testimonials';
import { AdminOnlyGuard } from '../components/AdminOnlyGuard';
import type { LernitoShelf } from '../types';
import type { ToastType, UserRole } from '../types';

export interface LernitoSyncPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
  authLoaded?: boolean;
}

/** Shape of GET /api/v1/admin/lernito/sync/status `data` (see LernitoSyncService::getSyncStatus). */
interface LernitoSyncJobProgress {
  phase?: string;
  current_account?: string | null;
  accounts_total?: number;
  accounts_done?: number;
  shelves_fetched?: number;
  shelves_changed?: number;
  shelves_deactivated?: number;
  questions_total_missing?: number;
  questions_fetched?: number;
  questions_missing_failed?: number;
  questions_version_updated?: number;
}

interface LernitoSyncJob {
  job_id?: string;
  status?: string;
  mode?: string;
  accounts?: string[];
  triggered_by?: string;
  started_at?: string;
  updated_at?: string;
  finished_at?: string | null;
  progress?: LernitoSyncJobProgress;
  last_error?: string | null;
}

interface LernitoSyncStatusData {
  is_running: boolean;
  lock_ttl_seconds?: number;
  send_account_param?: boolean;
  configured_accounts?: string[];
  job?: LernitoSyncJob | null;
  summary?: {
    accounts?: Record<
      string,
      { active_shelves?: number; inactive_shelves?: number; last_synced_at?: string | null }
    >;
    total_questions?: number;
    total_parts?: number;
    descriptive_parts?: number;
    missing_pending?: number;
    missing_exhausted?: number;
  };
}

type SyncPhase = 'idle' | 'queued' | 'running' | 'success' | 'failed';

function resolvePhase(data: LernitoSyncStatusData | null): SyncPhase {
  if (!data) return 'idle';
  const jobStatus = data.job?.status;
  if (data.is_running || jobStatus === 'running' || jobStatus === 'queued') {
    return jobStatus === 'queued' && !data.is_running ? 'queued' : 'running';
  }
  if (jobStatus === 'failed') return 'failed';
  if (jobStatus === 'success' || jobStatus === 'completed' || jobStatus === 'done') return 'success';
  return 'idle';
}

const PHASE_META: Record<SyncPhase, { label: string; variant: 'neutral' | 'warning' | 'primary' | 'success' | 'danger' }> = {
  idle: { label: 'بیکار', variant: 'neutral' },
  queued: { label: 'در صف', variant: 'warning' },
  running: { label: 'در حال اجرا', variant: 'primary' },
  success: { label: 'موفق', variant: 'success' },
  failed: { label: 'ناموفق', variant: 'danger' },
};

function formatDateTimeJalali(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${formatGregorianToJalali(value)} - ${toPersianDigits(
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  )}`;
}

const POLL_INTERVAL_MS = 4000;

export const LernitoSyncPage: React.FC<LernitoSyncPageProps> = ({
  showToast,
  userRole,
  authLoaded = true,
}) => {
  const isAdmin = authLoaded && canAccessAdminOnlySections(userRole);

  const [status, setStatus] = useState<LernitoSyncStatusData | null>(null);
  const [shelves, setShelves] = useState<LernitoShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [shelvesLoading, setShelvesLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);
  const [retryingAccount, setRetryingAccount] = useState<string | null>(null);

  const phase = resolvePhase(status);
  const isBusy = phase === 'running' || phase === 'queued' || triggering;

  const loadStatus = useCallback(async () => {
    const res = await famoApiClient.admin.lernitoSyncStatus();
    setStatus(res.data as unknown as LernitoSyncStatusData);
    return res.data as unknown as LernitoSyncStatusData;
  }, []);

  const loadShelves = useCallback(async () => {
    setShelvesLoading(true);
    try {
      const res = await famoApiClient.admin.lernitoShelves({ per_page: 30 });
      const raw = res.data as unknown as { shelves?: Array<Record<string, unknown>> };
      setShelves(
        (Array.isArray(raw?.shelves) ? raw.shelves : []).map(
          (item) => normalizeLernitoShelf(item) as LernitoShelf
        )
      );
    } finally {
      setShelvesLoading(false);
    }
  }, []);

  const initialLoad = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setForbidden(false);
    setLoadError(null);
    try {
      await Promise.all([loadStatus(), loadShelves()]);
    } catch (err) {
      if (isApiError(err) && err.isForbidden) {
        setForbidden(true);
      } else {
        const message = (err as Error).message || 'خطا در دریافت اطلاعات همگام‌سازی';
        setLoadError(message);
        showToast(message, 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, loadShelves, loadStatus, showToast]);

  useEffect(() => {
    void initialLoad();
  }, [initialLoad]);

  // Poll status every 4s only while a job is queued/running; stops on unmount and after completion.
  useEffect(() => {
    if (!isAdmin) return;
    if (phase !== 'queued' && phase !== 'running') return;

    const interval = window.setInterval(() => {
      void (async () => {
        let next: LernitoSyncStatusData | null = null;
        try {
          next = await loadStatus();
        } catch {
          return; // transient poll errors are ignored; next tick retries
        }
        const nextPhase = resolvePhase(next);
        if (nextPhase === 'success' || nextPhase === 'failed') {
          showToast(
            nextPhase === 'success'
              ? 'همگام‌سازی با موفقیت کامل شد'
              : `همگام‌سازی ناموفق بود: ${next?.job?.last_error || 'خطای نامشخص'}`,
            nextPhase === 'success' ? 'success' : 'error'
          );
          void loadShelves().catch(() => undefined);
        }
      })();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, [isAdmin, phase, loadStatus, loadShelves, showToast]);

  const handleTrigger = useCallback(async () => {
    setTriggering(true);
    try {
      await famoApiClient.admin.triggerLernitoSync({});
      showToast('همگام‌سازی در صف اجرا قرار گرفت', 'success');
      await loadStatus().catch(() => undefined);
    } catch (err) {
      if (isApiError(err) && err.isConflict) {
        showToast('همگام‌سازی از قبل در حال اجراست؛ لطفاً تا پایان صبر کنید', 'warning');
        await loadStatus().catch(() => undefined);
      } else if (isApiError(err) && err.isForbidden) {
        showToast('دسترسی غیرمجاز', 'error');
      } else {
        showToast((err as Error).message || 'خطا در شروع همگام‌سازی', 'error');
      }
    } finally {
      setTriggering(false);
    }
  }, [loadStatus, showToast]);

  const handleRetryMissing = useCallback(
    async (account: string) => {
      setRetryingAccount(account);
      try {
        await famoApiClient.admin.retryLernitoMissing({ account });
        showToast(`دوباره‌گیری سوال‌های گمشده برای «${account}» ثبت شد`, 'success');
      } catch (err) {
        if (isApiError(err) && err.isConflict) {
          showToast('همگام‌سازی در حال اجراست؛ بعداً تلاش کنید', 'warning');
        } else {
          showToast((err as Error).message || 'خطا در دوباره‌گیری سوال‌های گمشده', 'error');
        }
      } finally {
        setRetryingAccount(null);
      }
    },
    [showToast]
  );

  if (!isAdmin) {
    return <AdminOnlyGuard />;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-slate-500">
        <RefreshCw className="w-5 h-5 animate-spin ml-2" aria-hidden="true" />
        در حال بارگذاری...
      </div>
    );
  }

  if (forbidden) {
    return <AdminOnlyGuard />;
  }

  if (loadError && !status) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200/80 p-10 text-center max-w-xl mx-auto my-8">
        <CircleAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" aria-hidden="true" />
        <p className="text-sm text-slate-600">{loadError}</p>
        <div className="mt-4 flex justify-center">
          <ActionButton variant="outline" onClick={() => void initialLoad()}>
            تلاش مجدد
          </ActionButton>
        </div>
      </div>
    );
  }

  const phaseMeta = PHASE_META[phase];
  const job = status?.job ?? null;
  const summary = status?.summary;
  const accounts = status?.configured_accounts ?? [];
  const progress = job?.progress;

  return (
    <div className="space-y-6">
      {/* Header + trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <CloudCog className="w-5 h-5 text-primary-600" aria-hidden="true" />
            همگام‌سازی لرنیتو
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            واکشی شلف‌ها و سوال‌ها از لرنیتو و ذخیره در دیتابیس
          </p>
        </div>
        <ActionButton
          icon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
          loading={triggering}
          disabled={isBusy}
          loadingText="در حال ارسال..."
          onClick={handleTrigger}
        >
          شروع همگام‌سازی
        </ActionButton>
      </div>

      {/* Status card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-600">وضعیت:</span>
          <Badge variant={phaseMeta.variant}>{phaseMeta.label}</Badge>
          {phase === 'running' && status?.lock_ttl_seconds ? (
            <span className="text-xs text-slate-400">
              (انقضای قفل: {toPersianDigits(String(status.lock_ttl_seconds))} ثانیه)
            </span>
          ) : null}
        </div>

        {job ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-slate-600">
            <div>حساب‌ها: {job.accounts?.length ? job.accounts.join('، ') : '—'}</div>
            <div>
              پیشرفت: {toPersianDigits(String(progress?.accounts_done ?? 0))} از{' '}
              {toPersianDigits(String(progress?.accounts_total ?? 0))} حساب
            </div>
            <div>
              شلف‌ها: {toPersianDigits(String(progress?.shelves_fetched ?? 0))} واکشی،{' '}
              {toPersianDigits(String(progress?.shelves_changed ?? 0))} تغییر
            </div>
            <div>
              سوال‌ها: {toPersianDigits(String(progress?.questions_fetched ?? 0))} واکشی،{' '}
              {toPersianDigits(String(progress?.questions_missing_failed ?? 0))} ناموفق
            </div>
            <div>شروع: {formatDateTimeJalali(job.started_at)}</div>
            <div>آخرین به‌روزرسانی: {formatDateTimeJalali(job.updated_at)}</div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">هنوز اجرایی ثبت نشده است.</p>
        )}

        {phase === 'failed' && job?.last_error ? (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 break-words">
            خطای آخرین اجرا: {job.last_error}
          </div>
        ) : null}
      </div>

      {/* Summary + missing retry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
          <h2 className="text-sm font-bold text-slate-700 mb-3">خلاصه دیتابیس</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-600">
            <dt>کل سوال‌ها:</dt>
            <dd className="font-medium">{toPersianDigits(String(summary?.total_questions ?? 0))}</dd>
            <dt>کل قطعات:</dt>
            <dd className="font-medium">{toPersianDigits(String(summary?.total_parts ?? 0))}</dd>
            <dt>سوال‌های گمشده در انتظار:</dt>
            <dd className="font-medium">
              {toPersianDigits(String(summary?.missing_pending ?? 0))}
            </dd>
            <dt>گمشده‌های فرسوده:</dt>
            <dd className="font-medium">
              {toPersianDigits(String(summary?.missing_exhausted ?? 0))}
            </dd>
          </dl>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
          <h2 className="text-sm font-bold text-slate-700 mb-3">
            سوال‌های گمشده (دوباره‌گیری)
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            endpoint لیست سوال‌های گمشده وجود ندارد؛ برای هر حساب می‌توانید دوباره‌گیری را اجرا کنید.
          </p>
          {accounts.length === 0 ? (
            <p className="text-xs text-slate-400">حسابی پیکربندی نشده است.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {accounts.map((account) => (
                <ActionButton
                  key={account}
                  size="sm"
                  variant="outline"
                  icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                  loading={retryingAccount === account}
                  disabled={isBusy || retryingAccount !== null}
                  onClick={() => void handleRetryMissing(account)}
                >
                  {account}
                </ActionButton>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Per-account stats */}
      {summary?.accounts && Object.keys(summary.accounts).length > 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
          <h2 className="text-sm font-bold text-slate-700 mb-3">آمار به تفکیک حساب</h2>
          <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
            <table className="w-full text-xs text-slate-600 min-w-[480px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-right py-2 font-medium">حساب</th>
                  <th className="text-right py-2 font-medium">شلف فعال</th>
                  <th className="text-right py-2 font-medium">غیرفعال</th>
                  <th className="text-right py-2 font-medium">آخرین sync</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(summary.accounts).map(([account, stat]) => (
                  <tr key={account} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 font-medium text-slate-700">{account}</td>
                    <td className="py-2">{toPersianDigits(String(stat.active_shelves ?? 0))}</td>
                    <td className="py-2">{toPersianDigits(String(stat.inactive_shelves ?? 0))}</td>
                    <td className="py-2">{formatDateTimeJalali(stat.last_synced_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Shelves list */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-700">شلف‌ها (۳۰ مورد اخیر)</h2>
          <ActionButton
            size="xs"
            variant="ghost"
            icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
            loading={shelvesLoading}
            onClick={() => void loadShelves()}
          >
            بروزرسانی
          </ActionButton>
        </div>
        {shelvesLoading && shelves.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">در حال بارگذاری شلف‌ها...</p>
        ) : shelves.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            شلفی یافت نشد. ابتدا همگام‌سازی را اجرا کنید.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
            <table className="w-full text-xs text-slate-600 min-w-[560px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-right py-2 font-medium">عنوان</th>
                  <th className="text-right py-2 font-medium">حساب</th>
                  <th className="text-right py-2 font-medium">تعداد سوال</th>
                  <th className="text-right py-2 font-medium">وضعیت</th>
                  <th className="text-right py-2 font-medium">آخرین sync</th>
                </tr>
              </thead>
              <tbody>
                {shelves.map((shelf) => (
                  <tr
                    key={shelf.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60"
                  >
                    <td className="py-2 font-medium text-slate-700">{shelf.title}</td>
                    <td className="py-2">{shelf.account || '—'}</td>
                    <td className="py-2">{toPersianDigits(String(shelf.question_count ?? 0))}</td>
                    <td className="py-2">
                      <Badge variant={shelf.is_active ? 'success' : 'neutral'} size="sm">
                        {shelf.is_active ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </td>
                    <td className="py-2">{formatDateTimeJalali(shelf.last_synced_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
