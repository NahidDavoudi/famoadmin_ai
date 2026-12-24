import { useFeatureApi } from '@famo/feature-core';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { computeTuitionTermEndDate, formatToman } from '@famo/feature-core';
import {
  formatSuggestionDebtWarning,
  suggestionToDraftRow,
  translateTuitionError,
  validateSuggestionDraftRows,
  type SuggestionDraftRow,
} from '../lib/tuition';
import type { ToastType, TuitionBulkCreateResult } from '@famo/feature-core';
import { ActionButton, FieldError, getFieldClass, MoneyInput, JalaliDatePicker } from '@famo/ui';

interface TuitionSuggestionsTabProps {
  isAdmin: boolean;
  onBulkCreated: () => void | Promise<void>;
  showToast: (message: string, type?: ToastType) => void;
}

export const TuitionSuggestionsTab: React.FC<TuitionSuggestionsTabProps> = ({
  isAdmin,
  onBulkCreated,
  showToast,
}) => {
  const API = useFeatureApi();
  const [withinDays, setWithinDays] = useState<number>(7);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [rows, setRows] = useState<SuggestionDraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rowErrors, setRowErrors] = useState<
    Record<number, { amount?: string; start_date?: string; reason?: string }>
  >({});
  const [lastResult, setLastResult] = useState<TuitionBulkCreateResult | null>(null);

  const loadSuggestions = useCallback(
    async (targetPage = 1, targetDays = withinDays, targetSearch = appliedSearch) => {
      setLoading(true);
      setRowErrors({});
      try {
        const res = await API.getTuitionTermSuggestions({
          within_days: targetDays,
          search: targetSearch || undefined,
          page: targetPage,
          per_page: 50,
        });
        const list = (res.data || []).map(suggestionToDraftRow);
        setRows(list);
        setPage(res.pagination?.page || targetPage);
        setTotalPages(Math.max(1, res.pagination?.total_pages || 1));
        setTotalCount(res.pagination?.total ?? list.length);
      } catch (err) {
        showToast(translateTuitionError(err, 'خطا در دریافت پیشنهادهای ترم جدید'), 'error');
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [withinDays, appliedSearch, showToast]
  );

  useEffect(() => {
    loadSuggestions(1, withinDays, appliedSearch);
  }, [withinDays, appliedSearch, loadSuggestions]);

  const updateRow = (
    subscriptionId: number,
    patch: Partial<Pick<SuggestionDraftRow, 'amount' | 'start_date' | 'due_date' | 'reason'>>
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.subscription_id === subscriptionId ? { ...row, ...patch } : row))
    );
    setRowErrors((prev) => {
      if (!prev[subscriptionId]) return prev;
      const next = { ...prev };
      delete next[subscriptionId];
      return next;
    });
  };

  const removeRow = (subscriptionId: number) => {
    setRows((prev) => prev.filter((r) => r.subscription_id !== subscriptionId));
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[subscriptionId];
      return next;
    });
  };

  const handleBulkSubmit = async () => {
    if (!isAdmin || submitting || rows.length === 0) return;
    const { errorsBySubId, items, isValid } = validateSuggestionDraftRows(rows);
    if (!isValid) {
      setRowErrors(errorsBySubId);
      showToast('لطفاً خطاهای مشخص‌شده در جدول را برطرف کنید', 'warning');
      return;
    }

    setRowErrors({});
    setSubmitting(true);
    try {
      const res = await API.bulkCreateTuitionTerms(items);
      setLastResult(res.data);
      const createdCount = res.data.created.length;
      const skippedCount = res.data.skipped.length;
      showToast(
        `${toPersianDigits(createdCount)} ترم جدید ساخته شد${
          skippedCount > 0 ? ` و ${toPersianDigits(skippedCount)} مورد تکراری رد شد` : ''
        }`,
        createdCount > 0 ? 'success' : 'info'
      );
      await onBulkCreated();
      await loadSuggestions(1, withinDays, appliedSearch);
    } catch (err) {
      showToast(translateTuitionError(err, 'خطا در ساخت گروهی ترم‌ها'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const totalDraftAmount = rows.reduce((sum, r) => sum + (r.amount ?? 0), 0);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0">
          <div>
            <label
              htmlFor="tuitionSuggestionsWithinDays"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              بازه پیشنهاد (روزهای آینده):
            </label>
            <select
              id="tuitionSuggestionsWithinDays"
              value={withinDays}
              onChange={(e) => setWithinDays(Number(e.target.value))}
              className="px-3 py-2 border-2 border-slate-200 rounded-xl text-xs bg-white text-slate-700 font-bold focus:outline-none focus:border-primary"
            >
              <option value={3}>تا ۳ روز آینده</option>
              <option value={7}>تا ۷ روز آینده (پیش‌فرض)</option>
              <option value={14}>تا ۱۴ روز آینده</option>
              <option value={30}>تا ۳۰ روز آینده</option>
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSearch(search.trim());
            }}
            className="flex items-end gap-2 flex-1 min-w-[200px] max-w-sm"
          >
            <div className="flex-1 min-w-0">
              <label
                htmlFor="tuitionSuggestionsSearch"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                جستجو (نام دانش‌آموز یا دوره):
              </label>
              <input
                id="tuitionSuggestionsSearch"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو..."
                className={getFieldClass(false, 'py-2 text-xs')}
              />
            </div>
            <ActionButton
              type="submit"
              variant="secondary"
              size="sm"
              icon={<Search className="w-3.5 h-3.5" />}
              className="py-2.5"
            >
              جستجو
            </ActionButton>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => loadSuggestions(page, withinDays, appliedSearch)}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            بروزرسانی
          </ActionButton>
          {isAdmin && (
            <ActionButton
              type="button"
              variant="emerald"
              size="sm"
              loading={submitting}
              loadingText="در حال ساخت ترم‌ها..."
              disabled={loading || rows.length === 0}
              onClick={handleBulkSubmit}
              icon={<PlusCircle className="w-4 h-4" />}
              className="px-4 py-2"
            >
              <span>تأیید و ساخت ({toPersianDigits(rows.length)} ترم)</span>
            </ActionButton>
          )}
        </div>
      </div>

      {/* Bulk Creation Outcome Summary */}
      {lastResult && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>نتیجه آخرین عملیات ساخت گروهی ترم</span>
            </div>
            <button
              type="button"
              onClick={() => setLastResult(null)}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              بستن
            </button>
          </div>
          <div className="text-xs text-emerald-900 flex flex-wrap gap-4 tabular-nums">
            <span>
              ساخته‌شده: <strong>{toPersianDigits(lastResult.created.length)}</strong> ترم
            </span>
            <span>
              ردشده (تکراری): <strong>{toPersianDigits(lastResult.skipped.length)}</strong> مورد
            </span>
          </div>
          {lastResult.skipped.length > 0 && (
            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              موارد ردشده:{' '}
              {lastResult.skipped
                .map(
                  (s) =>
                    `اشتراک #${toPersianDigits(s.subscription_id)} (ترم ${toPersianDigits(s.term_number)})`
                )
                .join('، ')}
            </div>
          )}
        </div>
      )}

      {/* Editable Suggestions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">
              پیشنهاد ترم جدیدی برای این بازه وجود ندارد
            </p>
            <p className="text-xs text-slate-500">
              تمام اشتراک‌های فعال در این بازه دارای ترم جاری هستند یا می‌توانید بازه روزهای آینده را افزایش دهید.
            </p>
          </div>
        ) : (
          <>
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
              <span>
                تعداد ردیف آماده ساخت: <strong className="text-slate-800">{toPersianDigits(rows.length)}</strong> از{' '}
                {toPersianDigits(totalCount)} پیشنهاد
              </span>
              <span>
                جمع مبلغ ردیف‌های فعلی: <strong className="text-primary-700">{formatToman(totalDraftAmount)}</strong>
              </span>
            </div>

            {/* Mobile Editable Suggestion Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {rows.map((row) => {
                const err = rowErrors[row.subscription_id];
                const endIso = computeTuitionTermEndDate(row.start_date);
                const amountDiffers =
                  row.amount !== null && row.amount !== row.defaultAmount;
                const debtWarning = formatSuggestionDebtWarning(
                  row.student_total_remaining,
                  row.previous_term?.remaining
                );

                return (
                  <div key={row.subscription_id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="font-extrabold text-sm text-slate-800">{row.student.name}</div>
                        <div className="text-slate-500">{row.course.name}</div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 font-extrabold text-slate-700 tabular-nums">
                            ترم {toPersianDigits(row.term_number)}
                          </span>
                          {!row.previous_term && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
                              اولین ترم اشتراک
                            </span>
                          )}
                        </div>
                        {debtWarning && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold tabular-nums">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{debtWarning}</span>
                          </div>
                        )}
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => removeRow(row.subscription_id)}
                          title="حذف این ردیف از لیست ساخت"
                          aria-label={`حذف پیشنهاد ${row.student.name}`}
                          className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600">
                        تاریخ شروع (پایان ۲۸ روزه)
                      </label>
                      <JalaliDatePicker
                        value={row.start_date}
                        disabled={!isAdmin || submitting}
                        hasError={Boolean(err?.start_date)}
                        onChange={(iso) => updateRow(row.subscription_id, { start_date: iso })}
                      />
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        پایان: <strong>{toPersianDigits(formatGregorianToJalali(endIso))}</strong>
                      </div>
                      <FieldError message={err?.start_date} />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600">مبلغ ترم</label>
                      <MoneyInput
                        value={row.amount}
                        disabled={!isAdmin || submitting}
                        onChange={(val) => updateRow(row.subscription_id, { amount: val })}
                        error={err?.amount}
                        inputClassName="py-2 text-xs"
                      />
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        پیش‌فرض: {formatToman(row.defaultAmount)}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600">علت تغییر مبلغ</label>
                      <input
                        type="text"
                        disabled={!isAdmin || submitting}
                        value={row.reason}
                        onChange={(e) =>
                          updateRow(row.subscription_id, { reason: e.target.value })
                        }
                        placeholder={
                          amountDiffers
                            ? 'اجباری (علت تفاوت با شهریه پیش‌فرض)...'
                            : 'اختیاری'
                        }
                        className={getFieldClass(
                          Boolean(err?.reason),
                          `py-2 text-xs ${
                            amountDiffers && !row.reason.trim()
                              ? 'border-amber-400 bg-amber-50/40'
                              : ''
                          }`
                        )}
                      />
                      <FieldError message={err?.reason} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-3 px-3">دانش‌آموز / دوره</th>
                    <th className="py-3 px-3 text-center w-24">شماره ترم</th>
                    <th className="py-3 px-3 min-w-[230px]">تاریخ شروع (پایان ۲۸ روزه)</th>
                    <th className="py-3 px-3 min-w-[180px]">مبلغ ترم</th>
                    <th className="py-3 px-3 min-w-[200px]">علت تغییر مبلغ</th>
                    {isAdmin && <th className="py-3 px-3 text-center w-16">حذف</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => {
                    const err = rowErrors[row.subscription_id];
                    const endIso = computeTuitionTermEndDate(row.start_date);
                    const amountDiffers =
                      row.amount !== null && row.amount !== row.defaultAmount;
                    const debtWarning = formatSuggestionDebtWarning(
                      row.student_total_remaining,
                      row.previous_term?.remaining
                    );

                    return (
                      <tr key={row.subscription_id} className="align-top hover:bg-slate-50/50">
                        <td className="py-3 px-3 space-y-1">
                          <div className="font-extrabold text-slate-800">{row.student.name}</div>
                          <div className="text-[11px] text-slate-500">{row.course.name}</div>
                          {debtWarning && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold tabular-nums">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{debtWarning}</span>
                            </div>
                          )}
                          {!row.previous_term && (
                            <div className="inline-flex items-center px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
                              اولین ترم اشتراک
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center tabular-nums">
                          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-slate-100 font-extrabold text-slate-700">
                            ترم {toPersianDigits(row.term_number)}
                          </span>
                        </td>

                        <td className="py-3 px-3 space-y-1">
                          <JalaliDatePicker
                            value={row.start_date}
                            disabled={!isAdmin || submitting}
                            hasError={Boolean(err?.start_date)}
                            onChange={(iso) => updateRow(row.subscription_id, { start_date: iso })}
                          />
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            پایان: <strong>{toPersianDigits(formatGregorianToJalali(endIso))}</strong>
                          </div>
                          <FieldError message={err?.start_date} />
                        </td>

                        <td className="py-3 px-3 space-y-1">
                          <MoneyInput
                            value={row.amount}
                            disabled={!isAdmin || submitting}
                            onChange={(val) => updateRow(row.subscription_id, { amount: val })}
                            error={err?.amount}
                            inputClassName="py-2 text-xs"
                          />
                          <div className="text-[10.5px] text-slate-400 tabular-nums">
                            پیش‌فرض: {formatToman(row.defaultAmount)}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <input
                            type="text"
                            disabled={!isAdmin || submitting}
                            value={row.reason}
                            onChange={(e) =>
                              updateRow(row.subscription_id, { reason: e.target.value })
                            }
                            placeholder={
                              amountDiffers
                                ? 'اجباری (علت تفاوت با شهریه پیش‌فرض)...'
                                : 'اختیاری'
                            }
                            className={getFieldClass(
                              Boolean(err?.reason),
                              `py-2 text-xs ${
                                amountDiffers && !row.reason.trim()
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : ''
                              }`
                            )}
                          />
                          <FieldError message={err?.reason} />
                        </td>

                        {isAdmin && (
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => removeRow(row.subscription_id)}
                              title="حذف این ردیف از لیست ساخت"
                              aria-label={`حذف پیشنهاد ${row.student.name}`}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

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
                    onClick={() => loadSuggestions(page - 1, withinDays, appliedSearch)}
                    icon={<ChevronRight className="w-3.5 h-3.5" />}
                    className="min-h-11 md:min-h-0"
                  >
                    قبلی
                  </ActionButton>
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages || loading}
                    onClick={() => loadSuggestions(page + 1, withinDays, appliedSearch)}
                    className="min-h-11 md:min-h-0"
                  >
                    <span>بعدی</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </ActionButton>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
