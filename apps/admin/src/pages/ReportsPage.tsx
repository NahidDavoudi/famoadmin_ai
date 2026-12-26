import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Clock3, Check, Search } from 'lucide-react';
import API from '../lib/api';
import { validateReportDateFilter, type FieldErrors } from '../lib/form-validation';
import type { ReportDayStat, ToastType } from '../types';
import { DailyReportsAreaChart } from '../components/Charts';
import { FieldError, FilterBar, formatGregorianToJalali, getTodayGregorianIso, JalaliDatePicker, toPersianDigits, useHasOuterTabGroup } from '@famo/ui';

interface ReportsPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ showToast }) => {
  const [reports, setReports] = useState<ReportDayStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [dateFrom, setDateFrom] = useState(() => {
    const today = getTodayGregorianIso();
    return `${today.slice(0, 8)}01`;
  });
  const [dateTo, setDateTo] = useState(() => getTodayGregorianIso());
  const [errors, setErrors] = useState<FieldErrors<'dateFrom' | 'dateTo'>>({});

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.getReportsStats(dateFrom, dateTo);
      setReports(res.data?.stats || []);
    } catch {
      showToast('خطا در بارگذاری گزارش‌ها', 'error');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleFilterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (filtering) return;

    const validationErrors = validateReportDateFilter({ dateFrom, dateTo });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      showToast('لطفاً بازه تاریخ را به درستی وارد کنید', 'error');
      return;
    }

    setFiltering(true);
    try {
      await loadReports();
    } finally {
      setFiltering(false);
    }
  };

  const totalReplied = reports.reduce((sum, r) => sum + Number(r.replied || 0), 0);
  const totalPending = reports.reduce((sum, r) => sum + Number(r.pending || 0), 0);
  const totalAll = totalReplied + totalPending;
  const hasOuterGroupHeader = useHasOuterTabGroup();

  return (
    <div id="page-reports" className="space-y-5">
      {!hasOuterGroupHeader && (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <h1 className="text-xl md:text-2xl font-bold text-primary">تحلیل گزارش‌ها</h1>
        </div>
      )}

      {/* Unified Filter Bar (Date range inside Filter Modal) */}
      <FilterBar
        activeCount={dateFrom || dateTo ? 1 : 0}
        modalTitle="فیلتر بازه تاریخ گزارش‌ها"
        filterButtonAriaLabel="انتخاب بازه تاریخ گزارش‌ها"
        showFilterLabel
        filterLabel="بازه تاریخ"
        loading={filtering}
        onApply={() => {
          const vErrors = validateReportDateFilter({ dateFrom, dateTo });
          setErrors(vErrors);
          if (Object.keys(vErrors).length > 0) return;
          setFiltering(true);
          void loadReports().finally(() => setFiltering(false));
        }}
        startSlot={
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 tabular-nums px-1.5">
            <span className="font-semibold text-slate-800">بازه گزارش:</span>
            <span>{toPersianDigits(formatGregorianToJalali(dateFrom))}</span>
            <span className="text-slate-400">تا</span>
            <span>{toPersianDigits(formatGregorianToJalali(dateTo))}</span>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="reportDateFrom" className="block text-xs font-semibold text-slate-700 mb-1.5">
              از تاریخ
            </label>
            <JalaliDatePicker
              id="reportDateFrom"
              value={dateFrom}
              onChange={(val) => {
                setDateFrom(val);
                if (errors.dateFrom) setErrors((prev) => ({ ...prev, dateFrom: undefined }));
              }}
            />
            <FieldError message={errors.dateFrom} />
          </div>
          <div>
            <label htmlFor="reportDateTo" className="block text-xs font-semibold text-slate-700 mb-1.5">
              تا تاریخ
            </label>
            <JalaliDatePicker
              id="reportDateTo"
              value={dateTo}
              onChange={(val) => {
                setDateTo(val);
                if (errors.dateTo) setErrors((prev) => ({ ...prev, dateTo: undefined }));
              }}
            />
            <FieldError message={errors.dateTo} />
          </div>
        </div>
      </FilterBar>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <div id="report-total" className="text-2xl font-bold text-primary tabular-nums">
              {totalAll}
            </div>
            <div className="text-xs text-slate-500 mt-1">کل گزارش‌ها</div>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
            <Clock3 className="w-6 h-6" />
          </div>
          <div>
            <div id="report-pending" className="text-2xl font-bold text-amber-600 tabular-nums">
              {totalPending}
            </div>
            <div className="text-xs text-slate-500 mt-1">در انتظار پاسخ</div>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Check className="w-6 h-6" />
          </div>
          <div>
            <div id="report-replied" className="text-2xl font-bold text-emerald-600 tabular-nums">
              {totalReplied}
            </div>
            <div className="text-xs text-slate-500 mt-1">پاسخ داده شده</div>
          </div>
        </div>
      </div>

      {/* Daily Trend Chart */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
        <h2 className="flex items-center gap-2 text-base font-bold text-primary mb-4">
          <BarChart3 className="w-5 h-5 text-primary" aria-hidden="true" />
          <span>روند روزانه گزارش‌ها</span>
        </h2>
        <div id="reportsChart">
          {loading ? (
            <div className="h-[260px] rounded-xl bg-slate-100 animate-pulse" />
          ) : (
            <DailyReportsAreaChart data={reports} />
          )}
        </div>
      </div>
    </div>
  );
};
