import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookmarkCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Save,
  WifiOff,
} from 'lucide-react';
import { ConfirmModal, toPersianDigits, type ToastType } from '@famo/ui';
import { apiClient } from '../auth';
import { QuestionReviewCard } from '../components/QuestionReviewCard';
import {
  DEFAULT_QUESTION_FILTER,
  QUESTION_FILTER_OPTIONS,
  computeQuestionCounts,
  filterReviewQuestions,
  getFilterCount,
  getQuestionKey,
  resolveQuestionMarkingError,
  toggleTagSelection,
  type QuestionFilterMode,
  type QuestionMarkRecord,
  type TeacherExamQuestionsResponse,
  type TeacherReviewQuestion,
  type TeacherStudentExamSummary,
  type TeacherStudentExamsResponse,
} from '../lib/question-marking';
import { formatGradeLabel, formatJalaliDateLabel } from '../lib/teacher-panel';

export interface StudentExamQuestionsPageProps {
  studentId: number;
  referralId: number | null;
  initialExamSessionId: number | null;
  isOnline: boolean;
  onBack: () => void;
  onExamSessionChange?: (examSessionId: number | null) => void;
  showToast: (message: string, type?: ToastType) => void;
}

function getExamStatusBadge(exam: TeacherStudentExamSummary) {
  switch (exam.status_kind) {
    case 'electronic_finalized':
      return {
        label: 'نهایی‌شده',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        className: 'bg-emerald-50 text-emerald-900 border border-emerald-200',
      };
    case 'sheet_not_finalized':
      return {
        label: 'نهایی‌نشده',
        icon: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        className: 'bg-amber-50 text-amber-900 border border-amber-200',
      };
    case 'manual_exam':
    default:
      return {
        label: 'آزمون دستی',
        icon: <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        className: 'bg-slate-100 text-slate-700 border border-slate-300',
      };
  }
}

