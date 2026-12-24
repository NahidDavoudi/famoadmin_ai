import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, CloudCog, CircleAlert } from 'lucide-react';
import { isApiError } from '@famo/api-client';
import { ActionButton, Badge, DataTable, type Column, toPersianDigits, formatTehranJalaliDateTime, useHasOuterTabGroup } from '@famo/ui';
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

/** Shape of GET/POST /api/v1/admin/lernito/shelves/{id}/content `data` (see LernitoShelfContentService). */
interface ShelfContentRecord {
  position: number;
  display_number: number;
  question_lernito_id: string;
  doc_type?: string;
  sub_parts?: number[] | null;
  question?: {
    question_type?: string;
    is_multipart?: boolean;
    is_descriptive?: boolean;
    question_html?: string;
    choices?: string[] | null;
    primary_lesson?: string | null;
  } | null;
  answer_key?: { answer?: number | null; sub_questions?: Array<{ answer?: number | null }> } | null;
  answer_synced_at?: string | null;
  missing?: boolean;
}

interface ShelfContentData {
  shelf?: { id?: number; name?: string; account?: string; lernito_id?: string; record_count?: number };
  records?: ShelfContentRecord[];
  record_count?: number;
  effective_units?: Array<{
    position: number;
    display_number: number;
    parent_position: number;
    sub_part_index: number | null;
    question_lernito_id: string;
    question_html: string;
    parent_question_html: string;
    answer_key: number | null;
    gradeable: boolean;
    choice_count: number;
    warning_code?: string | null;
  }>;
  question_count?: number;
  effective_question_count?: number | null;
  answer_key_count?: number;
  missing_count?: number;
  questions_ready_at?: string | null;
  answers_synced_at?: string | null;
  last_error?: string | null;
  fetched_this_call?: { questions?: number; answers?: boolean };
  answers_error?: string | null;
}

