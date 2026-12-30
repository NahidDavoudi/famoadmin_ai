import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useFeatureApi,
  type ExamBuilderFacetItem,
  type ExamBuilderPreviewResponse,
  type ExamBuilderRowInput,
  type GeneratedExamDetail,
  type GeneratedExamListItem,
  type Student,
  type ToastType,
} from '@famo/feature-core';
import {
  ActionButton,
  Badge,
  JalaliDatePicker,
  PageTabs,
  getTodayGregorianIso,
  toPersianDigits,
  type PageTabItem,
} from '@famo/ui';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  Copy,
  Eye,
  FileText,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BankTopicPicker } from './components/BankTopicPicker';
import { MathHtml } from './components/MathHtml';

export interface ExamBuilderPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

type BuilderTab = 'build' | 'history';

interface RowState {
  key: string;
  lesson: string;
  chapter: string;
  subject0: string;
  subject1: string;
  count: string;
  easy: string;
  medium: string;
  hard: string;
  lastFacet: ExamBuilderFacetItem | null;
}

const BUILDER_TABS: readonly PageTabItem<BuilderTab>[] = [
  { id: 'build', label: 'ساخت آزمون جدید' },
  { id: 'history', label: 'آزمون‌ها و پیش‌نویس‌ها' },
];

const DIFF_LABELS: Record<string, string> = {
  easy: 'آسان',
  medium: 'متوسط',
  hard: 'سخت',
  unknown: 'نامشخص',
};

const DIFF_BADGE_CLASSES: Record<string, string> = {
  easy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  hard: 'bg-rose-50 text-rose-700 border-rose-200',
  unknown: 'bg-slate-100 text-slate-600 border-slate-200',
};

function makeEmptyRow(): RowState {
  return {
    key: `r_${Math.random().toString(36).slice(2, 10)}`,
    lesson: '',
    chapter: '',
    subject0: '',
    subject1: '',
    count: '10',
    easy: '',
    medium: '',
    hard: '',
    lastFacet: null,
  };
}

