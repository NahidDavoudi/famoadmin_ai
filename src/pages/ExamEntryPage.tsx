import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pencil,
  School,
  CalendarDays,
  Plus,
  Save,
  Trash2,
  Settings,
  Layers,
  Search,
  RefreshCw,
  Link2,
  Unlink,
  Bookmark,
  BookmarkCheck,
  Sparkles,
  CheckCircle2,
  Loader2,
  Edit3,
  Clock,
  GitMerge,
} from 'lucide-react';
import API from '../lib/api';
import {
  getJalaliMonths,
  getTodayJalali,
  jalaliMonthDays,
  jalaliToGregorianIso,
  toPersianDigits,
} from '../lib/jalali';
import {
  calculateSubjectMetrics,
  normalizeDigitsToEnglish,
  type SubjectDraft,
} from '../lib/exam-math';
import {
  buildExamSubmitPayload,
  buildSessionTopicsUpdatePayload,
  formatMergedSourcesSummary,
  formatShelfJalaliDateTime,
  mergeRecalculatedSessionTopics,
  mergeSubjectDraftRows,
  sessionTopicsToSubjectDrafts,
  syncRowsWithSavedSessionTopics,
} from '../lib/exam-curriculum';
import {
  validateExamEntryForm,
  type SubjectRowErrors,
} from '../lib/form-validation';
import type { ExamSession, LernitoShelf, Student, ToastType } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';
import { Modal } from '../components/Modal';
import { ActionButton, FieldError, getFieldClass } from '../components/FormControls';
import {
  CurriculumSubjectPicker,
  type CurriculumSelectionValue,
} from '../components/CurriculumSubjectPicker';

interface ExamEntryPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

function createEmptyRow(): SubjectDraft {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    subject_id: null,
    topic_ids: [],
    topic_labels: [],
    exam_session_topic_id: null,
    auto_count: null,
    is_manual: true,
    origin: 'manual',
    subject: '',
    chapter: '',
    total_q: '',
    correct: '',
    wrong: '',
  };
}

