import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  FileUp,
  BookOpen,
  Eye,
  EyeOff,
  Trash2,
  Users,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  X,
  ClipboardCheck,
  ArrowRight,
  FileText,
  Eraser,
  Search,
} from 'lucide-react';
import {
  useFeatureApi,
  type LernitoShelf,
  type OnlineExamAdminItem,
  type OnlineExamSection,
  type Student,
  type ToastType,
} from '@famo/feature-core';
import {
  ActionButton,
  ConfirmModal,
  JalaliDatePicker,
  formatJalaliLong,
  getTodayGregorianIso,
  toPersianDigits,
} from '@famo/ui';
import { StudentMultiPicker } from './components/StudentMultiPicker';

export interface OnlineExamsPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

const CHOICE_FA = ['۱', '۲', '۳', '۴', '۵', '۶'];
const QUICK_DURATIONS = [30, 45, 60, 90, 120];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseBulkKeyInput(
  raw: string,
  questionCount: number,
  choiceCount: number
): Record<number, number | null> {
  const result: Record<number, number | null> = {};
  const normalized = raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();
  if (!normalized) return result;

  // Format 1: "1:2, 2:4" or "1-2 2-4"
  if (/[:\-]/.test(normalized)) {
    const pairs = normalized.split(/[\s,،;]+/).filter(Boolean);
    for (const pair of pairs) {
      const m = pair.match(/^(\d+)[:\-](\d+|\.|_)$/);
      if (!m) continue;
      const pos = Number(m[1]);
      if (pos < 1 || pos > questionCount) continue;
      if (m[2] === '0' || m[2] === '.' || m[2] === '_') {
        result[pos] = null;
        continue;
      }
      const choice = Number(m[2]) - 1;
      if (choice >= 0 && choice < choiceCount) {
        result[pos] = choice;
      }
    }
    return result;
  }

  // Format 2: continuous digits e.g. "12341204" (0 or . = blank)
  const chars = normalized.replace(/[\s,،]/g, '');
  for (let i = 0; i < Math.min(chars.length, questionCount); i++) {
    const ch = chars[i];
    if (ch === '0' || ch === '.' || ch === '_') {
      result[i + 1] = null;
    } else if (/^\d$/.test(ch)) {
      const c = Number(ch) - 1;
      if (c >= 0 && c < choiceCount) result[i + 1] = c;
    }
  }
  return result;
}

