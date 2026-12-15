import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  History,
  Lock,
  PlusCircle,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { useFeatureApi, canViewTuitionSuggestions } from '@famo/feature-core';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { formatToman } from '@famo/feature-core';
import {
  canAccessTuition,
  canManageTuitionAdmin,
  canViewTuitionAuditLog,
  translateTuitionError,
  TUITION_SETTLEMENT_LABELS,
  TUITION_TERM_STATUS_LABELS,
} from './lib/tuition';
import { useTableSort, type TableSortConfig, type TableSortState } from '@famo/ui';
import type {
  GetTuitionSummaryQuery,
  GetTuitionTermsQuery,
  SortOrder,
  ToastType,
  TuitionPaymentReceipt,
  TuitionSettlement,
  TuitionStudentRef,
  TuitionSummary,
  TuitionTerm,
  TuitionTermsSortKey,
  TuitionTermStatus,
  UserRole,
} from '@famo/feature-core';
import { DataTable, type Column, ActionButton, getFieldClass, JalaliDatePicker } from '@famo/ui';
import { TuitionSettlementBadge } from './components/TuitionBadges';
import { TuitionRecordPaymentModal } from './components/TuitionRecordPaymentModal';
import { TuitionTermDetailsModal } from './components/TuitionTermDetailsModal';
import { TuitionSuggestionsTab } from './components/TuitionSuggestionsTab';
import { TuitionAuditLogTab } from './components/TuitionAuditLogTab';
import { StudentTuitionStatementModal } from './components/StudentTuitionStatementModal';
import {
  TuitionPrintSheet,
  type TuitionPrintPayload,
} from './components/TuitionPrintSheet';

type TuitionSubTab = 'terms' | 'suggestions' | 'audit';

export interface TuitionPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole: UserRole | null;
  authLoaded: boolean;
}

const TUITION_TERMS_SORT_CONFIG: TableSortConfig<TuitionTermsSortKey> = {
  allowedKeys: ['due_date', 'start_date', 'amount', 'remaining', 'student_name', 'created_at'],
  defaultSort: 'due_date',
  defaultOrder: 'desc',
  paginationParam: 'per_page',
  columns: [
    { key: 'due_date', label: 'سررسید', defaultOrder: 'asc' },
    { key: 'student_name', label: 'دانش‌آموز', defaultOrder: 'asc' },
    { key: 'amount', label: 'مبلغ ترم', defaultOrder: 'desc' },
    { key: 'remaining', label: 'مانده', defaultOrder: 'desc' },
    { key: 'start_date', label: 'تاریخ شروع', defaultOrder: 'desc' },
    { key: 'created_at', label: 'تاریخ ثبت', defaultOrder: 'desc' },
  ],
};

