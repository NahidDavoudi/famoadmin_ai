import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  MessageSquare,
  UserCheck,
  Users,
} from 'lucide-react';
import { toPersianDigits } from '@famo/ui';
import {
  computeTodaySessionStats,
  type DailySessionBoardState,
  type TeacherRosterItem,
} from '../lib/daily-session';

export interface TodaySessionStatsCardsProps {
  board: DailySessionBoardState;
  roster: readonly TeacherRosterItem[];
  activeField: string;
  isHistorical?: boolean;
}

const STATS_COLLAPSED_STORAGE_KEY = 'famo.todaySessionStatsCollapsed';

function readInitialCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STATS_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const TodaySessionStatsCards: React.FC<TodaySessionStatsCardsProps> = ({
  board,
  roster,
  activeField,
  isHistorical = false,
}) => {
  const [scopeMode, setScopeMode] = useState<'all' | 'field'>('all');
  const [showInactiveSubjects, setShowInactiveSubjects] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() =>
    isHistorical ? false : readInitialCollapsed()
  );

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      if (!isHistorical && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(STATS_COLLAPSED_STORAGE_KEY, next ? '1' : '0');
        } catch {
          // Ignore storage quota/privacy mode failures
        }
      }
      return next;
    });
  };

  const stats = useMemo(() => {
    const scopeField = scopeMode === 'field' && activeField ? activeField : null;
    return computeTodaySessionStats(board, roster, scopeField);
  }, [board, roster, scopeMode, activeField]);

  const activeSubjects = useMemo(
    () => stats.subjects.filter((s) => s.total > 0),
    [stats.subjects]
  );
  const inactiveSubjects = useMemo(
    () => stats.subjects.filter((s) => s.total === 0),
    [stats.subjects]
  );

  const waitingTeachersCount = Math.max(0, stats.teachers.total - stats.teachers.checkedIn);

  return (
    <section
      aria-label={isHistorical ? 'خلاصه آمار جلسه' : 'خلاصه آمار جلسه‌ی امروز'}
      className={isCollapsed ? 'bg-white rounded-2xl border border-slate-200/80 shadow-xs px-4 py-2.5' : 'space-y-3'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!isCollapsed}
            aria-controls="today-session-stats-body"
            className="inline-flex items-center gap-2 rounded-xl px-2 py-1 -mx-2 text-right hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <BarChart3 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-bold text-slate-800 whitespace-nowrap">
              {isHistorical ? 'خلاصه‌ی آمار جلسه' : 'خلاصه‌ی آمار جلسه‌ی امروز'}
            </h2>
            {isCollapsed ? (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            )}
          </button>

          {isCollapsed && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80 px-2 py-0.5 whitespace-nowrap">
                حاضر: {toPersianDigits(stats.students.present)}/{toPersianDigits(stats.students.total)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200/80 px-2 py-0.5 whitespace-nowrap">
                آزمون: {toPersianDigits(stats.exam.enteredTotal)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200/80 px-2 py-0.5 whitespace-nowrap">
                رفع اشکال: {toPersianDigits(stats.remedial.total)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80 px-2 py-0.5 whitespace-nowrap">
                مدرس: {toPersianDigits(stats.teachers.checkedIn)}/{toPersianDigits(stats.teachers.total)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isCollapsed && (
            <div
              role="group"
              aria-label="محدوده‌ی آمار"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200/80 shadow-xs"
            >
              <button
                type="button"
                onClick={() => setScopeMode('all')}
                aria-pressed={scopeMode === 'all'}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  scopeMode === 'all'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                کل جلسه (همه رشته‌ها)
              </button>
              {activeField && (
                <button
                  type="button"
                  onClick={() => setScopeMode('field')}
                  aria-pressed={scopeMode === 'field'}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    scopeMode === 'field'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  فقط {activeField}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!isCollapsed}
            aria-controls="today-session-stats-body"
            className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            {isCollapsed ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>نمایش آمار</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>بستن آمار</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div id="today-session-stats-body" className="space-y-3">

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Students Attendance */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">حضور شاگردان</div>
              <div className="text-2xl font-extrabold text-primary tabular-nums mt-1 leading-tight">
                {toPersianDigits(stats.students.present)}
                <span className="text-xs font-semibold text-slate-400 mr-1.5">
                  از {toPersianDigits(stats.students.total)}
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              حاضر: {toPersianDigits(stats.students.present)}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg border ${
                stats.students.absent > 0
                  ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                  : 'bg-slate-50 text-slate-500 border-slate-200/80'
              }`}
            >
              غایب: {toPersianDigits(stats.students.absent)}
            </span>
          </div>
        </div>

        {/* Card 2: Exam Entry / Exit */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">
                {isHistorical ? 'آزمون' : 'آزمون امروز'}
              </div>
              <div className="text-2xl font-extrabold text-indigo-700 tabular-nums mt-1 leading-tight">
                {toPersianDigits(stats.exam.enteredTotal)}
                <span className="text-xs font-semibold text-slate-400 mr-1.5">ورود ثبت‌شده</span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80">
              جاری: {toPersianDigits(stats.exam.inProgress)}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              اتمام: {toPersianDigits(stats.exam.completed)}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80">
              منتظر: {toPersianDigits(stats.exam.notStarted)}
            </span>
          </div>
        </div>

        {/* Card 3: Remedial Classes Total */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">کلاس‌های رفع اشکال</div>
              <div className="text-2xl font-extrabold text-sky-700 tabular-nums mt-1 leading-tight">
                {toPersianDigits(stats.remedial.total)}
                <span className="text-xs font-semibold text-slate-400 mr-1.5">جلسه</span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80">
              جاری: {toPersianDigits(stats.remedial.inProgress)}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              اتمام: {toPersianDigits(stats.remedial.completed)}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80">
              صف: {toPersianDigits(stats.remedial.referred)}
            </span>
          </div>
        </div>

        {/* Card 4: Counseling Sessions */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">تعداد مشاوره‌ها</div>
              <div className="text-2xl font-extrabold text-[#8B786D] tabular-nums mt-1 leading-tight">
                {toPersianDigits(stats.counseling.total)}
                <span className="text-xs font-semibold text-slate-400 mr-1.5">مشاوره</span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#8B786D]/15 text-[#8B786D] flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200/80">
              جاری: {toPersianDigits(stats.counseling.inProgress)}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80">
              اتمام: {toPersianDigits(stats.counseling.completed)}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/80">
              صف: {toPersianDigits(stats.counseling.referred)}
            </span>
          </div>
        </div>

        {/* Card 5: Teacher Check-ins */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">حضور مدرسین</div>
              <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1 leading-tight">
                {toPersianDigits(stats.teachers.checkedIn)}
                <span className="text-xs font-semibold text-slate-400 mr-1.5">
                  از {toPersianDigits(stats.teachers.total)}
                </span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            {waitingTeachersCount === 0 && stats.teachers.total > 0 ? (
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                همه مدرسین وارد شده‌اند
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80">
                در انتظار ورود: {toPersianDigits(waitingTeachersCount)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Per-Subject Remedial Class Breakdown Cards */}
      {stats.subjects.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-700">
              تعداد کلاس‌های رفع اشکال به تفکیک درس
              {stats.scopeField ? ` (${stats.scopeField})` : ''}
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {toPersianDigits(activeSubjects.length)} درس فعال
              {inactiveSubjects.length > 0
                ? ` · ${toPersianDigits(inactiveSubjects.length)} بدون فعالیت`
                : ''}
            </span>
          </div>

          {activeSubjects.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5">
              {activeSubjects.map((subj) => (
                <div
                  key={subj.key}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-800 truncate">
                        {subj.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {subj.teacherNames.length > 0 ? subj.teacherNames.join('، ') : 'بدون مدرس'}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-sm font-extrabold tabular-nums shrink-0">
                      {toPersianDigits(subj.total)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 text-[10px] font-semibold tabular-nums">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                      اتمام: {toPersianDigits(subj.completed)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/70">
                      جاری: {toPersianDigits(subj.inProgress)}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                      صف: {toPersianDigits(subj.referred)}
                    </span>
                    {subj.noShow > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/70">
                        غایب: {toPersianDigits(subj.noShow)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              هنوز فعالیتی در دروس رفع اشکال ثبت نشده است.
            </p>
          )}

          {inactiveSubjects.length > 0 && (
            <div className="pt-1 border-t border-slate-100 space-y-2.5">
              <button
                type="button"
                aria-expanded={showInactiveSubjects}
                onClick={() => setShowInactiveSubjects((prev) => !prev)}
                className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-semibold text-slate-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {showInactiveSubjects ? (
                  <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {showInactiveSubjects
                    ? `بستن دروس بدون فعالیت (${toPersianDigits(inactiveSubjects.length)})`
                    : `نمایش ${toPersianDigits(inactiveSubjects.length)} درس بدون فعالیت`}
                </span>
              </button>

              {showInactiveSubjects && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5">
                  {inactiveSubjects.map((subj) => (
                    <div
                      key={subj.key}
                      className="rounded-xl border border-slate-200/70 bg-slate-50/40 p-2.5 flex items-center justify-between gap-2 opacity-80"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-700 truncate">
                          {subj.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {subj.teacherNames.length > 0 ? subj.teacherNames.join('، ') : 'بدون مدرس'}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-200/70 text-slate-500 text-xs font-bold tabular-nums shrink-0">
                        {toPersianDigits(0)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
        </div>
      )}
    </section>
  );
};