export const StudentExamQuestionsPage: React.FC<StudentExamQuestionsPageProps> = ({
  studentId,
  referralId,
  initialExamSessionId,
  isOnline,
  onBack,
  onExamSessionChange,
  showToast,
}) => {
  const [examsData, setExamsData] = useState<TeacherStudentExamsResponse | null>(null);
  const [examsLoading, setExamsLoading] = useState(true);
  const [examsError, setExamsError] = useState<string | null>(null);

  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(initialExamSessionId);
  const [questionsData, setQuestionsData] = useState<TeacherExamQuestionsResponse | null>(null);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<QuestionFilterMode>(DEFAULT_QUESTION_FILTER);
  const [busyKeys, setBusyKeys] = useState<Record<string, boolean>>({});

  // Remediation opinion & end-session state
  const [teacherComment, setTeacherComment] = useState('');
  const [savingComment, setSavingComment] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [endingSession, setEndingSession] = useState(false);

  const loadExams = useCallback(async () => {
    if (!isOnline) {
      setExamsLoading(false);
      return;
    }
    setExamsLoading(true);
    setExamsError(null);
    try {
      const { data } = await apiClient.teacherQuestions.listStudentExams(
        studentId,
        referralId !== null ? { referral_id: referralId } : undefined
      );
      const parsed = data as unknown as TeacherStudentExamsResponse;
      setExamsData(parsed);

      const list = Array.isArray(parsed.exams) ? parsed.exams : [];
      setSelectedSessionId((prev) => {
        if (prev !== null && list.some((e) => e.exam_session_id === prev)) {
          return prev;
        }
        const firstFinalized = list.find((e) => e.can_open);
        const nextId = firstFinalized?.exam_session_id ?? list[0]?.exam_session_id ?? null;
        onExamSessionChange?.(nextId);
        return nextId;
      });
    } catch (err) {
      setExamsError(resolveQuestionMarkingError(err));
    } finally {
      setExamsLoading(false);
    }
  }, [isOnline, onExamSessionChange, referralId, studentId]);

  const loadQuestions = useCallback(
    async (sessionId: number) => {
      if (!isOnline) return;
      setQuestionsLoading(true);
      setQuestionsError(null);
      try {
        const { data } = await apiClient.teacherQuestions.getExamQuestions(
          sessionId,
          referralId !== null ? { referral_id: referralId } : undefined
        );
        const parsed = data as unknown as TeacherExamQuestionsResponse;
        setQuestionsData(parsed);
        setTeacherComment(parsed.referral?.teacher_comment ?? '');
        setFilterMode(DEFAULT_QUESTION_FILTER);
      } catch (err) {
        setQuestionsData(null);
        setQuestionsError(resolveQuestionMarkingError(err));
      } finally {
        setQuestionsLoading(false);
      }
    },
    [isOnline, referralId]
  );

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (selectedSessionId !== null && !examsData?.instructor_absent) {
      void loadQuestions(selectedSessionId);
    } else {
      setQuestionsData(null);
    }
  }, [examsData?.instructor_absent, loadQuestions, selectedSessionId]);

  const handleSelectExam = (sessionId: number) => {
    setSelectedSessionId(sessionId);
    onExamSessionChange?.(sessionId);
  };

  const setQuestionBusy = (key: string, busy: boolean) => {
    setBusyKeys((prev) => {
      if (!busy) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: true };
    });
  };

  const applyMarkUpdate = (key: string, mark: QuestionMarkRecord | null) => {
    setQuestionsData((prev) => {
      if (!prev) return prev;
      const nextQuestions = prev.questions.map((q) =>
        getQuestionKey(q) === key
          ? { ...q, is_marked: mark !== null, mark }
          : q
      );
      return {
        ...prev,
        questions: nextQuestions,
        counts: computeQuestionCounts(nextQuestions),
      };
    });
  };

  const handleToggleMark = async (question: TeacherReviewQuestion) => {
    if (!selectedSessionId || !isOnline) return;
    const key = getQuestionKey(question);
    if (busyKeys[key]) return;

    setQuestionBusy(key, true);
    try {
      if (question.is_marked) {
        await apiClient.teacherQuestions.deleteMark(selectedSessionId, {
          lernito_question_id: question.lernito_question_id,
          sub_part_index: question.sub_part_index,
          referral_id: referralId,
        });
        applyMarkUpdate(key, null);
        showToast('علامت سؤال برداشته شد.', 'info');
      } else {
        const { data } = await apiClient.teacherQuestions.upsertMark(selectedSessionId, {
          lernito_question_id: question.lernito_question_id,
          sub_part_index: question.sub_part_index,
          referral_id: referralId,
          tag_ids: [],
        });
        applyMarkUpdate(key, data as unknown as QuestionMarkRecord);
        showToast('سؤال علامت‌گذاری شد.', 'success');
      }
    } catch (err) {
      showToast(resolveQuestionMarkingError(err), 'error');
    } finally {
      setQuestionBusy(key, false);
    }
  };

  const handleToggleTag = async (question: TeacherReviewQuestion, tagId: number) => {
    if (!selectedSessionId || !isOnline || !question.is_marked) return;
    const key = getQuestionKey(question);
    if (busyKeys[key]) return;

    const currentTagIds = question.mark?.tag_ids ?? [];
    const nextTagIds = toggleTagSelection(currentTagIds, tagId);

    setQuestionBusy(key, true);
    try {
      const { data } = await apiClient.teacherQuestions.upsertMark(selectedSessionId, {
        lernito_question_id: question.lernito_question_id,
        sub_part_index: question.sub_part_index,
        referral_id: referralId,
        tag_ids: nextTagIds,
      });
      applyMarkUpdate(key, data as unknown as QuestionMarkRecord);
    } catch (err) {
      showToast(resolveQuestionMarkingError(err), 'error');
    } finally {
      setQuestionBusy(key, false);
    }
  };

  const counts = useMemo(
    () =>
      questionsData ? computeQuestionCounts(questionsData.questions) : {
        total: 0,
        correct: 0,
        wrong: 0,
        blank: 0,
        marked: 0,
      },
    [questionsData]
  );

  const markedQuestions = useMemo(
    () => (questionsData ? questionsData.questions.filter((q) => q.is_marked) : []),
    [questionsData]
  );

  const reportLessons = questionsData?.subject_report_card?.lessons ?? [];
  const referralInfo = questionsData?.referral ?? null;
  const canEndReferral = referralId !== null && referralInfo?.status === 'in_progress';
  const canSaveComment =
    referralId !== null &&
    referralInfo !== null &&
    referralInfo.status !== 'cancelled' &&
    referralInfo.status !== 'no_show';

  const handleSaveComment = async () => {
    if (!referralId || !isOnline || savingComment) return;
    setSavingComment(true);
    try {
      await apiClient.referrals.saveComment(referralId, teacherComment.trim() || null);
      setQuestionsData((prev) =>
        prev && prev.referral
          ? {
              ...prev,
              referral: {
                ...prev.referral,
                teacher_comment: teacherComment.trim() || null,
              },
            }
          : prev
      );
      showToast('نظر شما ذخیره شد.', 'success');
    } catch (err) {
      showToast(resolveQuestionMarkingError(err), 'error');
    } finally {
      setSavingComment(false);
    }
  };

  const handleConfirmEndSession = async () => {
    if (!referralId || !isOnline || endingSession) return;
    setEndingSession(true);
    try {
      await apiClient.referrals.end(referralId, {
        teacher_comment: teacherComment.trim() || null,
      });
      setConfirmEndOpen(false);
      showToast('جلسه رفع اشکال با موفقیت ثبت و به پایان رسید.', 'success');
      onBack();
    } catch (err) {
      setConfirmEndOpen(false);
      showToast(resolveQuestionMarkingError(err), 'error');
    } finally {
      setEndingSession(false);
    }
  };

  const visibleQuestions = useMemo(
    () =>
      questionsData
        ? filterReviewQuestions(questionsData.questions, filterMode)
        : [],
    [filterMode, questionsData]
  );

  const selectedExamSummary = useMemo(
    () => examsData?.exams.find((e) => e.exam_session_id === selectedSessionId) ?? null,
    [examsData?.exams, selectedSessionId]
  );

  const studentMetaParts = [
    examsData?.student.grade ? formatGradeLabel(examsData.student.grade) : null,
    examsData?.student.field || null,
    examsData?.classroom.name ? `کلاس ${examsData.classroom.name}` : null,
  ].filter(Boolean);

  return (
    <div className="space-y-4 pb-8">
      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-4 flex items-start gap-3"
        >
          <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5 text-sm">
            <p className="font-bold">اتصال اینترنت قطع است</p>
            <p className="text-xs text-amber-900">
              امکان بارگذاری یا ثبت علامت تا زمان اتصال مجدد وجود ندارد.
            </p>
          </div>
        </div>
      )}

      {/* Mobile-friendly Header */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>بازگشت</span>
          </button>

          <button
            type="button"
            disabled={!isOnline || examsLoading || questionsLoading}
            onClick={() => {
              void loadExams();
              if (selectedSessionId !== null && !examsData?.instructor_absent) {
                void loadQuestions(selectedSessionId);
              }
            }}
            aria-label="به‌روزرسانی"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${examsLoading || questionsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="space-y-1">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
            {examsData?.student.name || 'سؤال‌های آزمون شاگرد'}
          </h1>
          {studentMetaParts.length > 0 && (
            <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
              {studentMetaParts.map((part, idx) => (
                <React.Fragment key={`${part}-${idx}`}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{part}</span>
                </React.Fragment>
              ))}
            </p>
          )}
          {examsData && examsData.allowed_lessons.length > 0 && (
            <p className="text-[11px] text-slate-500 pt-1">
              درس‌های قابل مشاهده:{' '}
              <span className="font-semibold text-slate-700">
                {examsData.allowed_lessons.join('، ')}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Loading / Error for Exam List */}
      {examsLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 flex flex-col items-center gap-3 text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-accent" aria-hidden="true" />
          <span className="text-sm font-medium">در حال دریافت آزمون‌های دانش‌آموز...</span>
        </div>
      ) : examsError ? (
        <div className="bg-white rounded-2xl border border-red-200 p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" aria-hidden="true" />
          <p className="text-base font-bold text-slate-900">امکان مشاهده سؤال‌ها نیست</p>
          <p className="text-sm text-slate-600 leading-relaxed">{examsError}</p>
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => void loadExams()}
            className="min-h-[44px] px-5 rounded-xl bg-accent text-white text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            تلاش مجدد
          </button>
        </div>
      ) : examsData?.availability_status === 'instructor_absent' ? (
        <div
          role="status"
          className="bg-amber-50 border border-amber-300 rounded-2xl p-6 text-center space-y-2.5"
        >
          <AlertTriangle className="w-8 h-8 text-amber-700 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-bold text-amber-950">وضعیت شما «غایب» ثبت شده است</h2>
          <p className="text-sm text-amber-900 leading-relaxed">
            {examsData.availability_message ||
              'برای مشاهده و علامت‌گذاری سؤال‌ها، ابتدا از صفحه کلاس‌های من وضعیت خود را به «آماده» تغییر دهید.'}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-5 rounded-xl bg-amber-700 text-white text-sm font-bold cursor-pointer mt-1"
          >
            بازگشت به کلاس‌های من
          </button>
        </div>
      ) : examsData?.availability_status === 'classroom_lessons_not_configured' ? (
        <div
          role="status"
          className="bg-amber-50 border border-amber-300 rounded-2xl p-6 text-center space-y-2"
        >
          <ClipboardList className="w-8 h-8 text-amber-700 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-bold text-amber-950">درس‌های کلاس هنوز تعریف نشده‌اند</h2>
          <p className="text-sm text-amber-900 leading-relaxed">
            {examsData.availability_message}
          </p>
        </div>
      ) : !examsData || examsData.exams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-2">
          <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">آزمونی ثبت نشده است</h2>
          <p className="text-sm text-slate-600">
            {examsData?.availability_message || 'هنوز هیچ آزمونی برای این دانش‌آموز ثبت نشده است.'}
          </p>
        </div>
      ) : (
        <>
          {/* Exam Selector (Horizontal scroll on mobile when multiple exams exist) */}
          <div className="space-y-2">
            <h2 className="text-xs font-bold text-slate-600 px-1">
              {examsData.exams.length === 1 ? 'آزمون این جلسه:' : 'انتخاب آزمون:'}
            </h2>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {examsData.exams.map((exam) => {
                const active = exam.exam_session_id === selectedSessionId;
                const badge = getExamStatusBadge(exam);
                return (
                  <button
                    key={exam.exam_session_id}
                    type="button"
                    onClick={() => handleSelectExam(exam.exam_session_id)}
                    className={`min-w-[180px] max-w-[240px] shrink-0 text-right rounded-2xl border p-3 space-y-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-primary text-white border-primary shadow-sm'
                        : 'bg-white text-slate-800 border-slate-200 hover:border-primary/40'
                    }`}
                  >
                    <div className="text-xs font-extrabold truncate">
                      {exam.shelf_name || `آزمون #${toPersianDigits(exam.exam_session_id)}`}
                    </div>
                    <div
                      className={`flex items-center gap-1 text-[11px] tabular-nums ${
                        active ? 'text-white/80' : 'text-slate-500'
                      }`}
                    >
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{formatJalaliDateLabel(exam.exam_date)}</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        active ? 'bg-white/20 text-white border border-white/20' : badge.className
                      }`}
                    >
                      {badge.icon}
                      <span>{badge.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Questions Section */}
          {questionsLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-8 flex flex-col items-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-accent" aria-hidden="true" />
              <span className="text-sm font-medium">در حال دریافت سؤال‌ها...</span>
            </div>
          ) : questionsError ? (
            <div className="bg-white rounded-2xl border border-red-200 p-6 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-900">خطا در دریافت سؤال‌های آزمون</p>
              <p className="text-xs text-slate-600">{questionsError}</p>
            </div>
          ) : questionsData && questionsData.availability_status !== 'ready' ? (
            <div
              role="status"
              className="bg-white rounded-2xl border border-amber-200 p-6 text-center space-y-2.5"
            >
              <FileText className="w-8 h-8 text-amber-600 mx-auto" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900">
                {questionsData.availability_status === 'manual_exam'
                  ? 'آزمون دستی'
                  : questionsData.availability_status === 'sheet_not_finalized'
                    ? 'پاسخبرگ هنوز نهایی نشده است'
                    : questionsData.availability_status === 'instructor_absent'
                      ? 'وضعیت شما «غایب» است'
                      : 'سؤالی برای نمایش وجود ندارد'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {questionsData.availability_message ||
                  selectedExamSummary?.status_message ||
                  'در حال حاضر سؤالی در این آزمون برای نمایش در دسترس نیست.'}
              </p>
            </div>
          ) : questionsData ? (
            <div className="space-y-3">
              {/* Subject Report Card (کارنامه درس استاد) */}
              {reportLessons.length > 0 && (
                <section
                  aria-label="کارنامه این درس"
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span>کارنامه این درس</span>
                    </h2>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {toPersianDigits(markedQuestions.length)} سؤال انتخاب‌شده
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {reportLessons.map((lesson, idx) => (
                      <div
                        key={`${lesson.subject}-${idx}`}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {lesson.subject}
                          </span>
                          <span
                            dir="ltr"
                            className={`text-sm font-extrabold tabular-nums ${
                              (lesson.percentage ?? 0) >= 50
                                ? 'text-emerald-700'
                                : (lesson.percentage ?? 0) >= 0
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                            }`}
                          >
                            {lesson.percentage !== null
                              ? `${lesson.percentage.toFixed(1)}%`
                              : '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums">
                          <div className="rounded-lg bg-white border border-slate-200/80 py-1">
                            <div className="text-[10px] text-slate-500">کل</div>
                            <div className="font-bold text-slate-800">{toPersianDigits(lesson.total_q)}</div>
                          </div>
                          <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-1">
                            <div className="text-[10px] text-emerald-700">درست</div>
                            <div className="font-bold text-emerald-900">{toPersianDigits(lesson.correct)}</div>
                          </div>
                          <div className="rounded-lg bg-rose-50 border border-rose-200 py-1">
                            <div className="text-[10px] text-rose-700">غلط</div>
                            <div className="font-bold text-rose-900">{toPersianDigits(lesson.wrong)}</div>
                          </div>
                          <div className="rounded-lg bg-slate-100 border border-slate-200 py-1">
                            <div className="text-[10px] text-slate-600">نزده</div>
                            <div className="font-bold text-slate-800">{toPersianDigits(lesson.skipped)}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Sticky Filter Chips (Default: غلط و نزده) */}
              <div className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-surface/95 backdrop-blur-xs">
                <div className="flex gap-2 overflow-x-auto pb-0.5">
                  {QUESTION_FILTER_OPTIONS.map((opt) => {
                    const active = filterMode === opt.id;
                    const count = getFilterCount(counts, opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFilterMode(opt.id)}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-accent text-white border-accent shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {toPersianDigits(count)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filtered Question List */}
              {visibleQuestions.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-6 text-center space-y-2.5">
                  <p className="text-sm font-bold text-slate-800">
                    {filterMode === 'wrong_blank'
                      ? 'سؤال غلط یا نزده‌ای در این درس وجود ندارد.'
                      : filterMode === 'marked'
                        ? 'هنوز هیچ سؤالی علامت‌گذاری نشده است.'
                        : 'سؤالی در این فیلتر وجود ندارد.'}
                  </p>
                  {filterMode !== 'all' && counts.total > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterMode('all')}
                      className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      مشاهده همه سؤال‌ها ({toPersianDigits(counts.total)})
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleQuestions.map((question) => {
                    const key = getQuestionKey(question);
                    return (
                      <QuestionReviewCard
                        key={key}
                        question={question}
                        tagsCatalog={questionsData.tags_catalog}
                        isOnline={isOnline}
                        isBusy={Boolean(busyKeys[key])}
                        onToggleMark={handleToggleMark}
                        onToggleTag={handleToggleTag}
                      />
                    );
                  })}
                </div>
              )}

              {/* Teacher Opinion & End Session Panel */}
              {referralId !== null && (
                <section
                  aria-label="نظر استاد و اتمام جلسه"
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                      <MessageSquareText className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span>نظر استاد و اتمام جلسه</span>
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                      <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{toPersianDigits(markedQuestions.length)} سؤال انتخاب‌شده</span>
                    </span>
                  </div>

                  {markedQuestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {markedQuestions.map((mq) => (
                        <span
                          key={getQuestionKey(mq)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-800 tabular-nums"
                        >
                          <span>سوال {toPersianDigits(mq.position)}</span>
                          {mq.mark?.tags && mq.mark.tags.length > 0 && (
                            <span className="text-[10px] text-slate-500">
                              ({mq.mark.tags.map((t) => t.label).join('، ')})
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="teacher-remedial-comment"
                      className="block text-xs font-bold text-slate-700"
                    >
                      نظر استاد / جمع‌بندی و تکلیف پیشنهادی (اختیاری)
                    </label>
                    <textarea
                      id="teacher-remedial-comment"
                      rows={4}
                      disabled={!isOnline || !canSaveComment}
                      value={teacherComment}
                      onChange={(e) => setTeacherComment(e.target.value)}
                      placeholder="مثلاً: در مبحث حرکت‌شناسی نیاز به حل ۱۰ تست بیشتر دارد..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm text-slate-900 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    {canSaveComment && (
                      <button
                        type="button"
                        disabled={!isOnline || savingComment || endingSession}
                        onClick={() => void handleSaveComment()}
                        className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {savingComment ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>ذخیره نظر</span>
                      </button>
                    )}

                    {canEndReferral && (
                      <button
                        type="button"
                        disabled={!isOnline || endingSession}
                        onClick={() => setConfirmEndOpen(true)}
                        className="flex-1 min-h-[48px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                      >
                        {endingSession ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>اتمام جلسه</span>
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>
          ) : null}
        </>
      )}

      <ConfirmModal
        isOpen={confirmEndOpen}
        title="اتمام جلسه رفع اشکال"
        message={
          markedQuestions.length > 0 || teacherComment.trim() !== ''
            ? `جلسه رفع اشکال با ${toPersianDigits(markedQuestions.length)} سؤال انتخاب‌شده${teacherComment.trim() ? ' و نظر ثبت‌شده شما' : ''} پایان یابد؟`
            : 'آیا مطمئن هستید که می‌خواهید جلسه رفع اشکال را بدون نظر یا سؤال منتخب پایان دهید؟'
        }
        confirmText="بله، اتمام جلسه"
        cancelText="انصراف"
        variant="primary"
        loading={endingSession}
        onConfirm={() => void handleConfirmEndSession()}
        onCancel={() => {
          if (!endingSession) setConfirmEndOpen(false);
        }}
      />
    </div>
  );
};
