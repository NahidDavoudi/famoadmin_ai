import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  TriangleAlert,
  CheckCircle2,
  Save,
  Send,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { ActionButton, Badge, toPersianDigits } from '@famo/ui';
import { useFeatureApi, type ExamAnswerSheetPreview, type ExamAnswerSheetSaveResult } from '@famo/feature-core';
import type { ToastType } from '@famo/feature-core';

export interface ElectronicAnswerSheetProps {
  sessionId: number;
  shelfLabel: string;
  /** Called when the admin falls back to the manual form. */
  onBackToManual: () => void;
  /** Called after results were successfully applied via the sheet. */
  onApplied: () => void;
  showToast: (message: string, type?: ToastType) => void;
}

const CHOICE_LABELS = ['۱', '۲', '۳', '۴', '۵'];

const WARNING_TITLES: Record<string, string> = {
  KEY_MISSING: 'کلید پاسخ این سوال همگام‌سازی نشده است',
  DESCRIPTIVE_NOT_SUPPORTED: 'سوال تشریحی (بدون گزینه) پشتیبانی نمی‌شود',
  QUESTION_NOT_SYNCED: 'این سوال در دیتابیس همگام‌سازی نشده است',
  KEY_INCOMPLETE: 'کلید پاسخ برای همه سوال‌ها موجود نیست',
  HIGH_BLANK_RATIO: 'بیش از نیمی از سوال‌ها بی‌پاسخ هستند',
};

/**
 * Electronic answer sheet (beta): raw question-number + choice entry, graded
 * server-side against the shelf key snapshot. The manual form stays untouched.
 */
export const ElectronicAnswerSheet: React.FC<ElectronicAnswerSheetProps> = ({
  sessionId,
  shelfLabel,
  onBackToManual,
  onApplied,
  showToast,
}) => {
  const API = useFeatureApi();

  const [preview, setPreview] = useState<ExamAnswerSheetPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState<'draft' | 'apply' | null>(null);
  const [report, setReport] = useState<ExamAnswerSheetSaveResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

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

  const submit = useCallback(
    async (mode: 'draft' | 'apply') => {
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
        const res =
          mode === 'apply'
            ? await API.applyExamAnswerSheet(sessionId, { answers })
            : await API.saveExamAnswerSheet(sessionId, { answers });
        setReport(res.data);
        if (mode === 'apply') {
          showToast(`نتایج برای ${toPersianDigits(String(res.data.result?.subjects_written ?? 0))} درس ثبت شد`, 'success');
          setConfirmOpen(false);
          onApplied();
        } else {
          showToast('پاسخبرگ ذخیره شد (پیش‌نویس)', 'success');
        }
      } catch (err) {
        showToast((err as Error).message || 'خطا در ثبت پاسخبرگ', 'error');
      } finally {
        setSaving(null);
      }
    },
    [entries, sessionId, API, showToast, onApplied]
  );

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
          </p>
        </div>
      )}

      {/* Question grid */}
      {stats.total === 0 ? (
        <p className="text-xs text-slate-400 py-4 text-center">سوالی برای این جلسه ثبت نشده است.</p>
      ) : (
        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
          <table className="w-full text-xs min-w-[520px]" data-testid="answer-sheet-grid">
            <thead>
              <tr className="text-slate-500 border-b border-slate-200">
                <th className="text-right py-2 font-medium w-16">شماره</th>
                <th className="text-right py-2 font-medium">گزینه دانش‌آموز</th>
                <th className="text-right py-2 font-medium">کلید</th>
                <th className="text-right py-2 font-medium">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q) => {
                const choice = entries[q.position];
                return (
                  <tr key={q.position} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 font-bold text-slate-700 tabular-nums">
                      {toPersianDigits(String(q.position))}
                    </td>
                    <td className="py-1.5">
                      <div className="flex gap-1" role="radiogroup" aria-label={`سوال ${q.position}`}>
                        {Array.from({ length: Math.max(q.choice_count, 0) }, (_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            role="radio"
                            aria-checked={choice === idx}
                            onClick={() =>
                              setEntries((prev) => {
                                const next = { ...prev };
                                if (next[q.position] === idx) {
                                  delete next[q.position]; // toggle off
                                } else {
                                  next[q.position] = idx;
                                }
                                return next;
                              })
                            }
                            className={`w-7 h-7 rounded-lg border text-xs font-medium transition-colors ${
                              choice === idx
                                ? 'bg-[#445D84] text-white border-[#445D84]'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            {CHOICE_LABELS[idx] ?? idx + 1}
                          </button>
                        ))}
                        {q.choice_count === 0 && (
                          <span className="text-slate-400 text-xs py-1">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 text-slate-600 tabular-nums">
                      {q.gradeable ? CHOICE_LABELS[q.correct ?? 0] ?? ((q.correct ?? 0) + 1) : '—'}
                    </td>
                    <td className="py-1.5">
                      {q.gradeable ? (
                        <Badge variant="success" size="sm">کلید دارد</Badge>
                      ) : (
                        <Badge variant="warning" size="sm">
                          {WARNING_TITLES[q.warning_code ?? ''] ?? 'بدون کلید'}
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
          loading={saving === 'apply'}
          disabled={saving !== null || flags.length > 0}
          onClick={() => setConfirmOpen(true)}
        >
          تصحیح و ثبت نتایج
        </ActionButton>
      </div>

      {/* Confirmation gate when incomplete */}
      {confirmOpen && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2" data-testid="answer-sheet-confirm">
          <p className="text-xs font-bold text-slate-700">تایید ثبت نتایج</p>
          <p className="text-xs text-slate-500">
            نتایج از روی کلید همین لحظه تصحیح و ذخیره می‌شوند؛ فرم دستی دیگر لازم نیست.
          </p>
          <div className="flex gap-2">
            <ActionButton
              variant="emerald"
              size="sm"
              loading={saving === 'apply'}
              onClick={() => void submit('apply')}
            >
              ثبت قطعی نتایج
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
