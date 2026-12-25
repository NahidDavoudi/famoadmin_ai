import React from 'react';
import { formatJalaliLong, toPersianDigits } from '@famo/ui';
import type { AnswerSheetPrintData } from '@famo/feature-core';
import {
  computePrintSheetLayout,
  getBubbleMark,
  getQuestionNumberMark,
  splitQuestionsIntoColumns,
} from '../lib/answer-sheet-print';

export interface PrintableAnswerSheetBackProps {
  studentName: string;
  examDate: string | null;
  sheet: AnswerSheetPrintData;
}

/**
 * Ink-saving black-and-white printable A4 back page for the student's electronic answer sheet.
 *
 * Design guarantees:
 * - Zero solid filled circles (outline strokes and crisp symbols only).
 * - Readable in pure black & white without color dependency.
 * - Guaranteed single A4 page even for 200 questions via dynamic column/row sizing.
 * - Never rendered when no per-question grading snapshot exists.
 */
export const PrintableAnswerSheetBack: React.FC<PrintableAnswerSheetBackProps> = ({
  studentName,
  examDate,
  sheet,
}) => {
  const questions = sheet.questions || [];
  if (questions.length === 0) return null;

  const layout = computePrintSheetLayout(questions.length);
  const columns = splitQuestionsIntoColumns(questions, layout.columns);

  return (
    <section
      className="answer-sheet-print-back bg-white text-black w-full"
      dir="rtl"
      data-testid="printable-answer-sheet-back"
      aria-label="پاسخبرگ چاپی پشت کارنامه"
    >
      {/* Compact Header Strip (outline only, zero dark background fill) */}
      <div className="border border-black px-2 py-1 mb-1.5 flex items-center justify-between gap-2 text-[9pt] leading-tight">
        <div className="font-bold truncate">
          پاسخبرگ آزمون — {studentName || '-'}
          {examDate ? ` · ${formatJalaliLong(examDate)}` : ''}
        </div>
        <div className="whitespace-nowrap tabular-nums text-[8pt] font-semibold">
          کل: {toPersianDigits(String(sheet.question_count))} | صحیح:{' '}
          {toPersianDigits(String(sheet.correct_count))} | غلط:{' '}
          {toPersianDigits(String(sheet.wrong_count))} | نزده:{' '}
          {toPersianDigits(String(sheet.blank_count))}
          {sheet.excluded_count > 0 && ` | حذفی: ${toPersianDigits(String(sheet.excluded_count))}`}
        </div>
      </div>

      {/* Column-Major Optical Grid */}
      <div
        className="grid gap-x-2 items-start"
        style={{
          gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        {columns.map((colQuestions, colIdx) => (
          <div key={colIdx} className="border border-black/70 px-1 py-0.5">
            {colQuestions.map((q) => {
              const numMark = getQuestionNumberMark(q);
              const optCount = Math.max(2, Math.min(10, q.choice_count || 4));
              return (
                <div
                  key={q.position}
                  className="flex items-center justify-between gap-0.5 border-b border-dotted border-black/25 last:border-b-0"
                  style={{
                    height: `${layout.rowHeightMm}mm`,
                    fontSize: `${layout.fontSizePt}pt`,
                    lineHeight: 1,
                  }}
                >
                  <div className="flex items-center gap-0.5 whitespace-nowrap tabular-nums min-w-[9mm]">
                    <span className="font-bold text-black">
                      {toPersianDigits(String(q.position))}
                    </span>
                    <span
                      className="inline-block w-[2.8mm] text-center font-extrabold text-black"
                      aria-hidden="true"
                    >
                      {numMark}
                    </span>
                  </div>

                  <div className="flex items-center gap-[1.1mm]" dir="ltr">
                    {Array.from({ length: optCount }, (_, optIdx) => {
                      const mark = getBubbleMark(q, optIdx);
                      return (
                        <span
                          key={optIdx}
                          className="inline-flex items-center justify-center rounded-full border border-black/75 bg-white text-black font-extrabold select-none"
                          style={{
                            width: `${layout.bubbleSizeMm}mm`,
                            height: `${layout.bubbleSizeMm}mm`,
                            fontSize: `${Math.max(5.5, layout.fontSizePt - 0.3)}pt`,
                            borderStyle: mark === 'correct_key' ? 'double' : 'solid',
                            borderWidth: mark === 'correct_key' ? '1.6px' : '0.8px',
                          }}
                          title={`گزینه ${toPersianDigits(String(optIdx + 1))}`}
                        >
                          {mark === 'correct' && '✓'}
                          {mark === 'wrong' && '✗'}
                          {mark === 'correct_key' && '○'}
                          {mark === 'empty' && (
                            <span
                              className="text-black/45 font-normal"
                              style={{ fontSize: `${Math.max(4.5, layout.fontSizePt - 2)}pt` }}
                            >
                              {toPersianDigits(String(optIdx + 1))}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Legend (outline only, B&W clear) */}
      <div className="border border-black/70 px-2 py-1 mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[7.5pt] leading-tight">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-semibold">
          <span>
            <strong className="font-extrabold">✓</strong> پاسخ درست
          </span>
          <span>
            <strong className="font-extrabold">✗</strong> پاسخ غلط
          </span>
          <span>
            <strong className="font-extrabold">○</strong> گزینه‌ی صحیح (در سؤال غلط)
          </span>
          <span>
            <strong className="font-extrabold">—</strong> بدون کلید / خارج از تصحیح
          </span>
          <span className="font-normal">سؤال بدون علامت: نزده</span>
        </div>
        <span className="text-[7pt] text-black/70">چاپ کم‌مصرف سیاه‌وسفید</span>
      </div>
    </section>
  );
};
