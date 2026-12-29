import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Clock,
  DoorOpen,
  History,
  Lock,
  PlayCircle,
  RefreshCw,
  UserPlus,
  WifiOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  ActionButton,
  Badge,
  PageTabs,
  type PageTabItem,
  getFieldClass,
  getTehranNowTime,
  toPersianDigits,
  type ToastType,
} from '@famo/ui';
import {
  SessionTeacherOverrideModal,
  type OfficialInstructorOption,
  type SessionTeacherOverridePayload,
} from '@famo/feature-appointments';
import { apiClient } from '../auth';
import {
  buildTeacherRoster,
  computeCloseSessionSummary,
  formatDateJalaliPersian,
  getIranTodayIso,
  getIranWeekday,
  getWeekdayLabelFa,
  mergeBoardIncrementalUpdate,
  normalizeCatalogClassrooms,
  normalizeCatalogInstructors,
  normalizeCatalogStudents,
  normalizeFullBoardResponse,
  normalizeSessionInfo,
  normalizeTemplateOptions,
  resolveCatalogResourceError,
  resolveMutationError,
  selectDefaultTemplateId,
  summarizeCatalogErrors,
  type CatalogClassroom,
  type CatalogInstructor,
  type CatalogStudent,
  type DailySessionBoardState,
  type SessionClassroom,
  type SessionTemplateOption,
  type TodayCatalogErrors,
} from '../lib/daily-session';
import { CheckinQrCard } from '../components/CheckinQrCard';
import { DailyReportSection } from '../components/DailyReportSection';
import { TodaySessionStatsCards } from '../components/TodaySessionStatsCards';
import {
  TeacherStatusPanel,
  type ManualCheckinRequest,
} from '../components/TeacherStatusPanel';
import { ReferralMatrix } from '../components/ReferralMatrix';
import {
  AddSessionClassroomModal,
  AddSessionStudentModal,
} from '../components/SessionListModals';
import { CloseSessionModal } from '../components/CloseSessionModal';
import { SessionHistorySection } from '../components/SessionHistorySection';

type TodayPageViewTab = 'current' | 'history';

const TODAY_PAGE_TABS: readonly PageTabItem<TodayPageViewTab>[] = [
  { id: 'current', label: 'جلسه‌ی امروز', icon: CalendarCheck },
  { id: 'history', label: 'تاریخچه‌ی جلسات', icon: History },
];

const POLL_INTERVAL_MS = 12_000;
const SESSION_CACHE_KEY = 'famo_im_today_session_v1';

interface CachedTodaySession {
  date: string;
  sessionId: number;
}

