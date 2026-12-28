import React from 'react';
import { formatJalaliLong } from '@famo/ui';
import {
  formatFixed,
  getAuthorRoleLabel,
  safeNumber,
  type StudentExamTrendPoint,
  type TeacherFeedbackRow,
} from '@famo/feature-core';
import {
  PRINT_MAIN_TABLE_TOPIC_MAX_WIDTH_PX,
  PRINT_TEACHER_CELL_TOPIC_MAX_WIDTH_PX,
} from '../lib/report-topic-summary';
import { isSubjectEligibleForTeacherComment } from '../config/subject-config';
import type { CurriculumNode, ExamDetailsResponse } from '@famo/feature-core';
import { PrintableStudentTrendChart } from './Charts';
import { PrintableTopicSummary } from './PrintableTopicSummary';
import { PrintableAnswerSheetBack } from './PrintableAnswerSheetBack';

export interface ExamReportCardPrintSheetProps {
  details: ExamDetailsResponse;
  activeExamDate: string | null;
  effectiveTrendPoints: StudentExamTrendPoint[];
  teacherFeedbacks: TeacherFeedbackRow[];
  counselorNote: string;
  curriculumPathsById: Record<number, CurriculumNode[]>;
}

/**
 * Shared A4 printable exam report card sheet (hidden on screen, active in `@media print`).
 * Single source of truth used by both `ExamsPage` and `ExamEntryPage`.
 */
