import { useFeatureApi } from '@famo/feature-core';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Check,
  Minus,
  Printer,
  RefreshCw,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { formatGregorianToJalali, getTodayGregorianIso, toPersianDigits } from '@famo/ui';
import {
  buildWeeklyRankingGroups,
  formatGradePersianWord,
  formatIranianWeekLabel,
  formatRankingPercentage,
  getIranianWeekRange,
  groupExamDatesIntoWeeks,
  mergeWeeklyRankingGroups,
  shiftIsoDateByDays,
  type StudentDirectoryEntry,
  type WeeklyRankingGroup,
} from '../lib/weekly-ranking';
import type { ExamDateSummary, ExamListItem, ToastType } from '@famo/feature-core';
import { ActionButton, FilterBar, JalaliDatePicker, type ActiveFilterChip } from '@famo/ui';

interface WeeklyRankingViewProps {
  examDates: ExamDateSummary[];
  studentDirectory: Map<number, StudentDirectoryEntry>;
  initialWeekDate?: string | null;
  onWeekDateChange?: (weekStart: string) => void;
  showToast: (message: string, type?: ToastType) => void;
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return 'bg-amber-100 text-amber-900 border-amber-300';
  }
  if (rank === 2) {
    return 'bg-slate-200/80 text-slate-800 border-slate-300';
  }
  if (rank === 3) {
    return 'bg-orange-100 text-orange-900 border-orange-300';
  }
  return 'bg-slate-50 text-slate-700 border-slate-200';
}

