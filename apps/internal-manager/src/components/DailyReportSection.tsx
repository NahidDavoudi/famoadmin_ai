import React, { useMemo } from 'react';
import { FileText, Printer } from 'lucide-react';
import { ActionButton, toPersianDigits } from '@famo/ui';
import {
  computeTodaySessionStats,
  type DailySessionBoardState,
  type TeacherRosterItem,
} from '../lib/daily-session';

export interface DailyReportSectionProps {
  board: DailySessionBoardState;
  roster: readonly TeacherRosterItem[];
  dateLabel: string;
  templateName?: string | null;
  isHistorical?: boolean;
}

export const DailyReportSection: React.FC<DailyReportSectionProps> = ({
  board,
  roster,
  dateLabel,
  templateName,
  isHistorical = false,
}) => {
  const stats = useMemo(
    () => computeTodaySessionStats(board, roster, null),
    [board, roster]
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <section
      id="printable-daily-report"
      aria-label="گزارش روز"
      className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-4"
    >
      {/* Header: Title, Date & Print Action */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-3.5">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-primary flex items-center gap-2">
            <FileText className="w-5 h-5 shrink-0 no-print" aria-hidden="true" />
            <span>گزارش روز</span>
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
            {dateLabel}
            {templateName ? ` · الگو: ${templateName}` : ''}
          </p>
        </div>

        <ActionButton
          type="button"
          variant="outline"
          size="sm"
          onClick={handlePrint}
          icon={<Printer className="w-4 h-4" aria-hidden="true" />}
          aria-label="چاپ گزارش روز"
          className="no-print min-h-[44px] sm:min-h-0 px-4 py-2 text-xs whitespace-nowrap"
        >
          چاپ
        </ActionButton>
      </div>

      {/* Compact Summary Strip (included in print) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs tabular-nums">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-0.5">
          <div className="text-[11px] font-semibold text-slate-500">حضور شاگردان</div>
          <div className="font-extrabold text-slate-800">
            {toPersianDigits(stats.students.present)} از {toPersianDigits(stats.students.total)}
          </div>
          <div className="text-[11px] text-slate-500">
            غایب: {toPersianDigits(stats.students.absent)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-0.5">
          <div className="text-[11px] font-semibold text-slate-500">
            {isHistorical ? 'آزمون' : 'آزمون امروز'}
          </div>
          <div className="font-extrabold text-slate-800">
            {toPersianDigits(stats.exam.enteredTotal)} ورود
          </div>
          <div className="text-[11px] text-slate-500">
            جاری: {toPersianDigits(stats.exam.inProgress)} · اتمام: {toPersianDigits(stats.exam.completed)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-0.5">
          <div className="text-[11px] font-semibold text-slate-500">رفع اشکال</div>
          <div className="font-extrabold text-slate-800">
            {toPersianDigits(stats.remedial.total)} جلسه
          </div>
          <div className="text-[11px] text-slate-500">
            صف: {toPersianDigits(stats.remedial.referred)} · جاری: {toPersianDigits(stats.remedial.inProgress)} · اتمام: {toPersianDigits(stats.remedial.completed)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-0.5">
          <div className="text-[11px] font-semibold text-slate-500">مشاوره</div>
          <div className="font-extrabold text-slate-800">
            {toPersianDigits(stats.counseling.total)} جلسه
          </div>
          <div className="text-[11px] text-slate-500">
            صف: {toPersianDigits(stats.counseling.referred)} · جاری: {toPersianDigits(stats.counseling.inProgress)} · اتمام: {toPersianDigits(stats.counseling.completed)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-0.5 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-semibold text-slate-500">حضور مدرسین</div>
          <div className="font-extrabold text-slate-800">
            {toPersianDigits(stats.teachers.checkedIn)} از {toPersianDigits(stats.teachers.total)}
          </div>
          {stats.remedial.noShow > 0 ? (
            <div className="text-[11px] text-rose-700">
              غایب ارجاع: {toPersianDigits(stats.remedial.noShow)}
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">کل جلسه</div>
          )}
        </div>
      </div>

      {/* Full Subjects Report Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/90">
        <table
          aria-label="جدول گزارش روز به تفکیک درس"
          className="w-full text-xs sm:text-sm border-collapse text-right"
        >
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <th scope="col" className="py-2.5 px-3 font-bold">
                درس
              </th>
              <th scope="col" className="py-2.5 px-2.5 font-bold text-center w-16 sm:w-20">
                صف
              </th>
              <th scope="col" className="py-2.5 px-2.5 font-bold text-center w-16 sm:w-20">
                جاری
              </th>
              <th scope="col" className="py-2.5 px-2.5 font-bold text-center w-16 sm:w-20">
                اتمام
              </th>
              <th scope="col" className="py-2.5 px-3 font-bold">
                مدرس
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {stats.subjects.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 px-3 text-center text-slate-500 text-xs">
                  {isHistorical
                    ? 'درسی در این جلسه ثبت نشده است.'
                    : 'درسی در جلسه‌ی امروز ثبت نشده است.'}
                </td>
              </tr>
            ) : (
              stats.subjects.map((subj) => (
                <tr key={subj.key} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-bold text-slate-800 whitespace-nowrap">
                    {subj.name}
                  </td>
                  <td className="py-2 px-2.5 text-center tabular-nums text-slate-700">
                    {toPersianDigits(subj.referred)}
                  </td>
                  <td className="py-2 px-2.5 text-center tabular-nums text-slate-700">
                    {toPersianDigits(subj.inProgress)}
                  </td>
                  <td className="py-2 px-2.5 text-center tabular-nums text-slate-700">
                    {toPersianDigits(subj.completed)}
                  </td>
                  <td className="py-2 px-3 text-slate-600 break-words">
                    {subj.teacherNames.length > 0 ? subj.teacherNames.join('، ') : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {stats.subjects.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 border-t-2 border-slate-200 font-extrabold text-slate-900">
                <td className="py-2.5 px-3">جمع کل</td>
                <td className="py-2.5 px-2.5 text-center tabular-nums">
                  {toPersianDigits(stats.remedial.referred)}
                </td>
                <td className="py-2.5 px-2.5 text-center tabular-nums">
                  {toPersianDigits(stats.remedial.inProgress)}
                </td>
                <td className="py-2.5 px-2.5 text-center tabular-nums">
                  {toPersianDigits(stats.remedial.completed)}
                </td>
                <td className="py-2.5 px-3 text-xs font-semibold text-slate-500 tabular-nums">
                  مجموع: {toPersianDigits(stats.remedial.total)} جلسه
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
};