export const ExamReportCardPrintSheet: React.FC<ExamReportCardPrintSheetProps> = ({
  details,
  activeExamDate,
  effectiveTrendPoints,
  teacherFeedbacks,
  counselorNote,
  curriculumPathsById,
}) => {
  const visibleTeacherFeedbacks = teacherFeedbacks.filter(
    (row) => row.subject.trim() !== '' && isSubjectEligibleForTeacherComment(row.subject)
  );
  const answerSheetPrint =
    details.answer_sheet_print &&
    Array.isArray(details.answer_sheet_print.questions) &&
    details.answer_sheet_print.questions.length > 0
      ? details.answer_sheet_print
      : null;

  return (
    <div className="print-only-sheet hidden print:block w-full text-slate-900" dir="rtl">
      <div className={answerSheetPrint ? 'report-card-front-page report-card-has-back' : 'report-card-front-page'}>
      {/* Print Header Table */}
      <table className="w-full border-collapse mb-2.5">
        <tbody>
          <tr>
            <td className="border-2 border-slate-700 p-2 bg-slate-100 text-start w-2/3">
              <div className="text-[10px] font-bold text-slate-600">گروه آموزشی فامو</div>
              <div className="text-sm font-extrabold text-slate-900">
                کارنامه تحلیلی آزمون هفتگی و فرم ارزیابی اساتید
              </div>
            </td>
            <td className="border-2 border-slate-700 p-2 bg-slate-50 text-end w-1/3 align-middle">
              <div className="text-[11px] font-bold text-slate-800">
                تاریخ آزمون: {formatJalaliLong(activeExamDate)}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Student Summary Table */}
      <table className="w-full border-collapse mb-3 text-center">
        <thead>
          <tr className="bg-slate-100 text-[10px] text-slate-600">
            <th className="border border-slate-400 py-1 px-2 w-1/4">نام دانش‌آموز</th>
            <th className="border border-slate-400 py-1 px-2 w-1/6">پایه تحصیلی</th>
            <th className="border border-slate-400 py-1 px-2 w-1/5">رشته تحصیلی</th>
            <th className="border border-slate-400 py-1 px-2 w-1/6">تعداد دروس</th>
            <th className="border border-slate-400 py-1 px-2 w-1/5">
              میانگین کل (با نمره منفی)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="text-xs font-bold text-slate-900">
            <td className="border border-slate-400 py-1.5 px-2">
              {details.student?.name || '-'}
            </td>
            <td className="border border-slate-400 py-1.5 px-2 tabular-nums">
              {details.student?.grade ?? '-'}
            </td>
            <td className="border border-slate-400 py-1.5 px-2">
              {details.student?.field || '-'}
            </td>
            <td className="border border-slate-400 py-1.5 px-2 tabular-nums">
              {(details.subjects || []).length} درس
            </td>
            <td className="border border-slate-400 py-1.5 px-2 tabular-nums">
              <span dir="ltr" className="inline-block font-extrabold">
                {formatFixed(details.avg_percentage, 1)}%
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 1. Subject Percentages Table */}
      <div className="mb-2">
        <div className="text-xs font-extrabold text-slate-900 mb-1">
          ۱. جدول جزئیات درصدهای دروس آزمون (محاسبه با نمره منفی کنکور):
        </div>
        <table className="w-full border-collapse text-center">
          <thead>
            <tr className="bg-slate-800 text-white text-[10px]">
              <th className="border border-slate-600 py-1 px-1.5 w-8">ردیف</th>
              <th className="border border-slate-600 py-1 px-2 text-start">نام درس</th>
              <th className="border border-slate-600 py-1 px-2 text-start w-[28%]">مباحث</th>
              <th className="border border-slate-600 py-1 px-1.5 w-14">کل سوالات</th>
              <th className="border border-slate-600 py-1 px-1.5 w-12">صحیح</th>
              <th className="border border-slate-600 py-1 px-1.5 w-12">غلط</th>
              <th className="border border-slate-600 py-1 px-1.5 w-12">نزده</th>
              <th className="border border-slate-600 py-1 px-2 w-24">درصد (با نمره منفی)</th>
            </tr>
          </thead>
          <tbody>
            {(details.subjects || []).map((sub, idx) => {
              const pct = safeNumber(sub.percentage);
              return (
                <tr key={idx} className="text-[10.5px]">
                  <td className="border border-slate-400 py-1 px-1.5 tabular-nums">{idx + 1}</td>
                  <td className="border border-slate-400 py-1 px-2 text-start font-bold whitespace-nowrap">
                    {sub.subject}
                  </td>
                  <td
                    className="border border-slate-400 py-1 px-2 text-start text-slate-700 overflow-hidden"
                    dir="rtl"
                  >
                    <PrintableTopicSummary
                      chapterText={sub.chapter}
                      topicIds={sub.topic_ids}
                      curriculumPathsById={curriculumPathsById}
                      fontSpec="400 10.5px Vazirmatn, system-ui, sans-serif"
                      fallbackMaxWidthPx={PRINT_MAIN_TABLE_TOPIC_MAX_WIDTH_PX}
                      horizontalPaddingPx={12}
                      emptyFallback="-"
                    />
                  </td>
                  <td className="border border-slate-400 py-1.5 px-1.5 tabular-nums font-semibold">
                    {sub.total_q}
                  </td>
                  <td className="border border-slate-400 py-1.5 px-1.5 tabular-nums font-bold text-emerald-800">
                    {sub.correct}
                  </td>
                  <td className="border border-slate-400 py-1.5 px-1.5 tabular-nums font-bold text-red-700">
                    {sub.wrong}
                  </td>
                  <td className="border border-slate-400 py-1.5 px-1.5 tabular-nums text-slate-700">
                    {sub.skipped}
                  </td>
                  <td className="border border-slate-400 py-1.5 px-2 tabular-nums font-extrabold">
                    <span dir="ltr" className="inline-block">
                      {pct.toFixed(1)}%
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 2. Last 5 Exams Summary Table (Right) + Visual Trend Line Chart (Left) Side-by-Side */}
      {effectiveTrendPoints.length > 0 && (
        <div className="mb-3 print-avoid-break">
          <div className="text-xs font-extrabold text-slate-900 mb-1.5">
            ۲. نمودار و روند تغییرات میانگین درصد دانش‌آموز در {effectiveTrendPoints.length} آزمون
            اخیر:
          </div>
          <div className="grid grid-cols-12 gap-2.5 items-stretch" dir="rtl">
            <div className="col-span-5">
              <table className="w-full h-full border-collapse text-center text-[10px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-400 py-1 px-1.5 text-start">شاخص / آزمون</th>
                    <th className="border border-slate-400 py-1 px-1.5 w-16">میانگین</th>
                    <th className="border border-slate-400 py-1 px-1.5 w-16">تغییر</th>
                  </tr>
                </thead>
                <tbody>
                  {effectiveTrendPoints.map((pt, i) => (
                    <tr key={pt.exam_date}>
                      <td className="border border-slate-400 py-1 px-1.5 text-start font-bold text-slate-800">
                        <span>آزمون {i + 1}</span>
                        <span className="text-[9px] font-normal text-slate-500 tabular-nums mr-1">
                          ({pt.jalali_date})
                        </span>
                      </td>
                      <td className="border border-slate-400 py-1 px-1.5 font-extrabold tabular-nums">
                        <span dir="ltr" className="inline-block">
                          {pt.avg_percentage.toFixed(1)}%
                        </span>
                      </td>
                      <td className="border border-slate-400 py-1 px-1.5 tabular-nums text-slate-700">
                        {pt.delta === null ? (
                          '-'
                        ) : (
                          <span dir="ltr" className="inline-block font-bold">
                            {pt.delta > 0
                              ? `+${pt.delta.toFixed(1)}%`
                              : `${pt.delta.toFixed(1)}%`}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              className="col-span-7 border border-slate-400 p-1.5 bg-white flex items-center justify-center"
              dir="ltr"
            >
              <PrintableStudentTrendChart data={effectiveTrendPoints} compact />
            </div>
          </div>
        </div>
      )}

      {/* 3. Teacher Comments & Feedback Table (completely omitted if no eligible subject) */}
      {visibleTeacherFeedbacks.length > 0 && (
      <div className="mb-2">
        <div className="text-xs font-extrabold text-slate-900 mb-1">
          ۳. نظرات، تحلیل و تکالیف پیشنهادی اساتید هر درس:
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-800 text-[10px]">
              <th className="border border-slate-400 py-1 px-2 text-start w-36">نام درس و درصد</th>
              <th className="border border-slate-400 py-1 px-2 text-start w-28">نام استاد</th>
              <th className="border border-slate-400 py-1 px-2 text-start">
                نظر استاد، تحلیل آزمون و تکالیف هفته آینده
              </th>
              <th className="border border-slate-400 py-1 px-2 text-center w-20">امضای استاد</th>
            </tr>
          </thead>
          <tbody>
            {visibleTeacherFeedbacks.map((row, idx) => {
              const matchedSub =
                details.subjects?.[idx]?.subject === row.subject
                  ? details.subjects[idx]
                  : (details.subjects || []).find(
                      (s) =>
                        s.subject === row.subject && (s.chapter || '') === (row.chapter || '')
                    );
              const hasTopicData =
                Boolean(row.chapter) ||
                Boolean(matchedSub?.topic_ids && matchedSub.topic_ids.length > 0);
              return (
                <tr key={row.id} className="print-avoid-break">
                  <td className="border border-slate-400 p-1.5 align-top">
                    <div className="font-bold text-[10.5px] text-slate-900">
                      {idx + 1}. {row.subject || '....................'}
                    </div>
                    {hasTopicData && (
                      <div className="text-[9px] text-slate-600 mt-0.5 overflow-hidden" dir="rtl">
                        <PrintableTopicSummary
                          chapterText={row.chapter}
                          topicIds={matchedSub?.topic_ids}
                          curriculumPathsById={curriculumPathsById}
                          fontSpec="400 9px Vazirmatn, system-ui, sans-serif"
                          fallbackMaxWidthPx={PRINT_TEACHER_CELL_TOPIC_MAX_WIDTH_PX}
                          horizontalPaddingPx={12}
                          emptyFallback=""
                        />
                      </div>
                    )}
                    {row.percentage !== null && (
                      <div className="text-[10px] font-extrabold text-slate-800 mt-0.5 tabular-nums">
                        درصد:{' '}
                        <span dir="ltr" className="inline-block">
                          {row.percentage.toFixed(1)}%
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-400 p-1.5 align-top text-[10.5px] font-semibold text-slate-800">
                    {row.instructorName.trim() || '........................'}
                  </td>
                  <td className="border border-slate-400 p-1.5 align-top text-[10.5px] text-slate-900 min-h-[38px]">
                    {row.comment.trim() ? (
                      <div className="whitespace-pre-wrap leading-4">{row.comment}</div>
                    ) : !row.markedQuestionsLabel ? (
                      <div className="space-y-2.5 py-0.5">
                        <div className="border-b border-dotted border-slate-300 w-full h-3" />
                        <div className="border-b border-dotted border-slate-300 w-full h-3" />
                      </div>
                    ) : null}
                    {row.markedQuestionsLabel && (
                      <div className="mt-1 pt-1 border-t border-dashed border-slate-300 text-[9.5px] font-semibold text-slate-700">
                        {row.markedQuestionsLabel}
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-400 p-1.5 align-bottom text-center text-[9px] text-slate-400">
                    ................
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      {/* 4. Counselor Note & Signatures Table */}
      <table className="w-full border-collapse print-avoid-break">
        <tbody>
          <tr>
            <td className="border border-slate-400 p-2 align-top w-2/3">
              <div className="text-[11px] font-extrabold text-slate-900 mb-1">
                {visibleTeacherFeedbacks.length > 0 ? '۴.' : '۳.'} جمع‌بندی و توصیه مشاور / پشتیبان آموزشی:
              </div>
              {counselorNote.trim() ? (
                <div className="text-[11px] text-slate-800 whitespace-pre-wrap leading-5">
                  {counselorNote}
                </div>
              ) : details.comments && details.comments.length > 0 ? (
                <div className="space-y-1.5">
                  {details.comments.map((c, idx) => (
                    <div
                      key={c.id || idx}
                      className="text-[11px] text-slate-800 whitespace-pre-wrap leading-5"
                    >
                      <span className="font-bold">
                        {c.author_name || 'کادر آموزشی'} ({getAuthorRoleLabel(c.author_role)}):{' '}
                      </span>
                      <span>{c.body}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4 py-1">
                  <div className="border-b border-dotted border-slate-300 w-full h-3.5" />
                  <div className="border-b border-dotted border-slate-300 w-full h-3.5" />
                </div>
              )}
            </td>
            <td className="border border-slate-400 p-2 align-top text-center w-1/6">
              <div className="text-[10px] font-bold text-slate-700 mb-8">امضای مشاور / پشتیبان</div>
              <div className="text-[9px] text-slate-400">....................</div>
            </td>
            <td className="border border-slate-400 p-2 align-top text-center w-1/6">
              <div className="text-[10px] font-bold text-slate-700 mb-8">اطلاع و امضای ولی</div>
              <div className="text-[9px] text-slate-400">....................</div>
            </td>
          </tr>
        </tbody>
      </table>
      </div>

      {/* Back page (ONLY rendered when per-question electronic answer sheet data exists) */}
      {answerSheetPrint && (
        <PrintableAnswerSheetBack
          studentName={details.student?.name || ''}
          examDate={activeExamDate}
          sheet={answerSheetPrint}
        />
      )}
    </div>
  );
};
