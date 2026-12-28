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
  RefreshCw,
  Unlink,
  Sparkles,
  CheckCircle2,
  Edit3,
  GitMerge,
  GripVertical,
  Printer,
  Undo2,
  X,
  RotateCcw,
  FileSpreadsheet,
  TriangleAlert,
} from 'lucide-react';
import { useFeatureApi } from '@famo/feature-core';
import { broadcastShelvesUpdated, useShelvesCacheVersion } from './lib/lernito-shelves-store';
import {
  formatGregorianToJalali,
  getJalaliMonths,
  getTodayJalali,
  jalaliMonthDays,
  jalaliToGregorianIso,
  toPersianDigits,
  useHasOuterTabGroup,
} from '@famo/ui';
import {
  calculateSubjectMetrics,
  normalizeDigitsToEnglish,
  type StudentExamTrendPoint,
  type SubjectDraft,
  type TeacherFeedbackRow,
} from '@famo/feature-core';
import {
  buildDefaultSubjectDraftRows,
  buildEligibleTeacherFeedbacks,
} from './config/subject-config';
import {
  buildExamSubmitPayload,
  buildSessionTopicsUpdatePayload,
  formatMergedSourcesSummary,
  mergeRecalculatedSessionTopics,
  sessionTopicsToSubjectDrafts,
  syncRowsWithSavedSessionTopics,
} from './lib/exam-curriculum';
import { ElectronicAnswerSheet } from './ElectronicAnswerSheet';
import {
  answerSheetSubjectsToDraftRows,
  rowsHaveEnteredScores,
  type AnswerSheetImportContext,
  type AnswerSheetTransferPayload,
} from './lib/answer-sheet-results';
import {
  buildSubmittedExamSummary,
  closeQuickMergeMenu,
  createInitialQuickMergeState,
  DEFAULT_QUICK_MERGE_INCLUDE_TOPICS,
  getNextExamEntryFocusTarget,
  mergeSingleRowIntoTarget,
  prependSessionSubmission,
  setQuickMergeIncludeTopicsState,
  toggleQuickMergeMenu,
  type ExamEntryFocusField,
  type QuickMergeMenuState,
  type SessionSubmittedExam,
} from './lib/exam-entry-helpers';
import {
  checkShelfSessionCompleteness,
  executeAssignAndLoadShelf,
  type ShelfFlowState,
} from './lib/shelf-connect-flow';
import { validateExamEntryForm, type SubjectRowErrors } from '@famo/feature-core';
import type {
  CurriculumNode,
  ExamDetailsResponse,
  ExamSession,
  LernitoShelf,
  Student,
  ToastType,
} from '@famo/feature-core';
import { ConfirmModal, ActionButton, FieldError, getFieldClass } from '@famo/ui';
import {
  CurriculumSubjectPicker,
  type CurriculumSelectionValue,
} from './components/CurriculumSubjectPicker';
import {
  ExamEntrySidebar,
  type ExamEntrySidebarTab,
} from './components/ExamEntrySidebar';
import { ExamReportCardPrintSheet } from './components/ExamReportCardPrintSheet';
import { QuickMergePopover } from './components/QuickMergePopover';

export interface ExamEntryPageProps {
  showToast: (message: string, type?: ToastType) => void;
}

interface PrintReportPayload {
  key: string;
  examDate: string;
  details: ExamDetailsResponse;
  trendPoints: StudentExamTrendPoint[];
  teacherFeedbacks: TeacherFeedbackRow[];
  counselorNote: string;
  curriculumPathsById: Record<number, CurriculumNode[]>;
}

interface MergeUndoSnapshot {
  previousRows: SubjectDraft[];
  previousTopicsDirty: boolean;
  summary: string;
}

const SIDEBAR_COLLAPSE_STORAGE_KEY = 'famo_exam_entry_sidebar_collapsed';
const SHELF_PER_PAGE = 30;
const SHELF_CACHE_TTL_MS = 30 * 60 * 1000;

export interface ShelfPaginationState {
  page: number;
  per_page: number;
  has_more: boolean;
  has_prev: boolean;
  total: number | null;
  total_pages: number | null;
}

interface ShelfCacheEntry {
  shelves: LernitoShelf[];
  pagination: ShelfPaginationState;
  fetchedAt: number;
}

// Shared in-memory cache across student switches and tab visits (cleared on manual refresh).
const shelfListCache = new Map<string, ShelfCacheEntry>();

function buildShelfCacheKey(query: string, page: number): string {
  return `${query.trim().toLowerCase()}|${page}`;
}

