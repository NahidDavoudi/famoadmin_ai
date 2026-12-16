import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  TriangleAlert,
  CheckCircle2,
  Save,
  Send,
  RotateCcw,
  Loader2,
  Keyboard,
} from 'lucide-react';
import { ActionButton, Badge, toPersianDigits } from '@famo/ui';
import {
  useFeatureApi,
  type ExamAnswerSheetPreview,
  type ExamAnswerSheetQuestion,
  type ExamAnswerSheetSaveResult,
} from '@famo/feature-core';
import type { ToastType } from '@famo/feature-core';
import {
  ANSWER_SHEET_BLOCK_SIZE,
  ANSWER_SHEET_SUBGROUP_SIZE,
  chunkQuestionsIntoBlocks,
  getChoiceLabel,
  parseAnswerSheetKey,
} from './lib/answer-sheet-layout';
import type { AnswerSheetTransferPayload } from './lib/answer-sheet-results';

export interface ElectronicAnswerSheetProps {
  sessionId: number;
  shelfLabel: string;
  /** Called when the admin falls back to the manual form. */
  onBackToManual: () => void;
  /**
   * Called after the sheet was saved as a draft and its graded buckets are
   * ready to pre-fill the manual form (for row merging before final submit).
   */
  onTransferToForm: (payload: AnswerSheetTransferPayload) => void;
  showToast: (message: string, type?: ToastType) => void;
}

const WARNING_TITLES: Record<string, string> = {
  KEY_MISSING: 'کلید پاسخ این سوال همگام‌سازی نشده است',
  DESCRIPTIVE_NOT_SUPPORTED: 'سوال تشریحی (بدون گزینه) پشتیبانی نمی‌شود',
  QUESTION_NOT_SYNCED: 'این سوال در دیتابیس همگام‌سازی نشده است',
  KEY_INCOMPLETE: 'کلید پاسخ برای همه سوال‌ها موجود نیست',
  HIGH_BLANK_RATIO: 'بیش از نیمی از سوال‌ها بی‌پاسخ هستند',
};

/**
 * Electronic answer sheet (beta): raw question-number + choice entry, graded
 * server-side against the shelf key snapshot.
 *
 * The sheet no longer commits results directly. It saves the raw answers as a
 * draft and hands the graded buckets to the manual form, where the admin can
 * merge split rows (e.g. two «مطالعات اجتماعی» buckets) before submitting.
 */
