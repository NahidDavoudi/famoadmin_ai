import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  ActionButton,
  Badge,
  DataTable,
  JalaliDatePicker,
  getFieldClass,
  toPersianDigits,
  type Column,
  type ToastType,
} from '@famo/ui';
import { apiClient } from '../auth';
import {
  buildTeacherRoster,
  extractSessionFields,
  formatSessionDateWithWeekday,
  formatTimePersian,
  normalizeFullBoardResponse,
  normalizeSessionHistoryResponse,
  resolveMutationError,
  type CatalogInstructor,
  type DailySessionBoardState,
  type DailySessionHistoryItem,
} from '../lib/daily-session';
import { TodaySessionStatsCards } from './TodaySessionStatsCards';
import { ReferralMatrix } from './ReferralMatrix';
import { TeacherStatusPanel } from './TeacherStatusPanel';
import { DailyReportSection } from './DailyReportSection';

const HISTORY_PAGE_SIZE = 15;

type StatusFilter = '' | 'closed' | 'open';

export interface SessionHistorySectionProps {
  todayIso: string;
  catalogInstructors: readonly CatalogInstructor[];
  showToast: (message: string, type?: ToastType) => void;
  /** Switches back to the live "جلسه‌ی امروز" tab when clicking today's row */
  onOpenToday?: () => void;
  /** Incremented or toggled when today's session changes (opened/closed) to refresh history list */
  refreshKey?: string | number;
}

const noopAsync = async () => {};