function toNonNegInt(raw: string): number {
  const n = Number(String(raw || '').trim());
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

export const ExamBuilderPage: React.FC<ExamBuilderPageProps> = ({ showToast }) => {
  const API = useFeatureApi();
  const [subTab, setSubTab] = useState<BuilderTab>('build');

  // Students list
  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState<string>(getTodayGregorianIso());

  // Options (defaults match confirmed decisions: full pool + lazy key fetch + warn_only)
  const [useStudentScope, setUseStudentScope] = useState(true);
  const [excludeSeen, setExcludeSeen] = useState(true);
  const [excludeBugReported, setExcludeBugReported] = useState(true);
  const [requireAnswerKey, setRequireAnswerKey] = useState(false);
  const [shortageStrategy, setShortageStrategy] = useState<'warn_only' | 'relax_difficulty'>('warn_only');
  const [seed, setSeed] = useState<number>(() => Math.floor(10000 + Math.random() * 899999));

  // Finalize output options
  const [assignToStudent, setAssignToStudent] = useState(true);
  const [createExamSession, setCreateExamSession] = useState(false);
  const [createOnlineExam, setCreateOnlineExam] = useState(false);

  // Dynamic lesson rows
  const [rows, setRows] = useState<RowState[]>([makeEmptyRow()]);

  // Preview & saving state
  const [preview, setPreview] = useState<ExamBuilderPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // History / drafts state
  const [history, setHistory] = useState<GeneratedExamListItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [busyExamId, setBusyExamId] = useState<number | null>(null);
  const [expandedExamId, setExpandedExamId] = useState<number | null>(null);
  const [expandedExamLoadingId, setExpandedExamLoadingId] = useState<number | null>(null);
  const [expandedExamCache, setExpandedExamCache] = useState<Record<number, GeneratedExamDetail>>({});

  useEffect(() => {
    let active = true;
    API.getStudentsList()
      .then((res) => {
        if (active) setStudents(res.data || []);
      })
      .catch(() => {
        if (active) setStudents([]);
      });
    return () => {
      active = false;
    };
  }, [API]);

  const loadHistory = useCallback(async () => {
    if (!API.listGeneratedExams) return;
    setHistoryLoading(true);
    try {
      const res = await API.listGeneratedExams({ limit: 50 });
      setHistory(res.data?.exams || []);
    } catch {
      showToast('دریافت فهرست آزمون‌های ساخته‌شده ناموفق بود.', 'error');
    } finally {
      setHistoryLoading(false);
    }
  }, [API, showToast]);

  useEffect(() => {
    if (subTab === 'history') {
      void loadHistory();
    }
  }, [subTab, loadHistory]);

  const validBlueprintRows = useMemo<ExamBuilderRowInput[]>(() => {
    return rows
      .filter((r) => r.lesson.trim() !== '' && toNonNegInt(r.count) > 0)
      .map((r) => {
        const easy = toNonNegInt(r.easy);
        const medium = toNonNegInt(r.medium);
        const hard = toNonNegInt(r.hard);
        const hasMix = easy + medium + hard > 0;
        return {
          lesson: r.lesson.trim(),
          chapter: r.chapter.trim() || null,
          subject0: r.subject0.trim() || null,
          subject1: r.subject1.trim() || null,
          count: Math.min(100, toNonNegInt(r.count)),
          difficulty_mix: hasMix ? { easy, medium, hard } : null,
        };
      });
  }, [rows]);

  const hasLocalMixError = useMemo(() => {
    return rows.some((r) => {
      const total = toNonNegInt(r.count);
      const sumMix = toNonNegInt(r.easy) + toNonNegInt(r.medium) + toNonNegInt(r.hard);
      return sumMix > 0 && sumMix > total;
    });
  }, [rows]);

  const buildPayload = useCallback(
    (overrideStrategy?: 'warn_only' | 'relax_difficulty', overrideSeed?: number) => ({
      title: title.trim() || undefined,
      student_id: studentId,
      exam_date: examDate,
      options: {
        use_student_scope: useStudentScope,
        exclude_seen_by_student: excludeSeen,
        exclude_bug_reported: excludeBugReported,
        require_answer_key: requireAnswerKey,
        fetch_missing_keys_on_finalize: true,
        shortage_strategy: overrideStrategy ?? shortageStrategy,
        seed: overrideSeed ?? seed,
      },
      rows: validBlueprintRows,
    }),
    [
      title,
      studentId,
      examDate,
      useStudentScope,
      excludeSeen,
      excludeBugReported,
      requireAnswerKey,
      shortageStrategy,
      seed,
      validBlueprintRows,
    ]
  );

  const runPreview = useCallback(
    async (overrideStrategy?: 'warn_only' | 'relax_difficulty', overrideSeed?: number) => {
      if (!API.previewGeneratedExam) return;
      if (validBlueprintRows.length === 0) {
        setPreview(null);
        return;
      }
      if (hasLocalMixError) {
        return;
      }
      setPreviewLoading(true);
      try {
        const res = await API.previewGeneratedExam(buildPayload(overrideStrategy, overrideSeed));
        setPreview(res.data || null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'خطا در پیش‌نمایش آزمون';
        showToast(msg, 'error');
      } finally {
        setPreviewLoading(false);
      }
    },
    [API, validBlueprintRows.length, hasLocalMixError, buildPayload, showToast]
  );

  // Live debounced preview whenever rows or options change
  useEffect(() => {
    if (subTab !== 'build' || validBlueprintRows.length === 0 || hasLocalMixError) {
      if (validBlueprintRows.length === 0) setPreview(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runPreview();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [subTab, validBlueprintRows, hasLocalMixError, runPreview]);

  const updateRow = (key: string, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const handleSave = async (finalize: boolean) => {
    if (!API.createGeneratedExam) return;
    if (validBlueprintRows.length === 0) {
      showToast('حداقل یک درس با تعداد سؤال معتبر وارد کنید.', 'error');
      return;
    }
    if (hasLocalMixError) {
      showToast('جمع تعداد آسان، متوسط و سخت در یکی از ردیف‌ها بیشتر از تعداد کل است.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await API.createGeneratedExam({
        ...buildPayload(),
        finalize,
        assign_to_student: Boolean(studentId && assignToStudent),
        create_exam_session: Boolean(studentId && createExamSession),
        create_online_exam: createOnlineExam,
      });
      const created: GeneratedExamDetail = res.data;
      if (finalize) {
        const sync = created.answer_sync;
        const keyNote = sync
          ? ` (کلید کش‌شده: ${sync.keys_already_cached}، جدید دریافت‌شده: ${sync.keys_fetched_now}${sync.keys_still_missing > 0 ? `، باقیمانده: ${sync.keys_still_missing}` : ''})`
          : '';
        showToast(`آزمون «${created.title}» نهایی شد${keyNote}`, 'success');
      } else {
        showToast(`پیش‌نویس «${created.title}» ذخیره شد.`, 'success');
      }
      setSubTab('history');
      void loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ثبت آزمون ناموفق بود.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveBorrowAdjacent = () => {
    setShortageStrategy('relax_difficulty');
    void runPreview('relax_difficulty');
    showToast('تکمیل از سطح مجاور فعال شد و پیش‌نمایش به‌روزرسانی می‌شود.', 'info');
  };

  const handleTogglePreview = async (examId: number) => {
    if (expandedExamId === examId) {
      setExpandedExamId(null);
      return;
    }
    setExpandedExamId(examId);
    if (expandedExamCache[examId] || !API.getGeneratedExam) {
      return;
    }
    setExpandedExamLoadingId(examId);
    try {
      const res = await API.getGeneratedExam(examId);
      if (res.data) {
        setExpandedExamCache((prev) => ({ ...prev, [examId]: res.data }));
      }
    } catch (err) {
      setExpandedExamId((curr) => (curr === examId ? null : curr));
      showToast(err instanceof Error ? err.message : 'دریافت پیش‌نمایش آزمون ناموفق بود.', 'error');
    } finally {
      setExpandedExamLoadingId((curr) => (curr === examId ? null : curr));
    }
  };

  const handleFinalizeFromHistory = async (exam: GeneratedExamListItem) => {
    if (!API.finalizeGeneratedExam) return;
    setBusyExamId(exam.id);
    try {
      const res = await API.finalizeGeneratedExam(exam.id, {
        assign_to_student: Boolean(exam.student_id),
        fetch_missing_keys: true,
      });
      const sync = res.data?.answer_sync;
      showToast(
        `آزمون نهایی شد${sync ? ` (دریافت کلید جدید: ${sync.keys_fetched_now}، باقیمانده: ${sync.keys_still_missing})` : ''}`,
        'success'
      );
      setExpandedExamCache((prev) => {
        const next = { ...prev };
        delete next[exam.id];
        return next;
      });
      void loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'نهایی‌سازی ناموفق بود.', 'error');
    } finally {
      setBusyExamId(null);
    }
  };

  const handleSyncAnswers = async (examId: number) => {
    if (!API.syncGeneratedExamAnswers) return;
    setBusyExamId(examId);
    try {
      const res = await API.syncGeneratedExamAnswers(examId);
      const r = res.data;
      showToast(
        `کلید جدید: ${r.keys_fetched_now} | از قبل: ${r.keys_already_cached} | باقیمانده: ${r.keys_still_missing}`,
        r.keys_still_missing > 0 ? 'info' : 'success'
      );
      setExpandedExamCache((prev) => {
        const next = { ...prev };
        delete next[examId];
        return next;
      });
      void loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'دریافت کلید پاسخ ناموفق بود.', 'error');
    } finally {
      setBusyExamId(null);
    }
  };

  const handleRenderPdf = async (examId: number, type: 'question' | 'answersheet') => {
    if (!API.renderGeneratedExamPdf) return;
    setBusyExamId(examId);
    try {
      await API.renderGeneratedExamPdf(examId, { type });
      showToast(type === 'question' ? 'دفترچه سؤال PDF با موفقیت تولید شد.' : 'پاسخبرگ PDF با موفقیت تولید شد.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تولید PDF ناموفق بود.', 'error');
    } finally {
      setBusyExamId(null);
    }
  };

  const handleArchive = async (examId: number) => {
    if (!API.archiveGeneratedExam) return;
    setBusyExamId(examId);
    try {
      await API.archiveGeneratedExam(examId);
      showToast('پیش‌نویس آرشیو شد.', 'success');
      void loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'آرشیو ناموفق بود.', 'error');
    } finally {
      setBusyExamId(null);
    }
  };

  return (
    <div className="space-y-4" dir="rtl">
      <PageTabs<BuilderTab>
        tabs={BUILDER_TABS}
        active={subTab}
        onChange={setSubTab}
        ariaLabel="تب‌های موتور ساخت آزمون"
      >
        {subTab === 'build' && (
          <div className="space-y-4">
            {/* Top configuration card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    دانش‌آموز (اختیاری)
                  </label>
                  <select
                    value={studentId ?? ''}
                    onChange={(e) => setStudentId(e.target.value ? Number(e.target.value) : null)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">— آزمون عمومی / بدون دانش‌آموز مشخص —</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.grade ? `پایه ${toPersianDigits(String(st.grade))}` : ''} {st.field || ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">عنوان آزمون</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلاً: آزمون جامع فیزیک و شیمی"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ آزمون</label>
                  <JalaliDatePicker value={examDate} onChange={setExamDate} />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 text-xs text-slate-700">
                {studentId && (
                  <>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useStudentScope}
                        onChange={(e) => setUseStudentScope(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      فیلتر بر اساس پایه/رشته دانش‌آموز
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={excludeSeen}
                        onChange={(e) => setExcludeSeen(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      حذف سؤالات تکراری قبلی دانش‌آموز
                    </label>
                  </>
                )}
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={excludeBugReported}
                    onChange={(e) => setExcludeBugReported(e.target.checked)}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  حذف سؤالات دارای گزارش خطا
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireAnswerKey}
                    onChange={(e) => setRequireAnswerKey(e.target.checked)}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  فقط سؤالات دارای کلید کش‌شده
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shortageStrategy === 'relax_difficulty'}
                    onChange={(e) => setShortageStrategy(e.target.checked ? 'relax_difficulty' : 'warn_only')}
                    className="rounded border-slate-300 text-primary focus:ring-primary"
                  />
                  در صورت کمبود، از سطح مجاور قرض بگیر
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                در حالت پیش‌فرض کل بانک سؤالات در دسترس است و کلید پاسخ سؤالات فاقد کلید دقیقاً{' '}
                <strong>پس از نهایی‌سازی آزمون</strong> به‌صورت خودکار از لرنیتو دریافت می‌شود.
              </p>
            </div>

            {/* Dynamic lesson rows */}
            <div className="space-y-3">
              {rows.map((row, idx) => {
                const countNum = toNonNegInt(row.count);
                const easyNum = toNonNegInt(row.easy);
                const medNum = toNonNegInt(row.medium);
                const hardNum = toNonNegInt(row.hard);
                const mixSum = easyNum + medNum + hardNum;
                const mixInvalid = mixSum > 0 && mixSum > countNum;
                const rowReport = preview?.rows_report[idx];

                return (
                  <div
                    key={row.key}
                    className={`rounded-2xl border bg-white p-4 shadow-xs space-y-3 ${
                      mixInvalid || (rowReport && rowReport.shortage_count > 0)
                        ? 'border-amber-300'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold tabular-nums">
                          {toPersianDigits(String(idx + 1))}
                        </span>
                        <span className="text-xs font-semibold text-slate-700">
                          {row.lesson || 'انتخاب درس جدید'}
                        </span>
                        {rowReport && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border tabular-nums ${
                              rowReport.shortage_count > 0
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            انتخاب‌شده: {toPersianDigits(String(rowReport.selected_count))} از{' '}
                            {toPersianDigits(String(rowReport.requested_count))} (موجود:{' '}
                            {toPersianDigits(String(rowReport.available.total))})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="کپی ردیف"
                          onClick={() =>
                            setRows((prev) => [
                              ...prev.slice(0, idx + 1),
                              { ...row, key: `r_${Math.random().toString(36).slice(2, 10)}` },
                              ...prev.slice(idx + 1),
                            ])
                          }
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {rows.length > 1 && (
                          <button
                            type="button"
                            title="حذف ردیف"
                            onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <BankTopicPicker
                        level="lesson"
                        label="اسم درس *"
                        placeholder="جستجوی درس..."
                        value={row.lesson}
                        studentId={studentId}
                        useStudentScope={useStudentScope}
                        excludeBugReported={excludeBugReported}
                        requireAnswerKey={requireAnswerKey}
                        onChange={(val, item) =>
                          updateRow(row.key, {
                            lesson: val,
                            chapter: '',
                            subject0: '',
                            subject1: '',
                            lastFacet: item ?? null,
                          })
                        }
                      />
                      <BankTopicPicker
                        level="chapter"
                        label="مبحث / فصل"
                        placeholder="همه فصل‌ها..."
                        value={row.chapter}
                        lesson={row.lesson}
                        studentId={studentId}
                        useStudentScope={useStudentScope}
                        excludeBugReported={excludeBugReported}
                        requireAnswerKey={requireAnswerKey}
                        disabled={!row.lesson}
                        onChange={(val, item) =>
                          updateRow(row.key, {
                            chapter: val,
                            subject0: '',
                            subject1: '',
                            lastFacet: item ?? row.lastFacet,
                          })
                        }
                      />
                      <BankTopicPicker
                        level="subject0"
                        label="زیرمبحث (سطح ۱)"
                        placeholder="همه زیرمباحث..."
                        value={row.subject0}
                        lesson={row.lesson}
                        chapter={row.chapter}
                        studentId={studentId}
                        useStudentScope={useStudentScope}
                        excludeBugReported={excludeBugReported}
                        requireAnswerKey={requireAnswerKey}
                        disabled={!row.lesson}
                        onChange={(val, item) =>
                          updateRow(row.key, {
                            subject0: val,
                            subject1: '',
                            lastFacet: item ?? row.lastFacet,
                          })
                        }
                      />
                      <BankTopicPicker
                        level="subject1"
                        label="زیرمبحث ریزتر (سطح ۲)"
                        placeholder="اختیاری..."
                        value={row.subject1}
                        lesson={row.lesson}
                        chapter={row.chapter}
                        subject0={row.subject0}
                        studentId={studentId}
                        useStudentScope={useStudentScope}
                        excludeBugReported={excludeBugReported}
                        requireAnswerKey={requireAnswerKey}
                        disabled={!row.subject0}
                        onChange={(val, item) =>
                          updateRow(row.key, {
                            subject1: val,
                            lastFacet: item ?? row.lastFacet,
                          })
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">تعداد کل *</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={row.count}
                          onChange={(e) => updateRow(row.key, { count: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-emerald-700 mb-1">
                          آسان {rowReport ? `(موجود: ${toPersianDigits(String(rowReport.available.easy))})` : ''}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="اختیاری"
                          value={row.easy}
                          onChange={(e) => updateRow(row.key, { easy: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-amber-700 mb-1">
                          متوسط {rowReport ? `(موجود: ${toPersianDigits(String(rowReport.available.medium))})` : ''}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="اختیاری"
                          value={row.medium}
                          onChange={(e) => updateRow(row.key, { medium: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-rose-700 mb-1">
                          سخت {rowReport ? `(موجود: ${toPersianDigits(String(rowReport.available.hard))})` : ''}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="اختیاری"
                          value={row.hard}
                          onChange={(e) => updateRow(row.key, { hard: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-100"
                        />
                      </div>
                    </div>

                    {mixInvalid && (
                      <div className="text-[11px] text-rose-600 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        جمع تعداد آسان، متوسط و سخت ({toPersianDigits(String(mixSum))}) از تعداد کل ({toPersianDigits(String(countNum))}) بیشتر است.
                      </div>
                    )}

                    {rowReport && rowReport.warnings.length > 0 && (
                      <div className="space-y-1">
                        {rowReport.warnings.map((w, wi) => (
                          <div
                            key={`${w.code}_${wi}`}
                            className="text-[11px] rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-amber-800 flex items-center gap-1.5"
                          >
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{w.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setRows((prev) => [...prev, makeEmptyRow()])}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
              >
                <Plus className="w-4 h-4" />
                افزودن درس جدید
              </button>
            </div>

            {/* Live preview & actions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h2 className="text-sm font-bold text-slate-800">پیش‌نمایش زنده و نهایی‌سازی</h2>
                  {previewLoading && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (validBlueprintRows.length === 0) {
                        showToast('ابتدا حداقل یک درس با تعداد سؤال معتبر انتخاب کنید.', 'info');
                        return;
                      }
                      if (hasLocalMixError) {
                        showToast('جمع تعداد آسان، متوسط و سخت در یکی از ردیف‌ها بیشتر از تعداد کل است.', 'error');
                        return;
                      }
                      void runPreview();
                    }}
                    disabled={previewLoading}
                  >
                    {previewLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                    پیش‌نمایش
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const nextSeed = Math.floor(10000 + Math.random() * 899999);
                      setSeed(nextSeed);
                      void runPreview(undefined, nextSeed);
                    }}
                    disabled={previewLoading || validBlueprintRows.length === 0}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    انتخاب تصادفی جدید
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleSave(false)}
                    disabled={submitting || !preview || preview.summary.selected_total === 0}
                  >
                    <Save className="w-3.5 h-3.5" />
                    ذخیره پیش‌نویس
                  </ActionButton>
                  <ActionButton
                    variant="primary"
                    size="sm"
                    onClick={() => void handleSave(true)}
                    disabled={submitting || !preview || preview.summary.selected_total === 0}
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    نهایی‌سازی و دریافت کلیدها
                  </ActionButton>
                </div>
              </div>

              {preview && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                      <div className="text-[11px] text-slate-500">درخواستی</div>
                      <div className="text-base font-bold text-slate-800 tabular-nums">
                        {toPersianDigits(String(preview.summary.requested_total))}
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-2.5">
                      <div className="text-[11px] text-emerald-700">انتخاب‌شده</div>
                      <div className="text-base font-bold text-emerald-800 tabular-nums">
                        {toPersianDigits(String(preview.summary.selected_total))}
                      </div>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${preview.summary.shortage_total > 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-100'}`}>
                      <div className="text-[11px] text-slate-600">کمبود</div>
                      <div className="text-base font-bold tabular-nums text-slate-800">
                        {toPersianDigits(String(preview.summary.shortage_total))}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                      <div className="text-[11px] text-slate-500">شاخص سختی</div>
                      <div className="text-sm font-bold text-slate-800 tabular-nums">
                        {preview.summary.difficulty_index !== null
                          ? `${toPersianDigits(preview.summary.difficulty_index.toFixed(2))} (${preview.summary.difficulty_label})`
                          : 'نامشخص'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-sky-50 border border-sky-100 p-2.5">
                      <div className="text-[11px] text-sky-700">کلید پاسخ</div>
                      <div className="text-[11px] font-bold text-sky-800 tabular-nums mt-0.5">
                        {toPersianDigits(String(preview.summary.keys_cached_count))} کش‌شده ·{' '}
                        {toPersianDigits(String(preview.summary.keys_pending_fetch_count))} پس از ساخت
                      </div>
                    </div>
                  </div>

                  {preview.summary.can_relax_difficulty && shortageStrategy !== 'relax_difficulty' && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-amber-900 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          کمبود سؤال در سطح سختی درخواستی وجود دارد. در صورت تأیید، می‌توانید کمبود را از سطح سختی مجاور قرض بگیرید.
                        </span>
                      </div>
                      <ActionButton variant="secondary" size="sm" onClick={handleApproveBorrowAdjacent}>
                        تأیید و تکمیل از سطح مجاور
                      </ActionButton>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 pt-1">
                    {studentId && (
                      <>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={assignToStudent}
                            onChange={(e) => setAssignToStudent(e.target.checked)}
                            className="rounded border-slate-300 text-primary focus:ring-primary"
                          />
                          تخصیص خودکار به دانش‌آموز
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={createExamSession}
                            onChange={(e) => setCreateExamSession(e.target.checked)}
                            className="rounded border-slate-300 text-primary focus:ring-primary"
                          />
                          ایجاد جلسه آزمون (برای پاسخبرگ الکترونیکی)
                        </label>
                      </>
                    )}
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createOnlineExam}
                        onChange={(e) => setCreateOnlineExam(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      ساخت همزمان آزمون آنلاین
                    </label>
                  </div>

                  {preview.selected_units.length > 0 && (
                    <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0">
                          <tr>
                            <th className="py-2 px-3 text-right font-semibold">#</th>
                            <th className="py-2 px-3 text-right font-semibold">درس / مبحث</th>
                            <th className="py-2 px-3 text-right font-semibold">سختی</th>
                            <th className="py-2 px-3 text-right font-semibold">منبع</th>
                            <th className="py-2 px-3 text-right font-semibold">کلید</th>
                            <th className="py-2 px-3 text-right font-semibold">خلاصه سؤال</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {preview.selected_units.map((u) => (
                            <tr key={u.unit_key} className="hover:bg-slate-50">
                              <td className="py-2 px-3 tabular-nums text-slate-500">{toPersianDigits(String(u.position))}</td>
                              <td className="py-2 px-3 text-slate-700">
                                <div className="font-medium">{u.lesson}</div>
                                <div className="text-[10px] text-slate-400 truncate max-w-[200px]">
                                  {[u.chapter, u.subject0].filter(Boolean).join(' · ')}
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] ${DIFF_BADGE_CLASSES[u.difficulty_bucket] || DIFF_BADGE_CLASSES.unknown}`}>
                                  {DIFF_LABELS[u.difficulty_bucket] || 'نامشخص'}
                                  {u.borrowed_from ? ' (قرضی)' : ''}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-[11px] text-slate-600">
                                {u.primary_ref_type || '—'}
                              </td>
                              <td className="py-2 px-3 text-[10px]">
                                {u.has_answer_key ? (
                                  <span className="text-emerald-700 font-medium">موجود</span>
                                ) : (
                                  <span className="text-sky-700">دریافت بعد از ساخت</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-500 max-w-[280px] truncate">{u.snippet || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {subTab === 'history' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800">آزمون‌ها و پیش‌نویس‌های ساخته‌شده</h2>
              <ActionButton variant="secondary" size="sm" onClick={() => void loadHistory()} disabled={historyLoading}>
                <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
                بروزرسانی
              </ActionButton>
            </div>

            {historyLoading && history.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">در حال بارگذاری...</div>
            )}
            {!historyLoading && history.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-400">هنوز آزمونی ساخته نشده است.</div>
            )}

            <div className="space-y-2.5">
              {history.map((exam) => {
                const isBusy = busyExamId === exam.id;
                const isExpanded = expandedExamId === exam.id;
                const isLoadingPreview = expandedExamLoadingId === exam.id;
                const expandedDetail = expandedExamCache[exam.id] || null;
                return (
                  <div
                    key={exam.id}
                    className={`w-full rounded-xl border bg-white transition-colors ${
                      isExpanded
                        ? 'border-primary/40 ring-1 ring-primary/10 shadow-sm'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-800">{exam.title}</span>
                          <Badge variant={exam.status === 'finalized' ? 'success' : 'warning'}>
                            {exam.status === 'finalized' ? 'نهایی‌شده' : 'پیش‌نویس'}
                          </Badge>
                          {exam.created_via === 'mcp' && <Badge variant="info">MCP</Badge>}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                          <span>{exam.student_name || 'عمومی'}</span>
                          <span>{exam.exam_date_jalali || exam.exam_date}</span>
                          <span>
                            {toPersianDigits(String(exam.actual_count))} / {toPersianDigits(String(exam.requested_count))} سؤال
                          </span>
                          <span>سختی: {exam.difficulty_label}</span>
                          {exam.answer_sync && (
                            <span className={exam.answer_sync.keys_still_missing > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                              کلید دریافت‌شده: {toPersianDigits(String(exam.answer_sync.keys_already_cached + exam.answer_sync.keys_fetched_now))}
                              {exam.answer_sync.keys_still_missing > 0
                                ? ` (باقیمانده: ${toPersianDigits(String(exam.answer_sync.keys_still_missing))})`
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <ActionButton
                          variant={isExpanded ? 'primary' : 'secondary'}
                          size="sm"
                          disabled={isBusy || isLoadingPreview}
                          onClick={() => void handleTogglePreview(exam.id)}
                        >
                          {isLoadingPreview ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                          {isExpanded ? 'بستن پیش‌نمایش' : 'پیش‌نمایش'}
                        </ActionButton>
                        {exam.status === 'draft' && (
                          <>
                            <ActionButton
                              variant="primary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleFinalizeFromHistory(exam)}
                            >
                              {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                              نهایی‌سازی
                            </ActionButton>
                            <ActionButton
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleArchive(exam.id)}
                            >
                              آرشیو
                            </ActionButton>
                          </>
                        )}
                        {exam.status === 'finalized' && (
                          <>
                            {(!exam.answer_sync || exam.answer_sync.keys_still_missing > 0) && (
                              <ActionButton
                                variant="secondary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleSyncAnswers(exam.id)}
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                دریافت مجدد کلیدها
                              </ActionButton>
                            )}
                            <ActionButton
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleRenderPdf(exam.id, 'question')}
                            >
                              <FileText className="w-3.5 h-3.5" />
                              PDF سؤال
                            </ActionButton>
                            <ActionButton
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleRenderPdf(exam.id, 'answersheet')}
                            >
                              <FileText className="w-3.5 h-3.5" />
                              PDF پاسخبرگ
                            </ActionButton>
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50/60 p-4 space-y-4 rounded-b-xl">
                        {isLoadingPreview && (
                          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            در حال بارگذاری پیش‌نمایش سؤالات...
                          </div>
                        )}

                        {!isLoadingPreview && expandedDetail && (
                          <div className="space-y-4 text-xs" dir="rtl">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                              <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                                <div className="text-[11px] text-slate-500">وضعیت</div>
                                <div className="font-bold text-slate-800 mt-0.5">
                                  {expandedDetail.status === 'finalized' ? 'نهایی‌شده' : 'پیش‌نویس'}
                                </div>
                              </div>
                              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-2.5">
                                <div className="text-[11px] text-emerald-700">تعداد سؤالات</div>
                                <div className="text-sm font-bold text-emerald-800 tabular-nums mt-0.5">
                                  {toPersianDigits(String(expandedDetail.actual_count))} / {toPersianDigits(String(expandedDetail.requested_count))}
                                </div>
                              </div>
                              <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                                <div className="text-[11px] text-slate-500">شاخص سختی</div>
                                <div className="font-bold text-slate-800 tabular-nums mt-0.5">
                                  {expandedDetail.difficulty_index !== null
                                    ? `${toPersianDigits(expandedDetail.difficulty_index.toFixed(2))} (${expandedDetail.difficulty_label})`
                                    : expandedDetail.difficulty_label}
                                </div>
                              </div>
                              <div className="rounded-xl bg-sky-50 border border-sky-100 p-2.5">
                                <div className="text-[11px] text-sky-700">کلید پاسخ</div>
                                <div className="font-bold text-sky-800 tabular-nums mt-0.5">
                                  {expandedDetail.answer_sync
                                    ? `${toPersianDigits(String(expandedDetail.answer_sync.keys_already_cached + expandedDetail.answer_sync.keys_fetched_now))} آماده`
                                    : `${toPersianDigits(String(expandedDetail.selected_units.filter((u) => u.has_answer_key).length))} موجود`}
                                </div>
                              </div>
                            </div>

                            {expandedDetail.warnings.length > 0 && (
                              <div className="space-y-1.5">
                                {expandedDetail.warnings.map((w, wi) => (
                                  <div
                                    key={`${w.code}_${wi}`}
                                    className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-800 flex items-center gap-2"
                                  >
                                    <AlertTriangle className="w-4 h-4 shrink-0" />
                                    <span>{w.message}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {expandedDetail.selected_units.length === 0 ? (
                              <div className="py-8 text-center text-slate-400">سؤالی برای نمایش وجود ندارد.</div>
                            ) : (
                              <div className="space-y-3">
                                {expandedDetail.selected_units.map((u) => {
                                  const hasRichHtml = Boolean(u.question_html && u.question_html.trim() !== '');
                                  const choices = Array.isArray(u.choices) ? u.choices : [];
                                  const correctChoice =
                                    typeof u.correct_choice === 'number' ? u.correct_choice : null;

                                  return (
                                    <article
                                      key={u.unit_key}
                                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="inline-flex h-6 min-w-6 px-1.5 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold tabular-nums">
                                            {toPersianDigits(String(u.position))}
                                          </span>
                                          <span className="font-semibold text-slate-800">{u.lesson || '—'}</span>
                                          {(u.chapter || u.subject0) && (
                                            <span className="text-[11px] text-slate-500">
                                              {[u.chapter, u.subject0].filter(Boolean).join(' · ')}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] ${DIFF_BADGE_CLASSES[u.difficulty_bucket] || DIFF_BADGE_CLASSES.unknown}`}>
                                            {DIFF_LABELS[u.difficulty_bucket] || 'نامشخص'}
                                            {u.borrowed_from ? ' (قرضی)' : ''}
                                          </span>
                                          {u.primary_ref_type && (
                                            <span className="inline-block rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600">
                                              {u.primary_ref_type}
                                              {u.primary_ref_year ? ` ${toPersianDigits(String(u.primary_ref_year))}` : ''}
                                            </span>
                                          )}
                                          {u.has_answer_key ? (
                                            <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700 font-medium">
                                              {correctChoice !== null
                                                ? `کلید: گزینه ${toPersianDigits(String(correctChoice + 1))}`
                                                : 'کلید موجود'}
                                            </span>
                                          ) : (
                                            <span className="inline-block rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] text-sky-700">
                                              دریافت کلید بعد از ساخت
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="space-y-2 text-[13px] text-slate-800">
                                        {u.stem_html && (
                                          <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-slate-700">
                                            <MathHtml html={u.stem_html} />
                                          </div>
                                        )}
                                        {hasRichHtml ? (
                                          <MathHtml html={u.question_html!} />
                                        ) : (
                                          <p className="text-slate-600 leading-relaxed">{u.snippet || '—'}</p>
                                        )}
                                      </div>

                                      {choices.length > 0 && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                                          {choices.map((choiceHtml, ci) => {
                                            const isCorrect = correctChoice === ci;
                                            return (
                                              <div
                                                key={ci}
                                                className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px] ${
                                                  isCorrect
                                                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                                                    : 'border-slate-200 bg-slate-50/40 text-slate-800'
                                                }`}
                                              >
                                                <span
                                                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                                                    isCorrect
                                                      ? 'bg-emerald-600 text-white'
                                                      : 'bg-slate-200 text-slate-700'
                                                  }`}
                                                >
                                                  {toPersianDigits(String(ci + 1))}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                  <MathHtml html={choiceHtml} />
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </article>
                                  );
                                })}
                              </div>
                            )}

                            <div className="flex justify-end pt-1">
                              <ActionButton
                                variant="secondary"
                                size="sm"
                                onClick={() => setExpandedExamId(null)}
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                                بستن پیش‌نمایش
                              </ActionButton>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </PageTabs>
    </div>
  );
};