export const ElectronicAnswerSheet: React.FC<ElectronicAnswerSheetProps> = ({
  sessionId,
  shelfLabel,
  onBackToManual,
  onTransferToForm,
  showToast,
}) => {
  const API = useFeatureApi();

  const [preview, setPreview] = useState<ExamAnswerSheetPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState<'draft' | 'transfer' | null>(null);
  const [report, setReport] = useState<ExamAnswerSheetSaveResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    API.getExamAnswerSheetPreview(sessionId)
      .then((res) => {
        if (!active) return;
        const data = res.data;
        setPreview(data);
        const stored = data.sheet?.raw_answers || [];
        const restored: Record<number, number> = {};
        for (const entry of stored) {
          restored[entry.position] = entry.choice;
        }
        setEntries(restored);
      })
      .catch((err: Error) => {
        if (active) setLoadError(err.message || 'خطا در دریافت کلید پاسخبرگ');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId, API]);

  const questions = useMemo(() => preview?.questions ?? [], [preview]);

  const questionBlocks = useMemo(
    () => chunkQuestionsIntoBlocks(questions, ANSWER_SHEET_BLOCK_SIZE),
    [questions]
  );

  const stats = useMemo(() => {
    let answered = 0;
    let gradeable = 0;
    let noKey = 0;
    for (const q of questions) {
      if (q.gradeable) gradeable += 1;
      else noKey += 1;
      if (entries[q.position] !== undefined) answered += 1;
    }
    return { answered, gradeable, noKey, total: questions.length };
  }, [questions, entries]);

  const flags = useMemo(() => {
    const list: string[] = [];
    if (stats.noKey > 0) {
      list.push(WARNING_TITLES.KEY_INCOMPLETE);
    }
    if (stats.total > 0 && stats.answered / stats.total < 0.5) {
      list.push(WARNING_TITLES.HIGH_BLANK_RATIO);
    }
    return list;
  }, [stats]);

  const focusQuestionRow = useCallback((targetFlatIndex: number) => {
    const el = rowRefs.current[targetFlatIndex];
    if (el) {
      el.focus();
    }
  }, []);

  const toggleChoice = useCallback((position: number, idx: number) => {
    setEntries((prev) => {
      const next = { ...prev };
      if (next[position] === idx) {
        delete next[position]; // toggle off
      } else {
        next[position] = idx;
      }
      return next;
    });
  }, []);

  const handleRowKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, q: ExamAnswerSheetQuestion, flatIndex: number) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const action = parseAnswerSheetKey(
        e.key,
        Math.max(q.choice_count, 0),
        flatIndex,
        questions.length,
        ANSWER_SHEET_BLOCK_SIZE
      );
      if (!action) return;

      e.preventDefault();
      if (action.type === 'select') {
        setEntries((prev) => ({ ...prev, [q.position]: action.choiceIndex }));
        if (flatIndex + 1 < questions.length) {
          focusQuestionRow(flatIndex + 1);
        }
      } else if (action.type === 'clear') {
        setEntries((prev) => {
          if (prev[q.position] === undefined) return prev;
          const next = { ...prev };
          delete next[q.position];
          return next;
        });
      } else if (action.type === 'move') {
        focusQuestionRow(action.targetIndex);
      }
    },
    [questions.length, focusQuestionRow]
  );

  const submit = useCallback(
    async (mode: 'draft' | 'transfer') => {
      const answers = Object.entries(entries).map(([position, choice]) => ({
        position: Number(position),
        choice,
      }));
      if (answers.length === 0) {
        showToast('ابتدا حداقل یک پاسخ وارد کنید', 'warning');
        return;
      }
      setSaving(mode);
      try {
        // Always persist raw answers as a draft first: the sheet stays
        // recoverable even if the admin abandons the form afterwards.
        const res = await API.saveExamAnswerSheet(sessionId, { answers });
        const data = res.data;
        setReport(data);

        if (mode === 'draft') {
          showToast('پاسخبرگ ذخیره شد (پیش‌نویس)', 'success');
          return;
        }

        const sheet = data.sheet;
        const noKeyCount = sheet?.no_key_count ?? stats.noKey;
        if (noKeyCount > 0) {
          // Under-counted totals would silently corrupt the result rows.
          showToast(
            `کلید پاسخ ${toPersianDigits(String(noKeyCount))} سؤال همگام نشده است؛ انتقال به فرم انجام نشد`,
            'error'
          );
          setConfirmOpen(false);
          return;
        }

        const gradedSubjects = data.report?.subjects ?? [];
        if (gradedSubjects.length === 0) {
          showToast('گزارش قابل انتقالی برای این پاسخبرگ تولید نشد', 'error');
          setConfirmOpen(false);
          return;
        }

        onTransferToForm({
          sessionId,
          answers,
          subjects: gradedSubjects,
          questionCount: sheet?.question_count ?? stats.total,
          correctCount: sheet?.correct_count ?? 0,
          wrongCount: sheet?.wrong_count ?? 0,
          blankCount: sheet?.blank_count ?? 0,
          noKeyCount,
        });
        setConfirmOpen(false);
      } catch (err) {
        showToast((err as Error).message || 'خطا در ثبت پاسخبرگ', 'error');
      } finally {
        setSaving(null);
      }
    },
    [entries, sessionId, API, showToast, onTransferToForm, stats.noKey, stats.total]
  );

  const requestTransfer = useCallback(() => {
    // Incomplete-but-usable sheets (mostly blanks) need an explicit confirmation.
    if (flags.length > 0) {
      setConfirmOpen(true);
      return;
    }
    void submit('transfer');
  }, [flags.length, submit]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin ml-2" aria-hidden="true" />
        در حال دریافت کلید پاسخبرگ...
      </div>
    );
  }

  if (loadError || !preview) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
        <TriangleAlert className="w-8 h-8 text-amber-600 mx-auto mb-2" aria-hidden="true" />
        <p className="text-sm text-slate-600">{loadError || 'پاسخبرگ در دسترس نیست'}</p>
        <div className="mt-3">
          <ActionButton variant="outline" size="sm" onClick={onBackToManual}>
            بازگشت به فرم دستی
          </ActionButton>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#445D84]" aria-hidden="true" />
            پاسخبرگ الکترونیک (beta)
          </h2>
          <p className="text-xs text-slate-500 mt-1">شلف: {shelfLabel}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            پاسخ‌ها پس از ذخیره، برای بازبینی و ادغام ردیف‌ها به فرم نتایج دروس منتقل می‌شوند.
          </p>
        </div>
        <ActionButton
          variant="ghost"
          size="sm"
          icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
          onClick={onBackToManual}
        >
          بازگشت به فرم دستی
        </ActionButton>
      </div>

      {/* Incompleteness warnings */}
      {(flags.length > 0 || stats.noKey > 0) && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1">
          <p className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
            <TriangleAlert className="w-4 h-4" aria-hidden="true" />
            هشدار ناقصی
          </p>
          <ul className="text-xs text-amber-800 list-disc pr-5 space-y-0.5">
            {stats.noKey > 0 && (
              <li>
                {toPersianDigits(String(stats.noKey))} سوال بدون کلید قابل تصحیح نیست
              </li>
            )}
            {flags.map((flag) => (
              <li key={flag}>{flag}</li>
            ))}
          </ul>
          <p className="text-xs text-amber-700">
            می‌توانید به فرم دستی برگردید؛ پاسخبرگ در هر حالت ذخیره می‌ماند.
            {stats.noKey > 0 &&
              ' تا زمانی که کلید سؤال‌های بدون کلید همگام نشود، انتقال خودکار نتایج به فرم انجام نمی‌شود.'}
          </p>
        </div>
      )}

      {/* Question grid: optical bubble-sheet blocks of 10 (4/row desktop, 2/row tablet, 1/row mobile) */}
      {stats.total === 0 ? (
        <p className="text-xs text-slate-400 py-4 text-center">سوالی برای این جلسه ثبت نشده است.</p>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
            <span className="inline-flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-[#445D84] shrink-0" aria-hidden="true" />
              <span>
                با کیبورد روی هر سوال: عدد <kbd className="bg-slate-100 border border-slate-200 px-1 rounded font-mono text-[10px]">۱–۴</kbd> انتخاب و رفتن به بعد،{' '}
                <kbd className="bg-slate-100 border border-slate-200 px-1 rounded font-mono text-[10px]">Backspace</kbd> پاک کردن، فلش‌ها جابه‌جایی
              </span>
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {toPersianDigits(String(questionBlocks.length))} بلوک · {toPersianDigits(String(stats.total))} سوال
            </span>
          </div>

          <div
            data-testid="answer-sheet-grid"
            dir="ltr"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            {questionBlocks.map((block) => {
              const blockAnswered = block.items.reduce(
                (acc, item) => acc + (entries[item.question.position] !== undefined ? 1 : 0),
                0
              );

              return (
                <section
                  key={block.blockIndex}
                  data-testid={`answer-sheet-block-${block.blockIndex}`}
                  aria-label={`بلوک سوال ${block.startNumber} تا ${block.endNumber}`}
                  className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 p-2 flex flex-col"
                >
                  <header className="flex items-center justify-between gap-1 pb-1.5 mb-1 border-b border-slate-200/80 text-[11px] tabular-nums">
                    <span className="font-bold text-slate-700" dir="rtl">
                      {toPersianDigits(String(block.startNumber))} تا {toPersianDigits(String(block.endNumber))}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {toPersianDigits(String(blockAnswered))}/{toPersianDigits(String(block.items.length))}
                    </span>
                  </header>

                  <div className="flex flex-col gap-1">
                    {block.items.map(({ question: q, flatIndex, indexInBlock }) => {
                      const choice = entries[q.position];
                      const warningTitle = !q.gradeable
                        ? WARNING_TITLES[q.warning_code ?? ''] ?? 'بدون کلید'
                        : undefined;
                      const showMidDivider = indexInBlock === ANSWER_SHEET_SUBGROUP_SIZE;

                      return (
                        <div
                          key={q.position}
                          ref={(el) => {
                            rowRefs.current[flatIndex] = el;
                          }}
                          tabIndex={0}
                          data-testid={`answer-sheet-row-${q.position}`}
                          onKeyDown={(e) => handleRowKeyDown(e, q, flatIndex)}
                          className={`flex items-center gap-1 px-1 py-0.5 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#445D84]/35 focus:bg-white ${
                            showMidDivider ? 'mt-1.5 pt-2 border-t border-dashed border-slate-200' : ''
                          } ${
                            !q.gradeable
                              ? 'bg-amber-50/70'
                              : choice !== undefined
                                ? 'bg-white'
                                : 'hover:bg-white/70'
                          }`}
                        >
                          <span className="w-5 shrink-0 text-[11px] font-bold text-slate-700 tabular-nums text-left select-none">
                            {toPersianDigits(String(q.position))}
                          </span>

                          <div
                            className="flex-1 min-w-0 flex items-center gap-1"
                            role="radiogroup"
                            aria-label={`سوال ${q.position}`}
                          >
                            {q.choice_count > 0 ? (
                              Array.from({ length: q.choice_count }, (_, idx) => {
                                const selected = choice === idx;
                                return (
                                  <button
                                    key={idx}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    aria-label={`سوال ${q.position} گزینه ${idx + 1}`}
                                    onClick={() => toggleChoice(q.position, idx)}
                                    className={`flex-1 min-w-0 h-7 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer flex items-center justify-center tabular-nums ${
                                      selected
                                        ? 'bg-[#445D84] text-white border-[#445D84]'
                                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#445D84]/60 hover:text-[#445D84]'
                                    }`}
                                  >
                                    {getChoiceLabel(idx)}
                                  </button>
                                );
                              })
                            ) : (
                              <span className="text-slate-400 text-[11px] px-1 truncate">—</span>
                            )}
                          </div>

                          <span
                            className="w-4 shrink-0 flex items-center justify-center"
                            title={
                              warningTitle ??
                              `کلید پاسخ: گزینه ${getChoiceLabel(q.correct ?? 0)}`
                            }
                          >
                            {!q.gradeable ? (
                              <TriangleAlert
                                className="w-3.5 h-3.5 text-amber-600"
                                aria-label={warningTitle}
                              />
                            ) : (
                              <span className="text-[10px] text-slate-400 tabular-nums select-none">
                                {getChoiceLabel(q.correct ?? 0)}
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Live totals */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="neutral">{`پاسخ داده: ${toPersianDigits(String(stats.answered))} از ${toPersianDigits(String(stats.total))}`}</Badge>
        <Badge variant="primary">{`قابل تصحیح: ${toPersianDigits(String(stats.gradeable))}`}</Badge>
        {stats.noKey > 0 && <Badge variant="danger">{`بدون کلید: ${toPersianDigits(String(stats.noKey))}`}</Badge>}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          variant="secondary"
          size="sm"
          icon={<Save className="w-4 h-4" aria-hidden="true" />}
          loading={saving === 'draft'}
          disabled={saving !== null}
          onClick={() => void submit('draft')}
        >
          ذخیره پاسخبرگ
        </ActionButton>
        <ActionButton
          variant="emerald"
          size="sm"
          icon={<Send className="w-4 h-4" aria-hidden="true" />}
          loading={saving === 'transfer'}
          disabled={saving !== null || stats.noKey > 0}
          onClick={requestTransfer}
        >
          انتقال نتایج به فرم برای ادغام
        </ActionButton>
      </div>

      {/* Confirmation gate when the sheet is usable but suspiciously incomplete */}
      {confirmOpen && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2" data-testid="answer-sheet-confirm">
          <p className="text-xs font-bold text-slate-700">تایید انتقال نتایج</p>
          <p className="text-xs text-slate-500">
            پاسخبرگ ذخیره می‌شود و نتایج تصحیح‌شده در فرم نتایج دروس قرار می‌گیرند تا قبل از
            ثبت نهایی، ردیف‌های تکراری را ادغام یا اصلاح کنید.
          </p>
          <div className="flex gap-2">
            <ActionButton
              variant="emerald"
              size="sm"
              loading={saving === 'transfer'}
              onClick={() => void submit('transfer')}
            >
              انتقال به فرم
            </ActionButton>
            <ActionButton variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>
              انصراف
            </ActionButton>
          </div>
        </div>
      )}

      {/* Per-question report after save/apply */}
      {report && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2" data-testid="answer-sheet-report">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            گزارش تصحیح
          </p>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="success">{`درست: ${toPersianDigits(String(report.sheet?.correct_count ?? 0))}`}</Badge>
            <Badge variant="danger">{`غلط: ${toPersianDigits(String(report.sheet?.wrong_count ?? 0))}`}</Badge>
            <Badge variant="neutral">{`بی‌پاسخ: ${toPersianDigits(String(report.sheet?.blank_count ?? 0))}`}</Badge>
            {(report.sheet?.no_key_count ?? 0) > 0 && (
              <Badge variant="warning">{`بدون کلید: ${toPersianDigits(String(report.sheet?.no_key_count ?? 0))}`}</Badge>
            )}
          </div>
          {/* Faulty questions: per-question wrong/blank outcome list */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(report.report.per_question || [])
              .filter((pq) => pq.outcome === 'wrong' || pq.outcome === 'blank' || pq.outcome === 'no_key')
              .map((pq) => (
                <span
                  key={pq.position}
                  className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] ${
                    pq.outcome === 'wrong'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : pq.outcome === 'blank'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  سوال {toPersianDigits(String(pq.position))}:
                  {pq.outcome === 'wrong' ? ' غلط' : pq.outcome === 'blank' ? ' بی‌پاسخ' : ' بدون کلید'}
                </span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
