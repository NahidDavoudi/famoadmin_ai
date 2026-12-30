import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Users,
  Check,
  Loader2,
  X,
  ClipboardList,
  RotateCcw,
} from 'lucide-react';
import {
  useFeatureApi,
  type DescriptiveExamScoreItem,
  type DescriptiveExamTerm,
  type Student,
  type ToastType,
} from '@famo/feature-core';
import {
  ActionButton,
  ConfirmModal,
  JalaliDatePicker,
  Modal,
  formatGregorianToJalali,
  getTodayGregorianIso,
  toPersianDigits,
} from '@famo/ui';

export interface DescriptiveExamsPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

const TERM_LABELS: Record<DescriptiveExamTerm, string> = {
  first: 'نوبت اول',
  second: 'نوبت دوم',
};

const QUICK_MAX_SCORES = [20, 25, 40, 100];

function normalizeNumericInput(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[٫،]/g, '.')
    .trim();
}

function formatScoreNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const num = Number(value);
  const str = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
  return toPersianDigits(str);
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const obj = err as { message?: string; error?: string | { message?: string } };
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error;
    if (obj.error && typeof obj.error === 'object' && obj.error.message) return obj.error.message;
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
  }
  return fallback;
}

export const DescriptiveExamsPage: React.FC<DescriptiveExamsPageProps> = ({ showToast }) => {
  const api = useFeatureApi();
  const [mode, setMode] = useState<'list' | 'bulk'>('list');

  // List state
  const [items, setItems] = useState<DescriptiveExamScoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [termFilter, setTermFilter] = useState<DescriptiveExamTerm | ''>('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);

  // Students for bulk entry
  const [students, setStudents] = useState<Student[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);

  // Bulk form state
  const [bulkSubject, setBulkSubject] = useState('');
  const [bulkTerm, setBulkTerm] = useState<DescriptiveExamTerm>('first');
  const [bulkMaxScore, setBulkMaxScore] = useState('20');
  const [bulkExamDate, setBulkExamDate] = useState(getTodayGregorianIso());
  const [bulkNote, setBulkNote] = useState('');
  const [bulkStudentSearch, setBulkStudentSearch] = useState('');
  const [bulkGradeFilter, setBulkGradeFilter] = useState<string>('');
  const [bulkScores, setBulkScores] = useState<Record<number, string>>({});
  const [bulkNotes, setBulkNotes] = useState<Record<number, string>>({});
  const [bulkSaving, setBulkSaving] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<DescriptiveExamScoreItem | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editTerm, setEditTerm] = useState<DescriptiveExamTerm>('first');
  const [editScore, setEditScore] = useState('');
  const [editMaxScore, setEditMaxScore] = useState('20');
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Delete state
  const [deleting, setDeleting] = useState<DescriptiveExamScoreItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadSubjects = useCallback(async () => {
    if (!api.listDescriptiveExamSubjects) return;
    try {
      const res = await api.listDescriptiveExamSubjects();
      if (res.success && Array.isArray(res.data?.subjects)) {
        setSubjects(res.data.subjects);
      }
    } catch {
      // Non-blocking autocomplete
    }
  }, [api]);

  const loadList = useCallback(
    async (targetPage = page) => {
      if (!api.listDescriptiveExams) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await api.listDescriptiveExams({
          page: targetPage,
          per_page: 25,
          search: search.trim() || undefined,
          term: termFilter || undefined,
          subject: subjectFilter || undefined,
        });
        if (res.success) {
          setItems(Array.isArray(res.data) ? res.data : []);
          const pag = res.pagination;
          setTotal(pag?.total ?? 0);
          setTotalPages(Math.max(1, pag?.total_pages ?? 1));
        }
      } catch (err) {
        showToast(extractApiErrorMessage(err, 'خطا در دریافت نمرات تشریحی'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [api, page, search, termFilter, subjectFilter, showToast]
  );

  const loadStudents = useCallback(async () => {
    setStudentsLoading(true);
    try {
      const res = await api.getStudentsList();
      if (res.success && Array.isArray(res.data)) {
        setStudents(res.data);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'خطا در دریافت لیست دانش‌آموزان'), 'error');
    } finally {
      setStudentsLoading(false);
    }
  }, [api, showToast]);

  useEffect(() => {
    void loadSubjects();
  }, [loadSubjects]);

  useEffect(() => {
    void loadList(page);
  }, [loadList, page]);

  useEffect(() => {
    if (mode === 'bulk' && students.length === 0) {
      void loadStudents();
    }
  }, [mode, students.length, loadStudents]);

  const gradeOptions = useMemo(() => {
    const set = new Set<number>();
    students.forEach((s) => {
      if (s.grade) set.add(Number(s.grade));
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = bulkStudentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (bulkGradeFilter && String(s.grade) !== bulkGradeFilter) return false;
      if (q && !String(s.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, bulkStudentSearch, bulkGradeFilter]);

  const filledEntriesCount = useMemo(() => {
    return Object.values(bulkScores).filter((val) => normalizeNumericInput(val) !== '').length;
  }, [bulkScores]);

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!api.createDescriptiveExamsBulk) return;

    const subject = bulkSubject.trim();
    if (!subject) {
      showToast('لطفاً نام درس را وارد کنید.', 'error');
      return;
    }
    const maxScoreNum = Number(normalizeNumericInput(bulkMaxScore));
    if (!Number.isFinite(maxScoreNum) || maxScoreNum <= 0 || maxScoreNum > 1000) {
      showToast('بارم آزمون باید عددی بین ۰.۰۱ تا ۱۰۰۰ باشد.', 'error');
      return;
    }

    const entries: Array<{ student_id: number; score: number; note?: string | null }> = [];
    for (const [sidStr, rawScore] of Object.entries(bulkScores)) {
      const cleaned = normalizeNumericInput(rawScore);
      if (cleaned === '') continue;
      const num = Number(cleaned);
      const studentId = Number(sidStr);
      const studentName = students.find((s) => s.id === studentId)?.name ?? `#${studentId}`;
      if (!Number.isFinite(num) || num < 0 || num > maxScoreNum) {
        showToast(
          `نمره «${studentName}» باید بین ۰ تا ${formatScoreNumber(maxScoreNum)} باشد.`,
          'error'
        );
        return;
      }
      const rowNote = (bulkNotes[studentId] || '').trim();
      entries.push({
        student_id: studentId,
        score: num,
        note: rowNote || undefined,
      });
    }

    if (entries.length === 0) {
      showToast('حداقل برای یک دانش‌آموز نمره وارد کنید.', 'error');
      return;
    }

    setBulkSaving(true);
    try {
      const res = await api.createDescriptiveExamsBulk({
        subject,
        term: bulkTerm,
        max_score: maxScoreNum,
        exam_date: bulkExamDate || getTodayGregorianIso(),
        note: bulkNote.trim() || null,
        entries,
      });
      if (res.success) {
        const count = res.data?.created_count ?? entries.length;
        showToast(`${toPersianDigits(count)} نمره تشریحی با موفقیت ثبت شد.`, 'success');
        setBulkScores({});
        setBulkNotes({});
        setBulkNote('');
        setMode('list');
        setPage(1);
        void loadSubjects();
        void loadList(1);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'خطا در ثبت گروهی نمرات'), 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  const openEdit = (item: DescriptiveExamScoreItem) => {
    setEditing(item);
    setEditSubject(item.subject);
    setEditTerm(item.term);
    setEditScore(String(item.score));
    setEditMaxScore(String(item.max_score));
    setEditDate(item.exam_date);
    setEditNote(item.note ?? '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !api.updateDescriptiveExam) return;

    const subject = editSubject.trim();
    if (!subject) {
      showToast('نام درس الزامی است.', 'error');
      return;
    }
    const maxScoreNum = Number(normalizeNumericInput(editMaxScore));
    const scoreNum = Number(normalizeNumericInput(editScore));
    if (!Number.isFinite(maxScoreNum) || maxScoreNum <= 0 || maxScoreNum > 1000) {
      showToast('بارم باید عددی معتبر باشد.', 'error');
      return;
    }
    if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > maxScoreNum) {
      showToast(`نمره باید بین ۰ تا ${formatScoreNumber(maxScoreNum)} باشد.`, 'error');
      return;
    }

    setEditSaving(true);
    try {
      const res = await api.updateDescriptiveExam(editing.id, {
        subject,
        term: editTerm,
        score: scoreNum,
        max_score: maxScoreNum,
        exam_date: editDate || editing.exam_date,
        note: editNote.trim() || null,
      });
      if (res.success) {
        showToast('نمره با موفقیت ویرایش شد.', 'success');
        setEditing(null);
        void loadSubjects();
        void loadList(page);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'خطا در ویرایش نمره'), 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleting || !api.deleteDescriptiveExam) return;
    setDeleteBusy(true);
    try {
      const res = await api.deleteDescriptiveExam(deleting.id);
      if (res.success) {
        showToast('نمره حذف شد.', 'success');
        setDeleting(null);
        void loadList(page);
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'خطا در حذف نمره'), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-600" />
            نمرات آزمون تشریحی
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            ثبت ساده نمره ورقه بچه‌ها (درس، نوبت اول/دوم، نمره و بارم) — مستقل از درصد و رتبه‌بندی تستی
          </p>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'list' ? (
            <ActionButton
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => setMode('bulk')}
            >
              ثبت نمرات جدید
            </ActionButton>
          ) : (
            <ActionButton
              variant="secondary"
              icon={<X className="w-4 h-4" />}
              onClick={() => setMode('list')}
            >
              بازگشت به لیست
            </ActionButton>
          )}
        </div>
      </div>

      {/* Bulk Entry View */}
      {mode === 'bulk' ? (
        <form onSubmit={handleBulkSubmit} className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  نام درس <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="descriptive-subjects-list"
                  value={bulkSubject}
                  onChange={(e) => setBulkSubject(e.target.value)}
                  placeholder="مثلاً ریاضی، فیزیک، ادبیات..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none"
                  required
                />
                <datalist id="descriptive-subjects-list">
                  {subjects.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  نوبت <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['first', 'second'] as DescriptiveExamTerm[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setBulkTerm(t)}
                      className={`py-2 px-3 rounded-xl text-sm font-medium border transition ${
                        bulkTerm === t
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {TERM_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  بارم (از چند نمره؟) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bulkMaxScore}
                    onChange={(e) => setBulkMaxScore(e.target.value)}
                    placeholder="20"
                    className="w-24 rounded-xl border border-slate-200 px-3 py-2 text-sm text-center font-semibold focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none"
                    dir="ltr"
                    required
                  />
                  <div className="flex flex-wrap gap-1">
                    {QUICK_MAX_SCORES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setBulkMaxScore(String(m))}
                        className={`px-2 py-1 rounded-lg text-xs border transition ${
                          bulkMaxScore === String(m)
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-semibold'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {toPersianDigits(m)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  تاریخ آزمون
                </label>
                <JalaliDatePicker
                  value={bulkExamDate}
                  onChange={(val) => setBulkExamDate(val)}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                توضیح کوتاه / یادداشت پیش‌فرض (اختیاری)
              </label>
              <input
                type="text"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="مثلاً آزمون فصل اول یا میان‌ترم..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none"
              />
            </div>
          </div>

          {/* Student Score Grid */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>لیست دانش‌آموزان</span>
                <span className="text-xs font-normal text-slate-500">
                  (فقط ردیف‌هایی که نمره وارد کنید ذخیره می‌شوند)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bulkStudentSearch}
                    onChange={(e) => setBulkStudentSearch(e.target.value)}
                    placeholder="جستجوی دانش‌آموز..."
                    className="rounded-xl border border-slate-200 pr-9 pl-3 py-1.5 text-sm focus:border-emerald-500 outline-none w-52"
                  />
                </div>
                {gradeOptions.length > 0 && (
                  <select
                    value={bulkGradeFilter}
                    onChange={(e) => setBulkGradeFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm bg-white focus:border-emerald-500 outline-none"
                  >
                    <option value="">همه پایه‌ها</option>
                    {gradeOptions.map((g) => (
                      <option key={g} value={String(g)}>
                        پایه {toPersianDigits(g)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {studentsLoading ? (
              <div className="p-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                در حال بارگذاری دانش‌آموزان...
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                دانش‌آموزی یافت نشد.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[55vh] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="text-right py-2.5 px-4 font-semibold text-slate-600">نام دانش‌آموز</th>
                      <th className="text-right py-2.5 px-3 font-semibold text-slate-600">پایه / رشته</th>
                      <th className="text-center py-2.5 px-3 font-semibold text-slate-600 w-36">
                        نمره (از {formatScoreNumber(Number(normalizeNumericInput(bulkMaxScore)) || 20)})
                      </th>
                      <th className="text-right py-2.5 px-3 font-semibold text-slate-600 w-64">یادداشت (اختیاری)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.map((s) => {
                      const val = bulkScores[s.id] ?? '';
                      const hasVal = normalizeNumericInput(val) !== '';
                      return (
                        <tr
                          key={s.id}
                          className={hasVal ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'}
                        >
                          <td className="py-2 px-4 font-medium text-slate-800">{s.name}</td>
                          <td className="py-2 px-3 text-xs text-slate-500">
                            {s.grade ? `پایه ${toPersianDigits(s.grade)}` : '—'}
                            {s.field ? ` • ${s.field}` : ''}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              inputMode="decimal"
                              dir="ltr"
                              value={val}
                              onChange={(e) =>
                                setBulkScores((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              placeholder="—"
                              className={`w-full rounded-lg border px-2.5 py-1.5 text-center font-semibold text-sm outline-none transition ${
                                hasVal
                                  ? 'border-emerald-400 bg-white focus:ring-2 focus:ring-emerald-100'
                                  : 'border-slate-200 bg-white focus:border-emerald-400'
                              }`}
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={bulkNotes[s.id] ?? ''}
                              onChange={(e) =>
                                setBulkNotes((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              placeholder="توضیح اختصاصی..."
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-emerald-400 outline-none"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="p-4 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-slate-600">
                تعداد نمره‌های وارد شده:{' '}
                <strong className="text-emerald-700">{toPersianDigits(filledEntriesCount)}</strong>
              </div>
              <div className="flex items-center gap-2">
                {filledEntriesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkScores({});
                      setBulkNotes({});
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    پاک کردن ورودی‌ها
                  </button>
                )}
                <ActionButton
                  type="submit"
                  variant="primary"
                  icon={bulkSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  disabled={bulkSaving || filledEntriesCount === 0}
                >
                  {bulkSaving ? 'در حال ذخیره...' : `ذخیره ${toPersianDigits(filledEntriesCount)} نمره`}
                </ActionButton>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* List View */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3 shadow-sm">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="جستجو در نام دانش‌آموز، درس یا یادداشت..."
                className="w-full rounded-xl border border-slate-200 pr-9 pl-3 py-2 text-sm focus:border-emerald-500 outline-none"
              />
            </div>

            <select
              value={termFilter}
              onChange={(e) => {
                setTermFilter(e.target.value as DescriptiveExamTerm | '');
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-emerald-500 outline-none"
            >
              <option value="">همه نوبت‌ها</option>
              <option value="first">نوبت اول</option>
              <option value="second">نوبت دوم</option>
            </select>

            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-emerald-500 outline-none min-w-[140px]"
            >
              <option value="">همه دروس</option>
              {subjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            {loading ? (
              <div className="p-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader2 className="w-5 h-5 animate-spin" />
                در حال بارگذاری...
              </div>
            ) : items.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="text-sm font-medium text-slate-600">
                  هنوز نمره تشریحی ثبت نشده است.
                </div>
                <ActionButton variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setMode('bulk')}>
                  ثبت اولین نمره
                </ActionButton>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="text-right py-3 px-4 font-semibold text-slate-600">دانش‌آموز</th>
                        <th className="text-right py-3 px-3 font-semibold text-slate-600">درس</th>
                        <th className="text-center py-3 px-3 font-semibold text-slate-600">نوبت</th>
                        <th className="text-center py-3 px-3 font-semibold text-slate-600">نمره</th>
                        <th className="text-center py-3 px-3 font-semibold text-slate-600">تاریخ</th>
                        <th className="text-right py-3 px-3 font-semibold text-slate-600">توضیح</th>
                        <th className="text-center py-3 px-3 font-semibold text-slate-600 w-24">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800">{item.student_name || `#${item.student_id}`}</div>
                            {(item.grade || item.field) && (
                              <div className="text-xs text-slate-400">
                                {item.grade ? `پایه ${toPersianDigits(item.grade)}` : ''}
                                {item.grade && item.field ? ' • ' : ''}
                                {item.field ?? ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-700">{item.subject}</td>
                          <td className="py-3 px-3 text-center">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                item.term === 'second'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {item.term_label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="font-bold text-slate-900">
                              {formatScoreNumber(item.score)}
                              <span className="text-xs font-normal text-slate-400 mx-1">
                                از {formatScoreNumber(item.max_score)}
                              </span>
                            </div>
                            {item.max_score !== 20 && item.normalized_score_20 !== null && (
                              <div className="text-[11px] text-emerald-600">
                                معادل از ۲۰: {formatScoreNumber(item.normalized_score_20)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center text-xs text-slate-600">
                            {formatGregorianToJalali(item.exam_date)}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-500 max-w-[200px] truncate">
                            {item.note || '—'}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEdit(item)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition"
                                title="ویرایش"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(item)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
                                title="حذف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>مجموع: {toPersianDigits(total)} نمره</span>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                      >
                        قبلی
                      </button>
                      <span>
                        صفحه {toPersianDigits(page)} از {toPersianDigits(totalPages)}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
                      >
                        بعدی
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <Modal
          isOpen={Boolean(editing)}
          onClose={() => setEditing(null)}
          title={`ویرایش نمره — ${editing.student_name || ''}`}
          size="md"
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">نام درس</label>
                <input
                  type="text"
                  list="descriptive-subjects-list"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">نوبت</label>
                <select
                  value={editTerm}
                  onChange={(e) => setEditTerm(e.target.value as DescriptiveExamTerm)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white outline-none focus:border-emerald-500"
                >
                  <option value="first">نوبت اول</option>
                  <option value="second">نوبت دوم</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">نمره</label>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={editScore}
                  onChange={(e) => setEditScore(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-center font-semibold outline-none focus:border-emerald-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">بارم</label>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  value={editMaxScore}
                  onChange={(e) => setEditMaxScore(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-center font-semibold outline-none focus:border-emerald-500"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">تاریخ آزمون</label>
              <JalaliDatePicker value={editDate} onChange={(val) => setEditDate(val)} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">توضیح (اختیاری)</label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <ActionButton variant="secondary" type="button" onClick={() => setEditing(null)}>
                انصراف
              </ActionButton>
              <ActionButton variant="primary" type="submit" disabled={editSaving}>
                {editSaving ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
              </ActionButton>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(deleting)}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDeleteConfirm}
        title="حذف نمره تشریحی"
        message={
          deleting
            ? `آیا از حذف نمره ${deleting.subject} (${deleting.term_label}) برای ${deleting.student_name || 'این دانش‌آموز'} مطمئن هستید؟`
            : ''
        }
        confirmLabel={deleteBusy ? 'در حال حذف...' : 'حذف'}
        cancelLabel="انصراف"
        variant="danger"
      />
    </div>
  );
};