export const ExamEntryPage: React.FC<ExamEntryPageProps> = ({ showToast }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [todayYear, todayMonth, todayDay] = getTodayJalali();
  const [jYear, setJYear] = useState<number>(todayYear);
  const [jMonth, setJMonth] = useState<number>(todayMonth);
  const [jDay, setJDay] = useState<number>(todayDay);

  // Lernito Shelf & Exam Session state
  const [shelfQuery, setShelfQuery] = useState('');
  const [shelves, setShelves] = useState<LernitoShelf[]>([]);
  const [shelvesLoading, setShelvesLoading] = useState(false);
  const [existingSessions, setExistingSessions] = useState<ExamSession[]>([]);
  const [activeSession, setActiveSession] = useState<ExamSession | null>(null);
  const [connectingShelfId, setConnectingShelfId] = useState<number | null>(null);
  const [recalculating, setRecalculating] = useState(false);
  const [pinningShelfId, setPinningShelfId] = useState<number | null>(null);
  const [topicsDirty, setTopicsDirty] = useState(false);

  const [rows, setRows] = useState<SubjectDraft[]>(() => [createEmptyRow()]);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState<string>('');
  const [mergeIncludeSecondaryTopics, setMergeIncludeSecondaryTopics] = useState(false);
  const [studentError, setStudentError] = useState<string | undefined>(undefined);
  const [rowErrors, setRowErrors] = useState<Record<string, SubjectRowErrors>>({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const autocompleteRef = useRef<HTMLDivElement | null>(null);
  const firstCorrectInputRef = useRef<HTMLInputElement | null>(null);

  const months = getJalaliMonths();
  const maxDaysInMonth = jalaliMonthDays(jMonth, jYear);
  const yearOptions = [todayYear - 2, todayYear - 1, todayYear, todayYear + 1];

  const gregorianDate = useMemo(
    () => jalaliToGregorianIso(jYear, jMonth, jDay),
    [jYear, jMonth, jDay]
  );

  useEffect(() => {
    if (jDay > maxDaysInMonth) {
      setJDay(maxDaysInMonth);
    }
  }, [jMonth, jYear, jDay, maxDaysInMonth]);

  useEffect(() => {
    API.getStudentsList()
      .then((res) => setStudents(res.data || []))
      .catch(() => showToast('خطا در بارگذاری لیست دانش‌آموزان', 'error'));
  }, [showToast]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (autocompleteRef.current && !autocompleteRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load Lernito shelves prioritized for selected student
  useEffect(() => {
    if (!selectedStudent) {
      setShelves([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setShelvesLoading(true);
      try {
        const res = await API.getLernitoShelves(
          {
            student_id: selectedStudent.id,
            q: shelfQuery.trim() || undefined,
            active_only: true,
            per_page: 30,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setShelves(res.data?.shelves || []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setShelves([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setShelvesLoading(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [selectedStudent, shelfQuery]);

  // Check if exam sessions already exist for (selectedStudent, gregorianDate)
  useEffect(() => {
    if (!selectedStudent || !gregorianDate) {
      setExistingSessions([]);
      return;
    }
    let cancelled = false;
    API.getExamSessions({
      student_id: selectedStudent.id,
      exam_date: gregorianDate,
      per_page: 10,
    })
      .then((res) => {
        if (!cancelled) {
          setExistingSessions(res.data?.sessions || []);
        }
      })
      .catch(() => {
        if (!cancelled) setExistingSessions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStudent, gregorianDate]);

  // If the admin changes the exam date after connecting a shelf session,
  // detach the mismatched session so we never send a stale exam_session_id / topic FK.
  useEffect(() => {
    if (
      activeSession &&
      activeSession.exam_date &&
      gregorianDate &&
      activeSession.exam_date !== gregorianDate
    ) {
      setActiveSession(null);
      setTopicsDirty(false);
      setRows((prev) => prev.map((r) => ({ ...r, exam_session_topic_id: null })));
    }
  }, [gregorianDate, activeSession]);

  const filteredSuggestions = studentQuery.trim()
    ? students
        .filter((s) => {
          const q = studentQuery.toLowerCase().trim();
          return (
            s.name.toLowerCase().includes(q) ||
            `${s.grade} ${s.field}`.toLowerCase().includes(q)
          );
        })
        .slice(0, 10)
    : students.slice(0, 8);

  const focusFirstCorrectInput = useCallback(() => {
    window.setTimeout(() => {
      firstCorrectInputRef.current?.focus();
      firstCorrectInputRef.current?.select();
    }, 80);
  }, []);

  const applySessionToForm = useCallback(
    (session: ExamSession, toastMessage?: string) => {
      setActiveSession(session);
      setTopicsDirty(false);
      setRowErrors({});

      if (session.topics && session.topics.length > 0) {
        const drafts = sessionTopicsToSubjectDrafts(session.topics, session.results);
        setRows(drafts);
        focusFirstCorrectInput();
        if (toastMessage) showToast(toastMessage, 'success');
      } else {
        setRows([createEmptyRow()]);
        showToast(
          'شلف به جلسه متصل شد اما مبحث پیشنهادی از سوالات شلف استخراج نشد؛ می‌توانید دروس را دستی اضافه یا ویرایش کنید.',
          'info'
        );
      }
    },
    [focusFirstCorrectInput, showToast]
  );

  const handleConnectShelf = async (shelf: LernitoShelf) => {
    if (!selectedStudent || connectingShelfId !== null) return;
    setConnectingShelfId(shelf.id);
    try {
      const res = await API.createExamSession({
        student_id: selectedStudent.id,
        shelf_id: shelf.id,
        exam_date: gregorianDate,
      });
      const session: ExamSession = {
        ...res.data,
        shelf_title: res.data.shelf_title || shelf.title,
      };
      applySessionToForm(
        session,
        `شلف «${session.shelf_title || shelf.title}» متصل شد و ${toPersianDigits(session.topics.length)} ردیف درس به‌صورت پیشنهادی پر شد.`
      );
      setExistingSessions((prev) => {
        if (prev.some((s) => s.id === session.id)) {
          return prev.map((s) => (s.id === session.id ? session : s));
        }
        return [session, ...prev];
      });
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در اتصال شلف به آزمون', 'error');
    } finally {
      setConnectingShelfId(null);
    }
  };

  const handleLoadExistingSession = async (session: ExamSession) => {
    if (connectingShelfId !== null) return;
    setConnectingShelfId(session.shelf_id || session.id);
    try {
      const res = await API.getExamSession(session.id);
      const fullSession: ExamSession = {
        ...session,
        ...res.data,
        shelf_title: res.data.shelf_title || session.shelf_title,
      };
      applySessionToForm(
        fullSession,
        `جلسه متصل به «${fullSession.shelf_title || `شلف #${fullSession.shelf_id}`}» بارگذاری شد.`
      );
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در بارگذاری جلسه آزمون', 'error');
    } finally {
      setConnectingShelfId(null);
    }
  };

  const handleRecalculateSession = async () => {
    if (!activeSession || recalculating) return;
    setRecalculating(true);
    try {
      // Save manual edits first if dirty so backend preserves `is_manual` rows too
      if (topicsDirty) {
        const updatePayload = buildSessionTopicsUpdatePayload(rows);
        if (updatePayload.topics.length > 0) {
          await API.updateExamSessionTopics(activeSession.id, updatePayload.topics);
          setTopicsDirty(false);
        }
      }
      const res = await API.recalculateExamSessionTopics(activeSession.id);
      const recalculatedTopics = res.data?.topics || [];
      if (recalculatedTopics.length > 0) {
        setRows((prev) => mergeRecalculatedSessionTopics(prev, recalculatedTopics));
        setActiveSession((prev) =>
          prev ? { ...prev, ...res.data, topics: recalculatedTopics } : res.data
        );
        showToast(
          'پیشنهادهای خودکار شلف بازمحاسبه شد و ردیف‌های ویرایش‌شده دستی حفظ شدند.',
          'success'
        );
      } else {
        showToast('تغییر جدیدی در پیشنهادهای خودکار شلف وجود نداشت.', 'info');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در بازمحاسبه پیشنهادهای شلف', 'error');
    } finally {
      setRecalculating(false);
    }
  };

  const handleTogglePinShelf = async (shelf: LernitoShelf, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedStudent || pinningShelfId !== null) return;
    setPinningShelfId(shelf.id);
    try {
      if (shelf.is_assigned) {
        await API.unassignStudentShelf(selectedStudent.id, shelf.id);
        setShelves((prev) =>
          prev.map((s) => (s.id === shelf.id ? { ...s, is_assigned: false } : s))
        );
        showToast(`انتساب شلف «${shelf.title}» از دانش‌آموز برداشته شد`, 'info');
      } else {
        await API.assignStudentShelf(selectedStudent.id, shelf.id);
        setShelves((prev) => {
          const updated = prev.map((s) =>
            s.id === shelf.id ? { ...s, is_assigned: true } : s
          );
          return [...updated.filter((s) => s.is_assigned), ...updated.filter((s) => !s.is_assigned)];
        });
        showToast(`شلف «${shelf.title}» به دانش‌آموز منتسب شد`, 'success');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در تغییر انتساب شلف', 'error');
    } finally {
      setPinningShelfId(null);
    }
  };

  const handleDisconnectSession = () => {
    setActiveSession(null);
    setTopicsDirty(false);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        exam_session_topic_id: null,
        origin: 'manual',
      }))
    );
    showToast('اتصال شلف قطع شد؛ ردیف‌های فعلی برای ویرایش دستی حفظ شدند.', 'info');
  };

  const addSubjectRow = useCallback(() => {
    setRows((prev) => [...prev, createEmptyRow()]);
    if (activeSession) setTopicsDirty(true);
  }, [activeSession]);

  const removeSubjectRow = (id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : [createEmptyRow()]));
    setSelectedRowIds((prev) => prev.filter((rid) => rid !== id));
    if (activeSession) setTopicsDirty(true);
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const toggleRowSelected = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((rid) => rid !== id) : [...prev, id]
    );
  };

  const validSelectedRows = useMemo(() => {
    const idSet = new Set(selectedRowIds);
    return rows.filter((r) => idSet.has(r.id));
  }, [rows, selectedRowIds]);

  const openMergeModal = () => {
    if (validSelectedRows.length < 2) return;
    setMergeTargetId(validSelectedRows[0].id);
    setMergeIncludeSecondaryTopics(false);
    setIsMergeModalOpen(true);
  };

  const handleConfirmMerge = () => {
    if (validSelectedRows.length < 2 || !mergeTargetId) return;
    const targetRow = validSelectedRows.find((r) => r.id === mergeTargetId);
    setRows((prev) =>
      mergeSubjectDraftRows(
        prev,
        validSelectedRows.map((r) => r.id),
        mergeTargetId,
        mergeIncludeSecondaryTopics
      )
    );
    setSelectedRowIds([]);
    setIsMergeModalOpen(false);
    if (activeSession) setTopicsDirty(true);
    showToast(
      `${toPersianDigits(validSelectedRows.length)} ردیف در درس «${targetRow?.subject || 'مقصد'}» ادغام شد`,
      'success'
    );
  };

  const clearRowFieldError = (id: string, field: 'subject' | 'numeric') => {
    setRowErrors((prev) => {
      const current = prev[id];
      if (!current) return prev;
      const nextRowErr = { ...current };
      if (field === 'subject') delete nextRowErr.subject;
      if (field === 'numeric') {
        delete nextRowErr.total_q;
        delete nextRowErr.correct;
        delete nextRowErr.wrong;
      }
      const next = { ...prev };
      if (Object.keys(nextRowErr).length === 0) {
        delete next[id];
      } else {
        next[id] = nextRowErr;
      }
      return next;
    });
  };

  const updateRowCurriculum = (id: string, nextVal: CurriculumSelectionValue) => {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              subject_id: nextVal.subject_id,
              subject: nextVal.subject,
              topic_ids: nextVal.topic_ids,
              topic_labels: nextVal.topic_labels,
              chapter: nextVal.chapter,
              is_manual: true,
            }
          : row
      )
    );
    if (activeSession) setTopicsDirty(true);
    clearRowFieldError(id, 'subject');
  };

  const updateRowNumeric = (
    id: string,
    field: 'total_q' | 'correct' | 'wrong',
    rawValue: string
  ) => {
    const normalized = normalizeDigitsToEnglish(rawValue);
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const editedTotalCount = field === 'total_q' && row.origin === 'shelf';
        return {
          ...row,
          [field]: normalized,
          ...(editedTotalCount ? { is_manual: true } : {}),
        };
      })
    );
    if (field === 'total_q' && activeSession) {
      setTopicsDirty(true);
    }
    clearRowFieldError(id, 'numeric');
  };

  const resetForm = useCallback(() => {
    setSelectedStudent(null);
    setStudentQuery('');
    setStudentError(undefined);
    setRowErrors({});
    setShelfQuery('');
    setShelves([]);
    setExistingSessions([]);
    setActiveSession(null);
    setTopicsDirty(false);
    const [ty, tm, td] = getTodayJalali();
    setJYear(ty);
    setJMonth(tm);
    setJDay(td);
    setRows([createEmptyRow()]);
    setSelectedRowIds([]);
    setIsMergeModalOpen(false);
  }, []);

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (submitting) return;

      const resolvedStudent =
        selectedStudent ||
        students.find((s) => s.name.trim() === studentQuery.trim()) ||
        null;

      const validation = validateExamEntryForm({
        hasStudent: Boolean(resolvedStudent),
        studentQuery,
        rows,
      });

      setStudentError(validation.studentError);
      setRowErrors(validation.rowErrors);

      if (!validation.isValid || !resolvedStudent) {
        showToast(
          validation.studentError || 'لطفاً فیلدهای مشخص شده در نتایج دروس را تکمیل کنید',
          'error'
        );
        return;
      }

      const preCheck = buildExamSubmitPayload({
        studentId: resolvedStudent.id,
        examDate: gregorianDate,
        examSessionId: activeSession?.id ?? null,
        rows,
      });

      if (preCheck.invalidRowSubject) {
        showToast(
          `درس «${preCheck.invalidRowSubject}»: مجموع پاسخ‌های صحیح و غلط بیشتر از کل سوالات است`,
          'error'
        );
        return;
      }

      if (preCheck.payload.subjects.length === 0) {
        showToast('لطفاً حداقل یک درس برای ثبت نتیجه وارد کنید', 'error');
        return;
      }

      setSubmitting(true);
      try {
        // Persist manual edits to the linked exam session topics FIRST and remap
        // fresh `exam_session_topic_id` values so POST /exams never sends deleted FK IDs (HTTP 409 CONFLICT).
        let rowsForSubmit = rows;
        if (activeSession && topicsDirty) {
          const topicUpdate = buildSessionTopicsUpdatePayload(rows);
          if (topicUpdate.topics.length > 0) {
            try {
              const savedRes = await API.updateExamSessionTopics(
                activeSession.id,
                topicUpdate.topics
              );
              let savedTopics = savedRes.data?.topics || [];
              if (savedTopics.length === 0) {
                try {
                  const refreshed = await API.getExamSession(activeSession.id);
                  savedTopics = refreshed.data?.topics || [];
                } catch {
                  savedTopics = [];
                }
              }
              rowsForSubmit = syncRowsWithSavedSessionTopics(rows, savedTopics);
              setRows(rowsForSubmit);
              setActiveSession((prev) =>
                prev ? { ...prev, topics: savedTopics.length > 0 ? savedTopics : prev.topics } : prev
              );
              setTopicsDirty(false);
            } catch {
              // If saving edited topics fails, strip old topic FKs so POST /exams won't hit a stale FK conflict.
              rowsForSubmit = rows.map((r) => ({ ...r, exam_session_topic_id: null }));
            }
          }
        }

        const { payload: finalPayload } = buildExamSubmitPayload({
          studentId: resolvedStudent.id,
          examDate: gregorianDate,
          examSessionId: activeSession?.id ?? null,
          rows: rowsForSubmit,
        });

        await API.submitExamEntry(finalPayload);
        resetForm();
        showToast(`نتایج آزمون برای «${resolvedStudent.name}» با موفقیت ثبت شد`, 'success');
      } catch (err) {
        const apiErr = err as Error & { status?: number; code?: string };
        if (apiErr.status === 409 || apiErr.code === 'CONFLICT') {
          showToast(
            'تداخل در ثبت نتایج: ممکن است برای این دانش‌آموز در همین تاریخ درس تکراری وجود داشته باشد یا قبلاً نتیجه‌ای ثبت شده باشد. ردیف‌های درس را بررسی کنید یا شلف را مجدداً متصل کنید.',
            'error'
          );
        } else {
          showToast(apiErr.message || 'خطا در ثبت نتایج آزمون', 'error');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [
      submitting,
      selectedStudent,
      students,
      studentQuery,
      rows,
      gregorianDate,
      activeSession,
      topicsDirty,
      resetForm,
      showToast,
    ]
  );

  // Ctrl+S shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSubmit();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit]);

  const totalSuggestedQuestions = useMemo(
    () =>
      rows.reduce((sum, r) => {
        const val = parseInt(normalizeDigitsToEnglish(r.total_q), 10);
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0),
    [rows]
  );

  return (
    <div id="page-exam_entry" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#445D84] flex items-center gap-2">
          <Pencil className="w-6 h-6" aria-hidden="true" />
          <span>ثبت نتایج آزمون</span>
        </h1>
        {activeSession && (
          <div className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <span>متصل به شلف: {activeSession.shelf_title || `#${activeSession.shelf_id}`}</span>
          </div>
        )}
      </div>

      {/* Step 1: Exam Info + Lernito Shelf Connection */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="bg-[#445D84] px-6 py-4 flex items-center gap-3 text-white">
          <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
            ۱
          </span>
          <h2 className="font-bold text-base">اطلاعات آزمون و اتصال شلف هفتگی</h2>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Student Autocomplete */}
            <div ref={autocompleteRef} className="relative">
              <label
                htmlFor="examStudentSelect"
                className="block mb-2 font-medium text-slate-700 text-sm flex items-center gap-1.5"
              >
                <School className="w-4 h-4 text-[#445D84]" aria-hidden="true" />
                <span>
                  دانش‌آموز <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                id="examStudentSelect"
                type="text"
                autoComplete="off"
                aria-invalid={Boolean(studentError)}
                placeholder="نام دانش‌آموز را تایپ یا انتخاب کنید..."
                value={studentQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setStudentQuery(e.target.value);
                  setSelectedStudent(null);
                  setActiveSession(null);
                  setExistingSessions([]);
                  setShowSuggestions(true);
                  if (studentError) setStudentError(undefined);
                }}
                className={getFieldClass(Boolean(studentError), 'py-3')}
              />
              <FieldError message={studentError} />
              {showSuggestions && filteredSuggestions.length > 0 && (
                <ul
                  id="studentSuggestions"
                  className="absolute z-30 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100"
                >
                  {filteredSuggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudent(s);
                          setStudentQuery(s.name);
                          setShowSuggestions(false);
                          setStudentError(undefined);
                          setActiveSession(null);
                          setTopicsDirty(false);
                        }}
                        className="w-full text-start px-4 py-2.5 text-sm hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800">{s.name}</span>
                        <span className="text-xs text-slate-500">
                          پایه {s.grade} • {s.field}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Jalali Date Picker */}
            <div>
              <label className="block mb-2 font-medium text-slate-700 text-sm flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[#445D84]" aria-hidden="true" />
                <span>تاریخ آزمون (شمسی)</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <select
                    id="examJalaliYear"
                    aria-label="سال شمسی"
                    value={jYear}
                    onChange={(e) => {
                      setJYear(Number(e.target.value));
                      setActiveSession(null);
                    }}
                    className="w-full px-3 py-3 border-2 border-slate-200 rounded-xl text-sm text-center bg-white focus:outline-none focus:border-[#445D84]"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <span className="block text-xs text-slate-400 text-center mt-1">سال</span>
                </div>
                <div>
                  <select
                    id="examJalaliMonth"
                    aria-label="ماه شمسی"
                    value={jMonth}
                    onChange={(e) => {
                      setJMonth(Number(e.target.value));
                      setActiveSession(null);
                    }}
                    className="w-full px-3 py-3 border-2 border-slate-200 rounded-xl text-sm text-center bg-white focus:outline-none focus:border-[#445D84]"
                  >
                    {months.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {idx + 1} - {m}
                      </option>
                    ))}
                  </select>
                  <span className="block text-xs text-slate-400 text-center mt-1">ماه</span>
                </div>
                <div>
                  <select
                    id="examJalaliDay"
                    aria-label="روز شمسی"
                    value={jDay}
                    onChange={(e) => {
                      setJDay(Number(e.target.value));
                      setActiveSession(null);
                    }}
                    className="w-full px-3 py-3 border-2 border-slate-200 rounded-xl text-sm text-center bg-white focus:outline-none focus:border-[#445D84]"
                  >
                    {Array.from({ length: maxDaysInMonth }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <span className="block text-xs text-slate-400 text-center mt-1">روز</span>
                </div>
              </div>
            </div>
          </div>

          {/* Lernito Weekly Exam Shelf Selector */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#445D84]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-800">
                  اتصال شلف آزمون هفته (پرکردن خودکار و قابل ویرایش فرم)
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                اختیاری — پیشنهادهای شلف الزامی نیستند و می‌توانید هر ردیف را آزادانه ویرایش کنید
              </span>
            </div>

            {!selectedStudent ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
                ابتدا دانش‌آموز را انتخاب کنید تا شلف‌های آزمون هفته (با اولویت شلف‌های منتسب به همین دانش‌آموز) نمایش داده شوند.
              </div>
            ) : (
              <div className="space-y-3">
                {/* Active connected session banner */}
                {activeSession && (
                  <div
                    data-testid="active-exam-session-banner"
                    className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-emerald-950 truncate">
                          شلف متصل: {activeSession.shelf_title || `شلف #${activeSession.shelf_id}`}
                        </div>
                        <div className="text-xs text-emerald-800/90 tabular-nums">
                          شناسه جلسه #{toPersianDigits(activeSession.id)} •{' '}
                          {toPersianDigits(rows.length)} ردیف درس • مجموع{' '}
                          {toPersianDigits(totalSuggestedQuestions)} سوال
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ActionButton
                        type="button"
                        variant="secondary"
                        loading={recalculating}
                        loadingText="در حال بازمحاسبه..."
                        onClick={handleRecalculateSession}
                        icon={<RefreshCw className="w-3.5 h-3.5" />}
                        className="px-3 py-1.5 text-xs bg-white border-emerald-200 text-emerald-900 hover:bg-emerald-100/50"
                      >
                        <span>بازمحاسبه پیشنهادهای خودکار</span>
                      </ActionButton>
                      <ActionButton
                        type="button"
                        variant="ghost"
                        onClick={handleDisconnectSession}
                        icon={<Unlink className="w-3.5 h-3.5" />}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <span>قطع اتصال شلف</span>
                      </ActionButton>
                    </div>
                  </div>
                )}

                {/* Existing sessions for this student + date */}
                {!activeSession && existingSessions.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3 space-y-2">
                    <div className="text-xs font-bold text-blue-900">
                      جلسه آزمون ثبت‌شده برای {selectedStudent.name} در این تاریخ:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {existingSessions.map((sess) => (
                        <button
                          key={sess.id}
                          type="button"
                          onClick={() => handleLoadExistingSession(sess)}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-blue-200 hover:border-[#445D84] text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
                        >
                          <Link2 className="w-3.5 h-3.5 text-[#445D84]" />
                          <span>{sess.shelf_title || `شلف #${sess.shelf_id}`}</span>
                          <span className="text-[11px] text-slate-400">
                            (بارگذاری جلسه #{toPersianDigits(sess.id)})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Shelf Search & List */}
                <div className="space-y-2.5">
                  <div className="relative max-w-md">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="lernitoShelfSearch"
                      type="text"
                      value={shelfQuery}
                      onChange={(e) => setShelfQuery(e.target.value)}
                      placeholder="جستجوی شلف آزمون (مثلاً: زیست هفته ۳ یا جامع دهم)..."
                      aria-label="جستجوی شلف آزمون لرنیتو"
                      className="w-full pr-9 pl-3 py-2 border-2 border-slate-200 rounded-xl text-xs bg-white focus:outline-none focus:border-[#445D84]"
                    />
                  </div>

                  {shelvesLoading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
                      <Loader2 className="w-4 h-4 animate-spin text-[#445D84]" />
                      <span>در حال بارگذاری لیست شلف‌های آزمون...</span>
                    </div>
                  ) : shelves.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                      شلفی مطابق جستجو یافت نشد. می‌توانید نتایج دروس را مستقیماً در بخش پایین از درخت استاندارد مباحث انتخاب کنید.
                    </div>
                  ) : (
                    <div
                      data-testid="lernito-shelves-list"
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto p-0.5"
                    >
                      {shelves.map((shelf) => {
                        const isConnected = activeSession?.shelf_id === shelf.id;
                        const isConnecting = connectingShelfId === shelf.id;
                        const createdLabel = formatShelfJalaliDateTime(shelf.lernito_created_at);
                        return (
                          <div
                            key={shelf.id}
                            data-testid={`lernito-shelf-card-${shelf.id}`}
                            className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition-all ${
                              isConnected
                                ? 'border-emerald-400 bg-emerald-50/50 ring-1 ring-emerald-200'
                                : shelf.is_assigned
                                  ? 'border-[#445D84]/40 bg-[#445D84]/[0.03] hover:border-[#445D84]'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {shelf.color && (
                                    <span
                                      aria-hidden="true"
                                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                                      style={{ backgroundColor: shelf.color }}
                                    />
                                  )}
                                  <div className="font-bold text-xs text-slate-800 leading-5 line-clamp-2">
                                    {shelf.title}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={pinningShelfId === shelf.id}
                                  onClick={(e) => handleTogglePinShelf(shelf, e)}
                                  title={
                                    shelf.is_assigned
                                      ? 'حذف انتساب این شلف از دانش‌آموز'
                                      : 'انتساب این شلف به دانش‌آموز'
                                  }
                                  aria-label={
                                    shelf.is_assigned
                                      ? `حذف انتساب شلف ${shelf.title}`
                                      : `انتساب شلف ${shelf.title} به دانش‌آموز`
                                  }
                                  className={`p-1 rounded-lg shrink-0 transition-colors cursor-pointer ${
                                    shelf.is_assigned
                                      ? 'text-[#445D84] bg-[#445D84]/10 hover:bg-red-50 hover:text-red-600'
                                      : 'text-slate-400 hover:text-[#445D84] hover:bg-slate-100'
                                  }`}
                                >
                                  {shelf.is_assigned ? (
                                    <BookmarkCheck className="w-3.5 h-3.5" />
                                  ) : (
                                    <Bookmark className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                                <span>{toPersianDigits(shelf.question_count)} سوال</span>
                                {shelf.account && (
                                  <>
                                    <span className="text-slate-300">•</span>
                                    <span>{shelf.account}</span>
                                  </>
                                )}
                                {shelf.is_assigned && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#445D84]/10 text-[#344868] text-[10px] font-bold">
                                    منتسب به دانش‌آموز
                                  </span>
                                )}
                              </div>
                              {createdLabel && (
                                <div className="flex items-center gap-1 text-[11px] text-slate-600 bg-slate-100/80 rounded-lg px-2 py-1 tabular-nums">
                                  <Clock className="w-3 h-3 text-[#445D84] shrink-0" aria-hidden="true" />
                                  <span className="text-slate-500">ساخت لرنیتو:</span>
                                  <span className="font-semibold text-slate-700">{createdLabel}</span>
                                </div>
                              )}
                            </div>

                            <ActionButton
                              type="button"
                              size="sm"
                              variant={isConnected ? 'secondary' : 'primary'}
                              loading={isConnecting}
                              loadingText="در حال اتصال..."
                              disabled={connectingShelfId !== null && !isConnecting}
                              onClick={() => handleConnectShelf(shelf)}
                              icon={<Link2 className="w-3.5 h-3.5" />}
                              aria-label={`اتصال شلف ${shelf.title} و پرکردن خودکار`}
                              className="w-full py-1.5 text-xs justify-center"
                            >
                              <span>
                                {isConnected ? 'بارگذاری مجدد شلف' : 'اتصال و پرکردن خودکار'}
                              </span>
                            </ActionButton>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Step 2: Subject Rows */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="bg-emerald-600 px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
              ۲
            </span>
            <div>
              <h2 className="font-bold text-base">نتایج دروس</h2>
              <p className="text-[11px] text-white/85">
                درس و مبحث با شناسه استاندارد ذخیره می‌شود؛ پیشنهادهای شلف کاملاً قابل ویرایش هستند.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {validSelectedRows.length >= 2 && (
              <ActionButton
                type="button"
                cooldownMs={200}
                onClick={openMergeModal}
                icon={<GitMerge className="w-4 h-4" />}
                className="bg-amber-400 hover:bg-amber-300 text-slate-900 text-xs font-bold px-3.5 py-2 shadow-xs"
              >
                <span>ادغام {toPersianDigits(validSelectedRows.length)} ردیف</span>
              </ActionButton>
            )}
            <ActionButton
              type="button"
              cooldownMs={200}
              onClick={addSubjectRow}
              icon={<Plus className="w-4 h-4" />}
              className="bg-white/20 hover:bg-white/30 text-white text-xs font-semibold px-3.5 py-2"
            >
              <span>افزودن درس</span>
            </ActionButton>
          </div>
        </div>

        <form id="examEntryForm" noValidate onSubmit={handleSubmit} className="p-6 space-y-4">
          <div id="subjectsContainer" className="space-y-4">
            {rows.map((row, idx) => {
              const metrics = calculateSubjectMetrics(
                normalizeDigitsToEnglish(row.total_q),
                normalizeDigitsToEnglish(row.correct) || 0,
                normalizeDigitsToEnglish(row.wrong) || 0
              );
              const rErr = rowErrors[row.id] || {};
              const isAutoSuggested = row.origin === 'shelf' && !row.is_manual;
              const isEditedSuggestion = row.origin === 'shelf' && Boolean(row.is_manual);
              const isSelectedForMerge = selectedRowIds.includes(row.id);
              const mergedSummaryText = formatMergedSourcesSummary(row.merged_sources);
              const hasBorrowedOnlyWithoutTopic =
                Boolean(mergedSummaryText) &&
                (!row.topic_ids || row.topic_ids.length === 0) &&
                !row.chapter.trim();

              return (
                <div
                  key={row.id}
                  data-testid={`subject-row-${idx}`}
                  className={`subject-row rounded-2xl border p-4 flex items-start gap-3 transition-colors ${
                    Object.keys(rErr).length > 0
                      ? 'bg-red-50/20 border-red-300'
                      : isSelectedForMerge
                        ? 'bg-amber-50/40 border-amber-400 ring-1 ring-amber-300/60'
                        : isAutoSuggested
                          ? 'bg-emerald-50/25 border-emerald-200/80'
                          : 'bg-slate-50/70 border-slate-200'
                  }`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
                      e.preventDefault();
                      addSubjectRow();
                    }
                  }}
                >
                  <div className="flex flex-col items-center gap-2 shrink-0 mt-5">
                    <div className="w-8 h-8 rounded-xl bg-[#445D84] text-white font-bold text-xs flex items-center justify-center tabular-nums">
                      {toPersianDigits(idx + 1)}
                    </div>
                    {rows.length >= 2 && (
                      <label
                        title="انتخاب برای ادغام در یک درس"
                        className="inline-flex items-center justify-center cursor-pointer p-1 rounded-lg hover:bg-slate-200/70 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isSelectedForMerge}
                          onChange={() => toggleRowSelected(row.id)}
                          aria-label={`انتخاب ردیف ${idx + 1} برای ادغام`}
                          className="w-4 h-4 rounded border-slate-300 text-[#445D84] focus:ring-[#445D84] cursor-pointer"
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-3">
                    {/* Row provenance & merged-sources badges */}
                    {(activeSession || mergedSummaryText) && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {activeSession &&
                            (isAutoSuggested ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                                <Sparkles className="w-3 h-3" aria-hidden="true" />
                                <span>پیشنهاد خودکار شلف</span>
                              </span>
                            ) : isEditedSuggestion ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                                <Edit3 className="w-3 h-3" aria-hidden="true" />
                                <span>ویرایش دستی (در بازمحاسبه حفظ می‌شود)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700">
                                <span>افزوده‌شده دستی</span>
                              </span>
                            ))}
                          {mergedSummaryText && (
                            <span
                              data-testid={`merged-sources-badge-${idx}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/80 tabular-nums"
                            >
                              <GitMerge className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{mergedSummaryText}</span>
                            </span>
                          )}
                          {hasBorrowedOnlyWithoutTopic && (
                            <span className="text-[11px] text-amber-700 font-medium">
                              (سوالات از دروس هم‌ارز بوده؛ در صورت نیاز مبحث را انتخاب کنید)
                            </span>
                          )}
                        </div>
                        {activeSession &&
                          row.auto_count !== null &&
                          row.auto_count !== undefined &&
                          row.auto_count > 0 &&
                          String(row.auto_count) !== normalizeDigitsToEnglish(row.total_q) && (
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              پیشنهاد اولیه شلف: {toPersianDigits(row.auto_count)} سوال
                            </span>
                          )}
                      </div>
                    )}

                    {/* Standard Curriculum Subject & Multi-Topic Picker */}
                    <CurriculumSubjectPicker
                      studentId={selectedStudent?.id}
                      subjectInputId={`subject-input-${idx}`}
                      chapterInputId={`chapter-input-${idx}`}
                      subjectError={rErr.subject}
                      value={{
                        subject_id: row.subject_id ?? null,
                        subject: row.subject,
                        topic_ids: row.topic_ids || [],
                        topic_labels: row.topic_labels || [],
                        chapter: row.chapter,
                      }}
                      onChange={(nextVal) => updateRowCurriculum(row.id, nextVal)}
                    />

                    {/* Numeric Scores Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div>
                        <label
                          htmlFor={`total-q-${idx}`}
                          className="block text-xs font-medium text-slate-600 mb-1 text-center"
                        >
                          کل سوالات <span className="text-red-500">*</span>
                        </label>
                        <input
                          id={`total-q-${idx}`}
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          placeholder="0"
                          aria-label={`کل سوالات ردیف ${idx + 1}`}
                          aria-invalid={Boolean(rErr.total_q)}
                          value={row.total_q}
                          onChange={(e) => updateRowNumeric(row.id, 'total_q', e.target.value)}
                          className={getFieldClass(
                            Boolean(rErr.total_q),
                            'px-2 py-2 text-center font-semibold tabular-nums'
                          )}
                        />
                        <FieldError message={rErr.total_q} />
                      </div>
                      <div>
                        <label
                          htmlFor={`correct-${idx}`}
                          className="block text-xs font-medium text-emerald-700 mb-1 text-center"
                        >
                          صحیح <span className="text-red-500">*</span>
                        </label>
                        <input
                          id={`correct-${idx}`}
                          ref={idx === 0 ? firstCorrectInputRef : undefined}
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          placeholder="0"
                          aria-label={`پاسخ صحیح ردیف ${idx + 1}`}
                          aria-invalid={Boolean(rErr.correct)}
                          value={row.correct}
                          onChange={(e) => updateRowNumeric(row.id, 'correct', e.target.value)}
                          className={
                            rErr.correct
                              ? getFieldClass(
                                  true,
                                  'px-2 py-2 text-center font-semibold tabular-nums'
                                )
                              : 'w-full px-2 py-2 border-2 border-emerald-200 bg-emerald-50/40 text-emerald-800 rounded-xl text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-emerald-500'
                          }
                        />
                        <FieldError message={rErr.correct} />
                      </div>
                      <div>
                        <label
                          htmlFor={`wrong-${idx}`}
                          className="block text-xs font-medium text-red-600 mb-1 text-center"
                        >
                          غلط <span className="text-red-500">*</span>
                        </label>
                        <input
                          id={`wrong-${idx}`}
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          placeholder="0"
                          aria-label={`پاسخ غلط ردیف ${idx + 1}`}
                          aria-invalid={Boolean(rErr.wrong)}
                          value={row.wrong}
                          onChange={(e) => updateRowNumeric(row.id, 'wrong', e.target.value)}
                          className={
                            rErr.wrong
                              ? getFieldClass(
                                  true,
                                  'px-2 py-2 text-center font-semibold tabular-nums'
                                )
                              : 'w-full px-2 py-2 border-2 border-red-200 bg-red-50/40 text-red-800 rounded-xl text-center text-sm font-semibold tabular-nums focus:outline-none focus:border-red-500'
                          }
                        />
                        <FieldError message={rErr.wrong} />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1 text-center">
                          نزده
                        </label>
                        <div
                          className={`w-full px-2 py-2 border-2 rounded-xl text-center text-sm font-bold tabular-nums ${
                            metrics.skipped !== null && metrics.skipped < 0
                              ? 'bg-red-50 border-red-200 text-red-600'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {metrics.skipped !== null && metrics.skipped >= 0 ? metrics.skipped : '-'}
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-xs font-medium text-[#445D84] mb-1 text-center">
                          درصد
                        </label>
                        <div
                          className={`w-full px-2 py-2 border-2 rounded-xl text-center text-sm font-bold tabular-nums ${
                            metrics.percentage === null
                              ? 'bg-slate-100 border-slate-200 text-slate-500'
                              : metrics.percentage >= 50
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-red-50 border-red-200 text-red-700'
                          }`}
                          dir="ltr"
                        >
                          {metrics.percentage !== null ? `${metrics.percentage}%` : '-'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <ActionButton
                    type="button"
                    variant="ghost"
                    cooldownMs={200}
                    onClick={() => removeSubjectRow(row.id)}
                    title="حذف ردیف درس"
                    aria-label={`حذف ردیف درس ${idx + 1}`}
                    className="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-500 hover:text-red-700 shrink-0 mt-6 p-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </ActionButton>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <ActionButton
              type="submit"
              loading={submitting}
              loadingText="در حال ثبت نتایج..."
              icon={<Save className="w-5 h-5" />}
              className="flex-1 px-6 py-3.5 font-bold"
            >
              <span>ثبت نتایج آزمون</span>
              <kbd className="bg-white/20 px-2 py-0.5 rounded text-xs font-mono">Ctrl+S</kbd>
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => setConfirmClearOpen(true)}
              icon={<Trash2 className="w-4 h-4" />}
              className="px-6 py-3.5"
            >
              <span>پاک کردن فرم</span>
            </ActionButton>
          </div>
        </form>
      </div>

      {/* Keyboard Shortcuts Help Box */}
      <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4">
        <h3 className="font-bold text-blue-900 text-sm mb-2 flex items-center gap-2">
          <Settings className="w-4 h-4" aria-hidden="true" />
          <span>میانبرهای کیبورد</span>
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-blue-800">
          <div>
            <kbd className="bg-blue-100 px-1.5 py-0.5 rounded font-mono">Tab</kbd> رفتن به فیلد بعدی
          </div>
          <div>
            <kbd className="bg-blue-100 px-1.5 py-0.5 rounded font-mono">Enter</kbd> افزودن درس جدید
          </div>
          <div>
            <kbd className="bg-blue-100 px-1.5 py-0.5 rounded font-mono">Ctrl+S</kbd> ثبت سریع نتایج
          </div>
          <div>
            <kbd className="bg-blue-100 px-1.5 py-0.5 rounded font-mono">Esc</kbd> بستن منوها / راهنما
          </div>
        </div>
      </div>

      <Modal
        isOpen={isMergeModalOpen}
        onClose={() => setIsMergeModalOpen(false)}
        title="ادغام ردیف‌های درس"
        subtitle="تعداد سوالات ردیف‌های انتخاب‌شده در درس مقصد جمع می‌شود"
        icon={<GitMerge className="w-5 h-5" />}
        size="sm"
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="button"
              onClick={handleConfirmMerge}
              icon={<GitMerge className="w-4 h-4" />}
              className="flex-1 py-2.5 px-4"
            >
              <span>ادغام در درس انتخاب‌شده</span>
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              onClick={() => setIsMergeModalOpen(false)}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700">درس مقصد را انتخاب کنید:</p>
            <div className="space-y-2">
              {validSelectedRows.map((row) => {
                const isTarget = mergeTargetId === row.id;
                return (
                  <label
                    key={row.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      isTarget
                        ? 'bg-[#445D84]/5 border-[#445D84] text-[#344868]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="radio"
                        name="mergeTargetRow"
                        checked={isTarget}
                        onChange={() => setMergeTargetId(row.id)}
                        className="text-[#445D84] focus:ring-[#445D84] cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          {row.subject || 'درس بدون عنوان'}
                        </div>
                        {row.chapter && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {row.chapter}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 tabular-nums shrink-0">
                      {toPersianDigits(row.total_q || '0')} سوال
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={mergeIncludeSecondaryTopics}
              onChange={(e) => setMergeIncludeSecondaryTopics(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#445D84] focus:ring-[#445D84] cursor-pointer"
            />
            <span>
              مباحث ردیف‌های فرعی هم به درس مقصد اضافه شود{' '}
              <span className="text-slate-500">
                (پیشنهاد می‌شود خاموش بماند تا شماره فصل‌های درس‌های قرضی با درس مقصد قاطی نشود)
              </span>
            </span>
          </label>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={confirmClearOpen}
        title="پاک کردن فرم"
        message="آیا مطمئن هستید که می‌خواهید اطلاعات وارد شده و اتصال شلف در فرم ثبت نتایج را پاک کنید؟"
        confirmText="پاک کردن"
        variant="danger"
        onConfirm={() => {
          setConfirmClearOpen(false);
          resetForm();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