export const SessionHistorySection: React.FC<SessionHistorySectionProps> = ({
  todayIso,
  catalogInstructors,
  showToast,
  onOpenToday,
  refreshKey,
}) => {
  const [items, setItems] = useState<DailySessionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Read-only detail state when a previous session is selected
  const [selectedSession, setSelectedSession] = useState<DailySessionHistoryItem | null>(null);
  const [detailBoard, setDetailBoard] = useState<DailySessionBoardState | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailActiveField, setDetailActiveField] = useState<string>('تجربی');

  const listReqIdRef = useRef(0);
  const detailReqIdRef = useRef(0);

  const hasActiveFilters = Boolean(statusFilter || dateFrom || dateTo);

  const fetchHistory = useCallback(
    async (options: { silent?: boolean } = {}) => {
      const reqId = ++listReqIdRef.current;
      if (options.silent) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await apiClient.dailySessions.list({
          page,
          per_page: HISTORY_PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(dateFrom ? { from: dateFrom } : {}),
          ...(dateTo ? { to: dateTo } : {}),
        });
        if (reqId !== listReqIdRef.current) return;

        const normalized = normalizeSessionHistoryResponse(res.data);
        setItems(normalized);
        setTotal(res.pagination?.total ?? normalized.length);
        setTotalPages(Math.max(1, res.pagination?.total_pages ?? 1));
      } catch (err) {
        if (reqId !== listReqIdRef.current) return;
        const resolved = resolveMutationError(err, 'خطا در دریافت تاریخچه‌ی جلسات');
        setError(resolved.message);
        showToast(resolved.message, 'error');
      } finally {
        if (reqId === listReqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [page, statusFilter, dateFrom, dateTo, showToast]
  );

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory, refreshKey]);

  const fetchSessionDetail = useCallback(
    async (sessionItem: DailySessionHistoryItem) => {
      const reqId = ++detailReqIdRef.current;
      setDetailLoading(true);
      setDetailError(null);
      try {
        const res = await apiClient.dailySessions.board(sessionItem.id);
        if (reqId !== detailReqIdRef.current) return;
        const normalized = normalizeFullBoardResponse(res.data, sessionItem);
        if (!normalized) {
          setDetailError('اطلاعات این جلسه قابل نمایش نیست.');
          setDetailBoard(null);
          return;
        }
        setDetailBoard(normalized);
        const fields = extractSessionFields(normalized.students, normalized.classrooms);
        if (fields.length > 0) {
          setDetailActiveField(fields[0]);
        }
      } catch (err) {
        if (reqId !== detailReqIdRef.current) return;
        const resolved = resolveMutationError(err, 'خطا در بارگذاری جزئیات جلسه');
        setDetailError(resolved.message);
        showToast(resolved.message, 'error');
      } finally {
        if (reqId === detailReqIdRef.current) {
          setDetailLoading(false);
        }
      }
    },
    [showToast]
  );

  const handleOpenDetail = useCallback(
    (item: DailySessionHistoryItem) => {
      setSelectedSession(item);
      setDetailBoard(null);
      void fetchSessionDetail(item);
    },
    [fetchSessionDetail]
  );

  const handleBackToList = useCallback(() => {
    detailReqIdRef.current += 1;
    setSelectedSession(null);
    setDetailBoard(null);
    setDetailError(null);
  }, []);

  const handleResetFilters = () => {
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const detailRoster = useMemo(() => {
    if (!detailBoard) return [];
    return buildTeacherRoster(
      detailBoard.classrooms,
      detailBoard.checkinsByInstructorId,
      catalogInstructors,
      detailBoard.guestCheckinsByKey
    );
  }, [detailBoard, catalogInstructors]);

  const columns = useMemo<Column<DailySessionHistoryItem>[]>(
    () => [
      {
        key: 'session_date',
        header: 'تاریخ جلسه',
        isMobileTitle: true,
        priority: 'primary',
        cell: (row) => {
          const isToday = row.session_date === todayIso;
          return (
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-slate-800 whitespace-nowrap tabular-nums">
                  {formatSessionDateWithWeekday(row.session_date)}
                </span>
                {isToday && (
                  <Badge variant="info" size="sm">
                    امروز
                  </Badge>
                )}
              </div>
              {row.opened_at && (
                <span className="text-[11px] text-slate-400 tabular-nums">
                  شروع: {formatTimePersian(row.opened_at)}
                  {row.closed_at ? ` · پایان: ${formatTimePersian(row.closed_at)}` : ''}
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'template_name',
        header: 'الگو',
        priority: 'secondary',
        mobileLabel: 'الگو',
        value: (row) => row.template_name || '—',
        cell: (row) => (
          <span className="text-xs font-medium text-slate-700">
            {row.template_name || '—'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'وضعیت',
        align: 'center',
        priority: 'primary',
        cell: (row) =>
          row.status === 'closed' ? (
            <Badge variant="neutral" size="sm">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>بسته شده</span>
            </Badge>
          ) : (
            <Badge variant="success" size="sm">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              <span>در حال برگزاری</span>
            </Badge>
          ),
      },
      {
        key: 'students',
        header: 'حضور شاگردان',
        align: 'center',
        priority: 'primary',
        cell: (row) => (
          <div className="inline-flex flex-col items-center gap-0.5 tabular-nums text-xs">
            <span className="font-bold text-slate-800">
              {toPersianDigits(row.present_count)} از {toPersianDigits(row.student_count)}
            </span>
            {row.absent_count > 0 && (
              <span className="text-[11px] text-rose-600">
                {toPersianDigits(row.absent_count)} غایب
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'exam',
        header: 'آزمون',
        align: 'center',
        priority: 'secondary',
        cell: (row) => (
          <span className="text-xs font-semibold text-indigo-700 tabular-nums">
            {toPersianDigits(row.exam_entered_count)} ورود
          </span>
        ),
      },
      {
        key: 'referrals',
        header: 'ارجاع‌ها',
        align: 'center',
        priority: 'secondary',
        cell: (row) => (
          <div className="inline-flex flex-col items-center gap-0.5 tabular-nums text-xs">
            <span className="font-bold text-slate-800">
              {toPersianDigits(row.completed_referral_count)} / {toPersianDigits(row.referral_count)}
            </span>
            {row.no_show_count > 0 ? (
              <span className="text-[11px] text-rose-600">
                {toPersianDigits(row.no_show_count)} غایب ارجاع
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">انجام‌شده</span>
            )}
          </div>
        ),
      },
      {
        key: 'teachers',
        header: 'ورود مدرسین',
        align: 'center',
        priority: 'desktop-only',
        cell: (row) => (
          <span className="text-xs font-semibold text-emerald-700 tabular-nums">
            {toPersianDigits(row.teacher_checkin_count)} مدرس
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'عملیات',
        align: 'center',
        isAction: true,
        priority: 'primary',
        cell: (row) => {
          const isToday = row.session_date === todayIso;
          if (isToday && onOpenToday) {
            return (
              <div className="flex items-center justify-center gap-1.5">
                <ActionButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenToday()}
                  className="px-3 py-1.5 text-xs whitespace-nowrap"
                >
                  رفتن به جلسه‌ی امروز
                </ActionButton>
              </div>
            );
          }
          return (
            <ActionButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenDetail(row)}
              icon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              className="px-3 py-1.5 text-xs whitespace-nowrap"
            >
              مشاهده گزارش
            </ActionButton>
          );
        },
      },
    ],
    [todayIso, onOpenToday, handleOpenDetail]
  );

  // Detail view for a selected historical session (read-only)
  if (selectedSession) {
    const dateLabel = formatSessionDateWithWeekday(selectedSession.session_date);
    const sessionClosedForDisplay = true;

    return (
      <div className="space-y-5" data-testid="session-history-detail">
        {/* Detail Header */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleBackToList}
                icon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                className="px-3 py-1.5 text-xs"
              >
                بازگشت به تاریخچه
              </ActionButton>
              <h2 className="text-base sm:text-lg font-bold text-primary tabular-nums">
                گزارش جلسه — {dateLabel}
              </h2>
              {selectedSession.status === 'closed' ? (
                <Badge variant="neutral" size="sm">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>بسته شده</span>
                </Badge>
              ) : (
                <Badge variant="success" size="sm">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>در حال برگزاری</span>
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
              {selectedSession.template_name && (
                <span>الگو: {selectedSession.template_name}</span>
              )}
              {selectedSession.opened_at && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>شروع: {formatTimePersian(selectedSession.opened_at)}</span>
                </span>
              )}
              {selectedSession.closed_at && (
                <span>• پایان: {formatTimePersian(selectedSession.closed_at)}</span>
              )}
              <span>• حالت نمایش فقط خواندنی</span>
            </div>
          </div>

          <ActionButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={detailLoading}
            onClick={() => void fetchSessionDetail(selectedSession)}
            icon={
              <RefreshCw
                className={`w-4 h-4 ${detailLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            }
            className="px-3.5 py-2 text-xs self-start sm:self-center whitespace-nowrap"
          >
            به‌روزرسانی
          </ActionButton>
        </div>

        {detailLoading && !detailBoard && (
          <div className="space-y-4">
            <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
            <div className="h-80 rounded-2xl bg-slate-200 animate-pulse" />
          </div>
        )}

        {detailError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
              <span>{detailError}</span>
            </div>
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void fetchSessionDetail(selectedSession)}
              className="px-3 py-1.5 text-xs"
            >
              تلاش مجدد
            </ActionButton>
          </div>
        )}

        {detailBoard && (
          <div className="space-y-5">
            <div className="no-print space-y-5">
              <TodaySessionStatsCards
                board={detailBoard}
                roster={detailRoster}
                activeField={detailActiveField}
                isHistorical
              />

              <ReferralMatrix
                students={detailBoard.students}
                classrooms={detailBoard.classrooms}
                referralsById={detailBoard.referralsById}
                isSessionClosed={sessionClosedForDisplay}
                busyCellKey={null}
                mutating={false}
                activeField={detailActiveField}
                onActiveFieldChange={setDetailActiveField}
                onRefer={noopAsync}
                onCancelReferral={noopAsync}
                onMarkAbsent={noopAsync}
                onMarkPresent={noopAsync}
                onExamStart={noopAsync}
                onExamFinish={noopAsync}
                onExamReset={noopAsync}
                onRemoveStudent={noopAsync}
                onRemoveClassroom={noopAsync}
                onOpenAddStudent={() => {}}
                onOpenAddClassroom={() => {}}
                showInlineManagementButtons={false}
              />

              <TeacherStatusPanel
                roster={detailRoster}
                catalogInstructors={catalogInstructors}
                isSessionClosed={sessionClosedForDisplay}
                submitting={false}
                onManualCheckin={noopAsync}
                isHistorical
              />
            </div>

            <DailyReportSection
              board={detailBoard}
              roster={detailRoster}
              dateLabel={dateLabel}
              templateName={detailBoard.session.template_name ?? selectedSession.template_name}
              isHistorical
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="session-history-list">
      {/* Filters & Refresh */}
      <div className="bg-slate-50/80 rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <div className="space-y-1">
              <label
                htmlFor="history-status-filter"
                className="block text-[11px] font-bold text-slate-600"
              >
                وضعیت جلسه
              </label>
              <select
                id="history-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as StatusFilter);
                  setPage(1);
                }}
                className={getFieldClass(false, 'bg-white py-2 text-xs')}
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="closed">بسته شده</option>
                <option value="open">در حال برگزاری</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="history-from-date"
                className="block text-[11px] font-bold text-slate-600"
              >
                از تاریخ
              </label>
              <JalaliDatePicker
                id="history-from-date"
                value={dateFrom}
                clearable
                placeholder="انتخاب تاریخ شروع"
                onChange={(iso) => {
                  setDateFrom(iso);
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="history-to-date"
                className="block text-[11px] font-bold text-slate-600"
              >
                تا تاریخ
              </label>
              <JalaliDatePicker
                id="history-to-date"
                value={dateTo}
                clearable
                placeholder="انتخاب تاریخ پایان"
                onChange={(iso) => {
                  setDateTo(iso);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasActiveFilters && (
              <ActionButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                className="px-3 py-2 text-xs"
              >
                پاک کردن فیلترها
              </ActionButton>
            )}
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading || refreshing}
              onClick={() => void fetchHistory({ silent: true })}
              icon={
                <RefreshCw
                  className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              }
              className="px-3.5 py-2 text-xs whitespace-nowrap"
            >
              به‌روزرسانی
            </ActionButton>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <ActionButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void fetchHistory()}
            className="px-3 py-1.5 text-xs"
          >
            تلاش مجدد
          </ActionButton>
        </div>
      )}

      <DataTable<DailySessionHistoryItem>
        columns={columns}
        data={items}
        rowKey={(row) => row.id}
        loading={loading}
        ariaLabel="جدول تاریخچه‌ی جلسات"
        emptyIcon={<History className="w-6 h-6 text-slate-400" aria-hidden="true" />}
        emptyTitle="جلسه‌ای ثبت نشده است"
        emptySubtitle={
          hasActiveFilters
            ? 'با فیلترهای انتخاب‌شده جلسه‌ای یافت نشد. فیلترها را تغییر دهید.'
            : 'هنوز هیچ جلسه‌ی روزانه‌ای در سیستم ثبت نشده است.'
        }
        pagination={
          total > 0
            ? {
                page,
                totalPages,
                total,
                onPageChange: (nextPage) => setPage(nextPage),
              }
            : undefined
        }
      />
    </div>
  );
};
