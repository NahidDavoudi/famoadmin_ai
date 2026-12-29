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
  Clock,
  Loader2,
  X,
  ClipboardCheck,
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

function parseBulkKeyInput(raw: string, questionCount: number, choiceCount: number): Record<number, number | null> {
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
      const m = pair.match(/^(\d+)[:\-](\d+)$/);
      if (!m) continue;
      const pos = Number(m[1]);
      const choice = Number(m[2]) - 1;
      if (pos >= 1 && pos <= questionCount && choice >= 0 && choice < choiceCount) {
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
  const [exams, setExams] = useState<OnlineExamAdminItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [shelves, setShelves] = useState<LernitoShelf[]>([]);
  const [shelfSearch, setShelfSearch] = useState('');

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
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
    if (!createOpen) return;
    API.getStudentsList()
      .then((res) => setStudents(Array.isArray(res.data) ? res.data : []))
      .catch(() => setStudents([]));
  }, [createOpen, API]);

  useEffect(() => {
    if (!createOpen || sourceType !== 'lernito_shelf') return;
    const t = window.setTimeout(() => {
      API.getLernitoShelves({ q: shelfSearch.trim() || undefined, per_page: 25 })
        .then((res) => setShelves(res.data?.shelves || []))
        .catch(() => setShelves([]));
    }, 200);
    return () => window.clearTimeout(t);
  }, [createOpen, sourceType, shelfSearch, API]);

  const resetCreateForm = () => {
    setTitle('');
    setExamDate(getTodayGregorianIso());
    setDurationMinutes('60');
    setSourceType('lernito_shelf');
    setAllowedMode('both');
    setSelectedShelfId(null);
    setSelectedStudentIds([]);
    setQuestionPdf(null);
    setAnswerPdf(null);
    setQuestionCount(30);
    setChoiceCount(4);
    setAnswerKey({});
    setBulkKeyText('');
    setSections([{ subject: '', chapter: '', start_position: 1, end_position: 30 }]);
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

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

        const validSections = sections
          .filter((s) => s.subject.trim() !== '')
          .map((s) => ({
            subject: s.subject.trim(),
            chapter: s.chapter?.trim() || null,
            start_position: Number(s.start_position),
            end_position: Number(s.end_position),
          }));
        fd.append('sections_json', JSON.stringify(validSections));

        await API.createOnlineExam(fd);
      }

      showToast('آزمون آنلاین با موفقیت ایجاد و منتسب شد.', 'success');
      setCreateOpen(false);
      resetCreateForm();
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

  const keyedCount = useMemo(
    () => Object.values(answerKey).filter((v) => v !== null && v !== undefined).length,
    [answerKey]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-slate-700" />
            <span>آزمون‌های آنلاین</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            تعریف آزمون از شلف لرنیتو یا آپلود PDF با پاسخبرگ دیجیتال و انتشار دستی پاسخنامه
          </p>
        </div>
        <ActionButton
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => {
            resetCreateForm();
            setCreateOpen(true);
          }}
        >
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
          <p className="text-sm text-slate-500 mt-1">
            می‌توانید یک شلف لرنیتو انتخاب کنید یا فایل PDF دفترچه سؤال را آپلود کرده و کلید آن را وارد کنید.
          </p>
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

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-slate-900">ایجاد آزمون آنلاین جدید</h2>
              <button
                type="button"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                onClick={() => setCreateOpen(false)}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">عنوان آزمون</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلاً آزمون جامع زیست و فیزیک هفته دوم"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">مدت زمان (دقیقه)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    placeholder="اختیاری"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">تاریخ آزمون</label>
                  <JalaliDatePicker value={examDate} onChange={setExamDate} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">منبع آزمون</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSourceType('lernito_shelf')}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        sourceType === 'lernito_shelf'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      <BookOpen className="w-4 h-4" />
                      شلف لرنیتو
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceType('uploaded_pdf')}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        sourceType === 'uploaded_pdf'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      <FileUp className="w-4 h-4" />
                      آپلود PDF
                    </button>
                  </div>
                </div>
              </div>

              {sourceType === 'lernito_shelf' ? (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">انتخاب شلف لرنیتو</label>
                    <input
                      type="text"
                      value={shelfSearch}
                      onChange={(e) => setShelfSearch(e.target.value)}
                      placeholder="جستجو در نام شلف..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm mb-2"
                    />
                    <select
                      value={selectedShelfId ?? ''}
                      onChange={(e) => setSelectedShelfId(e.target.value ? Number(e.target.value) : null)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      required
                    >
                      <option value="">یک شلف انتخاب کنید...</option>
                      {shelves.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.display_name || s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">حالت مجاز برای دانش‌آموز</label>
                    <select
                      value={allowedMode}
                      onChange={(e) => setAllowedMode(e.target.value as 'both' | 'interactive' | 'answer_sheet')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="both">هر دو حالت (تعاملی و دانلود PDF + پاسخبرگ دیجیتال)</option>
                      <option value="interactive">فقط حالت تعاملی سؤال‌به‌سؤال</option>
                      <option value="answer_sheet">فقط دانلود PDF + پاسخبرگ دیجیتال</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="bg-amber-50/40 border border-amber-200 rounded-2xl p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        فایل PDF دفترچه سؤال (الزامی)
                      </label>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(e) => setQuestionPdf(e.target.files?.[0] || null)}
                        className="w-full text-xs file:ml-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        فایل PDF پاسخنامه تشریحی (اختیاری)
                      </label>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(e) => setAnswerPdf(e.target.files?.[0] || null)}
                        className="w-full text-xs file:ml-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-slate-200 file:text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">تعداد کل سؤال‌ها</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={questionCount}
                        onChange={(e) => {
                          const next = Math.max(1, Math.min(300, Number(e.target.value) || 1));
                          setQuestionCount(next);
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">تعداد گزینه‌ها</label>
                      <select
                        value={choiceCount}
                        onChange={(e) => setChoiceCount(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value={4}>۴ گزینه‌ای</option>
                        <option value={2}>۲ گزینه‌ای</option>
                        <option value={5}>۵ گزینه‌ای</option>
                      </select>
                    </div>
                  </div>

                  {/* Question ranges mapped to subjects */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">بازه‌های درس (برای کارنامه درس‌به‌درس)</label>
                      <button
                        type="button"
                        className="text-xs font-semibold text-blue-700 hover:underline"
                        onClick={() =>
                          setSections((prev) => {
                            const lastEnd = prev[prev.length - 1]?.end_position || 0;
                            const nextStart = Math.min(questionCount, lastEnd + 1);
                            return [...prev, { subject: '', chapter: '', start_position: nextStart, end_position: questionCount }];
                          })
                        }
                      >
                        + افزودن بازه درس
                      </button>
                    </div>
                    {sections.map((sec, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          placeholder="نام درس (مثلاً ریاضی)"
                          value={sec.subject}
                          onChange={(e) =>
                            setSections((prev) => prev.map((it, i) => (i === idx ? { ...it, subject: e.target.value } : it)))
                          }
                          className="col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          max={questionCount}
                          value={sec.start_position}
                          onChange={(e) =>
                            setSections((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, start_position: Number(e.target.value) || 1 } : it))
                            )
                          }
                          className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-center"
                          placeholder="از"
                        />
                        <input
                          type="number"
                          min={1}
                          max={questionCount}
                          value={sec.end_position}
                          onChange={(e) =>
                            setSections((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, end_position: Number(e.target.value) || 1 } : it))
                            )
                          }
                          className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-center"
                          placeholder="تا"
                        />
                        <button
                          type="button"
                          className="col-span-1 text-rose-500 hover:text-rose-700 text-xs"
                          onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <X className="w-4 h-4 mx-auto" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Fast Answer Key Input */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">
                        کلید پاسخ ({toPersianDigits(keyedCount)} از {toPersianDigits(questionCount)} ثبت‌شده)
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={bulkKeyText}
                        onChange={(e) => setBulkKeyText(e.target.value)}
                        placeholder="Paste سریع: 1234124 یا 1:2, 2:4"
                        dir="ltr"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <ActionButton size="sm" variant="secondary" type="button" onClick={handleApplyBulkKey}>
                        اعمال کلید
                      </ActionButton>
                    </div>
                    <div className="max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {Array.from({ length: questionCount }, (_, idx) => {
                        const pos = idx + 1;
                        const sel = answerKey[pos] ?? null;
                        return (
                          <div key={pos} className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-slate-50">
                            <span className="text-xs font-bold text-slate-700 w-7 tabular-nums">{toPersianDigits(pos)}</span>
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
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  دانش‌آموزان ({toPersianDigits(selectedStudentIds.length)} نفر انتخاب‌شده)
                </label>
                <StudentMultiPicker
                  students={students}
                  selectedIds={selectedStudentIds}
                  onChange={setSelectedStudentIds}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <ActionButton variant="secondary" type="button" onClick={() => setCreateOpen(false)}>
                  انصراف
                </ActionButton>
                <ActionButton variant="primary" type="submit" disabled={submitting}>
                  {submitting ? 'در حال ثبت...' : 'ایجاد و انتساب آزمون'}
                </ActionButton>
              </div>
            </form>
          </div>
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
                    {(detailExam.participants || []).map((p) => (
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
                          {p.status === 'submitted' && p.percentage !== null ? `${toPersianDigits(p.percentage)}٪` : '—'}
                        </td>
                      </tr>
                    ))}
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