export const OnlineExamsPage: React.FC<OnlineExamsPageProps> = ({ showToast }) => {
  const API = useFeatureApi();
  const [view, setView] = useState<'list' | 'create'>('list');
  const [exams, setExams] = useState<OnlineExamAdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [shelves, setShelves] = useState<LernitoShelf[]>([]);
  const [shelvesLoading, setShelvesLoading] = useState(false);
  const [shelfSearch, setShelfSearch] = useState('');

  // Create form state
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState(getTodayGregorianIso());
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [sourceType, setSourceType] = useState<'lernito_shelf' | 'uploaded_pdf'>('lernito_shelf');
  const [allowedMode, setAllowedMode] = useState<'both' | 'interactive' | 'answer_sheet'>('both');
  const [selectedShelfId, setSelectedShelfId] = useState<number | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [questionPdf, setQuestionPdf] = useState<File | null>(null);
  const [answerPdf, setAnswerPdf] = useState<File | null>(null);
  const [questionCount, setQuestionCount] = useState(30);
  const [choiceCount, setChoiceCount] = useState(4);
  const [answerKey, setAnswerKey] = useState<Record<number, number | null>>({});
  const [bulkKeyText, setBulkKeyText] = useState('');
  const [sections, setSections] = useState<OnlineExamSection[]>([
    { subject: '', chapter: '', start_position: 1, end_position: 30 },
  ]);

  // Detail & delete state
  const [detailExam, setDetailExam] = useState<OnlineExamAdminItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OnlineExamAdminItem | null>(null);
  const [releaseBusyId, setReleaseBusyId] = useState<number | null>(null);

  const loadExams = useCallback(async () => {
    if (!API.listOnlineExams) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await API.listOnlineExams();
      setExams(res.data?.exams || []);
    } catch (err) {
      showToast((err as Error).message || 'خطا در دریافت آزمون‌های آنلاین', 'error');
    } finally {
      setLoading(false);
    }
  }, [API, showToast]);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (view !== 'create') return;
    API.getStudentsList()
      .then((res) => setStudents(Array.isArray(res.data) ? res.data : []))
      .catch(() => setStudents([]));
  }, [view, API]);

  useEffect(() => {
    if (view !== 'create' || sourceType !== 'lernito_shelf') return;
    let active = true;
    setShelvesLoading(true);
    const t = window.setTimeout(() => {
      API.getLernitoShelves({ q: shelfSearch.trim() || undefined, per_page: 40 })
        .then((res) => {
          if (active) setShelves(res.data?.shelves || []);
        })
        .catch(() => {
          if (active) setShelves([]);
        })
        .finally(() => {
          if (active) setShelvesLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [view, sourceType, shelfSearch, API]);

  const resetCreateForm = () => {
    setTitle('');
    setExamDate(getTodayGregorianIso());
    setDurationMinutes('60');
    setSourceType('lernito_shelf');
    setAllowedMode('both');
    setSelectedShelfId(null);
    setSelectedStudentIds([]);
    setShelfSearch('');
    setQuestionPdf(null);
    setAnswerPdf(null);
    setQuestionCount(30);
    setChoiceCount(4);
    setAnswerKey({});
    setBulkKeyText('');
    setSections([{ subject: '', chapter: '', start_position: 1, end_position: 30 }]);
  };

  const openCreatePage = () => {
    resetCreateForm();
    setView('create');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeCreatePage = () => {
    setView('list');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyBulkKey = () => {
    const parsed = parseBulkKeyInput(bulkKeyText, questionCount, choiceCount);
    const count = Object.keys(parsed).length;
    if (count === 0) {
      showToast('فرمت کلید معتبر نیست (مثلاً 123412 یا 1:2, 2:4)', 'error');
      return;
    }
    setAnswerKey((prev) => ({ ...prev, ...parsed }));
    showToast(`کلید ${toPersianDigits(count)} سؤال وارد شد.`, 'success');
  };

  const selectedShelf = useMemo(
    () => shelves.find((s) => s.id === selectedShelfId) || null,
    [shelves, selectedShelfId]
  );

  const keyedCount = useMemo(
    () => Object.values(answerKey).filter((v) => v !== null && v !== undefined).length,
    [answerKey]
  );

  const sectionCoveredCount = useMemo(() => {
    const covered = new Set<number>();
    for (const s of sections) {
      if (!s.subject.trim()) continue;
      const start = Math.max(1, Number(s.start_position) || 0);
      const end = Math.min(questionCount, Number(s.end_position) || 0);
      for (let i = start; i <= end; i++) covered.add(i);
    }
    return covered.size;
  }, [sections, questionCount]);

  // Split 1..questionCount into 10-question blocks for easy scanning
  const keyBlocks = useMemo(() => {
    const blocks: Array<{ start: number; end: number; positions: number[] }> = [];
    for (let start = 1; start <= questionCount; start += 10) {
      const end = Math.min(questionCount, start + 9);
      const positions: number[] = [];
      for (let p = start; p <= end; p++) positions.push(p);
      blocks.push({ start, end, positions });
    }
    return blocks;
  }, [questionCount]);

  const checklist = useMemo(
    () => [
      { label: 'عنوان آزمون وارد شده', done: title.trim().length > 0 },
      {
        label: sourceType === 'lernito_shelf' ? 'شلف لرنیتو انتخاب شده' : 'فایل PDF دفترچه سؤال آپلود شده',
        done: sourceType === 'lernito_shelf' ? Boolean(selectedShelfId) : Boolean(questionPdf),
      },
      ...(sourceType === 'uploaded_pdf'
        ? [{ label: `کلید پاسخ (${toPersianDigits(keyedCount)}/${toPersianDigits(questionCount)})`, done: keyedCount > 0 }]
        : []),
      {
        label: `دانش‌آموزان (${toPersianDigits(selectedStudentIds.length)} نفر)`,
        done: selectedStudentIds.length > 0,
      },
    ],
    [title, sourceType, selectedShelfId, questionPdf, keyedCount, questionCount, selectedStudentIds.length]
  );

  const handleCreateSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!API.createOnlineExam) return;
    if (!title.trim()) {
      showToast('عنوان آزمون را وارد کنید.', 'error');
      return;
    }
    if (selectedStudentIds.length === 0) {
      showToast('حداقل یک دانش‌آموز انتخاب کنید.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (sourceType === 'lernito_shelf') {
        if (!selectedShelfId) {
          showToast('یک شلف لرنیتو انتخاب کنید.', 'error');
          setSubmitting(false);
          return;
        }
        await API.createOnlineExam({
          title: title.trim(),
          exam_date: examDate,
          source_type: 'lernito_shelf',
          allowed_mode: allowedMode,
          shelf_id: selectedShelfId,
          duration_minutes: durationMinutes ? Number(durationMinutes) : null,
          student_ids: selectedStudentIds,
        });
      } else {
        if (!questionPdf) {
          showToast('آپلود فایل PDF دفترچه سؤال الزامی است.', 'error');
          setSubmitting(false);
          return;
        }
        if (keyedCount === 0) {
          showToast('حداقل کلید یک سؤال را وارد کنید.', 'error');
          setSubmitting(false);
          return;
        }
        const namedSections = sections
          .filter((s) => s.subject.trim() !== '')
          .map((s) => ({
            subject: s.subject.trim(),
            chapter: s.chapter?.trim() || null,
            start_position: Number(s.start_position),
            end_position: Number(s.end_position),
          }))
          .sort((a, b) => a.start_position - b.start_position);
        let prevEnd = 0;
        for (const sec of namedSections) {
          if (sec.start_position < 1 || sec.end_position < sec.start_position || sec.end_position > questionCount) {
            showToast(`بازه‌ی شماره سؤال درس «${sec.subject}» نامعتبر است.`, 'error');
            setSubmitting(false);
            return;
          }
          if (sec.start_position <= prevEnd) {
            showToast(`بازه‌ی درس «${sec.subject}» با بازه‌ی قبلی هم‌پوشانی دارد.`, 'error');
            setSubmitting(false);
            return;
          }
          prevEnd = sec.end_position;
        }
        const fd = new FormData();
        fd.append('title', title.trim());
        fd.append('exam_date', examDate);
        fd.append('source_type', 'uploaded_pdf');
        fd.append('allowed_mode', 'answer_sheet');
        fd.append('question_count', String(questionCount));
        fd.append('choice_count', String(choiceCount));
        if (durationMinutes) fd.append('duration_minutes', durationMinutes);
        fd.append('student_ids', JSON.stringify(selectedStudentIds));
        fd.append('question_pdf', questionPdf);
        if (answerPdf) fd.append('answer_pdf', answerPdf);

        const keyArray = Array.from({ length: questionCount }, (_, idx) => ({
          position: idx + 1,
          correct_choice: answerKey[idx + 1] ?? null,
        }));
        fd.append('answer_key_json', JSON.stringify(keyArray));

        fd.append('sections_json', JSON.stringify(namedSections));

        await API.createOnlineExam(fd);
      }

      showToast('آزمون آنلاین با موفقیت ایجاد و منتسب شد.', 'success');
      resetCreateForm();
      setView('list');
      await loadExams();
    } catch (err) {
      showToast((err as Error).message || 'خطا در ایجاد آزمون آنلاین', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRelease = async (exam: OnlineExamAdminItem) => {
    if (!API.toggleOnlineExamRelease) return;
    setReleaseBusyId(exam.id);
    try {
      const next = !exam.answers_released;
      const res = await API.toggleOnlineExamRelease(exam.id, next);
      setExams((prev) => prev.map((it) => (it.id === exam.id ? { ...it, ...res.data } : it)));
      if (detailExam?.id === exam.id) setDetailExam(res.data);
      showToast(next ? 'پاسخنامه برای دانش‌آموزان منتشر شد.' : 'نمایش پاسخنامه دوباره مخفی شد.', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در تغییر وضعیت انتشار پاسخنامه', 'error');
    } finally {
      setReleaseBusyId(null);
    }
  };

  const handleOpenDetail = async (exam: OnlineExamAdminItem) => {
    if (!API.getOnlineExam) return;
    setDetailExam(exam);
    setDetailLoading(true);
    try {
      const res = await API.getOnlineExam(exam.id);
      setDetailExam(res.data);
    } catch (err) {
      showToast((err as Error).message || 'خطا در دریافت جزئیات آزمون', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !API.deleteOnlineExam) return;
    try {
      await API.deleteOnlineExam(deleteTarget.id);
      setExams((prev) => prev.filter((it) => it.id !== deleteTarget.id));
      if (detailExam?.id === deleteTarget.id) setDetailExam(null);
      showToast('آزمون آنلاین حذف شد.', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در حذف آزمون', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  // ── Full-Page Create View ──────────────────────────────────────────────────
  if (view === 'create') {
    return (
      <form onSubmit={handleCreateSubmit} className="space-y-6 pb-10">
        {/* Sticky Action Header */}
        <div className="sticky top-0 z-20 -mx-2 px-3 py-3 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={closeCreatePage}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              aria-label="بازگشت به فهرست آزمون‌ها"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                ایجاد آزمون آنلاین جدید
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {sourceType === 'lernito_shelf' ? 'منبع: شلف لرنیتو' : 'منبع: آپلود دفترچه PDF'}
                {' · '}
                {toPersianDigits(selectedStudentIds.length)} دانش‌آموز انتخاب‌شده
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ActionButton variant="secondary" type="button" onClick={closeCreatePage}>
              انصراف
            </ActionButton>
            <ActionButton variant="primary" type="submit" disabled={submitting}>
              {submitting ? 'در حال ثبت...' : 'ایجاد و انتساب آزمون'}
            </ActionButton>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Basic Info */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                  ۱
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">اطلاعات اصلی آزمون</h3>
                  <p className="text-xs text-slate-500">عنوان، تاریخ برگزاری و مدت زمان آزمون</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">عنوان آزمون</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً آزمون جامع زیست و فیزیک هفته دوم"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-700 focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">تاریخ آزمون</label>
                  <JalaliDatePicker value={examDate} onChange={setExamDate} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">مدت زمان (دقیقه)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    placeholder="خالی = بدون محدودیت زمان"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <button
                      type="button"
                      onClick={() => setDurationMinutes('')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        durationMinutes === ''
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      بدون زمان
                    </button>
                    {QUICK_DURATIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDurationMinutes(String(m))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors tabular-nums ${
                          durationMinutes === String(m)
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {toPersianDigits(m)}′
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Step 2: Source Selector */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                  ۲
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">منبع آزمون</h3>
                  <p className="text-xs text-slate-500">یک شلف لرنیتو انتخاب کنید یا فایل PDF دفترچه سؤال را آپلود کنید</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSourceType('lernito_shelf')}
                  className={`text-right p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                    sourceType === 'lernito_shelf'
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:border-slate-400'
                  }`}
                >
                  <BookOpen className="w-5 h-5 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-bold text-sm">شلف لرنیتو</div>
                    <div
                      className={`text-xs mt-1 ${
                        sourceType === 'lernito_shelf' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      سؤال‌ها، فرمول‌ها، کلید و PDF چاپی خودکار از شلف خوانده می‌شوند
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSourceType('uploaded_pdf')}
                  className={`text-right p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                    sourceType === 'uploaded_pdf'
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:border-slate-400'
                  }`}
                >
                  <FileUp className="w-5 h-5 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-bold text-sm">آپلود فایل PDF</div>
                    <div
                      className={`text-xs mt-1 ${
                        sourceType === 'uploaded_pdf' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      دانش‌آموز PDF را دانلود کرده و جواب‌ها را در پاسخبرگ دیجیتال وارد می‌کند
                    </div>
                  </div>
                </button>
              </div>

              {sourceType === 'lernito_shelf' ? (
                <div className="space-y-4 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">انتخاب شلف لرنیتو</label>
                    <div className="relative mb-2.5">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={shelfSearch}
                        onChange={(e) => setShelfSearch(e.target.value)}
                        placeholder="جستجو در نام شلف..."
                        className="w-full rounded-xl border border-slate-300 bg-white pr-9 pl-3 py-2 text-sm"
                      />
                    </div>
                    <div className="border border-slate-200 rounded-xl max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {shelvesLoading ? (
                        <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          در حال جستجو...
                        </div>
                      ) : shelves.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-500">شلفی یافت نشد.</div>
                      ) : (
                        shelves.map((s) => {
                          const active = selectedShelfId === s.id;
                          const qCount = s.effective_question_count ?? s.question_count ?? 0;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedShelfId(s.id)}
                              className={`w-full text-right px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                                active ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                {active ? (
                                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                                ) : (
                                  <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                                )}
                                <span className={`text-sm truncate ${active ? 'font-bold' : 'font-medium'}`}>
                                  {s.display_name || s.title}
                                </span>
                              </div>
                              <span className="text-xs text-slate-500 shrink-0 tabular-nums">
                                {toPersianDigits(qCount)} سؤال
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                    {selectedShelf && (
                      <p className="text-xs text-emerald-700 font-semibold mt-2">
                        شلف انتخاب‌شده: {selectedShelf.display_name || selectedShelf.title}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">حالت مجاز برای دانش‌آموز</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          { id: 'both', title: 'هر دو حالت', sub: 'تعاملی یا PDF + پاسخبرگ' },
                          { id: 'interactive', title: 'فقط تعاملی', sub: 'سؤال‌به‌سؤال داخل سایت' },
                          { id: 'answer_sheet', title: 'فقط پاسخبرگ', sub: 'دانلود PDF + ورود گزینه' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAllowedMode(opt.id)}
                          className={`p-3 rounded-xl border text-right transition-colors ${
                            allowedMode === opt.id
                              ? 'border-blue-600 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6 pt-1">
                  {/* PDF Upload Dropzones */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="relative flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:border-slate-500 hover:bg-slate-50 cursor-pointer text-center transition-colors">
                      <FileText className="w-7 h-7 text-slate-500" />
                      <div>
                        <div className="text-xs font-bold text-slate-800">فایل PDF دفترچه سؤال (الزامی)</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {questionPdf
                            ? `${questionPdf.name} · ${formatBytes(questionPdf.size)}`
                            : 'برای انتخاب فایل کلیک کنید (حداکثر ۱۰MB)'}
                        </div>
                      </div>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          if (file) {
                            if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
                              showToast('فقط فایل PDF مجاز است.', 'error');
                              e.target.value = '';
                              return;
                            }
                            if (file.size > 10 * 1024 * 1024) {
                              showToast('حجم فایل PDF نباید بیشتر از ۱۰ مگابایت باشد.', 'error');
                              e.target.value = '';
                              return;
                            }
                          }
                          setQuestionPdf(file);
                        }}
                      />
                    </label>

                    <label className="relative flex flex-col items-center justify-center gap-2 p-5 rounded-2xl border-2 border-dashed border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50/50 cursor-pointer text-center transition-colors">
                      <FileUp className="w-7 h-7 text-slate-400" />
                      <div>
                        <div className="text-xs font-bold text-slate-700">PDF پاسخنامه تشریحی (اختیاری)</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {answerPdf
                            ? `${answerPdf.name} · ${formatBytes(answerPdf.size)}`
                            : 'فقط پس از انتشار دستی توسط شما نمایش داده می‌شود'}
                        </div>
                      </div>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          if (file) {
                            if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
                              showToast('فقط فایل PDF مجاز است.', 'error');
                              e.target.value = '';
                              return;
                            }
                            if (file.size > 10 * 1024 * 1024) {
                              showToast('حجم فایل PDF نباید بیشتر از ۱۰ مگابایت باشد.', 'error');
                              e.target.value = '';
                              return;
                            }
                          }
                          setAnswerPdf(file);
                        }}
                      />
                    </label>
                  </div>

                  {/* Question count + Choice count */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">تعداد کل سؤال‌ها</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={questionCount}
                        onChange={(e) => {
                          const next = Math.max(1, Math.min(300, Number(e.target.value) || 1));
                          setQuestionCount(next);
                          setSections((prev) =>
                            prev.map((sec, idx) => ({
                              ...sec,
                              start_position: Math.min(Math.max(1, sec.start_position), next),
                              end_position:
                                prev.length === 1 && idx === 0 && sec.end_position === questionCount
                                  ? next
                                  : Math.min(Math.max(1, sec.end_position), next),
                            }))
                          );
                          setAnswerKey((prev) => {
                            const nextKey: Record<number, number | null> = {};
                            for (const [k, v] of Object.entries(prev)) {
                              const pos = Number(k);
                              if (pos >= 1 && pos <= next) nextKey[pos] = v;
                            }
                            return nextKey;
                          });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">تعداد گزینه‌ها</label>
                      <select
                        value={choiceCount}
                        onChange={(e) => {
                          const nextChoice = Number(e.target.value);
                          setChoiceCount(nextChoice);
                          setAnswerKey((prev) => {
                            const nextKey: Record<number, number | null> = {};
                            for (const [k, v] of Object.entries(prev)) {
                              const pos = Number(k);
                              nextKey[pos] = v !== null && v !== undefined && v < nextChoice ? v : null;
                            }
                            return nextKey;
                          });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value={4}>۴ گزینه‌ای</option>
                        <option value={2}>۲ گزینه‌ای</option>
                        <option value={5}>۵ گزینه‌ای</option>
                      </select>
                    </div>
                  </div>

                  {/* Subject Ranges */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-3 bg-slate-50/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">بازه‌های درس</h4>
                        <p className="text-[11px] text-slate-500">
                          پوشش فعلی: {toPersianDigits(sectionCoveredCount)} از {toPersianDigits(questionCount)} سؤال
                        </p>
                      </div>
                      <button
                        type="button"
                        className="text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"
                        onClick={() =>
                          setSections((prev) => {
                            const lastEnd = prev[prev.length - 1]?.end_position || 0;
                            const nextStart = Math.min(questionCount, lastEnd + 1);
                            return [
                              ...prev,
                              { subject: '', chapter: '', start_position: nextStart, end_position: questionCount },
                            ];
                          })
                        }
                      >
                        + افزودن بازه درس
                      </button>
                    </div>

                    <div className="space-y-2">
                      {sections.map((sec, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            placeholder="نام درس (مثلاً ریاضی)"
                            value={sec.subject}
                            onChange={(e) =>
                              setSections((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, subject: e.target.value } : it))
                              )
                            }
                            className="col-span-5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            max={questionCount}
                            value={sec.start_position}
                            onChange={(e) =>
                              setSections((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, start_position: Number(e.target.value) || 1 } : it
                                )
                              )
                            }
                            className="col-span-3 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs text-center tabular-nums"
                            placeholder="از سؤال"
                          />
                          <input
                            type="number"
                            min={1}
                            max={questionCount}
                            value={sec.end_position}
                            onChange={(e) =>
                              setSections((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, end_position: Number(e.target.value) || 1 } : it
                                )
                              )
                            }
                            className="col-span-3 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs text-center tabular-nums"
                            placeholder="تا سؤال"
                          />
                          <button
                            type="button"
                            className="col-span-1 text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50"
                            onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="حذف بازه"
                          >
                            <X className="w-4 h-4 mx-auto" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Answer Key Blocks (10-question Konkoor style) */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                          کلید پاسخ ({toPersianDigits(keyedCount)} از {toPersianDigits(questionCount)} ثبت‌شده)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          می‌توانید کلید را یکجا Paste کنید یا مستقیماً روی گزینه‌ها کلیک کنید
                        </p>
                      </div>
                      {keyedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setAnswerKey({})}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg"
                        >
                          <Eraser className="w-3.5 h-3.5" />
                          پاک‌کردن کلید
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={bulkKeyText}
                        onChange={(e) => setBulkKeyText(e.target.value)}
                        placeholder="Paste سریع: 1234124 یا 1:2, 2:4 (۰ برای بدون کلید)"
                        dir="ltr"
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <ActionButton size="sm" variant="secondary" type="button" onClick={handleApplyBulkKey}>
                        اعمال کلید
                      </ActionButton>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                      {keyBlocks.map((block) => (
                        <div key={block.start} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                          <div className="bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 tabular-nums">
                            سؤال {toPersianDigits(block.start)} تا {toPersianDigits(block.end)}
                          </div>
                          <div className="p-2 space-y-1">
                            {block.positions.map((pos, offset) => {
                              const sel = answerKey[pos] ?? null;
                              return (
                                <div
                                  key={pos}
                                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 ${
                                    offset === 5 ? 'border-t border-slate-200 pt-2 mt-1' : ''
                                  }`}
                                >
                                  <span className="text-xs font-bold text-slate-700 w-7 tabular-nums">
                                    {toPersianDigits(String(pos).padStart(2, '0'))}
                                  </span>
                                  <div className="flex gap-1">
                                    {Array.from({ length: choiceCount }, (_, cIdx) => (
                                      <button
                                        key={cIdx}
                                        type="button"
                                        onClick={() =>
                                          setAnswerKey((prev) => ({
                                            ...prev,
                                            [pos]: prev[pos] === cIdx ? null : cIdx,
                                          }))
                                        }
                                        className={`w-7 h-7 rounded-full text-xs font-bold border transition-colors ${
                                          sel === cIdx
                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                            : 'bg-white text-slate-700 border-slate-300 hover:border-slate-500'
                                        }`}
                                      >
                                        {CHOICE_FA[cIdx]}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Sticky Sidebar Column */}
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                  ۳
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">دانش‌آموزان</h3>
                  <p className="text-[11px] text-slate-500">
                    {toPersianDigits(selectedStudentIds.length)} نفر انتخاب‌شده
                  </p>
                </div>
              </div>
              <StudentMultiPicker
                students={students}
                selectedIds={selectedStudentIds}
                onChange={setSelectedStudentIds}
                shelfHintText={selectedShelf ? selectedShelf.display_name || selectedShelf.title : ''}
              />
            </section>

            <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900">چک‌لیست قبل از ثبت</h3>
              <ul className="space-y-2">
                {checklist.map((item) => (
                  <li key={item.label} className="flex items-center gap-2 text-xs">
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <span className={item.done ? 'text-slate-800 font-medium' : 'text-slate-500'}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                پاسخنامه به‌صورت پیش‌فرض <strong>مخفی</strong> است و هر زمان بخواهید به‌صورت دستی از لیست آزمون‌ها منتشرش می‌کنید.
              </p>
              <ActionButton
                variant="primary"
                type="submit"
                disabled={submitting}
                className="w-full justify-center"
              >
                {submitting ? 'در حال ثبت...' : 'ایجاد و انتساب آزمون'}
              </ActionButton>
            </section>
          </div>
        </div>
      </form>
    );
  }

  // ── List View ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-slate-700" />
            <span>آزمون‌های آنلاین</span>
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            تعریف آزمون از شلف لرنیتو یا آپلود PDF با پاسخبرگ دیجیتال و انتشار دستی پاسخنامه
          </p>
        </div>
        <ActionButton variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreatePage}>
          ایجاد آزمون آنلاین
        </ActionButton>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin ml-2" />
          در حال بارگذاری...
        </div>
      ) : exams.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="font-semibold text-slate-700">هنوز آزمون آنلاینی تعریف نشده است</p>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            می‌توانید یک شلف لرنیتو انتخاب کنید یا فایل PDF دفترچه سؤال را آپلود کرده و کلید آن را وارد کنید.
          </p>
          <ActionButton variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreatePage}>
            ساخت اولین آزمون آنلاین
          </ActionButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        exam.source_type === 'lernito_shelf'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {exam.source_type === 'lernito_shelf' ? (
                        <BookOpen className="w-3.5 h-3.5" />
                      ) : (
                        <FileUp className="w-3.5 h-3.5" />
                      )}
                      {exam.source_type === 'lernito_shelf' ? 'شلف لرنیتو' : 'فایل PDF'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        exam.answers_released
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {exam.answers_released ? 'پاسخنامه منتشر شده' : 'پاسخنامه مخفی'}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 truncate">{exam.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {formatJalaliLong(exam.exam_date)} · {toPersianDigits(exam.question_count)} سؤال
                    {exam.duration_minutes ? ` · ${toPersianDigits(exam.duration_minutes)} دقیقه` : ' · بدون زمان'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-50 rounded-xl p-2.5">
                  <div className="text-xs text-slate-500 flex items-center justify-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    منتسب‌شده
                  </div>
                  <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
                    {toPersianDigits(exam.assigned_count)}
                  </div>
                </div>
                <div className="bg-amber-50/70 rounded-xl p-2.5">
                  <div className="text-xs text-amber-700 flex items-center justify-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    در حال انجام
                  </div>
                  <div className="font-bold text-amber-800 mt-0.5 tabular-nums">
                    {toPersianDigits(exam.in_progress_count)}
                  </div>
                </div>
                <div className="bg-emerald-50/70 rounded-xl p-2.5">
                  <div className="text-xs text-emerald-700 flex items-center justify-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    ثبت‌شده
                  </div>
                  <div className="font-bold text-emerald-800 mt-0.5 tabular-nums">
                    {toPersianDigits(exam.submitted_count)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <ActionButton
                  size="sm"
                  variant={exam.answers_released ? 'secondary' : 'primary'}
                  icon={exam.answers_released ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  disabled={releaseBusyId === exam.id}
                  onClick={() => void handleToggleRelease(exam)}
                >
                  {exam.answers_released ? 'مخفی کردن پاسخنامه' : 'انتشار پاسخنامه'}
                </ActionButton>
                <ActionButton size="sm" variant="secondary" onClick={() => void handleOpenDetail(exam)}>
                  وضعیت شرکت‌کننده‌ها
                </ActionButton>
                <button
                  type="button"
                  className="mr-auto p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="حذف آزمون"
                  onClick={() => setDeleteTarget(exam)}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail / Participants Modal */}
      {detailExam && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{detailExam.title}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  {formatJalaliLong(detailExam.exam_date)} · وضعیت پاسخنامه:{' '}
                  {detailExam.answers_released ? 'منتشر شده' : 'مخفی'}
                </p>
              </div>
              <button
                type="button"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                onClick={() => setDetailExam(null)}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-10 text-center text-slate-500 text-sm">در حال دریافت...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-right">دانش‌آموز</th>
                      <th className="py-2 text-right">وضعیت</th>
                      <th className="py-2 text-center">درست</th>
                      <th className="py-2 text-center">غلط</th>
                      <th className="py-2 text-center">نزده</th>
                      <th className="py-2 text-center">درصد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detailExam.participants || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                          هنوز دانش‌آموزی به این آزمون منتسب نشده است.
                        </td>
                      </tr>
                    ) : (
                      (detailExam.participants || []).map((p) => (
                        <tr key={p.student_id} className="border-b border-slate-100">
                          <td className="py-2.5 font-semibold text-slate-900">{p.student_name}</td>
                          <td className="py-2.5 text-xs">
                            {p.status === 'submitted'
                              ? 'ثبت‌شده'
                              : p.status === 'in_progress'
                              ? 'در حال انجام'
                              : 'شروع‌نشده'}
                          </td>
                          <td className="py-2.5 text-center text-emerald-700 tabular-nums">
                            {p.status === 'submitted' ? toPersianDigits(p.correct_count) : '—'}
                          </td>
                          <td className="py-2.5 text-center text-rose-600 tabular-nums">
                            {p.status === 'submitted' ? toPersianDigits(p.wrong_count) : '—'}
                          </td>
                          <td className="py-2.5 text-center text-slate-500 tabular-nums">
                            {p.status === 'submitted' ? toPersianDigits(p.blank_count) : '—'}
                          </td>
                          <td className="py-2.5 text-center font-bold tabular-nums" dir="ltr">
                            {p.status === 'submitted' && p.percentage !== null
                              ? `${toPersianDigits(p.percentage)}٪`
                              : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="حذف آزمون آنلاین"
        message={`آیا از حذف آزمون «${deleteTarget?.title || ''}» اطمینان دارید؟`}
        confirmText="حذف"
        cancelText="انصراف"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