/** Strips HTML tags for compact text previews (never rendered as markup). */
function stripHtml(html: string): string {
  // Textarea decodes entities safely (textarea content is never executed).
  const decoder = document.createElement('textarea');
  decoder.innerHTML = html;
  return (decoder.value || html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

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
  return formatTehranJalaliDateTime(value, {
    persianDigits: true,
    separator: ' - ',
    fallback: '—',
  });
}

const POLL_INTERVAL_MS = 4000;

export const LernitoSyncPage: React.FC<LernitoSyncPageProps> = ({
  showToast,
  userRole,
  authLoaded = true,
}) => {
  const isAdmin = authLoaded && canAccessAdminOnlySections(userRole);
  const hasOuterGroupHeader = useHasOuterTabGroup();

  const [status, setStatus] = useState<LernitoSyncStatusData | null>(null);
  const [shelves, setShelves] = useState<LernitoShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [shelvesLoading, setShelvesLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [triggering, setTriggering] = useState(false);
  const [retryingAccount, setRetryingAccount] = useState<string | null>(null);
  const [content, setContent] = useState<ShelfContentData | null>(null);
  const [contentShelfId, setContentShelfId] = useState<number | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentRefreshing, setContentRefreshing] = useState(false);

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

  const openShelfContent = useCallback(
    async (shelfId: number) => {
      setContentShelfId(shelfId);
      setContent(null);
      setContentLoading(true);
      try {
        const res = await famoApiClient.admin.lernitoShelfContent(shelfId);
        setContent(res.data as unknown as ShelfContentData);
      } catch (err) {
        setContentShelfId(null);
        if (isApiError(err) && err.isConflict) {
          showToast('آماده‌سازی محتوای این شلف در جریان است؛ چند لحظه بعد دوباره تلاش کنید', 'warning');
        } else {
          showToast((err as Error).message || 'خطا در دریافت محتوای شلف', 'error');
        }
      } finally {
        setContentLoading(false);
      }
    },
    [showToast]
  );

  const refreshShelf = useCallback(
    async (shelfId: number) => {
      setContentRefreshing(true);
      try {
        const res = await famoApiClient.admin.refreshLernitoShelfContent(shelfId);
        setContent(res.data as unknown as ShelfContentData);
        setContentShelfId(shelfId);
        showToast('محتوای شلف از لرنیتو به‌روزرسانی شد', 'success');
      } catch (err) {
        if (isApiError(err) && err.isConflict) {
          showToast('آماده‌سازی محتوای این شلف در جریان است؛ چند لحظه بعد دوباره تلاش کنید', 'warning');
        } else {
          showToast((err as Error).message || 'خطا در به‌روزرسانی محتوای شلف', 'error');
        }
      } finally {
        setContentRefreshing(false);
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
    <div className="space-y-5">
      {/* Header + trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          {hasOuterGroupHeader ? (
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-2">
              <CloudCog className="w-5 h-5" aria-hidden="true" />
              <span>همگام‌سازی لرنیتو</span>
            </h2>
          ) : (
            <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <CloudCog className="w-5 h-5 text-primary" aria-hidden="true" />
              <span>همگام‌سازی لرنیتو</span>
            </h1>
          )}
          <p className="text-xs text-slate-500 mt-1">
            دریافت شلف‌ها و سوال‌ها از لرنیتو و به‌روزرسانی اطلاعات سامانه
          </p>
        </div>
        <ActionButton
          icon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
          loading={triggering}
          disabled={isBusy}
          loadingText="در حال ارسال..."
          aria-label="شروع همگام‌سازی"
          onClick={handleTrigger}
          className="whitespace-nowrap"
        >
          همگام‌سازی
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
          <h2 className="text-sm font-bold text-slate-700 mb-3">خلاصه اطلاعات ذخیره‌شده</h2>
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
            سوال‌های جامانده (دریافت مجدد)
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            فهرست تفکیکی سوال‌های دریافت‌نشده در دسترس نیست؛ برای هر حساب می‌توانید دریافت مجدد را اجرا کنید.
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
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-700">آمار به تفکیک حساب</h2>
          </div>
          <DataTable
            columns={
              [
                {
                  key: 'account',
                  header: 'حساب',
                  priority: 'primary',
                  isMobileTitle: true,
                  cellClassName: 'font-medium text-slate-700',
                  cell: (row) => row.account,
                },
                {
                  key: 'active_shelves',
                  header: 'شلف فعال',
                  priority: 'secondary',
                  cellClassName: 'tabular-nums',
                  cell: (row) => toPersianDigits(String(row.active_shelves ?? 0)),
                },
                {
                  key: 'inactive_shelves',
                  header: 'غیرفعال',
                  priority: 'secondary',
                  cellClassName: 'tabular-nums',
                  cell: (row) => toPersianDigits(String(row.inactive_shelves ?? 0)),
                },
                {
                  key: 'last_synced_at',
                  header: 'آخرین همگام‌سازی',
                  priority: 'secondary',
                  cellClassName: 'tabular-nums',
                  cell: (row) => formatDateTimeJalali(row.last_synced_at),
                },
              ] satisfies Column<{
                account: string;
                active_shelves?: number;
                inactive_shelves?: number;
                last_synced_at?: string | null;
              }>[]
            }
            data={Object.entries(summary.accounts).map(([account, stat]) => ({
              account,
              ...stat,
            }))}
            rowKey={(row) => row.account}
            ariaLabel="جدول آمار همگام‌سازی به تفکیک حساب"
          />
        </div>
      ) : null}

      {/* Shelves list */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-700">شلف‌ها (۳۰ مورد اخیر)</h2>
          <ActionButton
            size="xs"
            variant="ghost"
            icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
            loading={shelvesLoading}
            onClick={() => void loadShelves()}
            className="min-h-11 md:min-h-0"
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
          <DataTable<LernitoShelf>
            columns={[
              {
                key: 'title',
                header: 'عنوان',
                priority: 'primary',
                isMobileTitle: true,
                cellClassName: 'font-medium text-slate-700 whitespace-normal break-words',
                cell: (shelf) => shelf.title,
              },
              {
                key: 'account',
                header: 'حساب',
                priority: 'secondary',
                cell: (shelf) => shelf.account || '—',
              },
              {
                key: 'question_count',
                header: 'تعداد سوال',
                priority: 'secondary',
                cellClassName: 'tabular-nums',
                cell: (shelf) =>
                  (shelf.effective_question_count ?? null) !== null ? (
                    toPersianDigits(String(shelf.effective_question_count))
                  ) : (
                    <span className="text-amber-600">در حال همگام‌سازی</span>
                  ),
              },
              {
                key: 'status',
                header: 'وضعیت',
                priority: 'secondary',
                cell: (shelf) => (
                  <Badge variant={shelf.is_active ? 'success' : 'neutral'} size="sm">
                    {shelf.is_active ? 'فعال' : 'غیرفعال'}
                  </Badge>
                ),
              },
              {
                key: 'last_synced_at',
                header: 'آخرین همگام‌سازی',
                priority: 'desktop-only',
                mobileVisible: false,
                cellClassName: 'tabular-nums text-xs text-slate-500',
                cell: (shelf) => formatDateTimeJalali(shelf.last_synced_at),
              },
            ]}
            data={shelves}
            rowKey={(shelf) => shelf.id}
            ariaLabel="جدول شلف‌های لرنیتو"
            rowClassName={(shelf) => (contentShelfId === shelf.id ? 'bg-primary/5' : '')}
            actionsHeader="عملیات"
            actionsHeaderClassName="w-24 text-center"
            actionsCellClassName="w-24 text-center whitespace-nowrap"
            renderActions={(shelf) => (
              <ActionButton
                size="xs"
                variant="outline"
                loading={contentLoading && contentShelfId === shelf.id}
                onClick={() => void openShelfContent(shelf.id)}
                className="min-h-11 md:min-h-0"
              >
                پیش‌نمایش
              </ActionButton>
            )}
          />
        )}
      </div>

      {/* Shelf content preview (lazy per-shelf content from MySQL / Lernito) */}
      {contentShelfId !== null ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold text-slate-700">
              محتوای شلف: {content?.shelf?.name || '...'}
              {content?.shelf?.account ? (
                <span className="text-xs font-normal text-slate-400"> ({content.shelf.account})</span>
              ) : null}
            </h2>
            <div className="flex items-center gap-2">
              <ActionButton
                size="xs"
                variant="outline"
                icon={<RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
                loading={contentRefreshing}
                onClick={() => contentShelfId !== null && void refreshShelf(contentShelfId)}
              >
                به‌روزرسانی از لرنیتو
              </ActionButton>
              <ActionButton
                size="xs"
                variant="ghost"
                onClick={() => {
                  setContentShelfId(null);
                  setContent(null);
                }}
              >
                بستن
              </ActionButton>
            </div>
          </div>

          {contentLoading ? (
            <p className="text-xs text-slate-400 py-6 text-center">در حال آماده‌سازی محتوای شلف...</p>
          ) : content ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="neutral">
                  {(content.effective_question_count ?? null) !== null
                    ? `سوال موثر: ${toPersianDigits(String(content.effective_question_count))}`
                    : 'سوال موثر: در حال همگام‌سازی'}
                </Badge>
                <Badge variant="neutral">
                  {`ردیف والد شلف: ${toPersianDigits(String(content.record_count ?? content.records?.length ?? 0))}`}
                </Badge>
                <Badge variant={(content.answer_key_count ?? 0) > 0 ? 'success' : 'warning'}>
                  {`کلید: ${toPersianDigits(String(content.answer_key_count ?? 0))}`}
                </Badge>
                {(content.missing_count ?? 0) > 0 ? (
                  <Badge variant="danger">{`گمشده: ${toPersianDigits(String(content.missing_count ?? 0))}`}</Badge>
                ) : (
                  <Badge variant="success">کامل</Badge>
                )}
                <Badge variant={content.fetched_this_call?.answers ? 'primary' : 'neutral'}>
                  {content.fetched_this_call?.answers
                    ? `این درخواست از لرنیتو: ${toPersianDigits(String(content.fetched_this_call?.questions ?? 0))} سوال + پاسخنامه`
                    : 'این درخواست: بدون تماس با لرنیتو'}
                </Badge>
              </div>

              {(content.last_error || content.answers_error) ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800">
                  {content.answers_error || content.last_error}
                  {' — '}
                  برای تلاش مجدد از دکمه‌ی «به‌روزرسانی از لرنیتو» استفاده کنید.
                </div>
              ) : null}

              <div className="text-[11px] text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                <span>آماده‌سازی سوال‌ها: {formatDateTimeJalali(content.questions_ready_at)}</span>
                <span>کلید پاسخ: {formatDateTimeJalali(content.answers_synced_at)}</span>
              </div>

              <div dir="ltr" className="space-y-1.5 max-h-96 overflow-y-auto">
                {(content.effective_units ?? []).map((unit) => {
                  const parentText = stripHtml(unit.parent_question_html || '');
                  const unitText = stripHtml(unit.question_html || '');
                  const questionText =
                    parentText && unitText && parentText !== unitText
                      ? `${parentText} — ${unitText}`
                      : unitText || parentText;

                  return (
                    <div
                      key={`${unit.parent_position}:${unit.sub_part_index ?? 'single'}`}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        unit.gradeable ? 'border-slate-200 bg-white' : 'border-amber-200 bg-amber-50/60'
                      }`}
                    >
                      <span className="shrink-0 font-bold text-slate-700 tabular-nums w-8">
                        {toPersianDigits(String(unit.display_number))}
                      </span>
                      <span className="min-w-0 flex-1 text-slate-600">
                        {questionText || '—'}
                      </span>
                      {typeof unit.answer_key === 'number' ? (
                        <span className="shrink-0 text-[10px] text-emerald-700 tabular-nums">
                          کلید: {toPersianDigits(String(unit.answer_key + 1))}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">محتوایی برای نمایش نیست.</p>
          )}
        </div>
      ) : null}
    </div>
  );
};