function readCachedTodaySession(todayIso: string): number | null {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedTodaySession>;
    if (
      parsed &&
      parsed.date === todayIso &&
      typeof parsed.sessionId === 'number' &&
      parsed.sessionId > 0
    ) {
      return parsed.sessionId;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedTodaySession(todayIso: string, sessionId: number): void {
  try {
    sessionStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({ date: todayIso, sessionId })
    );
  } catch {
    // ignore storage errors
  }
}

function clearCachedTodaySession(): void {
  try {
    sessionStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

function formatClockNowPersian(): string {
  return toPersianDigits(getTehranNowTime(true));
}

export interface TodaySessionPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

export const TodaySessionPage: React.FC<TodaySessionPageProps> = ({ showToast }) => {
  const todayIso = useMemo(() => getIranTodayIso(), []);
  const todayWeekday = useMemo(() => getIranWeekday(), []);

  const [activeView, setActiveView] = useState<TodayPageViewTab>('current');
  const [initializing, setInitializing] = useState(true);
  const [openingSession, setOpeningSession] = useState(false);

  const [templates, setTemplates] = useState<SessionTemplateOption[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  const [board, setBoard] = useState<DailySessionBoardState | null>(null);
  const boardRef = useRef<DailySessionBoardState | null>(null);
  boardRef.current = board;

  const [catalogStudents, setCatalogStudents] = useState<CatalogStudent[]>([]);
  const [catalogClassrooms, setCatalogClassrooms] = useState<CatalogClassroom[]>([]);
  const [catalogInstructors, setCatalogInstructors] = useState<CatalogInstructor[]>([]);
  const [catalogErrors, setCatalogErrors] = useState<TodayCatalogErrors>({});
  const [boardError, setBoardError] = useState<string | null>(null);

  const [activeField, setActiveField] = useState<string>('تجربی');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Mutation busy flags (no optimistic updates!)
  const [mutating, setMutating] = useState(false);
  const [busyCellKey, setBusyCellKey] = useState<string | null>(null);
  const [manualCheckinSubmitting, setManualCheckinSubmitting] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closingSession, setClosingSession] = useState(false);

  const [addStudentModalOpen, setAddStudentModalOpen] = useState(false);
  const [addClassroomModalOpen, setAddClassroomModalOpen] = useState(false);
  const [editingTeacherClassroom, setEditingTeacherClassroom] =
    useState<SessionClassroom | null>(null);

  const pollInFlightRef = useRef(false);

  const loadReferenceCatalogs = useCallback(async () => {
    const [studentsRes, classroomsRes, instructorsRes] = await Promise.allSettled([
      apiClient.students.listAll(),
      apiClient.tutoring.listClassrooms(),
      apiClient.instructors.list({ per_page: 100 }),
    ]);

    const nextErrors: TodayCatalogErrors = {};

    if (studentsRes.status === 'fulfilled') {
      setCatalogStudents(normalizeCatalogStudents(studentsRes.value.data));
    } else {
      nextErrors.students = resolveCatalogResourceError('students', studentsRes.reason);
    }

    if (classroomsRes.status === 'fulfilled') {
      setCatalogClassrooms(normalizeCatalogClassrooms(classroomsRes.value.data));
    } else {
      nextErrors.classrooms = resolveCatalogResourceError('classrooms', classroomsRes.reason);
    }

    if (instructorsRes.status === 'fulfilled') {
      setCatalogInstructors(normalizeCatalogInstructors(instructorsRes.value.data));
    } else {
      nextErrors.instructors = resolveCatalogResourceError('instructors', instructorsRes.reason);
    }

    setCatalogErrors((prev) => ({
      ...prev,
      students: nextErrors.students,
      classrooms: nextErrors.classrooms,
      instructors: nextErrors.instructors,
    }));

    const combinedError = summarizeCatalogErrors(nextErrors);
    if (combinedError) {
      showToast(combinedError, 'error');
    }
  }, [showToast]);

  const loadTemplatesCatalog = useCallback(async (): Promise<SessionTemplateOption[]> => {
    try {
      const res = await apiClient.sessionTemplates.list({ is_active: true });
      setCatalogErrors((prev) => ({ ...prev, templates: undefined }));
      return normalizeTemplateOptions(res.data);
    } catch (err) {
      const msg = resolveCatalogResourceError('templates', err);
      setCatalogErrors((prev) => ({ ...prev, templates: msg }));
      showToast(msg, 'error');
      return [];
    }
  }, [showToast]);

  /**
   * Full board reload WITHOUT `since` (used on initial load, after every mutation,
   * manual refresh, and online recovery after offline).
   */
  const fetchFullBoard = useCallback(
    async (sessionId: number, options: { silent?: boolean } = {}): Promise<boolean> => {
      if (!options.silent) setRefreshing(true);
      try {
        const res = await apiClient.dailySessions.board(sessionId);
        const normalized = normalizeFullBoardResponse(res.data, boardRef.current?.session);
        if (!normalized) return false;
        setBoard(normalized);
        setBoardError(null);
        setLastUpdatedLabel(formatClockNowPersian());
        setIsOffline(false);
        return true;
      } catch (err) {
        const resolved = resolveMutationError(err, 'خطا در بارگذاری وضعیت جلسه');
        if (resolved.isNetworkError) {
          setIsOffline(true);
        } else if (resolved.status === 404) {
          clearCachedTodaySession();
          setBoard(null);
          setBoardError(null);
        } else if (resolved.isForbidden || !options.silent) {
          setBoardError(resolved.message);
          showToast(resolved.message, 'error');
        }
        return false;
      } finally {
        if (!options.silent) setRefreshing(false);
      }
    },
    [showToast]
  );

  /**
   * Incremental poll WITH `?since=` that merges deltas onto existing board state.
   */
  const pollBoardIncremental = useCallback(async () => {
    const current = boardRef.current;
    if (!current || current.session.status === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      return;
    }
    if (pollInFlightRef.current) return;

    pollInFlightRef.current = true;
    try {
      const since = current.server_time || undefined;
      const res = await apiClient.dailySessions.board(
        current.session.id,
        since ? { since } : undefined
      );
      setBoard((prev) => {
        if (!prev) return prev;
        return since
          ? mergeBoardIncrementalUpdate(prev, res.data)
          : normalizeFullBoardResponse(res.data, prev.session) ?? prev;
      });
      setLastUpdatedLabel(formatClockNowPersian());
      setBoardError(null);
      setIsOffline(false);
    } catch (err) {
      const resolved = resolveMutationError(err);
      if (resolved.isNetworkError) {
        setIsOffline(true);
      } else if (resolved.isForbidden) {
        setBoardError((prev) => {
          if (prev !== resolved.message) {
            showToast(resolved.message, 'error');
          }
          return resolved.message;
        });
      }
    } finally {
      pollInFlightRef.current = false;
    }
  }, []);

  // Initial load: fetch templates + discover today's session from server (never rely on sessionStorage alone)
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      setInitializing(true);
      try {
        const templatesPromise = loadTemplatesCatalog();
        const currentSessionPromise: Promise<
          | { ok: true; session: ReturnType<typeof normalizeSessionInfo>; error: null }
          | { ok: false; session: null; error: unknown }
        > = apiClient.dailySessions
          .current(todayIso)
          .then((res) => ({ ok: true as const, session: normalizeSessionInfo(res.data), error: null }))
          .catch((err: unknown) => ({ ok: false as const, session: null, error: err }));

        const [loadedTemplates, currentResult] = await Promise.all([
          templatesPromise,
          currentSessionPromise,
          loadReferenceCatalogs(),
        ]);

        if (!active) return;
        setTemplates(loadedTemplates);
        const defaultTpl = selectDefaultTemplateId(loadedTemplates, todayWeekday);
        if (defaultTpl) {
          setSelectedTemplateId(String(defaultTpl));
        }

        if (currentResult.ok) {
          if (currentResult.session) {
            writeCachedTodaySession(todayIso, currentResult.session.id);
            await fetchFullBoard(currentResult.session.id, { silent: true });
          } else {
            clearCachedTodaySession();
            setBoard(null);
          }
        } else {
          // Offline / transient network failure: fall back to cached session id for today
          const cachedSessionId = readCachedTodaySession(todayIso);
          if (cachedSessionId) {
            await fetchFullBoard(cachedSessionId, { silent: true });
          } else {
            const resolved = resolveMutationError(
              currentResult.error,
              'خطا در بررسی وضعیت جلسه‌ی امروز'
            );
            if (resolved.isNetworkError) {
              setIsOffline(true);
            } else if (resolved.status !== 404) {
              setBoardError(resolved.message);
            }
          }
        }
      } finally {
        if (active) setInitializing(false);
      }
    };

    void bootstrap();
    return () => {
      active = false;
    };
  }, [todayIso, todayWeekday, loadTemplatesCatalog, loadReferenceCatalogs, fetchFullBoard]);

  // Periodic polling every 12 seconds when session is open
  const activeSessionId = board?.session.id ?? null;
  const activeSessionStatus = board?.session.status ?? null;

  useEffect(() => {
    if (!activeSessionId || activeSessionStatus === 'closed') return;
    const intervalId = window.setInterval(() => {
      void pollBoardIncremental();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [activeSessionId, activeSessionStatus, pollBoardIncremental]);

  // Pause polling when tab hidden; poll immediately when tab becomes visible again
  useEffect(() => {
    if (typeof document === 'undefined' || !activeSessionId || activeSessionStatus === 'closed') {
      return;
    }
    const handleVisibility = () => {
      if (!document.hidden && !isOffline) {
        void pollBoardIncremental();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [activeSessionId, activeSessionStatus, isOffline, pollBoardIncremental]);

  // Network offline/online listeners: full board reload WITHOUT `since` on reconnect!
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOffline = () => {
      setIsOffline(true);
    };
    const handleOnline = () => {
      setIsOffline(false);
      const current = boardRef.current;
      if (current) {
        showToast('اتصال اینترنت برقرار شد؛ در حال همگام‌سازی کامل...', 'info');
        void fetchFullBoard(current.session.id);
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [fetchFullBoard, showToast]);

  const handleOpenTodaySession = async () => {
    if (openingSession) return;
    setOpeningSession(true);
    try {
      const payload: { session_date?: string; template_id?: number } = {
        session_date: todayIso,
      };
      if (selectedTemplateId) {
        payload.template_id = Number(selectedTemplateId);
      }
      const res = await apiClient.dailySessions.open(payload);
      const sessionInfo = normalizeSessionInfo(res.data);
      if (!sessionInfo) {
        showToast('پاسخ معتبر برای جلسه‌ی امروز دریافت نشد', 'error');
        return;
      }

      writeCachedTodaySession(todayIso, sessionInfo.id);
      const loaded = await fetchFullBoard(sessionInfo.id);
      if (!loaded) {
        // Fallback if board payload was already embedded in open response
        const embedded = normalizeFullBoardResponse(res.data, sessionInfo);
        if (embedded) {
          setBoard(embedded);
          setLastUpdatedLabel(formatClockNowPersian());
        }
      }
      await loadReferenceCatalogs();
      showToast(
        res.status === 201
          ? 'جلسه‌ی امروز با موفقیت آغاز شد'
          : 'جلسه‌ی امروز بازیابی شد',
        'success'
      );
    } catch (err) {
      const resolved = resolveMutationError(err, 'خطا در شروع جلسه‌ی امروز');
      if (resolved.isNetworkError) setIsOffline(true);
      showToast(resolved.message, 'error');
    } finally {
      setOpeningSession(false);
    }
  };

  /**
   * Executes a server mutation without optimistic updates, handles 409/errors with Persian
   * messages, and always re-fetches the live full board afterwards.
   */
  const runBoardMutation = useCallback(
    async (
      action: (sessionId: number) => Promise<void>,
      options: {
        successMessage: string;
        errorFallback: string;
        cellKey?: string;
      }
    ) => {
      const current = boardRef.current;
      if (!current || mutating) return;

      setMutating(true);
      if (options.cellKey) setBusyCellKey(options.cellKey);
      try {
        await action(current.session.id);
        await fetchFullBoard(current.session.id, { silent: true });
        showToast(options.successMessage, 'success');
      } catch (err) {
        const resolved = resolveMutationError(err, options.errorFallback);
        if (resolved.isNetworkError) {
          setIsOffline(true);
        }
        showToast(resolved.message, 'error');
        if (resolved.shouldRefetchBoard) {
          await fetchFullBoard(current.session.id, { silent: true });
        }
      } finally {
        setMutating(false);
        setBusyCellKey(null);
      }
    },
    [mutating, fetchFullBoard, showToast]
  );

  const handleRefer = useCallback(
    async (studentId: number, classroomId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.createReferral(sessionId, {
            student_id: studentId,
            classroom_id: classroomId,
          });
        },
        {
          successMessage: 'ارجاع با موفقیت ثبت شد',
          errorFallback: 'خطا در ثبت ارجاع',
          cellKey: `${studentId}-${classroomId}`,
        }
      );
    },
    [runBoardMutation]
  );

  const handleCancelReferral = useCallback(
    async (referralId: number, cellKey: string) => {
      await runBoardMutation(
        async () => {
          await apiClient.referrals.cancel(referralId);
        },
        {
          successMessage: 'ارجاع لغو شد',
          errorFallback: 'خطا در لغو ارجاع',
          cellKey,
        }
      );
    },
    [runBoardMutation]
  );

  const handleManualCheckin = useCallback(
    async (payload: ManualCheckinRequest) => {
      const current = boardRef.current;
      if (!current || manualCheckinSubmitting) return;
      setManualCheckinSubmitting(true);
      try {
        await apiClient.dailySessions.manualCheckin(
          current.session.id,
          payload.is_guest
            ? {
                is_guest: true,
                guest_teacher_name: payload.guest_teacher_name ?? '',
                ...(payload.classroom_id ? { classroom_id: payload.classroom_id } : {}),
                ...(payload.reason ? { reason: payload.reason } : {}),
              }
            : {
                instructor_id: payload.instructor_id ?? 0,
                ...(payload.reason ? { reason: payload.reason } : {}),
              }
        );
        await fetchFullBoard(current.session.id, { silent: true });
        showToast(
          payload.is_guest ? 'ورود دستی مدرس مهمان ثبت شد' : 'ورود دستی مدرس ثبت شد',
          'success'
        );
      } catch (err) {
        const resolved = resolveMutationError(err, 'خطا در ثبت ورود دستی مدرس');
        if (resolved.isNetworkError) setIsOffline(true);
        showToast(resolved.message, 'error');
        if (resolved.shouldRefetchBoard) {
          await fetchFullBoard(current.session.id, { silent: true });
        }
      } finally {
        setManualCheckinSubmitting(false);
      }
    },
    [manualCheckinSubmitting, fetchFullBoard, showToast]
  );

  const handleUpdateClassroomTeacher = useCallback(
    async (payload: SessionTeacherOverridePayload) => {
      const target = editingTeacherClassroom;
      if (!target) return;
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.updateClassroomTeacher(
            sessionId,
            target.classroom_id,
            payload
          );
          setEditingTeacherClassroom(null);
        },
        {
          successMessage: 'مدرس این جلسه با موفقیت به‌روزرسانی شد',
          errorFallback: 'خطا در تغییر مدرس این جلسه',
        }
      );
    },
    [editingTeacherClassroom, runBoardMutation]
  );

  const handleAddStudent = useCallback(
    async (studentId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.addStudent(sessionId, {
            student_id: studentId,
          });
        },
        {
          successMessage: 'شاگرد به جلسه‌ی امروز اضافه شد',
          errorFallback: 'خطا در افزودن شاگرد به جلسه',
        }
      );
    },
    [runBoardMutation]
  );

  const handleRemoveStudent = useCallback(
    async (studentId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.removeStudent(sessionId, studentId);
        },
        {
          successMessage: 'شاگرد از جلسه‌ی امروز حذف شد',
          errorFallback: 'خطا در حذف شاگرد از جلسه',
        }
      );
    },
    [runBoardMutation]
  );

  const handleMarkAbsent = useCallback(
    async (studentId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.markStudentAbsent(sessionId, studentId);
        },
        {
          successMessage: 'غیبت شاگرد ثبت شد',
          errorFallback: 'خطا در ثبت غیبت شاگرد',
          cellKey: `att-${studentId}`,
        }
      );
    },
    [runBoardMutation]
  );

  const handleMarkPresent = useCallback(
    async (studentId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.markStudentPresent(sessionId, studentId);
        },
        {
          successMessage: 'غیبت شاگرد لغو شد و وضعیت به حاضر برگشت',
          errorFallback: 'خطا در لغو غیبت شاگرد',
          cellKey: `att-${studentId}`,
        }
      );
    },
    [runBoardMutation]
  );

  const handleExamStart = useCallback(
    async (studentId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.startStudentExam(sessionId, studentId);
        },
        {
          successMessage: 'ورود به آزمون ثبت شد',
          errorFallback: 'خطا در ثبت ورود به آزمون',
          cellKey: `exam-${studentId}`,
        }
      );
    },
    [runBoardMutation]
  );

  const handleExamFinish = useCallback(
    async (studentId: number) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.finishStudentExam(sessionId, studentId);
        },
        {
          successMessage: 'خروج و اتمام آزمون ثبت شد',
          errorFallback: 'خطا در ثبت اتمام آزمون',
          cellKey: `exam-${studentId}`,
        }
      );
    },
    [runBoardMutation]
  );

  const handleExamReset = useCallback(
    async (studentId: number, target: 'not_started' | 'in_progress') => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.resetStudentExam(sessionId, studentId, { target });
        },
        {
          successMessage:
            target === 'in_progress'
              ? 'وضعیت به در حال آزمون برگردانده شد'
              : 'ورود به آزمون لغو شد',
          errorFallback: 'خطا در به‌روزرسانی وضعیت آزمون',
          cellKey: `exam-${studentId}`,
        }
      );
    },
    [runBoardMutation]
  );

  const handleAddClassroom = useCallback(
    async (classroomId: number, field: string) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.addClassroom(sessionId, {
            classroom_id: classroomId,
            field,
          });
        },
        {
          successMessage: 'ستون کلاس به جلسه‌ی امروز اضافه شد',
          errorFallback: 'خطا در افزودن ستون کلاس',
        }
      );
    },
    [runBoardMutation]
  );

  const handleRemoveClassroom = useCallback(
    async (classroomId: number, field: string) => {
      await runBoardMutation(
        async (sessionId) => {
          await apiClient.dailySessions.removeClassroom(sessionId, classroomId, {
            field,
          });
        },
        {
          successMessage: 'ستون کلاس از جلسه‌ی امروز حذف شد',
          errorFallback: 'خطا در حذف ستون کلاس',
        }
      );
    },
    [runBoardMutation]
  );

  const handleCloseSession = useCallback(async () => {
    const current = boardRef.current;
    if (!current || closingSession) return;
    setClosingSession(true);
    try {
      await apiClient.dailySessions.close(current.session.id);
      setCloseModalOpen(false);
      await fetchFullBoard(current.session.id, { silent: true });
      showToast('جلسه‌ی امروز با موفقیت بسته شد', 'success');
    } catch (err) {
      const resolved = resolveMutationError(err, 'خطا در بستن جلسه');
      if (resolved.isNetworkError) setIsOffline(true);
      showToast(resolved.message, 'error');
      if (resolved.shouldRefetchBoard) {
        await fetchFullBoard(current.session.id, { silent: true });
      }
    } finally {
      setClosingSession(false);
    }
  }, [closingSession, fetchFullBoard, showToast]);

  const teacherRoster = useMemo(() => {
    if (!board) return [];
    return buildTeacherRoster(
      board.classrooms,
      board.checkinsByInstructorId,
      catalogInstructors,
      board.guestCheckinsByKey
    );
  }, [board, catalogInstructors]);

  const officialInstructorOptions = useMemo<OfficialInstructorOption[]>(
    () =>
      catalogInstructors.map((inst) => ({
        id: inst.id,
        name: inst.name,
        title: inst.title,
        phone: inst.phone,
        is_active: true,
      })),
    [catalogInstructors]
  );

  const closeSummary = useMemo(() => {
    if (!board) {
      return { referredCount: 0, inProgressCount: 0, completedCount: 0, noShowCount: 0 };
    }
    return computeCloseSessionSummary(board.referralsById);
  }, [board]);

  const catalogBannerError = useMemo(
    () => summarizeCatalogErrors(catalogErrors),
    [catalogErrors]
  );

  const handleRetryResourceLoads = useCallback(async () => {
    const tasks: Array<Promise<unknown>> = [loadReferenceCatalogs()];
    if (!boardRef.current) {
      tasks.push(loadTemplatesCatalog().then((loaded) => setTemplates(loaded)));
      tasks.push(
        apiClient.dailySessions
          .current(todayIso)
          .then(async (res) => {
            const session = normalizeSessionInfo(res.data);
            if (session) {
              writeCachedTodaySession(todayIso, session.id);
              await fetchFullBoard(session.id, { silent: true });
            } else {
              clearCachedTodaySession();
              setBoardError(null);
            }
          })
          .catch((err) => {
            const resolved = resolveMutationError(err, 'خطا در بررسی وضعیت جلسه‌ی امروز');
            if (resolved.isNetworkError) setIsOffline(true);
            else setBoardError(resolved.message);
          })
      );
    } else {
      tasks.push(fetchFullBoard(boardRef.current.session.id));
    }
    await Promise.all(tasks);
  }, [todayIso, loadReferenceCatalogs, loadTemplatesCatalog, fetchFullBoard]);

  const isSessionClosed = board?.session.status === 'closed';
  const historyRefreshKey = `${board?.session.id ?? 0}-${board?.session.status ?? 'none'}`;

  const renderPageShell = (currentContent: React.ReactNode, headerExtra?: React.ReactNode) => (
    <div id="page-today-session" className="space-y-5">
      <div className="no-print flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
              <CalendarCheck className="w-6 h-6" aria-hidden="true" />
              <span>جلسه‌ی امروز</span>
            </h1>
            {activeView === 'current' && board && (
              isSessionClosed ? (
                <Badge variant="neutral" size="sm">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>بسته شده</span>
                </Badge>
              ) : (
                <Badge variant="success" size="sm">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>در حال برگزاری</span>
                </Badge>
              )
            )}
            {isOffline && (
              <Badge variant="warning" size="sm">
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>آفلاین</span>
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">
              {getWeekdayLabelFa(todayWeekday)} •{' '}
              {formatDateJalaliPersian(board?.session.session_date ?? todayIso)}
            </span>
            {activeView === 'current' && board?.session.template_name && (
              <span>• الگو: {board.session.template_name}</span>
            )}
            {activeView === 'current' && lastUpdatedLabel && (
              <span
                className="inline-flex items-center gap-1 text-slate-600 tabular-nums"
                data-testid="last-updated-indicator"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>آخرین به‌روزرسانی: {lastUpdatedLabel}</span>
              </span>
            )}
          </div>
        </div>

        {activeView === 'current' && headerExtra}
      </div>

      <PageTabs<TodayPageViewTab>
        tabs={TODAY_PAGE_TABS}
        active={activeView}
        onChange={setActiveView}
        ariaLabel="تب‌های جلسه‌ی امروز و تاریخچه"
        idPrefix="today-session-tab"
        panelClassName="space-y-6"
      >
        {activeView === 'current' ? (
          currentContent
        ) : (
          <SessionHistorySection
            todayIso={todayIso}
            catalogInstructors={catalogInstructors}
            showToast={showToast}
            onOpenToday={() => setActiveView('current')}
            refreshKey={historyRefreshKey}
          />
        )}
      </PageTabs>
    </div>
  );

  if (initializing) {
    return renderPageShell(
      <div className="space-y-6">
        <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-72 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="h-72 rounded-2xl bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  // State 1: Today's session has not started yet
  if (!board) {
    return renderPageShell(
      <div className="space-y-6">
        {isOffline && (
          <div
            role="alert"
            className="flex items-center gap-2.5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-semibold shadow-xs"
          >
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>اتصال اینترنت قطع است. لطفاً اتصال شبکه را بررسی کنید.</span>
          </div>
        )}

        {(boardError || catalogBannerError) && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
              <span>{[boardError, catalogBannerError].filter(Boolean).join(' • ')}</span>
            </div>
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleRetryResourceLoads()}
              className="px-3 py-1.5 text-xs"
            >
              تلاش مجدد
            </ActionButton>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-8 max-w-2xl space-y-6">
          <div className="space-y-2">
            <h2 className="text-base font-bold text-slate-800">شروع جلسه‌ی روزانه</h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              هنوز جلسه‌ای برای امروز باز نشده است. الگوی حضور مورد نظر را انتخاب کرده و جلسه‌ی
              امروز را آغاز کنید. اگر جلسه قبلاً باز شده باشد، به‌صورت خودکار بازیابی می‌شود.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="today-template-select"
              className="block text-xs font-bold text-slate-700"
            >
              الگوی حضور (پیش‌فرض بر اساس روز هفته)
            </label>
            <select
              id="today-template-select"
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className={getFieldClass(false, 'bg-white')}
            >
              <option value="">الگوی پیش‌فرض سرور برای امروز</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={String(tpl.id)}>
                  {tpl.name} ({getWeekdayLabelFa(tpl.weekday)})
                  {tpl.student_count !== undefined
                    ? ` — ${toPersianDigits(tpl.student_count)} شاگرد`
                    : ''}
                </option>
              ))}
            </select>
            {catalogErrors.templates ? (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {catalogErrors.templates}
              </p>
            ) : (
              templates.length === 0 && (
                <p className="text-xs text-slate-500">
                  الگوی فعالی در لیست دریافت نشد؛ سرور در صورت وجود الگوی پیش‌فرض روز هفته را اعمال
                  می‌کند.
                </p>
              )
            )}
          </div>

          <ActionButton
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            loading={openingSession}
            loadingText="در حال شروع جلسه‌ی امروز..."
            disabled={isOffline}
            onClick={() => void handleOpenTodaySession()}
            icon={<PlayCircle className="w-5 h-5" aria-hidden="true" />}
            className="py-3"
          >
            شروع جلسه‌ی امروز
          </ActionButton>
        </div>
      </div>
    );
  }

  // State 2: Active (or Closed) Today Session — All 5 Operational Sections
  return renderPageShell(
    <div className="space-y-6">

      {/* Offline Banner */}
      {isOffline && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 shadow-xs"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
            <WifiOff className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
            <span>
              آفلاین هستید — به‌روزرسانی خودکار متوقف شده است. به محض اتصال مجدد، اطلاعات کامل
              بارگذاری می‌شود.
            </span>
          </div>
          <ActionButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void fetchFullBoard(board.session.id)}
            className="px-3 py-1.5 text-xs"
          >
            تلاش مجدد
          </ActionButton>
        </div>
      )}

      {/* Closed Banner */}
      {isSessionClosed && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-4 rounded-2xl bg-slate-100 border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold"
        >
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            جلسه‌ی امروز بسته شده است. جدول و وضعیت‌ها فقط به‌صورت خواندنی نمایش داده می‌شوند.
          </span>
        </div>
      )}

      {/* Local Resource / Permission Error Banner */}
      {(boardError || catalogBannerError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 shadow-xs"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{[boardError, catalogBannerError].filter(Boolean).join(' • ')}</span>
          </div>
          <ActionButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleRetryResourceLoads()}
            className="px-3 py-1.5 text-xs"
          >
            تلاش مجدد
          </ActionButton>
        </div>
      )}

      {/* Primary Operational Layout:
          1. Referral Matrix FIRST & FULL WIDTH (no side column stealing half the page)
          2. Check-in QR + Teacher Arrival Status stacked BELOW as a two-card row */}
      <div className="space-y-5">
        <TodaySessionStatsCards
          board={board}
          roster={teacherRoster}
          activeField={activeField}
        />

        <ReferralMatrix
          students={board.students}
          classrooms={board.classrooms}
          referralsById={board.referralsById}
          isSessionClosed={isSessionClosed}
          busyCellKey={busyCellKey}
          mutating={mutating}
          activeField={activeField}
          onActiveFieldChange={setActiveField}
          onRefer={handleRefer}
          onCancelReferral={handleCancelReferral}
          onMarkAbsent={handleMarkAbsent}
          onMarkPresent={handleMarkPresent}
          onExamStart={handleExamStart}
          onExamFinish={handleExamFinish}
          onExamReset={handleExamReset}
          onRemoveStudent={handleRemoveStudent}
          onRemoveClassroom={handleRemoveClassroom}
          onOpenAddStudent={() => setAddStudentModalOpen(true)}
          onOpenAddClassroom={() => setAddClassroomModalOpen(true)}
          showInlineManagementButtons={false}
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <CheckinQrCard
            sessionId={board.session.id}
            sessionDate={board.session.session_date}
            isSessionClosed={isSessionClosed}
            isOffline={isOffline}
          />
          <TeacherStatusPanel
            roster={teacherRoster}
            catalogInstructors={catalogInstructors}
            isSessionClosed={isSessionClosed}
            submitting={manualCheckinSubmitting}
            onManualCheckin={handleManualCheckin}
          />
        </div>
      </div>

      {/* Priority 3 (Bottom Bar): Session Totals + Today List Management + Close Session */}
      <section
        aria-label="مدیریت فهرست و پایان جلسه"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600 tabular-nums">
            <span>
              شاگردان امروز: {toPersianDigits(board.students.filter((s) => s.attendance_status !== 'absent').length)} حاضر از{' '}
              {toPersianDigits(board.students.length)}
            </span>
            <span>• ارجاع‌شده: {toPersianDigits(closeSummary.referredCount)}</span>
            <span>• در حال رفع اشکال: {toPersianDigits(closeSummary.inProgressCount)}</span>
            <span>• تمام‌شده: {toPersianDigits(closeSummary.completedCount)}</span>
            <span>• غایب ارجاع: {toPersianDigits(closeSummary.noShowCount)}</span>
          </div>
          {!isSessionClosed && !isOffline && (
            <p className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                تغییرات فهرست فقط روی جلسه‌ی امروز اعمال می‌شود • همگام‌سازی خودکار هر ۱۲ ثانیه
              </span>
            </p>
          )}
        </div>

        {!isSessionClosed && (
          <div className="flex flex-wrap items-center gap-2.5">
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={mutating || isOffline}
              onClick={() => setAddStudentModalOpen(true)}
              icon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
              className="px-3.5 py-2 text-xs"
            >
              افزودن شاگرد به امروز
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={mutating || isOffline}
              onClick={() => setAddClassroomModalOpen(true)}
              icon={<DoorOpen className="w-4 h-4" aria-hidden="true" />}
              className="px-3.5 py-2 text-xs"
            >
              افزودن ستون کلاس
            </ActionButton>
            <ActionButton
              type="button"
              variant="danger"
              size="sm"
              disabled={mutating || isOffline}
              onClick={() => setCloseModalOpen(true)}
              icon={<Lock className="w-4 h-4" aria-hidden="true" />}
              className="px-4 py-2 text-xs"
            >
              بستن جلسه
            </ActionButton>
          </div>
        )}
      </section>

      {/* Printable Full Daily Report Table (date, summary & subjects table) */}
      <DailyReportSection
        board={board}
        roster={teacherRoster}
        dateLabel={`${getWeekdayLabelFa(todayWeekday)} ${formatDateJalaliPersian(board.session.session_date)}`}
        templateName={board.session.template_name}
      />

      {/* Session List Management Modals (Today Only) */}
      <AddSessionStudentModal
        isOpen={addStudentModalOpen}
        catalogStudents={catalogStudents}
        sessionStudents={board.students}
        studentsError={catalogErrors.students}
        submitting={mutating}
        onClose={() => setAddStudentModalOpen(false)}
        onAddStudent={handleAddStudent}
      />

      <AddSessionClassroomModal
        isOpen={addClassroomModalOpen}
        defaultField={activeField}
        catalogClassrooms={catalogClassrooms}
        sessionClassrooms={board.classrooms}
        classroomsError={catalogErrors.classrooms}
        submitting={mutating}
        onClose={() => setAddClassroomModalOpen(false)}
        onAddClassroom={handleAddClassroom}
      />

      {/* Per-session Teacher Override Modal (Default / Official Substitute / Guest) */}
      <SessionTeacherOverrideModal
        isOpen={Boolean(editingTeacherClassroom)}
        onClose={() => {
          if (!mutating) setEditingTeacherClassroom(null);
        }}
        classroomName={editingTeacherClassroom?.name ?? ''}
        defaultTeacherName={
          editingTeacherClassroom?.default_teacher_name ||
          (editingTeacherClassroom?.default_instructor_id
            ? catalogInstructors.find(
                (i) => i.id === editingTeacherClassroom.default_instructor_id
              )?.name ?? null
            : null)
        }
        initialMode={editingTeacherClassroom?.teacher_mode ?? 'default'}
        initialOverrideInstructorId={editingTeacherClassroom?.override_instructor_id ?? null}
        initialGuestTeacherName={editingTeacherClassroom?.guest_teacher_name ?? null}
        instructors={officialInstructorOptions}
        isSubmitting={mutating}
        onSubmit={handleUpdateClassroomTeacher}
      />

      {/* Section 2e: Close Session Confirmation Modal */}
      <CloseSessionModal
        isOpen={closeModalOpen}
        referredCount={closeSummary.referredCount}
        inProgressCount={closeSummary.inProgressCount}
        completedCount={closeSummary.completedCount}
        submitting={closingSession}
        onClose={() => setCloseModalOpen(false)}
        onConfirm={handleCloseSession}
      />
    </div>,
    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
      <ActionButton
        type="button"
        variant="secondary"
        size="sm"
        disabled={refreshing}
        onClick={() => void fetchFullBoard(board.session.id)}
        icon={
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        }
        aria-label="به‌روزرسانی دستی"
        className="px-3.5 py-2.5 text-xs whitespace-nowrap"
      >
        به‌روزرسانی
      </ActionButton>
    </div>
  );
};