function getInitialSubTabFromUrl(): TuitionSubTab {
  if (typeof window === 'undefined') return 'terms';
  const sub = new URLSearchParams(window.location.search).get('subtab');
  if (sub === 'suggestions' || sub === 'audit') return sub;
  return 'terms';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const TuitionPage: React.FC<TuitionPageProps> = ({
  showToast,
  userRole,
  authLoaded,
}) => {
  const API = useFeatureApi();
  const hasAccess = canAccessTuition(userRole);
  const isAdmin = canManageTuitionAdmin(userRole);
  const canSeeSuggestions = canViewTuitionSuggestions(userRole);
  const canSeeAuditLog = canViewTuitionAuditLog(userRole);

  const [subTab, setSubTab] = useState<TuitionSubTab>(getInitialSubTabFromUrl);

  // Terms table, KPI summary & filters state
  const [terms, setTerms] = useState<TuitionTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<TuitionSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [search, setSearch] = useState('');
  const [settlement, setSettlement] = useState<TuitionSettlement | ''>('');
  const [statusFilter, setStatusFilter] = useState<TuitionTermStatus | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [exportingFormat, setExportingFormat] = useState<'xlsx' | 'csv' | null>(null);

  // Modals & Print state
  const [paymentTerm, setPaymentTerm] = useState<TuitionTerm | null>(null);
  const [detailsTermId, setDetailsTermId] = useState<number | null>(null);
  const [detailsRefreshKey, setDetailsRefreshKey] = useState(0);
  const [statementStudent, setStatementStudent] = useState<TuitionStudentRef | null>(null);
  const [printPayload, setPrintPayload] = useState<TuitionPrintPayload | null>(null);

  const sortCtrlRef = useRef<ReturnType<typeof useTableSort<TuitionTermsSortKey>> | null>(null);

  const syncSubTabUrl = useCallback((nextTab: TuitionSubTab) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (nextTab === 'terms') {
      params.delete('subtab');
    } else {
      params.set('subtab', nextTab);
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, []);

  // Ensure unauthorized roles never stay on restricted tabs once auth resolves
  useEffect(() => {
    if (authLoaded && !canSeeAuditLog && subTab === 'audit') {
      setSubTab('terms');
      syncSubTabUrl('terms');
    } else if (authLoaded && !canSeeSuggestions && subTab === 'suggestions') {
      setSubTab('terms');
      syncSubTabUrl('terms');
    }
  }, [authLoaded, canSeeAuditLog, canSeeSuggestions, subTab, syncSubTabUrl]);

  const buildCurrentFilters = useCallback(
    (override?: {
      search?: string;
      settlement?: TuitionSettlement | '';
      status?: TuitionTermStatus | '';
      overdue?: boolean;
      due_from?: string;
      due_to?: string;
      sort?: TuitionTermsSortKey;
      order?: SortOrder;
    }): GetTuitionTermsQuery => {
      const s = override?.search !== undefined ? override.search : search;
      const setl = override?.settlement !== undefined ? override.settlement : settlement;
      const st = override?.status !== undefined ? override.status : statusFilter;
      const ov = override?.overdue !== undefined ? override.overdue : overdueOnly;
      const df = override?.due_from !== undefined ? override.due_from : dueFrom;
      const dt = override?.due_to !== undefined ? override.due_to : dueTo;
      return {
        search: s.trim() || undefined,
        settlement: setl || undefined,
        status: st || undefined,
        overdue: ov ? 1 : undefined,
        due_from: df || undefined,
        due_to: dt || undefined,
        sort: override?.sort ?? sortCtrlRef.current?.sort ?? 'due_date',
        order: override?.order ?? sortCtrlRef.current?.order ?? 'desc',
      };
    },
    [search, settlement, statusFilter, overdueOnly, dueFrom, dueTo]
  );

  const loadTerms = useCallback(
    async (
      targetPage = 1,
      override?: {
        search?: string;
        settlement?: TuitionSettlement | '';
        status?: TuitionTermStatus | '';
        overdue?: boolean;
        due_from?: string;
        due_to?: string;
        sort?: TuitionTermsSortKey;
        order?: SortOrder;
      },
      options?: { skipSummary?: boolean }
    ) => {
      if (!authLoaded || !hasAccess) return;
      const guard = sortCtrlRef.current?.startRequest();
      sortCtrlRef.current?.setPage(targetPage);

      const shouldFetchSummary = !options?.skipSummary;
      setLoading(true);
      if (shouldFetchSummary) {
        setSummaryLoading(true);
      }

      try {
        const filters = buildCurrentFilters(override);
        const summaryFilters: GetTuitionSummaryQuery = {
          search: filters.search,
          settlement: filters.settlement,
          status: filters.status,
          overdue: filters.overdue,
          due_from: filters.due_from,
          due_to: filters.due_to,
        };

        const termsPromise = API.getTuitionTerms(
          {
            ...filters,
            page: targetPage,
            per_page: 20,
          },
          guard?.signal
        );
        const summaryPromise = shouldFetchSummary
          ? API.getTuitionSummary(summaryFilters, guard?.signal)
          : null;

        const [termsResult, summaryResult] = await Promise.allSettled([
          termsPromise,
          summaryPromise ?? Promise.resolve(null),
        ]);

        if (guard && !guard.isLatest()) return;

        if (termsResult.status === 'fulfilled') {
          const res = termsResult.value;
          const list = res.data || [];
          setTerms(list);
          const pag = res.pagination;
          setPage(pag?.page || targetPage);
          setTotalPages(Math.max(1, pag?.total_pages || 1));
          setTotalRecords(pag?.total ?? list.length);
          sortCtrlRef.current?.syncFromResponse(pag);
        } else {
          const err = termsResult.reason;
          if ((err as Error)?.name !== 'AbortError') {
            showToast(translateTuitionError(err, 'خطا در بارگذاری لیست ترم‌های شهریه'), 'error');
            setTerms([]);
          }
        }

        if (shouldFetchSummary && summaryResult.status === 'fulfilled' && summaryResult.value) {
          setSummary(summaryResult.value.data);
        } else if (shouldFetchSummary && summaryResult.status === 'rejected') {
          const err = summaryResult.reason;
          if ((err as Error)?.name !== 'AbortError') {
            setSummary(null);
            showToast(translateTuitionError(err, 'خطا در بارگذاری خلاصه آماری شهریه'), 'error');
          }
        }
      } finally {
        if (!guard || guard.isLatest()) {
          setLoading(false);
          if (shouldFetchSummary) {
            setSummaryLoading(false);
          }
        }
      }
    },
    [authLoaded, hasAccess, buildCurrentFilters, showToast]
  );

  const sortCtrl = useTableSort<TuitionTermsSortKey>(
    { ...TUITION_TERMS_SORT_CONFIG, isActive: authLoaded && hasAccess && subTab === 'terms' },
    useCallback(
      (next: TableSortState<TuitionTermsSortKey>) => {
        loadTerms(next.page, { sort: next.sort, order: next.order }, { skipSummary: true });
      },
      [loadTerms]
    )
  );
  sortCtrlRef.current = sortCtrl;

  // Fire initial terms & summary queries ONLY after authLoaded === true and user has access
  useEffect(() => {
    if (!authLoaded || !hasAccess || subTab !== 'terms') return;
    loadTerms(sortCtrl.page, { sort: sortCtrl.sort, order: sortCtrl.order });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoaded, hasAccess, subTab]);

  const handleSelectSubTab = (next: TuitionSubTab) => {
    if (next === 'audit' && !canSeeAuditLog) return;
    if (next === 'suggestions' && !canSeeSuggestions) return;
    setSubTab(next);
    syncSubTabUrl(next);
  };

  const handleResetFilters = () => {
    setSearch('');
    setSettlement('');
    setStatusFilter('');
    setOverdueOnly(false);
    setDueFrom('');
    setDueTo('');
    loadTerms(1, {
      search: '',
      settlement: '',
      status: '',
      overdue: false,
      due_from: '',
      due_to: '',
    });
  };

  const handleExport = async (format: 'xlsx' | 'csv') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      const filters = buildCurrentFilters();
      const { blob, filename } = await API.exportTuitionTerms(format, filters);
      triggerBlobDownload(blob, filename);
      showToast('فایل خروجی شهریه با موفقیت دانلود شد', 'success');
    } catch (err) {
      showToast(translateTuitionError(err, 'خطا در تهیه خروجی شهریه'), 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const hasActiveFilters = Boolean(
    search.trim() || settlement || statusFilter || overdueOnly || dueFrom || dueTo
  );

  const handlePrintReceipt = (receipt: TuitionPaymentReceipt) => {
    setPrintPayload({ type: 'receipt', receipt });
  };

  // Gate 1: Wait until authLoaded === true before firing any financial query or revealing content
  if (!authLoaded) {
    return (
      <div id="page-tuition" className="space-y-4">
        <div className="h-9 w-56 rounded-xl bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-slate-200/80 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-slate-200/70 animate-pulse" />
      </div>
    );
  }

  // Gate 2: Access restricted to admin & supporter
  if (!hasAccess) {
    return (
      <div
        id="page-tuition"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center space-y-3"
      >
        <div className="w-16 h-16 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <Lock className="w-8 h-8" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-extrabold text-slate-800">عدم دسترسی به بخش مدیریت شهریه</h2>
        <p className="text-xs text-slate-500">
          مشاهده و مدیریت امور شهریه فقط برای مدیر سیستم و پشتیبان‌ها مجاز است.
        </p>
      </div>
    );
  }

  const columns: Column<TuitionTerm>[] = [
    {
      key: 'student_name',
      header: 'دانش‌آموز',
      sortKey: 'student_name',
      priority: 'primary',
      cellClassName: 'min-w-0 whitespace-normal break-words',
      cell: (t) => (
        <div className="min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setStatementStudent(t.student);
            }}
            className="font-bold text-slate-800 hover:text-[#445D84] hover:underline text-right cursor-pointer"
          >
            {t.student.name}
          </button>
          {t.student.phone && (
            <div className="text-[11px] text-slate-400 tabular-nums mt-0.5" dir="ltr">
              {toPersianDigits(t.student.phone)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'course',
      header: 'دوره / ترم',
      priority: 'secondary',
      cellClassName: 'min-w-0 whitespace-normal break-words',
      cell: (t) => (
        <div>
          <div className="font-semibold text-slate-700">{t.course.name}</div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            ترم {toPersianDigits(t.term_number)} ({toPersianDigits(formatGregorianToJalali(t.start_date))} تا{' '}
            {toPersianDigits(formatGregorianToJalali(t.end_date))})
          </div>
        </div>
      ),
    },
    {
      key: 'due_date',
      header: 'سررسید',
      sortKey: 'due_date',
      priority: 'secondary',
      headerClassName: 'w-28 text-center',
      cellClassName: 'w-28 text-center tabular-nums text-xs',
      cell: (t) => (
        <span className={t.is_overdue ? 'font-extrabold text-red-600' : 'text-slate-700 font-medium'}>
          {toPersianDigits(formatGregorianToJalali(t.due_date))}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'مبلغ',
      sortKey: 'amount',
      priority: 'desktop-only',
      headerClassName: 'hidden lg:table-cell w-32 text-center',
      cellClassName: 'hidden lg:table-cell w-32 text-center tabular-nums text-xs font-bold text-slate-800',
      cell: (t) => formatToman(t.amount),
    },
    {
      key: 'paid_total',
      header: 'پرداخت‌شده',
      priority: 'desktop-only',
      headerClassName: 'hidden xl:table-cell w-32 text-center',
      cellClassName: 'hidden xl:table-cell w-32 text-center tabular-nums text-xs font-semibold text-emerald-700',
      cell: (t) => formatToman(t.paid_total),
    },
    {
      key: 'remaining',
      header: 'مانده',
      sortKey: 'remaining',
      priority: 'secondary',
      headerClassName: 'w-32 text-center',
      cellClassName: 'w-32 text-center tabular-nums text-xs font-extrabold',
      cell: (t) => (
        <span className={t.remaining > 0 ? 'text-red-600' : 'text-emerald-700'}>
          {formatToman(t.remaining)}
        </span>
      ),
    },
    {
      key: 'settlement',
      header: 'وضعیت',
      priority: 'secondary',
      headerClassName: 'w-36 text-center',
      cellClassName: 'w-36 text-center',
      cell: (t) => (
        <TuitionSettlementBadge
          settlement={t.settlement}
          isOverdue={t.is_overdue}
          status={t.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'عملیات',
      priority: 'secondary',
      isAction: true,
      headerClassName: 'w-52 text-center',
      cellClassName: 'w-52 shrink-0 text-center',
      cell: (t) => (
        <div className="flex flex-wrap items-center justify-center gap-1">
          {t.status !== 'cancelled' && t.remaining > 0 && (
            <ActionButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setPaymentTerm(t);
              }}
              icon={<Banknote className="w-3.5 h-3.5" />}
              className="rounded-lg text-emerald-700 hover:bg-emerald-50 font-bold text-xs"
            >
              پرداخت
            </ActionButton>
          )}
          <ActionButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setDetailsTermId(t.id);
            }}
            icon={<Eye className="w-3.5 h-3.5" />}
            className="rounded-lg text-blue-600 hover:bg-blue-50 font-medium text-xs"
          >
            جزئیات
          </ActionButton>
          <ActionButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setStatementStudent(t.student);
            }}
            icon={<FileText className="w-3.5 h-3.5" />}
            className="rounded-lg text-[#445D84] hover:bg-slate-100 font-medium text-xs"
            title="صورت‌حساب کامل دانش‌آموز"
          >
            صورت‌حساب
          </ActionButton>
        </div>
      ),
    },
  ];

  return (
    <div id="page-tuition" className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="no-print flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#445D84] flex items-center gap-2">
            <Wallet className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>مدیریت شهریه و پرداخت‌ها</span>
          </h1>

          <div
            role="tablist"
            aria-label="بخش‌های مدیریت شهریه"
            className="inline-flex flex-wrap items-center p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'terms'}
              onClick={() => handleSelectSubTab('terms')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                subTab === 'terms'
                  ? 'bg-[#445D84] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ترم‌های شهریه</span>
            </button>
            {canSeeSuggestions && (
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'suggestions'}
                onClick={() => handleSelectSubTab('suggestions')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  subTab === 'suggestions'
                    ? 'bg-[#445D84] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تخصیص ترم جدید</span>
              </button>
            )}
            {canSeeAuditLog && (
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'audit'}
                onClick={() => handleSelectSubTab('audit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  subTab === 'audit'
                    ? 'bg-[#445D84] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>لاگ ممیزی</span>
              </button>
            )}
          </div>
        </div>

        {subTab === 'terms' && (
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              loading={exportingFormat === 'xlsx'}
              disabled={exportingFormat !== null}
              onClick={() => handleExport('xlsx')}
              icon={<Download className="w-4 h-4" />}
            >
              خروجی اکسل
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              loading={exportingFormat === 'csv'}
              disabled={exportingFormat !== null}
              onClick={() => handleExport('csv')}
              icon={<Download className="w-4 h-4" />}
            >
              CSV
            </ActionButton>
          </div>
        )}
      </div>

      {/* Sub-tab 1: Terms Management */}
      {subTab === 'terms' && (
        <div className="space-y-4">
          {/* Summary KPI Cards (from GET /tuition/summary across all matching terms) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4">
              <div className="text-xs font-semibold text-slate-500 flex items-center justify-between gap-2">
                <span>جمع کل مطالبات</span>
                <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                  {summaryLoading || !summary ? '—' : `${toPersianDigits(summary.terms_count)} ترم`}
                </span>
              </div>
              <div className="text-base sm:text-lg font-extrabold text-[#344868] mt-1.5 tabular-nums">
                {summaryLoading || !summary ? '—' : formatToman(summary.amount_total)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-xs p-4">
              <div className="text-xs font-semibold text-emerald-700">جمع کل پرداخت‌شده</div>
              <div className="text-base sm:text-lg font-extrabold text-emerald-700 mt-1.5 tabular-nums">
                {summaryLoading || !summary ? '—' : formatToman(summary.paid_total)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-red-200/80 shadow-xs p-4">
              <div className="text-xs font-semibold text-red-700">جمع کل مانده</div>
              <div className="text-base sm:text-lg font-extrabold text-red-600 mt-1.5 tabular-nums">
                {summaryLoading || !summary ? '—' : formatToman(summary.remaining_total)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-amber-200/80 shadow-xs p-4">
              <div className="text-xs font-semibold text-amber-800 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-red-500" aria-hidden="true" />
                <span>تعداد ترم معوق</span>
              </div>
              <div className="text-base sm:text-lg font-extrabold text-red-600 mt-1.5 tabular-nums">
                {summaryLoading || !summary ? '—' : `${toPersianDigits(summary.overdue_count)} مورد`}
              </div>
            </div>
          </div>

          {/* Filters Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-end">
              <div>
                <label
                  htmlFor="tuitionSearchInput"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  جستجو (نام دانش‌آموز، تلفن یا دوره):
                </label>
                <div className="relative">
                  <input
                    id="tuitionSearchInput"
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadTerms(1);
                    }}
                    placeholder="جستجو..."
                    className={getFieldClass(false, 'py-2 text-xs pl-8')}
                  />
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="tuitionSettlementFilter"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  وضعیت تسویه:
                </label>
                <select
                  id="tuitionSettlementFilter"
                  value={settlement}
                  onChange={(e) => {
                    const val = e.target.value as TuitionSettlement | '';
                    setSettlement(val);
                    loadTerms(1, { settlement: val });
                  }}
                  className={getFieldClass(false, 'py-2 text-xs')}
                >
                  <option value="">همه وضعیت‌ها</option>
                  {(['unpaid', 'partial', 'paid', 'exempt'] as TuitionSettlement[]).map((s) => (
                    <option key={s} value={s}>
                      {TUITION_SETTLEMENT_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="tuitionStatusFilter"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  وضعیت ترم:
                </label>
                <select
                  id="tuitionStatusFilter"
                  value={statusFilter}
                  onChange={(e) => {
                    const val = e.target.value as TuitionTermStatus | '';
                    setStatusFilter(val);
                    loadTerms(1, { status: val });
                  }}
                  className={getFieldClass(false, 'py-2 text-xs')}
                >
                  <option value="">همه</option>
                  {(['open', 'closed', 'cancelled'] as TuitionTermStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {TUITION_TERM_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-red-700 cursor-pointer select-none bg-red-50/70 border border-red-200 rounded-xl px-3 py-2 w-full">
                  <input
                    type="checkbox"
                    checked={overdueOnly}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setOverdueOnly(next);
                      loadTerms(1, { overdue: next });
                    }}
                    className="rounded border-red-300 text-red-600 focus:ring-red-500"
                  />
                  <span>فقط ترم‌های معوق</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  سررسید از تاریخ (شمسی):
                </label>
                <JalaliDatePicker
                  value={dueFrom}
                  clearable
                  placeholder="همه"
                  onChange={(iso) => {
                    setDueFrom(iso);
                    loadTerms(1, { due_from: iso });
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  سررسید تا تاریخ (شمسی):
                </label>
                <JalaliDatePicker
                  value={dueTo}
                  clearable
                  placeholder="همه"
                  onChange={(iso) => {
                    setDueTo(iso);
                    loadTerms(1, { due_to: iso });
                  }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="text-xs text-slate-500 tabular-nums">
                مجموع ترم‌های یافت‌شده:{' '}
                <strong className="text-slate-700">{toPersianDigits(totalRecords)}</strong> ترم
              </div>
              <div className="flex items-center gap-2">
                {hasActiveFilters && (
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                    icon={<X className="w-3.5 h-3.5" />}
                  >
                    پاک کردن فیلترها
                  </ActionButton>
                )}
                <ActionButton
                  type="button"
                  size="sm"
                  loading={loading}
                  loadingText="در حال جستجو..."
                  onClick={() => loadTerms(1)}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  اعمال فیلتر و بروزرسانی
                </ActionButton>
              </div>
            </div>
          </div>

          {/* Terms DataTable */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : (
              <DataTable<TuitionTerm>
                tableAriaLabel="جدول ترم‌های شهریه"
                data={terms}
                rowKey={(t) => t.id}
                sortController={sortCtrl}
                onRowClick={(t) => setDetailsTermId(t.id)}
                columns={columns}
                emptyState={
                  <div className="p-12 text-center space-y-2">
                    <Wallet className="w-10 h-10 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-600">
                      ترم شهریه‌ای مطابق فیلترهای انتخاب‌شده یافت نشد.
                    </p>
                  </div>
                }
                mobileCardRender={(t) => (
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-slate-800">{t.student.name}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {t.course.name} · ترم {toPersianDigits(t.term_number)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          سررسید: {toPersianDigits(formatGregorianToJalali(t.due_date))}
                        </div>
                      </div>
                      <TuitionSettlementBadge
                        settlement={t.settlement}
                        isOverdue={t.is_overdue}
                        status={t.status}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[11px] bg-slate-50 rounded-xl p-2 text-center tabular-nums">
                      <div>
                        <div className="text-slate-400">مبلغ</div>
                        <div className="font-bold text-slate-800">{formatToman(t.amount)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">پرداخت</div>
                        <div className="font-bold text-emerald-700">{formatToman(t.paid_total)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">مانده</div>
                        <div className="font-extrabold text-red-600">{formatToman(t.remaining)}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      {t.status !== 'cancelled' && t.remaining > 0 && (
                        <ActionButton
                          type="button"
                          variant="emerald"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPaymentTerm(t);
                          }}
                          icon={<Banknote className="w-3.5 h-3.5" />}
                        >
                          ثبت پرداخت
                        </ActionButton>
                      )}
                      <ActionButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailsTermId(t.id);
                        }}
                        icon={<Eye className="w-3.5 h-3.5" />}
                      >
                        جزئیات
                      </ActionButton>
                    </div>
                  </div>
                )}
              />
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs">
                <span className="text-slate-500 tabular-nums">
                  صفحه {toPersianDigits(page)} از {toPersianDigits(totalPages)}
                </span>
                <div className="flex items-center gap-1.5">
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => loadTerms(page - 1, undefined, { skipSummary: true })}
                    icon={<ChevronRight className="w-3.5 h-3.5" />}
                  >
                    قبلی
                  </ActionButton>
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages || loading}
                    onClick={() => loadTerms(page + 1, undefined, { skipSummary: true })}
                  >
                    <span>بعدی</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </ActionButton>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Term Suggestions & Bulk Create */}
      {subTab === 'suggestions' && canSeeSuggestions && (
        <TuitionSuggestionsTab
          isAdmin={isAdmin}
          onBulkCreated={() => loadTerms(1)}
          showToast={showToast}
        />
      )}

      {/* Sub-tab 3: Admin-only Audit Log */}
      {subTab === 'audit' && canSeeAuditLog && <TuitionAuditLogTab showToast={showToast} />}

      {/* Modals */}
      <TuitionRecordPaymentModal
        isOpen={Boolean(paymentTerm)}
        term={paymentTerm}
        onClose={() => setPaymentTerm(null)}
        onSuccess={async () => {
          setDetailsRefreshKey((k) => k + 1);
          await loadTerms(page);
        }}
        showToast={showToast}
      />

      <TuitionTermDetailsModal
        isOpen={Boolean(detailsTermId)}
        termId={detailsTermId}
        userRole={userRole}
        refreshKey={detailsRefreshKey}
        onClose={() => setDetailsTermId(null)}
        onOpenRecordPayment={(t) => setPaymentTerm(t)}
        onPrintReceipt={handlePrintReceipt}
        onChanged={async () => {
          await loadTerms(page);
        }}
        showToast={showToast}
      />

      <StudentTuitionStatementModal
        student={statementStudent}
        isOpen={Boolean(statementStudent)}
        userRole={userRole}
        onClose={() => setStatementStudent(null)}
        onChanged={async () => {
          await loadTerms(page);
        }}
        showToast={showToast}
      />

      <TuitionPrintSheet payload={printPayload} />
    </div>
  );
};