export const WeeklyRankingView: React.FC<WeeklyRankingViewProps> = ({
  examDates,
  studentDirectory,
  initialWeekDate,
  onWeekDateChange,
  showToast,
}) => {
  const API = useFeatureApi();
  const weekOptions = useMemo(() => groupExamDatesIntoWeeks(examDates), [examDates]);

  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() => {
    if (initialWeekDate && /^\d{4}-\d{2}-\d{2}$/.test(initialWeekDate)) {
      return getIranianWeekRange(initialWeekDate).weekStart;
    }
    if (weekOptions.length > 0) {
      return weekOptions[0].weekStart;
    }
    return getIranianWeekRange(getTodayGregorianIso()).weekStart;
  });

  const userPickedWeekRef = useRef(Boolean(initialWeekDate));

  // If initialWeekDate prop updates (e.g. user clicked "رتبه‌بندی این هفته" from an exam date), sync it
  useEffect(() => {
    if (initialWeekDate && /^\d{4}-\d{2}-\d{2}$/.test(initialWeekDate)) {
      const targetStart = getIranianWeekRange(initialWeekDate).weekStart;
      userPickedWeekRef.current = true;
      setSelectedWeekStart(targetStart);
    }
  }, [initialWeekDate]);

  // If examDates load asynchronously and user hasn't explicitly picked a week, snap to latest week with exams
  useEffect(() => {
    if (!userPickedWeekRef.current && weekOptions.length > 0) {
      setSelectedWeekStart(weekOptions[0].weekStart);
    }
  }, [weekOptions]);

  const { weekStart, weekEnd } = useMemo(
    () => getIranianWeekRange(selectedWeekStart),
    [selectedWeekStart]
  );

  const weekLabel = useMemo(
    () => formatIranianWeekLabel(weekStart, weekEnd),
    [weekStart, weekEnd]
  );

  const [rows, setRows] = useState<ExamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterGrade, setFilterGrade] = useState<string>('');
  const [filterField, setFilterField] = useState<string>('');
  const [pageBreakPerGroup, setPageBreakPerGroup] = useState(false);
  const [hidePercentages, setHidePercentages] = useState(false);

  // Merge groups state
  const [mergeMode, setMergeMode] = useState(false);
  const [selectedGroupKeys, setSelectedGroupKeys] = useState<Set<string>>(new Set());
  const [mergedGroups, setMergedGroups] = useState<WeeklyRankingGroup[]>([]);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadWeekRows = useCallback(
    async (startIso: string, endIso: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqId = ++requestSeqRef.current;

      setLoading(true);
      try {
        const fetched = await API.getExamsForDateRange(startIso, endIso, controller.signal);
        if (reqId !== requestSeqRef.current) return;
        setRows(fetched);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || reqId !== requestSeqRef.current) return;
        showToast((err as Error)?.message || 'خطا در بارگذاری نتایج هفته', 'error');
        setRows([]);
      } finally {
        if (reqId === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [showToast]
  );

  useEffect(() => {
    onWeekDateChange?.(weekStart);
    loadWeekRows(weekStart, weekEnd);
    // Reset merge state when week changes
    setMergedGroups([]);
    setMergeMode(false);
    setSelectedGroupKeys(new Set());
    return () => {
      abortRef.current?.abort();
    };
  }, [weekStart, weekEnd, loadWeekRows, onWeekDateChange]);

  const allGroups = useMemo<WeeklyRankingGroup[]>(
    () => buildWeeklyRankingGroups(rows, studentDirectory),
    [rows, studentDirectory]
  );

  const availableGrades = useMemo(() => {
    const grades = new Set<number>();
    for (const g of allGroups) {
      if (!g.isMiddleSchool && g.grade !== null) grades.add(g.grade);
    }
    return Array.from(grades).sort((a, b) => b - a);
  }, [allGroups]);

  const hasMiddleSchoolGroup = useMemo(
    () => allGroups.some((g) => Boolean(g.isMiddleSchool)),
    [allGroups]
  );

  const availableFields = useMemo(() => {
    const fields = new Set<string>();
    for (const g of allGroups) {
      if (g.field) fields.add(g.field);
    }
    return Array.from(fields);
  }, [allGroups]);

  const baseVisibleGroups = useMemo(() => {
    return allGroups.filter((g) => {
      if (filterGrade) {
        if (filterGrade === 'middle_school') {
          if (!g.isMiddleSchool) return false;
        } else if (g.isMiddleSchool || String(g.grade ?? '') !== filterGrade) {
          return false;
        }
      }
      if (filterField && g.field !== filterField) return false;
      return true;
    });
  }, [allGroups, filterGrade, filterField]);

  // Use merged groups if they exist, otherwise use base visible groups
  const visibleGroups = mergedGroups.length > 0 ? mergedGroups : baseVisibleGroups;

  const totalRankedStudents = useMemo(
    () => visibleGroups.reduce((sum, g) => sum + g.students.length, 0),
    [visibleGroups]
  );

  const handleSelectWeekStart = (isoDate: string) => {
    userPickedWeekRef.current = true;
    const range = getIranianWeekRange(isoDate);
    setSelectedWeekStart(range.weekStart);
  };

  const handleShiftWeek = (deltaWeeks: number) => {
    userPickedWeekRef.current = true;
    setSelectedWeekStart((prev) => shiftIsoDateByDays(prev, deltaWeeks * 7));
  };

  const handlePrint = () => {
    if (visibleGroups.length === 0) {
      showToast('نتیجه‌ای برای چاپ در این هفته وجود ندارد', 'warning');
      return;
    }
    window.print();
  };

  // Merge groups logic
  const handleMergeGroups = useCallback(() => {
    if (selectedGroupKeys.size < 2) {
      showToast('حداقل دو گروه را برای ادغام انتخاب کنید', 'warning');
      return;
    }

    const groupsToMerge = visibleGroups.filter((g) => selectedGroupKeys.has(g.key));
    const merged = mergeWeeklyRankingGroups(groupsToMerge);
    if (!merged) return;

    // Create new merged groups list: remove merged groups, add the new merged group
    const remainingGroups = visibleGroups.filter((g) => !selectedGroupKeys.has(g.key));
    const newMergedGroups = [...remainingGroups, merged];

    // Sort: regular groups first (by grade desc, then field order), then merged groups at the end
    newMergedGroups.sort((a, b) => {
      const aIsMerged = a.key.startsWith('merged_');
      const bIsMerged = b.key.startsWith('merged_');
      if (aIsMerged !== bIsMerged) return aIsMerged ? 1 : -1;
      // For non-merged, use original sort logic
      if (!aIsMerged && !bIsMerged) {
        const gradeA = a.isMiddleSchool ? 9 : (a.grade ?? -1);
        const gradeB = b.isMiddleSchool ? 9 : (b.grade ?? -1);
        if (gradeB !== gradeA) return gradeB - gradeA;
        // Field order would need FIELD_ORDER imported, skip for simplicity
        return 0;
      }
      return 0;
    });

    setMergedGroups(newMergedGroups);
    setMergeMode(false);
    setSelectedGroupKeys(new Set());
    showToast(`${groupsToMerge.length} گروه با موفقیت ادغام شدند`, 'success');
  }, [selectedGroupKeys, visibleGroups, showToast]);

  const handleResetMerge = useCallback(() => {
    setMergedGroups([]);
    setMergeMode(false);
    setSelectedGroupKeys(new Set());
    showToast('ادغام گروه‌ها لغو شد', 'info');
  }, [showToast]);

  const toggleGroupSelection = useCallback((groupKey: string) => {
    setSelectedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  }, []);

  const toggleMergeMode = useCallback(() => {
    setMergeMode((prev) => {
      if (!prev) {
        // Entering merge mode - clear any previous selection
        setSelectedGroupKeys(new Set());
      }
      return !prev;
    });
  }, []);

  const hasCurrentWeekInDropdown = weekOptions.some((opt) => opt.weekStart === weekStart);

  return (
    <div id="printable-weekly-ranking" className="w-full max-w-full space-y-5">
      {/* =====================================================================
          1. INTERACTIVE SCREEN VIEW (Hidden during window.print())
         ===================================================================== */}
      <div className="no-print space-y-5">
        {/* Compact Single-row Week Switcher + Filter Modal + Print */}
        {(() => {
          const activeChips: ActiveFilterChip[] = [];
          if (filterGrade) {
            activeChips.push({
              key: 'grade',
              label:
                filterGrade === 'middle_school'
                  ? 'پایه: راهنمایی'
                  : `پایه: ${formatGradePersianWord(Number(filterGrade))}`,
              onRemove: () => setFilterGrade(''),
            });
          }
          if (filterField) {
            activeChips.push({
              key: 'field',
              label: `رشته: ${filterField}`,
              onRemove: () => setFilterField(''),
            });
          }
          if (hidePercentages) {
            activeChips.push({
              key: 'hidePct',
              label: 'بدون درصدها',
              onRemove: () => setHidePercentages(false),
            });
          }
          if (pageBreakPerGroup) {
            activeChips.push({
              key: 'pageBreak',
              label: 'هر گروه در صفحه جدا',
              onRemove: () => setPageBreakPerGroup(false),
            });
          }
          return (
            <div className="space-y-2.5">
              <FilterBar
                activeCount={activeChips.length}
                modalTitle="فیلتر و تنظیمات چاپ رتبه‌بندی"
                filterButtonAriaLabel="باز کردن فیلترها و تنظیمات چاپ رتبه‌بندی"
                onReset={() => {
                  setFilterGrade('');
                  setFilterField('');
                  setHidePercentages(false);
                  setPageBreakPerGroup(false);
                }}
                activeChips={activeChips}
                startSlot={
                  <div className="flex items-center gap-1.5 min-w-0 max-w-full sm:max-w-md">
                    <button
                      type="button"
                      onClick={() => handleShiftWeek(-1)}
                      title="هفته قبل"
                      aria-label="هفته قبل"
                      className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-primary hover:text-primary transition-colors cursor-pointer shrink-0"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <select
                      id="weeklyRankingWeekSelect"
                      aria-label="انتخاب هفته (شنبه تا جمعه)"
                      value={weekStart}
                      onChange={(e) => handleSelectWeekStart(e.target.value)}
                      className="w-full min-w-0 min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm bg-slate-50/60 text-slate-800 font-bold focus:outline-none focus:bg-white focus:border-primary"
                    >
                      {!hasCurrentWeekInDropdown && (
                        <option value={weekStart}>هفته {weekLabel}</option>
                      )}
                      {weekOptions.map((opt) => (
                        <option key={opt.weekStart} value={opt.weekStart}>
                          {opt.label}
                          {opt.totalStudentEntries > 0
                            ? ` (${toPersianDigits(opt.totalStudentEntries)} کارنامه)`
                            : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleShiftWeek(1)}
                      title="هفته بعد"
                      aria-label="هفته بعد"
                      className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-primary hover:text-primary transition-colors cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                }
                endSlot={
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => loadWeekRows(weekStart, weekEnd)}
                      disabled={loading}
                      title="بروزرسانی نتایج هفته"
                      aria-label="بروزرسانی نتایج هفته"
                      className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                    {!mergeMode && visibleGroups.length > 1 && (
                      <ActionButton
                        type="button"
                        variant="secondary"
                        onClick={toggleMergeMode}
                        icon={<Minus className="w-4 h-4" />}
                        className="min-h-[42px] px-3 py-2 text-xs whitespace-nowrap"
                        aria-label="ادغام گروه‌ها"
                      >
                        <span className="hidden md:inline">ادغام</span>
                      </ActionButton>
                    )}
                    {mergeMode && (
                      <>
                        <ActionButton
                          type="button"
                          variant="secondary"
                          onClick={toggleMergeMode}
                          icon={<X className="w-4 h-4" />}
                          className="min-h-[42px] px-3 py-2 text-xs"
                          aria-label="لغو ادغام"
                        >
                          <span>لغو</span>
                        </ActionButton>
                        <ActionButton
                          type="button"
                          disabled={selectedGroupKeys.size < 2}
                          onClick={handleMergeGroups}
                          icon={<Check className="w-4 h-4" />}
                          className="min-h-[42px] px-3 py-2 text-xs bg-primary hover:bg-primary-700 text-white whitespace-nowrap"
                          aria-label="تایید ادغام"
                        >
                          <span>ادغام ({selectedGroupKeys.size})</span>
                        </ActionButton>
                      </>
                    )}
                    <ActionButton
                      type="button"
                      disabled={loading || visibleGroups.length === 0}
                      onClick={handlePrint}
                      icon={<Printer className="w-4 h-4" />}
                      className="min-h-[42px] px-3.5 py-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                      aria-label="چاپ لیست رتبه‌بندی"
                    >
                      <span className="hidden sm:inline">چاپ</span>
                    </ActionButton>
                  </div>
                }
              >
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      انتخاب تاریخ دلخواه از هفته
                    </label>
                    <JalaliDatePicker
                      value={weekStart}
                      onChange={(iso) => handleSelectWeekStart(iso)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        پایه تحصیلی
                      </label>
                      <select
                        aria-label="فیلتر پایه تحصیلی"
                        value={filterGrade}
                        onChange={(e) => setFilterGrade(e.target.value)}
                        className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white text-slate-700 focus:outline-none focus:border-primary"
                      >
                        <option value="">همه پایه‌ها</option>
                        {availableGrades.map((grade) => (
                          <option key={grade} value={String(grade)}>
                            پایه {formatGradePersianWord(grade)}
                          </option>
                        ))}
                        {hasMiddleSchoolGroup && (
                          <option value="middle_school">راهنمایی (هفتم تا نهم)</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        رشته تحصیلی
                      </label>
                      <select
                        aria-label="فیلتر رشته تحصیلی"
                        value={filterField}
                        onChange={(e) => setFilterField(e.target.value)}
                        className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white text-slate-700 focus:outline-none focus:border-primary"
                      >
                        <option value="">همه رشته‌ها</option>
                        {availableFields.map((field) => (
                          <option key={field} value={field}>
                            {field}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                        نمایش درصدها در لیست و چاپ
                      </span>
                      <div
                        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold"
                        role="group"
                        aria-label="حالت نمایش و چاپ درصدها"
                      >
                        <button
                          type="button"
                          onClick={() => setHidePercentages(false)}
                          aria-pressed={!hidePercentages}
                          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                            !hidePercentages
                              ? 'bg-white text-primary-700 shadow-xs'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          با درصدها
                        </button>
                        <button
                          type="button"
                          onClick={() => setHidePercentages(true)}
                          aria-pressed={hidePercentages}
                          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                            hidePercentages
                              ? 'bg-white text-primary-700 shadow-xs'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          بدون درصدها
                        </button>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={pageBreakPerGroup}
                        onChange={(e) => setPageBreakPerGroup(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span>چاپ هر پایه و رشته در صفحه جداگانه</span>
                    </label>
                  </div>
                </div>
              </FilterBar>

              {mergedGroups.length > 0 && !mergeMode && (
                <div className="bg-white rounded-xl border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <RotateCcw className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>
                      حالت ادغام فعال: <strong className="text-slate-800">{mergedGroups.length}</strong> گروه نمایش داده می‌شود
                    </span>
                  </div>
                  <ActionButton
                    type="button"
                    variant="secondary"
                    onClick={handleResetMerge}
                    icon={<RotateCcw className="w-3.5 h-3.5" />}
                    className="px-2.5 py-1.5 text-xs"
                    aria-label="بازگرداندن گروه‌بندی اصلی"
                  >
                    <span>بازگرداندن گروه‌بندی اصلی</span>
                  </ActionButton>
                </div>
              )}
            </div>
          );
        })()}

        {/* Week Summary Banner */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-primary-700">
            <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>هفته {weekLabel}</span>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              ({toPersianDigits(formatGregorianToJalali(weekStart))} تا{' '}
              {toPersianDigits(formatGregorianToJalali(weekEnd))})
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>
                <strong className="text-slate-800">{toPersianDigits(visibleGroups.length)}</strong>{' '}
                گروه پایه و رشته
              </span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>
                <strong className="text-slate-800">{toPersianDigits(totalRankedStudents)}</strong>{' '}
                دانش‌آموز
              </span>
            </span>
          </div>
        </div>

        {/* Content: Loading / Empty / Grouped Ranking Boards */}
        {loading ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3"
              >
                <div className="h-6 w-48 rounded-lg bg-slate-200 animate-pulse" />
                <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ))}
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
              <Award className="w-8 h-8" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-slate-700 mb-1.5">
              نتیجه‌ای برای این هفته یافت نشد
            </h3>
            <p className="text-xs text-slate-500">
              {allGroups.length > 0
                ? 'با فیلترهای انتخاب‌شده گروهی باقی نماند؛ فیلتر پایه یا رشته را پاک کنید.'
                : 'در بازه انتخاب‌شده آزمونی ثبت نشده است. از منوی بالا هفته دیگری را انتخاب کنید.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            {visibleGroups.map((group) => (
              <section
                key={group.key}
                className={`bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden ${
                  mergeMode && selectedGroupKeys.has(group.key)
                    ? 'ring-2 ring-primary bg-primary/5'
                    : ''
                }`}
              >
                <div className="px-4 py-3 bg-primary/5 border-b border-slate-200/80 flex items-center justify-between gap-2">
                  {mergeMode && (
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={selectedGroupKeys.has(group.key)}
                        onChange={() => toggleGroupSelection(group.key)}
                        className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4"
                        aria-label={`انتخاب گروه ${group.title} برای ادغام`}
                      />
                      <span className="text-xs font-semibold text-slate-600">انتخاب</span>
                    </label>
                  )}
                  <h2 className="text-sm sm:text-base font-extrabold text-primary-700 flex-1 text-center">
                    {group.title}
                  </h2>
                  <span className="text-xs font-bold text-primary bg-white border border-slate-200 rounded-lg px-2.5 py-0.5 tabular-nums shrink-0">
                    {toPersianDigits(group.students.length)} نفر
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                        <th className="py-2.5 px-3 text-center w-20">رتبه</th>
                        <th className="py-2.5 px-3 text-start">نام دانش‌آموز</th>
                        {!hidePercentages && (
                          <th className="py-2.5 px-3 text-center w-32">میانگین کل</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {group.students.map((st) => (
                        <tr
                          key={st.student_id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-2.5 px-3 text-center tabular-nums">
                            <span
                              className={`inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-lg border text-xs font-extrabold ${getRankBadgeClass(
                                st.rank
                              )}`}
                            >
                              {toPersianDigits(st.rank)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {st.name}
                          </td>
                          {!hidePercentages && (
                            <td className="py-2.5 px-3 text-center tabular-nums">
                              <span
                                dir="ltr"
                                className={`inline-block font-extrabold text-sm ${
                                  st.avg_percentage >= 50 ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {formatRankingPercentage(st.avg_percentage)}
                              </span>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* =====================================================================
          2. DEDICATED A4 PRINT SHEET (Pure HTML Tables - Strict 3 Columns)
         ===================================================================== */}
      {visibleGroups.length > 0 && (
        <div className="print-only-sheet hidden print:block w-full text-slate-900" dir="rtl">
          {/* Print Header Table */}
          <table className="w-full border-collapse mb-4">
            <tbody>
              <tr>
                <td className="border-2 border-slate-800 p-2.5 bg-slate-100 text-start w-2/3">
                  <div className="text-[10px] font-bold text-slate-600">گروه آموزشی فامو</div>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                    جدول رتبه‌بندی هفتگی نتایج آزمون
                  </div>
                </td>
                <td className="border-2 border-slate-800 p-2.5 bg-slate-50 text-end w-1/3 align-middle">
                  <div className="text-[11px] font-extrabold text-slate-900">
                    هفته {weekLabel}
                  </div>
                  <div className="text-[10px] text-slate-600 tabular-nums mt-0.5">
                    {toPersianDigits(formatGregorianToJalali(weekStart))} تا{' '}
                    {toPersianDigits(formatGregorianToJalali(weekEnd))}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* Separated Tables per Grade & Field */}
          {visibleGroups.map((group, groupIdx) => (
            <section
              key={group.key}
              className={
                pageBreakPerGroup && groupIdx > 0 ? 'print-page-break-before mb-5' : 'mb-5'
              }
            >
              <div className="print-avoid-break flex items-center justify-between border border-b-0 border-slate-700 bg-slate-200 px-3 py-1.5">
                <span className="text-xs font-extrabold text-slate-900">{group.title}</span>
                <span className="text-[10.5px] font-bold text-slate-700 tabular-nums">
                  {toPersianDigits(group.students.length)} نفر
                </span>
              </div>

              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-[11px]">
                    <th className="border border-slate-700 py-1.5 px-2 text-center w-16">رتبه</th>
                    <th className="border border-slate-700 py-1.5 px-3 text-start">
                      نام و نام خانوادگی
                    </th>
                    {!hidePercentages && (
                      <th className="border border-slate-700 py-1.5 px-2 text-center w-28">
                        میانگین کل
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {group.students.map((st, rowIdx) => (
                    <tr
                      key={st.student_id}
                      className={`print-avoid-break ${
                        rowIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'
                      }`}
                    >
                      <td className="border border-slate-400 py-1.5 px-2 text-center font-extrabold tabular-nums">
                        {toPersianDigits(st.rank)}
                      </td>
                      <td
                        className={`border border-slate-400 py-1.5 px-3 text-start ${
                          st.rank <= 3 ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-800'
                        }`}
                      >
                        {st.name}
                      </td>
                      {!hidePercentages && (
                        <td className="border border-slate-400 py-1.5 px-2 text-center font-extrabold tabular-nums">
                          <span dir="ltr" className="inline-block">
                            {formatRankingPercentage(st.avg_percentage)}
                          </span>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
