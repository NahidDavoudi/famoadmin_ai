import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MinusCircle,
  Tag,
  XCircle,
} from 'lucide-react';
import { toPersianDigits } from '@famo/ui';
import {
  sanitizeRichQuestionHtml,
  type QuestionMarkTag,
  type TeacherReviewQuestion,
} from '../lib/question-marking';

export interface QuestionReviewCardProps {
  question: TeacherReviewQuestion;
  tagsCatalog: readonly QuestionMarkTag[];
  isOnline: boolean;
  isBusy: boolean;
  onToggleMark: (question: TeacherReviewQuestion) => void;
  onToggleTag: (question: TeacherReviewQuestion, tagId: number) => void;
}

function getOutcomeBadge(outcome: TeacherReviewQuestion['outcome']) {
  switch (outcome) {
    case 'correct':
      return {
        label: 'درست',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        className: 'bg-emerald-50 text-emerald-900 border border-emerald-200',
      };
    case 'wrong':
      return {
        label: 'غلط',
        icon: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        className: 'bg-red-50 text-red-900 border border-red-200',
      };
    case 'blank':
      return {
        label: 'نزده',
        icon: <MinusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        className: 'bg-slate-100 text-slate-800 border border-slate-300',
      };
  }
}

export const QuestionReviewCard: React.FC<QuestionReviewCardProps> = ({
  question,
  tagsCatalog,
  isOnline,
  isBusy,
  onToggleMark,
  onToggleTag,
}) => {
  const outcomeBadge = getOutcomeBadge(question.outcome);
  const safeQuestionHtml = useMemo(
    () => sanitizeRichQuestionHtml(question.question_html),
    [question.question_html]
  );
  const safeParentHtml = useMemo(() => {
    if (!question.parent_question_html) return '';
    if (question.parent_question_html === question.question_html) return '';
    return sanitizeRichQuestionHtml(question.parent_question_html);
  }, [question.parent_question_html, question.question_html]);

  const sanitizedChoices = useMemo(
    () => question.choices.map((c) => sanitizeRichQuestionHtml(c)),
    [question.choices]
  );

  const selectedTagIds = question.mark?.tag_ids ?? [];
  const positionLabel =
    question.sub_part_index !== null
      ? `سؤال ${toPersianDigits(question.parent_position + 1)} (بخش ${toPersianDigits(question.sub_part_index + 1)})`
      : `سؤال ${toPersianDigits(question.position)}`;

  return (
    <article
      data-question-id={question.lernito_question_id}
      data-unit-key={question.unit_key}
      data-outcome={question.outcome}
      data-marked={question.is_marked ? 'true' : 'false'}
      className={`bg-white rounded-2xl border p-4 space-y-3.5 transition-colors ${
        question.is_marked
          ? 'border-amber-400 ring-1 ring-amber-200/80'
          : 'border-slate-200/90'
      }`}
    >
      {/* Meta Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-extrabold tabular-nums">
            {positionLabel}
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
            {question.standard_lesson}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${outcomeBadge.className}`}
        >
          {outcomeBadge.icon}
          <span>{outcomeBadge.label}</span>
        </span>
      </div>

      {/* Chapter hint */}
      {question.chapter && (
        <p className="text-[11px] text-slate-500 leading-relaxed">{question.chapter}</p>
      )}

      {/* Question Stem & Images */}
      {!question.content_available ? (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
          متن این سؤال در حال حاضر در سامانه در دسترس نیست.
        </div>
      ) : (
        <div className="space-y-2.5 text-sm text-slate-900 leading-7">
          {safeParentHtml && (
            <div
              className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 overflow-x-auto break-words [&_table]:border-collapse [&_table]:w-full [&_td]:border [&_td]:border-slate-300 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:p-1.5"
              dangerouslySetInnerHTML={{ __html: safeParentHtml }}
            />
          )}
          <div
            className="overflow-x-auto break-words [&_table]:border-collapse [&_table]:w-full [&_td]:border [&_td]:border-slate-300 [&_td]:p-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:p-1.5"
            dangerouslySetInnerHTML={{ __html: safeQuestionHtml }}
          />
        </div>
      )}

      {/* Options Grid with Student Answer & Correct Key */}
      {sanitizedChoices.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {sanitizedChoices.map((choiceHtml, idx) => {
            const isStudentChoice = question.student_choice === idx;
            const isCorrect = question.correct_choice === idx;

            let cardClass = 'bg-slate-50/70 border-slate-200 text-slate-800';
            if (isCorrect && isStudentChoice) {
              cardClass = 'bg-emerald-50 border-emerald-400 text-emerald-950';
            } else if (isCorrect) {
              cardClass = 'bg-emerald-50/70 border-emerald-300 text-emerald-950';
            } else if (isStudentChoice) {
              cardClass = 'bg-red-50 border-red-300 text-red-950';
            }

            return (
              <div
                key={idx}
                className={`rounded-xl border px-3 py-2 text-xs sm:text-sm space-y-1.5 ${cardClass}`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white border border-current/20 text-[11px] font-bold shrink-0 tabular-nums mt-0.5">
                    {toPersianDigits(idx + 1)}
                  </span>
                  <div
                    className="min-w-0 flex-1 overflow-x-auto break-words leading-6"
                    dangerouslySetInnerHTML={{ __html: choiceHtml }}
                  />
                </div>
                {(isCorrect || isStudentChoice) && (
                  <div className="flex flex-wrap items-center gap-1.5 pr-8 text-[11px] font-bold">
                    {isCorrect && (
                      <span className="inline-flex items-center gap-1 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>کلید صحیح</span>
                      </span>
                    )}
                    {isStudentChoice && !isCorrect && (
                      <span className="inline-flex items-center gap-1 text-red-800">
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>پاسخ شاگرد</span>
                      </span>
                    )}
                    {isStudentChoice && isCorrect && (
                      <span className="inline-flex items-center gap-1 text-emerald-800">
                        · پاسخ شاگرد
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Answer Summary Strip when Blank or Choices Unavailable */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 tabular-nums">
        <span>
          پاسخ شاگرد:{' '}
          <strong className={question.outcome === 'wrong' ? 'text-red-800' : question.outcome === 'correct' ? 'text-emerald-800' : 'text-slate-700'}>
            {question.student_choice !== null
              ? `گزینه ${toPersianDigits(question.student_choice + 1)}`
              : 'نزده'}
          </strong>
        </span>
        <span>
          کلید:{' '}
          <strong className="text-emerald-800">
            {question.correct_choice !== null
              ? `گزینه ${toPersianDigits(question.correct_choice + 1)}`
              : 'نامشخص'}
          </strong>
        </span>
      </div>

      {/* Descriptive Answer Explanation (پاسخنامه تشریحی درس استاد) */}
      {question.answer_html && question.answer_html.trim() !== '' && (
        <AnswerExplanationBox html={question.answer_html} />
      )}

      {/* One-tap Mark Toggle (>= 48px target; allowed for correct questions too) */}
      <button
        type="button"
        disabled={!isOnline || isBusy}
        aria-pressed={question.is_marked}
        aria-busy={isBusy}
        onClick={() => onToggleMark(question)}
        className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
          question.is_marked
            ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
            : 'bg-white hover:bg-amber-50 text-slate-800 border-2 border-slate-200 hover:border-amber-300'
        }`}
      >
        {isBusy ? (
          <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
        ) : question.is_marked ? (
          <BookmarkCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
        ) : (
          <Bookmark className="w-5 h-5 shrink-0 text-amber-600" aria-hidden="true" />
        )}
        <span>
          {question.is_marked ? 'انتخاب‌شده برای مرور — برداشتن' : 'انتخاب سؤال'}
        </span>
      </button>

      {/* Optional Multi-select Tags (shown once marked) */}
      {question.is_marked && tagsCatalog.length > 0 && (
        <div className="space-y-2 rounded-xl bg-amber-50/70 border border-amber-200/80 p-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
            <Tag className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
            <span>دلیل / تگ (اختیاری، چندتایی):</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {tagsCatalog.map((tag) => {
              const selected = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  disabled={!isOnline || isBusy}
                  aria-pressed={selected}
                  onClick={() => onToggleTag(question, tag.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                    selected
                      ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                      : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100/70'
                  }`}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
};

const AnswerExplanationBox: React.FC<{ html: string }> = ({ html }) => {
  const [expanded, setExpanded] = useState(true);
  const safeHtml = useMemo(() => sanitizeRichQuestionHtml(html), [html]);
  if (!safeHtml) return null;

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>پاسخنامه تشریحی</span>
        </span>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
        )}
      </button>
      {expanded && (
        <div
          className="px-3 pb-3 pt-1 text-xs sm:text-sm text-slate-800 leading-7 overflow-x-auto break-words border-t border-emerald-200/60"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      )}
    </div>
  );
};