function getFreshShelfCacheEntry(key: string): ShelfCacheEntry | null {
  const entry = shelfListCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > SHELF_CACHE_TTL_MS) {
    shelfListCache.delete(key);
    return null;
  }
  return entry;
}

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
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
  const API = useFeatureApi();
  const hasOuterGroupHeader = useHasOuterTabGroup();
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
  const [shelfPage, setShelfPage] = useState(1);
  const [shelfPagination, setShelfPagination] = useState<ShelfPaginationState>({
    page: 1,
    per_page: SHELF_PER_PAGE,
    has_more: false,
    has_prev: false,
    total: null,
    total_pages: null,
  });
  const [shelfRefreshVersion, setShelfRefreshVersion] = useState(0);
  const globalShelvesVersion = useShelvesCacheVersion();
  const lastGlobalShelvesVersionRef = useRef(globalShelvesVersion);
  const [rawShelves, setRawShelves] = useState<LernitoShelf[]>([]);
  const [shelvesLoading, setShelvesLoading] = useState(false);
  const [shelvesRefreshing, setShelvesRefreshing] = useState(false);
  const [assignedShelfIdsByStudent, setAssignedShelfIdsByStudent] = useState<
    Record<number, number[]>
  >({});
  const [existingSessions, setExistingSessions] = useState<ExamSession[]>([]);
  const [activeSession, setActiveSession] = useState<ExamSession | null>(null);
  const [connectingShelfId, setConnectingShelfId] = useState<number | null>(null);
  const [shelfFlowStates, setShelfFlowStates] = useState<Record<number, ShelfFlowState>>({});
  const [recalculating, setRecalculating] = useState(false);
  const [unassigningShelfId, setUnassigningShelfId] = useState<number | null>(null);
  const [topicsDirty, setTopicsDirty] = useState(false);

  // Left Sidebar state (desktop sticky + collapsible, mobile drawer)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialSidebarCollapsed);
  const [sidebarTab, setSidebarTab] = useState<ExamEntrySidebarTab>('shelves');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Subject rows & fast merge state (Drag & Drop + Per-row Quick Merge + Undo)
  const [rows, setRows] = useState<SubjectDraft[]>(() => [createEmptyRow()]);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const [quickMergeState, setQuickMergeState] = useState<QuickMergeMenuState>(
    createInitialQuickMergeState
  );
  const [lastMergeUndo, setLastMergeUndo] = useState<MergeUndoSnapshot | null>(null);

  const [studentError, setStudentError] = useState<string | undefined>(undefined);
  const [rowErrors, setRowErrors] = useState<Record<string, SubjectRowErrors>>({});
  const [submitting, setSubmitting] = useState(false);
  const [answerSheetOpen, setAnswerSheetOpen] = useState(false);
  const [answerSheetEntryCount, setAnswerSheetEntryCount] = useState(0);
  const [submitConflictOpen, setSubmitConflictOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  // Rows pre-filled from the electronic answer sheet (not yet submitted).
  const [answerSheetImport, setAnswerSheetImport] = useState<AnswerSheetImportContext | null>(null);
  const [pendingAnswerSheetTransfer, setPendingAnswerSheetTransfer] =
    useState<AnswerSheetTransferPayload | null>(null);

  // Post-submit direct print & current session history state
  const [lastSubmittedExam, setLastSubmittedExam] = useState<SessionSubmittedExam | null>(null);
  const [recentSubmissions, setRecentSubmissions] = useState<SessionSubmittedExam[]>([]);
  const [printingKey, setPrintingKey] = useState<string | null>(null);
  const [printPayload, setPrintPayload] = useState<PrintReportPayload | null>(null);

  const autocompleteRef = useRef<HTMLDivElement | null>(null);
  const studentInputRef = useRef<HTMLInputElement | null>(null);
  const submitButtonRef = useRef<HTMLButtonElement | null>(null);
  const answerSheetSectionRef = useRef<HTMLDivElement | null>(null);
  const resultsSectionRef = useRef<HTMLDivElement | null>(null);
  const quickMergePopoverRef = useRef<HTMLDivElement | null>(null);
  const rowElementRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const numericInputRefs = useRef<
    Record<number, Partial<Record<ExamEntryFocusField, HTMLInputElement | null>>>
  >({});
  const printCacheRef = useRef<Record<string, PrintReportPayload>>({});
  const curriculumPathsRef = useRef<Record<number, CurriculumNode[]>>({});
  const connectingShelfRef = useRef<number | null>(null);
  const forceShelfRefreshRef = useRef(false);
  const hasSelectedStudent = selectedStudent !== null;

  const shelves = useMemo(() => {
    if (!selectedStudent) return rawShelves;
    const assignedSet = new Set(assignedShelfIdsByStudent[selectedStudent.id] || []);
    if (assignedSet.size === 0) return rawShelves;
    const mapped = rawShelves.map((s) =>
      assignedSet.has(s.id) ? { ...s, is_assigned: true } : { ...s, is_assigned: false }
    );
    return [...mapped.filter((s) => s.is_assigned), ...mapped.filter((s) => !s.is_assigned)];
  }, [rawShelves, selectedStudent, assignedShelfIdsByStudent]);

  const handleShelfQueryChange = useCallback((nextQuery: string) => {
    setShelfQuery(nextQuery);
    setShelfPage(1);
  }, []);

  const handleShelfPageChange = useCallback((nextPage: number) => {
    setShelfPage(Math.max(1, nextPage));
  }, []);

  useEffect(() => {
    if (lastGlobalShelvesVersionRef.current !== globalShelvesVersion) {
      lastGlobalShelvesVersionRef.current = globalShelvesVersion;
      shelfListCache.clear();
      setShelfRefreshVersion((v) => v + 1);
    }
  }, [globalShelvesVersion]);

  const handleRefreshShelves = useCallback(() => {
    shelfListCache.clear();
    forceShelfRefreshRef.current = true;
    setShelvesRefreshing(true);
    setShelfRefreshVersion((v) => v + 1);
  }, []);

  const months = getJalaliMonths();
  const maxDaysInMonth = jalaliMonthDays(jMonth, jYear);
  const yearOptions = [todayYear - 2, todayYear - 1, todayYear, todayYear + 1];
  const isTodaySelected = jYear === todayYear && jMonth === todayMonth && jDay === todayDay;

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
      .catch((err) => showToast((err as Error)?.message || 'خطا در بارگذاری لیست دانش‌آموزان', 'error'));
  }, [showToast]);

  const closeQuickMergeIfOpen = useCallback(() => {
    setQuickMergeState((prev) =>
      prev.rowId === null && prev.includeSecondaryTopics === DEFAULT_QUICK_MERGE_INCLUDE_TOPICS
        ? prev
        : closeQuickMergeMenu()
    );
  }, []);

  // Outside click handlers for student autocomplete & quick-merge popover
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (autocompleteRef.current && !autocompleteRef.current.contains(target)) {
        setShowSuggestions(false);
      }
      if (quickMergePopoverRef.current && !quickMergePopoverRef.current.contains(target)) {
        closeQuickMergeIfOpen();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSuggestions(false);
        closeQuickMergeIfOpen();
        setMobileSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [closeQuickMergeIfOpen]);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Load global Lernito shelves with in-memory cache + pagination (does NOT re-fetch when switching students).
  useEffect(() => {
    if (!hasSelectedStudent) {
      return;
    }

    const trimmedQuery = shelfQuery.trim();
    const cacheKey = buildShelfCacheKey(trimmedQuery, shelfPage);
    const forceRefresh = forceShelfRefreshRef.current;
    forceShelfRefreshRef.current = false;

    if (!forceRefresh) {
      const cached = getFreshShelfCacheEntry(cacheKey);
      if (cached) {
        setRawShelves(cached.shelves);
        setShelfPagination(cached.pagination);
        setShelvesLoading(false);
        setShelvesRefreshing(false);
        return;
      }
    }

    const controller = new AbortController();
    const delayMs = forceRefresh ? 0 : 200;
    const timer = window.setTimeout(async () => {
      setShelvesLoading(true);
      try {
        const res = await API.getLernitoShelves(
          {
            q: trimmedQuery || undefined,
            active_only: true,
            page: shelfPage,
            per_page: SHELF_PER_PAGE,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          const loadedShelves = res.data?.shelves || [];
          const p = res.pagination;
          const total = typeof p?.total === 'number' ? p.total : null;
          const perPage = p?.per_page ?? SHELF_PER_PAGE;
          const totalPages =
            typeof p?.total_pages === 'number'
              ? p.total_pages
              : total !== null
                ? Math.max(1, Math.ceil(total / Math.max(1, perPage)))
                : null;
          const hasMore =
            typeof p?.has_more === 'boolean'
              ? p.has_more
              : typeof p?.has_next === 'boolean'
                ? p.has_next
                : totalPages !== null
                  ? shelfPage < totalPages
                  : loadedShelves.length >= perPage;
          const hasPrev = typeof p?.has_prev === 'boolean' ? p.has_prev : shelfPage > 1;
          const nextPagination: ShelfPaginationState = {
            page: p?.page ?? shelfPage,
            per_page: perPage,
            has_more: hasMore,
            has_prev: hasPrev,
            total,
            total_pages: totalPages,
          };

          shelfListCache.set(cacheKey, {
            shelves: loadedShelves,
            pagination: nextPagination,
            fetchedAt: Date.now(),
          });
          setRawShelves(loadedShelves);
          setShelfPagination(nextPagination);
          if (forceRefresh) {
            showToast('لیست شلف‌ها بروزرسانی شد', 'success');
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          if (!forceRefresh) {
            setRawShelves([]);
          }
          showToast((err as Error)?.message || 'خطا در بارگذاری شلف‌های لرنیتو', 'error');
        }
      } finally {
        if (!controller.signal.aborted) {
          setShelvesLoading(false);
          setShelvesRefreshing(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasSelectedStudent, shelfQuery, shelfPage, shelfRefreshVersion, API, showToast]);

  // Check if exam sessions already exist for (selectedStudent, gregorianDate)
  useEffect(() => {
    setShelfFlowStates({});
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
      .catch((err) => {
        if (!cancelled) {
          setExistingSessions([]);
          showToast((err as Error)?.message || 'خطا در بارگذاری جلسات آزمون', 'error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStudent, gregorianDate]);

  // Detach mismatched session when exam date changes
  useEffect(() => {
    if (
      activeSession &&
      activeSession.exam_date &&
      gregorianDate &&
      activeSession.exam_date !== gregorianDate
    ) {
      setActiveSession(null);
      setTopicsDirty(false);
      setAnswerSheetImport(null);
      setPendingAnswerSheetTransfer(null);
      setAnswerSheetOpen(false);
      setAnswerSheetEntryCount(0);
      setSubmitConflictOpen(false);
      setRows((prev) => prev.map((r) => ({ ...r, exam_session_topic_id: null })));
    }
  }, [gregorianDate, activeSession]);

  // A transferred answer sheet only belongs to the student it was entered for.
  useEffect(() => {
    setAnswerSheetImport(null);
    setPendingAnswerSheetTransfer(null);
    setAnswerSheetEntryCount(0);
    setSubmitConflictOpen(false);
  }, [selectedStudent?.id]);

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

  const registerNumericRef = useCallback(
    (rowIndex: number, field: ExamEntryFocusField) => (el: HTMLInputElement | null) => {
      if (!numericInputRefs.current[rowIndex]) {
        numericInputRefs.current[rowIndex] = {};
      }
      numericInputRefs.current[rowIndex][field] = el;
    },
    []
  );

  const smoothScrollTo = useCallback(
    (el: HTMLElement | null | undefined, block: ScrollLogicalPosition = 'start') => {
      if (!el || typeof el.scrollIntoView !== 'function') return;
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block });
    },
    []
  );

  const openAnswerSheetAndScroll = useCallback(() => {
    setAnswerSheetOpen(true);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        smoothScrollTo(answerSheetSectionRef.current, 'start');
      }, 60);
    });
  }, [smoothScrollTo]);

  const focusNumericField = useCallback(
    (rowIndex: number, field: ExamEntryFocusField) => {
      window.setTimeout(() => {
        const target = numericInputRefs.current[rowIndex]?.[field];
        if (target && !target.disabled) {
          target.focus({ preventScroll: true });
          target.select();
          smoothScrollTo(target, 'nearest');
        }
      }, 80);
    },
    [smoothScrollTo]
  );

  const applySessionToForm = useCallback(
    (session: ExamSession, toastMessage?: string, warningMessage?: string) => {
      setActiveSession(session);
      setTopicsDirty(false);
      setRowErrors({});
      setLastMergeUndo(null);
      setQuickMergeState(closeQuickMergeMenu());
      setAnswerSheetImport(null);
      setPendingAnswerSheetTransfer(null);
      setAnswerSheetEntryCount(0);
      setSubmitConflictOpen(false);
      // Electronic answer sheet is the primary entry method: auto-open above the manual form
      // whenever a shelf session is connected, and smoothly scroll to it instead of yanking
      // focus down to the manual score inputs.
      setAnswerSheetOpen(true);

      if (session.topics && session.topics.length > 0) {
        const drafts = sessionTopicsToSubjectDrafts(session.topics, session.results);
        setRows(drafts);
        if (warningMessage) {
          showToast(warningMessage, 'warning');
        } else if (toastMessage) {
          showToast(toastMessage, 'success');
        }
      } else {
        setRows([createEmptyRow()]);
        showToast(
          warningMessage ||
            'شلف منتسب و متصل شد اما سوال یا مبحث قابل استخراجی یافت نشد؛ می‌توانید همگام‌سازی را بررسی کنید یا دروس را دستی وارد کنید.',
          'warning'
        );
      }

      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          smoothScrollTo(answerSheetSectionRef.current, 'start');
        }, 120);
      });
    },
    [showToast, smoothScrollTo]
  );

  /**
   * Answer-sheet rows are bound to existing `exam_session_topics` from the
   * grading report, so edits/merges must NOT rewrite the session topics. Only
   * shelf-driven rows mark the session as dirty before submit.
   */
  const markSessionTopicsDirty = useCallback(() => {
    if (activeSession && !answerSheetImport) {
      setTopicsDirty(true);
    }
  }, [activeSession, answerSheetImport]);

  const applyAnswerSheetTransfer = useCallback(
    (payload: AnswerSheetTransferPayload) => {
      const draftRows = answerSheetSubjectsToDraftRows(payload.subjects, activeSession?.topics ?? []);
      if (draftRows.length === 0) {
        showToast('ردیف قابل انتقالی از پاسخبرگ پیدا نشد', 'error');
        return;
      }

      setRows(draftRows);
      setRowErrors({});
      setLastMergeUndo(null);
      setQuickMergeState(closeQuickMergeMenu());
      setDraggingRowId(null);
      setDragOverRowId(null);
      setTopicsDirty(false);
      setAnswerSheetImport({
        sessionId: payload.sessionId,
        answers: payload.answers,
        excludedUnits: payload.excludedUnits,
        questionCount: payload.questionCount,
        correctCount: payload.correctCount,
        wrongCount: payload.wrongCount,
        blankCount: payload.blankCount,
        noKeyCount: payload.noKeyCount,
      });
      setPendingAnswerSheetTransfer(null);
      setAnswerSheetOpen(false);
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          smoothScrollTo(resultsSectionRef.current, 'start');
        }, 100);
      });
      showToast(
        `نتایج پاسخبرگ در ${toPersianDigits(String(draftRows.length))} ردیف وارد شد؛ قبل از ثبت نهایی ردیف‌های تکراری را ادغام کنید.`,
        'success'
      );
    },
    [activeSession, showToast, smoothScrollTo]
  );

  const handleAnswerSheetTransfer = useCallback(
    (payload: AnswerSheetTransferPayload) => {
      if (!activeSession || payload.sessionId !== activeSession.id) {
        showToast('جلسه آزمون تغییر کرده است؛ پاسخبرگ را دوباره باز کنید', 'error');
        return;
      }
      // Never silently discard scores the admin already typed in the form.
      if (rowsHaveEnteredScores(rows)) {
        setPendingAnswerSheetTransfer(payload);
        return;
      }
      applyAnswerSheetTransfer(payload);
    },
    [activeSession, applyAnswerSheetTransfer, rows, showToast]
  );

  const markShelfAssignedLocally = useCallback(
    (shelfId: number) => {
      if (!selectedStudent) return;
      const studentId = selectedStudent.id;
      setAssignedShelfIdsByStudent((prev) => {
        const current = prev[studentId] || [];
        if (current.includes(shelfId)) return prev;
        return { ...prev, [studentId]: [...current, shelfId] };
      });
    },
    [selectedStudent]
  );

  const runAssignAndLoadShelf = useCallback(
    async (shelf: LernitoShelf, options?: { skipAssign?: boolean }) => {
      if (!selectedStudent || connectingShelfRef.current !== null) return;
      connectingShelfRef.current = shelf.id;
      setConnectingShelfId(shelf.id);

      try {
        const result = await executeAssignAndLoadShelf({
          studentId: selectedStudent.id,
          shelf,
          examDate: gregorianDate,
          api: API,
          skipAssign: options?.skipAssign,
          onStageChange: (stage) => {
            if (stage === 'loading_questions' && !shelf.is_assigned) {
              markShelfAssignedLocally(shelf.id);
            }
            setShelfFlowStates((prev) => ({
              ...prev,
              [shelf.id]: {
                stage,
                assigned: stage === 'loading_questions' || Boolean(shelf.is_assigned),
              },
            }));
          },
        });

        if (result.assigned) {
          markShelfAssignedLocally(shelf.id);
        }

        if (result.stage === 'assign_failed') {
          setShelfFlowStates((prev) => ({
            ...prev,
            [shelf.id]: {
              stage: 'assign_failed',
              assigned: false,
              errorMessage: result.errorMessage,
            },
          }));
          showToast(result.errorMessage || 'خطا در انتساب شلف به دانش‌آموز', 'error');
          return;
        }

        if (result.stage === 'assigned_load_failed') {
          setShelfFlowStates((prev) => ({
            ...prev,
            [shelf.id]: {
              stage: 'assigned_load_failed',
              assigned: true,
              errorMessage: result.errorMessage,
            },
          }));
          showToast(
            `شلف «${shelf.title}» منتسب شد اما سوالات بارگذاری نشد؛ می‌توانید دوباره تلاش کنید.`,
            'warning'
          );
          return;
        }

        if (result.session) {
          const session = result.session;
          setShelfFlowStates((prev) => ({
            ...prev,
            [shelf.id]: {
              stage: result.stage,
              assigned: true,
              sessionId: session.id,
              warningMessage: result.warningMessage,
            },
          }));
          setExistingSessions((prev) => {
            if (prev.some((s) => s.id === session.id)) {
              return prev.map((s) => (s.id === session.id ? session : s));
            }
            return [session, ...prev];
          });

          if (result.stage === 'connected_incomplete') {
            applySessionToForm(session, undefined, result.warningMessage);
          } else {
            applySessionToForm(
              session,
              `شلف «${session.shelf_title || shelf.title}» منتسب و متصل شد و ${toPersianDigits(session.topics.length)} ردیف درس پر شد.`
            );
          }
        }
      } finally {
        connectingShelfRef.current = null;
        setConnectingShelfId(null);
      }
    },
    [API, applySessionToForm, gregorianDate, markShelfAssignedLocally, selectedStudent, showToast]
  );

  const handleAssignAndLoadShelf = useCallback(
    (shelf: LernitoShelf) => {
      void runAssignAndLoadShelf(shelf, { skipAssign: false });
    },
    [runAssignAndLoadShelf]
  );

  const handleRetryLoadShelf = useCallback(
    (shelf: LernitoShelf) => {
      void runAssignAndLoadShelf(shelf, { skipAssign: true });
    },
    [runAssignAndLoadShelf]
  );

  const handleLoadExistingSession = async (session: ExamSession) => {
    if (connectingShelfRef.current !== null) return;
    const lockId = session.shelf_id || session.id;
    connectingShelfRef.current = lockId;
    setConnectingShelfId(lockId);
    try {
      const res = await API.getExamSession(session.id);
      const fullSession: ExamSession = {
        ...session,
        ...res.data,
        shelf_title: res.data.shelf_title || session.shelf_title,
      };
      const matchedShelf = shelves.find((s) => s.id === fullSession.shelf_id);
      const completeness = checkShelfSessionCompleteness(
        { question_count: matchedShelf?.question_count ?? fullSession.question_count ?? 0 },
        fullSession
      );
      if (fullSession.shelf_id) {
        setShelfFlowStates((prev) => ({
          ...prev,
          [fullSession.shelf_id]: {
            stage: completeness.incomplete ? 'connected_incomplete' : 'connected',
            assigned: Boolean(matchedShelf?.is_assigned),
            sessionId: fullSession.id,
            warningMessage: completeness.warningMessage,
          },
        }));
      }
      applySessionToForm(
        fullSession,
        `جلسه متصل به «${fullSession.shelf_title || `شلف #${fullSession.shelf_id}`}» بارگذاری شد.`,
        completeness.warningMessage
      );
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در بارگذاری جلسه آزمون', 'error');
    } finally {
      connectingShelfRef.current = null;
      setConnectingShelfId(null);
    }
  };

  const handleRecalculateSession = async () => {
    if (!activeSession || recalculating || answerSheetImport) return;
    setRecalculating(true);
    try {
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
        setLastMergeUndo(null);
        setQuickMergeState(closeQuickMergeMenu());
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

  const handleUnassignShelf = async (shelf: LernitoShelf, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedStudent || unassigningShelfId !== null) return;
    setUnassigningShelfId(shelf.id);
    try {
      await API.unassignStudentShelf(selectedStudent.id, shelf.id);
      const studentId = selectedStudent.id;
      setAssignedShelfIdsByStudent((prev) => {
        const current = prev[studentId] || [];
        if (!current.includes(shelf.id)) return prev;
        return { ...prev, [studentId]: current.filter((id) => id !== shelf.id) };
      });
      setShelfFlowStates((prev) => {
        if (!prev[shelf.id]) return prev;
        const next = { ...prev };
        delete next[shelf.id];
        return next;
      });
      broadcastShelvesUpdated();
      showToast(`انتساب شلف «${shelf.title}» از دانش‌آموز برداشته شد`, 'info');
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در حذف انتساب شلف', 'error');
    } finally {
      setUnassigningShelfId(null);
    }
  };

  const handleDisconnectSession = () => {
    setActiveSession(null);
    setTopicsDirty(false);
    setAnswerSheetImport(null);
    setPendingAnswerSheetTransfer(null);
    setAnswerSheetOpen(false);
    setAnswerSheetEntryCount(0);
    setSubmitConflictOpen(false);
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
    markSessionTopicsDirty();
  }, [markSessionTopicsDirty]);

  const removeSubjectRow = (id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : [createEmptyRow()]));
    setQuickMergeState((prev) => (prev.rowId === id ? closeQuickMergeMenu() : prev));
    markSessionTopicsDirty();
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const executeQuickMerge = useCallback(
    (sourceRowId: string, targetRowId: string, includeSecondaryTopics = false) => {
      const result = mergeSingleRowIntoTarget(
        rows,
        sourceRowId,
        targetRowId,
        includeSecondaryTopics
      );
      if (!result.merged) return;

      const summary = `«${result.sourceLabel}» در «${result.targetLabel}» ادغام شد`;
      setLastMergeUndo({
        previousRows: rows,
        previousTopicsDirty: topicsDirty,
        summary,
      });
      setRows(result.rows);
      setQuickMergeState(closeQuickMergeMenu());
      setDraggingRowId(null);
      setDragOverRowId(null);
      markSessionTopicsDirty();
      showToast(summary, 'success');
    },
    [rows, topicsDirty, markSessionTopicsDirty, showToast]
  );

  const handleUndoLastMerge = () => {
    if (!lastMergeUndo) return;
    setRows(lastMergeUndo.previousRows);
    setTopicsDirty(lastMergeUndo.previousTopicsDirty);
    setLastMergeUndo(null);
    showToast('آخرین ادغام بازگردانی شد', 'info');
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
    markSessionTopicsDirty();
    clearRowFieldError(id, 'subject');
  };

  const updateRowNumeric = (
    id: string,
    field: ExamEntryFocusField,
    rawValue: string
  ) => {
    const targetRow = rows.find((r) => r.id === id);
    if (answerSheetImport && targetRow?.origin === 'answer_sheet') {
      showToast('برای اصلاح اعداد منتقل‌شده از پاسخبرگ، خود پاسخبرگ را ویرایش کنید', 'info');
      return;
    }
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
    if (field === 'total_q') {
      markSessionTopicsDirty();
    }
    clearRowFieldError(id, 'numeric');
  };

  const handleNumericKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    field: ExamEntryFocusField
  ) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.shiftKey) {
      addSubjectRow();
      return;
    }
    const nextTarget = getNextExamEntryFocusTarget(rowIndex, field, rows.length);
    if (nextTarget.type === 'field') {
      const el = numericInputRefs.current[nextTarget.rowIndex]?.[nextTarget.field];
      if (el && !el.disabled) {
        el.focus({ preventScroll: true });
        el.select();
        smoothScrollTo(el, 'nearest');
      }
    } else {
      const btn = submitButtonRef.current;
      if (btn) {
        btn.focus({ preventScroll: true });
        smoothScrollTo(btn, 'nearest');
      }
    }
  };

  const resetForm = useCallback((options?: { preserveDate?: boolean; focusStudent?: boolean }) => {
    setSelectedStudent(null);
    setStudentQuery('');
    setStudentError(undefined);
    setRowErrors({});
    setShelfQuery('');
    setShelfPage(1);
    setExistingSessions([]);
    setActiveSession(null);
    setShelfFlowStates({});
    setTopicsDirty(false);
    setAnswerSheetImport(null);
    setPendingAnswerSheetTransfer(null);
    setAnswerSheetOpen(false);
    setAnswerSheetEntryCount(0);
    setSubmitConflictOpen(false);
    setRows([createEmptyRow()]);
    setDraggingRowId(null);
    setDragOverRowId(null);
    setQuickMergeState(closeQuickMergeMenu());
    setLastMergeUndo(null);
    if (!options?.preserveDate) {
      const [ty, tm, td] = getTodayJalali();
      setJYear(ty);
      setJMonth(tm);
      setJDay(td);
    }
    if (options?.focusStudent) {
      window.setTimeout(() => {
        studentInputRef.current?.focus();
      }, 60);
    }
  }, []);

  const handlePrintSubmission = useCallback(
    async (item: SessionSubmittedExam) => {
      if (printingKey !== null) return;
      setPrintingKey(item.key);
      try {
        let payload = printCacheRef.current[item.key];
        if (!payload) {
          const detailRes = await API.getExamDetails(item.examDate, item.studentId);
          const detailData = detailRes.data;
          if (!detailData) {
            throw new Error('اطلاعات کارنامه از سرور دریافت نشد');
          }

          let trendPoints: StudentExamTrendPoint[] = [];
          try {
            trendPoints = await API.getStudentExamTrend(item.studentId, item.examDate, detailData);
          } catch {
            trendPoints = [];
          }

          // Resolve structured curriculum paths for topic_ids so PrintableTopicSummary prints "فصل X، درس Y"
          const missingTopicIds = Array.from(
            new Set(
              (detailData.subjects || []).flatMap((s) =>
                Array.isArray(s.topic_ids)
                  ? s.topic_ids.filter((id) => Number.isInteger(id) && id > 0)
                  : []
              )
            )
          ).filter((id) => !curriculumPathsRef.current[id]);

          if (missingTopicIds.length > 0) {
            const pathResults = await Promise.allSettled(
              missingTopicIds.map(async (topicId) => {
                const res = await API.getCurriculumNodePath(topicId);
                return { topicId, path: res.data?.path || [] };
              })
            );
            const additions: Record<number, CurriculumNode[]> = {};
            for (const r of pathResults) {
              if (r.status === 'fulfilled' && r.value.path.length > 0) {
                additions[r.value.topicId] = r.value.path;
              }
            }
            if (Object.keys(additions).length > 0) {
              curriculumPathsRef.current = { ...curriculumPathsRef.current, ...additions };
            }
          }

          const firstCommentBody =
            detailData.comments && detailData.comments.length > 0
              ? String(detailData.comments[0].body || '').trim()
              : '';

          payload = {
            key: item.key,
            examDate: item.examDate,
            details: detailData,
            trendPoints,
            teacherFeedbacks: buildEligibleTeacherFeedbacks(detailData.subjects),
            counselorNote: firstCommentBody,
            curriculumPathsById: { ...curriculumPathsRef.current },
          };
          printCacheRef.current[item.key] = payload;
        }

        setPrintPayload(payload);
        // Wait for React commit and SVG trend chart render before triggering browser print
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => {
            window.setTimeout(() => {
              window.print();
              resolve();
            }, 180);
          });
        });
      } catch (err) {
        showToast(
          (err as Error)?.message || 'خطا در آماده‌سازی کارنامه برای چاپ؛ دوباره تلاش کنید',
          'error'
        );
      } finally {
        setPrintingKey(null);
      }
    },
    [printingKey, showToast]
  );

  const executeSubmit = useCallback(
    async (options?: { bypassAnswerSheetConflict?: boolean }) => {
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

      // Conflict guard: if BOTH the electronic answer sheet and the manual form have
      // entered data and the sheet has not been transferred yet, stop and ask which
      // source should be saved — never silently overwrite either one.
      if (
        !options?.bypassAnswerSheetConflict &&
        activeSession &&
        !answerSheetImport &&
        answerSheetEntryCount > 0 &&
        rowsHaveEnteredScores(rows)
      ) {
        setSubmitConflictOpen(true);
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
                prev
                  ? { ...prev, topics: savedTopics.length > 0 ? savedTopics : prev.topics }
                  : prev
              );
              setTopicsDirty(false);
            } catch {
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

        // Merged form rows are authoritative: when the sheet came from the
        // electronic answer sheet, final results go through `/answer-sheet/apply`
        // (answers + exclusions + merged subjects) in ONE server transaction so
        // `result_source` records `electronic`. Manual-entry forms keep using
        // `POST /api/v1/exams`.
        const answerSheetApplyPayload =
          answerSheetImport &&
          activeSession &&
          answerSheetImport.sessionId === activeSession.id
            ? {
                answers: answerSheetImport.answers,
                excluded_units: answerSheetImport.excludedUnits,
                subjects: finalPayload.subjects,
                triggered_by: 'admin_panel_merged',
              }
            : null;

        if (answerSheetApplyPayload && activeSession) {
          await API.applyExamAnswerSheet(activeSession.id, answerSheetApplyPayload);
        } else {
          await API.submitExamEntry(finalPayload);
        }

        const submittedSummary = buildSubmittedExamSummary({
          student: resolvedStudent,
          examDate: gregorianDate,
          subjects: finalPayload.subjects,
        });
        // Invalidate any stale print cache for this (examDate, studentId) so fresh scores print
        delete printCacheRef.current[submittedSummary.key];

        setLastSubmittedExam(submittedSummary);
        setRecentSubmissions((prev) => prependSessionSubmission(prev, submittedSummary));
        resetForm({ preserveDate: true, focusStudent: true });
        showToast(
          answerSheetApplyPayload
            ? `نتایج آزمون «${resolvedStudent.name}» از طریق پاسخبرگ الکترونیک ثبت شد`
            : `نتایج آزمون برای «${resolvedStudent.name}» با موفقیت ثبت شد`,
          'success'
        );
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
      answerSheetImport,
      answerSheetEntryCount,
      resetForm,
      showToast,
    ]
  );

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      void executeSubmit();
    },
    [executeSubmit]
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

  // Warn before closing/reloading tab when exam entry form has unsaved edits
  const hasUnsavedChanges = useMemo(
    () => topicsDirty || Boolean(answerSheetImport) || rowsHaveEnteredScores(rows),
    [topicsDirty, answerSheetImport, rows]
  );

  useEffect(() => {
    if (!hasUnsavedChanges || submitting) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, submitting]);

  const totalSuggestedQuestions = useMemo(
    () =>
      rows.reduce((sum, r) => {
        const val = parseInt(normalizeDigitsToEnglish(r.total_q), 10);
        return sum + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0),
    [rows]
  );

  const draggingSourceRow = useMemo(
    () => (draggingRowId ? rows.find((r) => r.id === draggingRowId) || null : null),
    [draggingRowId, rows]
  );

  return (
    <div id="page-exam_entry">
      <div className="no-print space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {hasOuterGroupHeader ? (
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-2">
              <Pencil className="w-5 h-5" aria-hidden="true" />
              <span>ثبت نتایج آزمون</span>
            </h2>
          ) : (
            <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
              <Pencil className="w-6 h-6" aria-hidden="true" />
              <span>ثبت نتایج آزمون</span>
            </h1>
          )}

          <div className="flex items-center gap-2">
            {activeSession && (
              <div className="hidden sm:inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[260px]">
                  متصل به شلف: {activeSession.shelf_title || `#${activeSession.shelf_id}`}
                </span>
              </div>
            )}

            {/* Mobile / Tablet trigger for Left Shelves & History Drawer */}
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMobileSidebarOpen(true)}
              icon={<Layers className="w-4 h-4" />}
              className="lg:hidden px-3 py-2 text-xs"
            >
              <span>شلف‌ها و ثبت‌ها</span>
              {recentSubmissions.length > 0 && (
                <span className="text-primary font-bold tabular-nums">
                  ({toPersianDigits(recentSubmissions.length)})
                </span>
              )}
            </ActionButton>
          </div>
        </div>

        {/* Two-Column Workspace: Right = Main Entry Form, Left = Sticky Shelves & Session History Sidebar */}
        <div className="flex flex-col lg:flex-row items-start gap-5">
          {/* Main Column (Right in RTL) */}
          <div className="flex-1 min-w-0 w-full space-y-5">
            {/* Post-Submit Success & Direct Print Banner */}
            {lastSubmittedExam && (
              <div
                data-testid="post-submit-print-banner"
                className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-emerald-950 truncate">
                      نتایج آزمون «{lastSubmittedExam.studentName}» ثبت شد
                    </div>
                    <div className="text-xs text-emerald-800/90 tabular-nums flex flex-wrap items-center gap-x-1.5 mt-0.5">
                      <span>
                        {toPersianDigits(formatGregorianToJalali(lastSubmittedExam.examDate))}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{toPersianDigits(lastSubmittedExam.subjectCount)} درس</span>
                      {lastSubmittedExam.avgPercentage !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            میانگین:{' '}
                            <strong dir="ltr" className="inline-block">
                              {lastSubmittedExam.avgPercentage.toFixed(1)}%
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <ActionButton
                    type="button"
                    size="sm"
                    loading={printingKey === lastSubmittedExam.key}
                    loadingText="آماده‌سازی کارنامه..."
                    disabled={printingKey !== null && printingKey !== lastSubmittedExam.key}
                    onClick={() => handlePrintSubmission(lastSubmittedExam)}
                    icon={<Printer className="w-4 h-4" />}
                    className="px-4 py-2 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                  >
                    <span>چاپ کارنامه</span>
                  </ActionButton>
                  <button
                    type="button"
                    onClick={() => setLastSubmittedExam(null)}
                    aria-label="بستن اعلان چاپ کارنامه"
                    className="p-1.5 rounded-lg text-emerald-700/70 hover:text-emerald-900 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 1: Student & Exam Date (Compact) */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="bg-primary px-5 py-3.5 flex items-center justify-between gap-3 text-white">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
                    ۱
                  </span>
                  <h2 className="font-bold text-sm sm:text-base">دانش‌آموز و تاریخ آزمون</h2>
                </div>
                <span className="text-[11px] text-white/80 hidden sm:inline">
                  انتساب اصلی در اتوماسیون لرنیتو انجام می‌شود (سایدبار چپ: پشتیبان / Legacy)
                </span>
              </div>

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Student Autocomplete */}
                  <div ref={autocompleteRef} className="relative">
                    <label
                      htmlFor="examStudentSelect"
                      className="block mb-1.5 font-medium text-slate-700 text-xs sm:text-sm flex items-center gap-1.5"
                    >
                      <School className="w-4 h-4 text-primary" aria-hidden="true" />
                      <span>
                        دانش‌آموز <span className="text-red-500">*</span>
                      </span>
                    </label>
                    <input
                      id="examStudentSelect"
                      ref={studentInputRef}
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
                      className={getFieldClass(Boolean(studentError), 'py-2.5')}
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
                                setSidebarTab('shelves');
                                if (!rowsHaveEnteredScores(rows)) {
                                  const defaults = buildDefaultSubjectDraftRows(s.field, s.grade);
                                  setRows(defaults.length > 0 ? defaults : [createEmptyRow()]);
                                  setRowErrors({});
                                }
                              }}
                              className="w-full text-start px-4 py-2.5 text-sm hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                            >
                              <span className="font-semibold text-slate-800">{s.name}</span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                پایه {toPersianDigits(s.grade)} · {s.field}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Jalali Date Picker (Preserved across submissions) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="font-medium text-slate-700 text-xs sm:text-sm flex items-center gap-1.5">
                        <CalendarDays className="w-4 h-4 text-primary" aria-hidden="true" />
                        <span>تاریخ آزمون (شمسی)</span>
                      </label>
                      {!isTodaySelected && (
                        <button
                          type="button"
                          onClick={() => {
                            const [ty, tm, td] = getTodayJalali();
                            setJYear(ty);
                            setJMonth(tm);
                            setJDay(td);
                            setActiveSession(null);
                          }}
                          className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>بازگشت به امروز</span>
                        </button>
                      )}
                    </div>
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
                          className="w-full px-2.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm text-center bg-white focus:outline-none focus:border-primary tabular-nums"
                        >
                          {yearOptions.map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                        <span className="block text-[11px] text-slate-400 text-center mt-0.5">
                          سال
                        </span>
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
                          className="w-full px-2.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm text-center bg-white focus:outline-none focus:border-primary"
                        >
                          {months.map((m, idx) => (
                            <option key={m} value={idx + 1}>
                              {idx + 1} - {m}
                            </option>
                          ))}
                        </select>
                        <span className="block text-[11px] text-slate-400 text-center mt-0.5">
                          ماه
                        </span>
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
                          className="w-full px-2.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm text-center bg-white focus:outline-none focus:border-primary tabular-nums"
                        >
                          {Array.from({ length: maxDaysInMonth }, (_, i) => i + 1).map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                        <span className="block text-[11px] text-slate-400 text-center mt-0.5">
                          روز
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Connected Shelf Session Bar (Compact, only when connected) */}
                {activeSession && (() => {
                  const activeFlow = shelfFlowStates[activeSession.shelf_id];
                  const isIncomplete =
                    activeFlow?.stage === 'connected_incomplete' ||
                    (activeSession.topics?.length ?? 0) === 0;
                  return (
                    <div
                      data-testid="active-exam-session-banner"
                      className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${
                        isIncomplete
                          ? 'border-amber-200 bg-amber-50/70'
                          : 'border-emerald-200 bg-emerald-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 ${
                            isIncomplete ? 'bg-amber-600' : 'bg-emerald-600'
                          }`}
                        >
                          {isIncomplete ? (
                            <TriangleAlert className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div
                            className={`text-xs sm:text-sm font-bold truncate ${
                              isIncomplete ? 'text-amber-950' : 'text-emerald-950'
                            }`}
                          >
                            {isIncomplete ? 'شلف متصل (سوالات/مباحث ناقص): ' : 'شلف منتسب و متصل: '}
                            {activeSession.shelf_title || `شلف #${activeSession.shelf_id}`}
                          </div>
                          <div
                            className={`text-[11px] tabular-nums ${
                              isIncomplete ? 'text-amber-800/90' : 'text-emerald-800/90'
                            }`}
                          >
                            جلسه #{toPersianDigits(activeSession.id)} ·{' '}
                            {toPersianDigits(rows.length)} ردیف درس ·{' '}
                            {toPersianDigits(totalSuggestedQuestions)} سوال
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ActionButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          loading={recalculating}
                          loadingText="بازمحاسبه..."
                          disabled={Boolean(answerSheetImport)}
                          title={
                            answerSheetImport
                              ? 'پس از انتقال نتایج پاسخبرگ، بازمحاسبه شلف غیرفعال است؛ ابتدا نتایج را ثبت کنید یا فرم را پاک کنید.'
                              : undefined
                          }
                          onClick={handleRecalculateSession}
                          icon={<RefreshCw className="w-3.5 h-3.5" />}
                          className={`px-2.5 py-1.5 text-xs bg-white ${
                            isIncomplete
                              ? 'border-amber-200 text-amber-900 hover:bg-amber-100/50'
                              : 'border-emerald-200 text-emerald-900 hover:bg-emerald-100/50'
                          }`}
                        >
                          <span>بازمحاسبه شلف</span>
                        </ActionButton>
                        <ActionButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleDisconnectSession}
                          icon={<Unlink className="w-3.5 h-3.5" />}
                          className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <span>قطع اتصال</span>
                        </ActionButton>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Primary Entry: Electronic Answer Sheet (auto-opens above manual form when shelf is connected; stays mounted when collapsed so answers are NEVER lost) */}
            {activeSession && (
              <div
                ref={answerSheetSectionRef}
                className="space-y-2.5 scroll-mt-20"
                data-testid="electronic-answer-sheet-section"
              >
                {!answerSheetOpen && (
                  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                    <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-700">
                      <FileSpreadsheet className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span className="font-bold">پاسخبرگ الکترونیک بسته است</span>
                      {answerSheetEntryCount > 0 && (
                        <span className="text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 rounded-md px-2 py-0.5 tabular-nums">
                          {toPersianDigits(String(answerSheetEntryCount))} پاسخ واردشده (حفظ‌شده)
                        </span>
                      )}
                    </div>
                    <ActionButton
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={<FileSpreadsheet className="w-4 h-4" aria-hidden="true" />}
                      onClick={openAnswerSheetAndScroll}
                    >
                      {answerSheetImport
                        ? 'باز کردن و ویرایش در پاسخبرگ'
                        : 'باز کردن پاسخبرگ الکترونیک'}
                    </ActionButton>
                  </div>
                )}
                <div className={answerSheetOpen ? 'block' : 'hidden'}>
                  <ElectronicAnswerSheet
                    key={activeSession.id}
                    sessionId={activeSession.id}
                    shelfLabel={activeSession.shelf_title || `شلف #${activeSession.shelf_id}`}
                    onBackToManual={() => setAnswerSheetOpen(false)}
                    onDraftCountChange={setAnswerSheetEntryCount}
                    onTransferToForm={handleAnswerSheetTransfer}
                    showToast={showToast}
                  />
                </div>
              </div>
            )}

            {/* Step 2: Subject Rows */}
            <div
              ref={resultsSectionRef}
              className="bg-white rounded-2xl border border-slate-200 overflow-visible scroll-mt-20"
            >
              <div className="bg-emerald-600 px-5 py-3.5 rounded-t-2xl flex flex-wrap items-center justify-between gap-3 text-white">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
                    ۲
                  </span>
                  <div>
                    <h2 className="font-bold text-sm sm:text-base">نتایج دروس</h2>
                    <p className="text-[11px] text-white/85">
                      برای ادغام سریع، دستگیره ردیف را روی درس مقصد بکشید یا از دکمه ادغام همان ردیف استفاده کنید.
                    </p>
                  </div>
                </div>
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

              <form
                id="examEntryForm"
                noValidate
                onSubmit={handleSubmit}
                className="p-5 space-y-4"
              >
                {/* Answer sheet import banner: rows are loaded but NOT submitted yet */}
                {answerSheetImport && (
                  <div
                    data-testid="answer-sheet-import-banner"
                    className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs text-sky-950"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <FileSpreadsheet
                        className="w-4 h-4 text-sky-700 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold">
                          نتایج پاسخبرگ الکترونیک در فرم بارگذاری شد (فیلدهای عددی قفل هستند)
                        </p>
                        <p className="text-sky-900/90 tabular-nums">
                          {toPersianDigits(String(answerSheetImport.questionCount))} سؤال · درست{' '}
                          {toPersianDigits(String(answerSheetImport.correctCount))} · غلط{' '}
                          {toPersianDigits(String(answerSheetImport.wrongCount))} · بی‌پاسخ{' '}
                          {toPersianDigits(String(answerSheetImport.blankCount))}
                          {answerSheetImport.excludedUnits.length > 0 &&
                            ` · خارج از تصحیح: ${toPersianDigits(String(answerSheetImport.excludedUnits.length))}`}
                        </p>
                        <p className="text-sky-900/80">
                          برای اصلاح تعداد کل، صحیح یا غلط، پاسخبرگ را دوباره باز و ویرایش کنید.
                          ردیف‌های تکراری را می‌توانید با ابزار ادغام همین جدول یکی کنید.
                        </p>
                      </div>
                    </div>
                    {activeSession && (
                      <ActionButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<Edit3 className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={openAnswerSheetAndScroll}
                        className="shrink-0 bg-white border-sky-200 text-sky-900 hover:bg-sky-100/60"
                      >
                        ویرایش پاسخبرگ
                      </ActionButton>
                    )}
                  </div>
                )}

                {/* Instant Undo Bar for Last Merge */}
                {lastMergeUndo && (
                  <div
                    data-testid="merge-undo-banner"
                    className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GitMerge className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                      <span className="font-semibold truncate">{lastMergeUndo.summary}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleUndoLastMerge}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100 transition-colors cursor-pointer"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>بازگردانی ادغام</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLastMergeUndo(null)}
                        aria-label="بستن نوار بازگردانی ادغام"
                        className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div id="subjectsContainer" className="space-y-3.5">
                  {rows.map((row, idx) => {
                    const metrics = calculateSubjectMetrics(
                      normalizeDigitsToEnglish(row.total_q),
                      normalizeDigitsToEnglish(row.correct) || 0,
                      normalizeDigitsToEnglish(row.wrong) || 0
                    );
                    const rErr = rowErrors[row.id] || {};
                    const isAutoSuggested = row.origin === 'shelf' && !row.is_manual;
                    const isEditedSuggestion = row.origin === 'shelf' && Boolean(row.is_manual);
                    const isAnswerSheetRow = row.origin === 'answer_sheet';
                    const mergedSummaryText = formatMergedSourcesSummary(row.merged_sources);
                    const hasBorrowedOnlyWithoutTopic =
                      Boolean(mergedSummaryText) &&
                      (!row.topic_ids || row.topic_ids.length === 0) &&
                      !row.chapter.trim();

                    const isDraggingThis = draggingRowId === row.id;
                    const isDropTarget = dragOverRowId === row.id && draggingRowId !== row.id;
                    const isQuickMergeOpen = quickMergeState.rowId === row.id;

                    return (
                      <div
                        key={row.id}
                        ref={(el) => {
                          rowElementRefs.current[row.id] = el;
                        }}
                        data-testid={`subject-row-${idx}`}
                        onDragOver={(e) => {
                          if (!draggingRowId || draggingRowId === row.id) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverRowId !== row.id) {
                            setDragOverRowId(row.id);
                          }
                        }}
                        onDragLeave={(e) => {
                          if (
                            dragOverRowId === row.id &&
                            !e.currentTarget.contains(e.relatedTarget as Node)
                          ) {
                            setDragOverRowId(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const sourceId = draggingRowId || e.dataTransfer.getData('text/plain');
                          if (sourceId && sourceId !== row.id) {
                            executeQuickMerge(sourceId, row.id, false);
                          } else {
                            setDraggingRowId(null);
                            setDragOverRowId(null);
                          }
                        }}
                        className={`subject-row rounded-2xl border p-4 flex items-start gap-3 transition-all duration-150 ${
                          isDropTarget
                            ? 'bg-amber-50/70 border-amber-400 ring-2 ring-amber-300/60'
                            : isDraggingThis
                              ? 'opacity-50 bg-slate-100 border-dashed border-primary'
                              : Object.keys(rErr).length > 0
                                ? 'bg-red-50/20 border-red-300'
                                : isAutoSuggested
                                  ? 'bg-emerald-50/20 border-emerald-200/80'
                                  : 'bg-slate-50/60 border-slate-200'
                        }`}
                      >
                        {/* Row Index & Drag Handle */}
                        <div className="flex flex-col items-center gap-1.5 shrink-0 mt-1">
                          <div className="w-7 h-7 rounded-lg bg-primary text-white font-bold text-xs flex items-center justify-center tabular-nums">
                            {toPersianDigits(idx + 1)}
                          </div>
                          {rows.length >= 2 && (
                            <div
                              draggable
                              onDragStart={(e) => {
                                setDraggingRowId(row.id);
                                setQuickMergeState(closeQuickMergeMenu());
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', row.id);
                                const rowEl = rowElementRefs.current[row.id];
                                if (rowEl && e.dataTransfer.setDragImage) {
                                  e.dataTransfer.setDragImage(rowEl, 32, 24);
                                }
                              }}
                              onDragEnd={() => {
                                setDraggingRowId(null);
                                setDragOverRowId(null);
                              }}
                              title="بکشید و روی درس مقصد رها کنید تا ادغام شود"
                              aria-label={`کشیدن ردیف ${idx + 1} برای ادغام در درس دیگر`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-200/70 cursor-grab active:cursor-grabbing transition-colors"
                            >
                              <GripVertical className="w-4 h-4" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-3">
                          {/* Drop Target Hint */}
                          {isDropTarget && (
                            <div className="rounded-lg bg-amber-100/90 border border-amber-300 px-3 py-1.5 text-xs font-bold text-amber-950 flex items-center gap-1.5">
                              <GitMerge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                رها کنید تا «{draggingSourceRow?.subject || 'ردیف انتخابی'}» در «
                                {row.subject || `ردیف ${toPersianDigits(idx + 1)}`}» ادغام شود
                              </span>
                            </div>
                          )}

                          {/* Clean Unboxed Provenance & Merged Sources Metadata Line */}
                          {(isAnswerSheetRow || activeSession || mergedSummaryText) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                {isAnswerSheetRow ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                                    <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                                    <span>از پاسخبرگ الکترونیک</span>
                                  </span>
                                ) : (
                                  activeSession &&
                                  (isAutoSuggested ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                                      <span>پیشنهاد شلف</span>
                                    </span>
                                  ) : isEditedSuggestion ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                                      <span>ویرایش دستی</span>
                                    </span>
                                  ) : (
                                    <span className="font-medium text-slate-500">ردیف دستی</span>
                                  ))
                                )}
                                {mergedSummaryText && (
                                  <>
                                    {(activeSession || isAnswerSheetRow) && (
                                      <span aria-hidden="true">·</span>
                                    )}
                                    <span
                                      data-testid={`merged-sources-badge-${idx}`}
                                      className="inline-flex items-center gap-1 font-semibold text-primary-700 tabular-nums"
                                    >
                                      <GitMerge className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>{mergedSummaryText}</span>
                                    </span>
                                  </>
                                )}
                                {hasBorrowedOnlyWithoutTopic && (
                                  <span className="text-amber-700 font-medium">
                                    (در صورت نیاز مبحث را انتخاب کنید)
                                  </span>
                                )}
                              </div>
                              {activeSession &&
                                row.auto_count !== null &&
                                row.auto_count !== undefined &&
                                row.auto_count > 0 &&
                                String(row.auto_count) !== normalizeDigitsToEnglish(row.total_q) && (
                                  <span className="text-slate-500 tabular-nums">
                                    پیشنهاد اولیه: {toPersianDigits(row.auto_count)} سوال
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

                          {/* Numeric Scores Row with Enter-Key Traversal */}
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
                                ref={registerNumericRef(idx, 'total_q')}
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                placeholder="0"
                                readOnly={Boolean(answerSheetImport && isAnswerSheetRow)}
                                disabled={Boolean(answerSheetImport && isAnswerSheetRow)}
                                title={
                                  answerSheetImport && isAnswerSheetRow
                                    ? 'برای اصلاح، پاسخبرگ الکترونیک را ویرایش کنید'
                                    : undefined
                                }
                                aria-label={`کل سوالات ردیف ${idx + 1}`}
                                aria-invalid={Boolean(rErr.total_q)}
                                value={row.total_q}
                                onKeyDown={(e) => handleNumericKeyDown(e, idx, 'total_q')}
                                onChange={(e) =>
                                  updateRowNumeric(row.id, 'total_q', e.target.value)
                                }
                                className={getFieldClass(
                                  Boolean(rErr.total_q),
                                  `px-2 py-2 text-center font-semibold tabular-nums${
                                    answerSheetImport && isAnswerSheetRow
                                      ? ' bg-slate-100 text-slate-500 cursor-not-allowed'
                                      : ''
                                  }`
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
                                ref={registerNumericRef(idx, 'correct')}
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                placeholder="0"
                                readOnly={Boolean(answerSheetImport && isAnswerSheetRow)}
                                disabled={Boolean(answerSheetImport && isAnswerSheetRow)}
                                title={
                                  answerSheetImport && isAnswerSheetRow
                                    ? 'برای اصلاح، پاسخبرگ الکترونیک را ویرایش کنید'
                                    : undefined
                                }
                                aria-label={`پاسخ صحیح ردیف ${idx + 1}`}
                                aria-invalid={Boolean(rErr.correct)}
                                value={row.correct}
                                onKeyDown={(e) => handleNumericKeyDown(e, idx, 'correct')}
                                onChange={(e) =>
                                  updateRowNumeric(row.id, 'correct', e.target.value)
                                }
                                className={
                                  rErr.correct
                                    ? getFieldClass(
                                        true,
                                        'px-2 py-2 text-center font-semibold tabular-nums'
                                      )
                                    : `w-full px-2 py-2 border-2 rounded-xl text-center text-sm font-semibold tabular-nums focus:outline-none ${
                                        answerSheetImport && isAnswerSheetRow
                                          ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                                          : 'border-emerald-200 bg-emerald-50/40 text-emerald-800 focus:border-emerald-500'
                                      }`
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
                                ref={registerNumericRef(idx, 'wrong')}
                                type="text"
                                inputMode="numeric"
                                dir="ltr"
                                placeholder="0"
                                readOnly={Boolean(answerSheetImport && isAnswerSheetRow)}
                                disabled={Boolean(answerSheetImport && isAnswerSheetRow)}
                                title={
                                  answerSheetImport && isAnswerSheetRow
                                    ? 'برای اصلاح، پاسخبرگ الکترونیک را ویرایش کنید'
                                    : undefined
                                }
                                aria-label={`پاسخ غلط ردیف ${idx + 1}`}
                                aria-invalid={Boolean(rErr.wrong)}
                                value={row.wrong}
                                onKeyDown={(e) => handleNumericKeyDown(e, idx, 'wrong')}
                                onChange={(e) => updateRowNumeric(row.id, 'wrong', e.target.value)}
                                className={
                                  rErr.wrong
                                    ? getFieldClass(
                                        true,
                                        'px-2 py-2 text-center font-semibold tabular-nums'
                                      )
                                    : `w-full px-2 py-2 border-2 rounded-xl text-center text-sm font-semibold tabular-nums focus:outline-none ${
                                        answerSheetImport && isAnswerSheetRow
                                          ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                                          : 'border-red-200 bg-red-50/40 text-red-800 focus:border-red-500'
                                      }`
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
                                {metrics.skipped !== null && metrics.skipped >= 0
                                  ? metrics.skipped
                                  : '-'}
                              </div>
                            </div>
                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-xs font-medium text-primary mb-1 text-center">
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

                        {/* Row Action Column: Per-Row Quick Merge + Delete */}
                        <div className="flex flex-col items-center gap-1.5 shrink-0 mt-1 relative">
                          {rows.length >= 2 && (
                            <div
                              ref={isQuickMergeOpen ? quickMergePopoverRef : undefined}
                              className="relative"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickMergeState((prev) => toggleQuickMergeMenu(prev, row.id))
                                }
                                title="ادغام سریع این ردیف در درس دیگر"
                                aria-label={`ادغام ردیف ${idx + 1} در درس دیگر`}
                                aria-expanded={isQuickMergeOpen}
                                data-testid={`quick-merge-btn-${idx}`}
                                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                                  isQuickMergeOpen
                                    ? 'bg-primary text-white'
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80'
                                }`}
                              >
                                <GitMerge className="w-4 h-4" />
                              </button>

                              {isQuickMergeOpen && (
                                <QuickMergePopover
                                  sourceRow={row}
                                  sourceIndex={idx}
                                  rows={rows}
                                  includeSecondaryTopics={quickMergeState.includeSecondaryTopics}
                                  onIncludeSecondaryTopicsChange={(checked) =>
                                    setQuickMergeState((prev) =>
                                      setQuickMergeIncludeTopicsState(prev, checked)
                                    )
                                  }
                                  onSelectTarget={(targetId) =>
                                    executeQuickMerge(
                                      row.id,
                                      targetId,
                                      quickMergeState.includeSecondaryTopics
                                    )
                                  }
                                  onClose={() => setQuickMergeState(closeQuickMergeMenu())}
                                />
                              )}
                            </div>
                          )}

                          <ActionButton
                            type="button"
                            variant="ghost"
                            cooldownMs={200}
                            onClick={() => removeSubjectRow(row.id)}
                            title="حذف ردیف درس"
                            aria-label={`حذف ردیف درس ${idx + 1}`}
                            className="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-500 hover:text-red-700 shrink-0 p-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </ActionButton>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                  <ActionButton
                    ref={submitButtonRef}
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
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <h3 className="font-bold text-slate-700 text-xs mb-2 flex items-center gap-1.5">
                <Settings className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>میانبرهای سریع ورود نتایج</span>
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs text-slate-600">
                <div>
                  <kbd className="bg-white border border-slate-200 px-1.5 py-0.5 rounded font-mono text-[11px]">
                    Enter
                  </kbd>{' '}
                  صحیح ← غلط ← ردیف بعد
                </div>
                <div>
                  <kbd className="bg-white border border-slate-200 px-1.5 py-0.5 rounded font-mono text-[11px]">
                    Shift+Enter
                  </kbd>{' '}
                  افزودن ردیف جدید
                </div>
                <div>
                  <kbd className="bg-white border border-slate-200 px-1.5 py-0.5 rounded font-mono text-[11px]">
                    Ctrl+S
                  </kbd>{' '}
                  ثبت سریع نتایج
                </div>
                <div>
                  <kbd className="bg-white border border-slate-200 px-1.5 py-0.5 rounded font-mono text-[11px]">
                    Esc
                  </kbd>{' '}
                  بستن منوها
                </div>
              </div>
            </div>
          </div>

          {/* Left Column (Sticky Lernito Shelves & Session History Sidebar) */}
          <ExamEntrySidebar
            selectedStudent={selectedStudent}
            shelves={shelves}
            shelvesLoading={shelvesLoading}
            shelvesRefreshing={shelvesRefreshing}
            shelfQuery={shelfQuery}
            onShelfQueryChange={handleShelfQueryChange}
            onRefreshShelves={handleRefreshShelves}
            shelfPage={shelfPagination.page}
            shelfTotalPages={shelfPagination.total_pages}
            shelfTotal={shelfPagination.total}
            shelfHasMore={shelfPagination.has_more}
            shelfHasPrev={shelfPagination.has_prev}
            onShelfPageChange={handleShelfPageChange}
            existingSessions={existingSessions}
            activeSession={activeSession}
            connectingShelfId={connectingShelfId}
            shelfFlowStates={shelfFlowStates}
            unassigningShelfId={unassigningShelfId}
            onAssignAndLoadShelf={handleAssignAndLoadShelf}
            onRetryLoadShelf={handleRetryLoadShelf}
            onLoadExistingSession={handleLoadExistingSession}
            onUnassignShelf={handleUnassignShelf}
            recentSubmissions={recentSubmissions}
            printingKey={printingKey}
            onPrintSubmission={handlePrintSubmission}
            activeTab={sidebarTab}
            onTabChange={setSidebarTab}
            collapsed={sidebarCollapsed}
            onToggleCollapsed={handleToggleSidebarCollapsed}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />
        </div>

        <ConfirmModal
          isOpen={confirmClearOpen}
          title="پاک کردن فرم"
          message="آیا مطمئن هستید که می‌خواهید اطلاعات وارد شده و اتصال شلف در فرم ثبت نتایج را پاک کنید؟"
          confirmText="پاک کردن"
          variant="danger"
          onConfirm={() => {
            setConfirmClearOpen(false);
            resetForm({ preserveDate: false, focusStudent: true });
          }}
          onCancel={() => setConfirmClearOpen(false)}
        />

        <ConfirmModal
          isOpen={pendingAnswerSheetTransfer !== null}
          title="تعارض بین پاسخبرگ و فرم دستی"
          message="هم در فرم دستی امتیاز وارد شده و هم پاسخ‌های پاسخبرگ آماده انتقال هستند. کدام مبنا باشد؟ با انتخاب «استفاده از پاسخبرگ»، امتیازهای دستی با نتایج تصحیح‌شده جایگزین و فیلدهای عددی قفل می‌شوند."
          confirmText="استفاده از پاسخبرگ"
          cancelText="نگه‌داشتن فرم دستی"
          variant="warning"
          onConfirm={() => {
            if (pendingAnswerSheetTransfer) {
              applyAnswerSheetTransfer(pendingAnswerSheetTransfer);
            }
          }}
          onCancel={() => setPendingAnswerSheetTransfer(null)}
        />

        <ConfirmModal
          isOpen={submitConflictOpen}
          title="تعارض بین فرم دستی و پاسخبرگ منتقل‌نشده"
          message={`در پاسخبرگ الکترونیک ${toPersianDigits(String(answerSheetEntryCount))} پاسخ وارد شده که هنوز به فرم منتقل نشده‌اند، و هم‌زمان در فرم دستی هم امتیاز وارد شده است. کدام ثبت شود؟`}
          confirmText="ثبت از فرم دستی"
          cancelText="بازگشت به پاسخبرگ"
          variant="warning"
          onConfirm={() => {
            setSubmitConflictOpen(false);
            void executeSubmit({ bypassAnswerSheetConflict: true });
          }}
          onCancel={() => {
            setSubmitConflictOpen(false);
            openAnswerSheetAndScroll();
          }}
        />
      </div>

      {/* Dedicated A4 Print Sheet (Hidden on screen, printed cleanly when admin clicks چاپ کارنامه) */}
      {printPayload && (
        <div id="printable-report-card" className="hidden print:block w-full max-w-full">
          <ExamReportCardPrintSheet
            details={printPayload.details}
            activeExamDate={printPayload.examDate}
            effectiveTrendPoints={printPayload.trendPoints}
            teacherFeedbacks={printPayload.teacherFeedbacks}
            counselorNote={printPayload.counselorNote}
            curriculumPathsById={printPayload.curriculumPathsById}
          />
        </div>
      )}
    </div>
  );
};
