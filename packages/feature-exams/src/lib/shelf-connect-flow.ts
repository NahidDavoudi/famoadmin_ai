import type { ExamSession, LernitoShelf } from '@famo/feature-core';

export type ShelfFlowStage =
  | 'idle'
  | 'assigning'
  | 'loading_questions'
  | 'connected'
  | 'connected_incomplete'
  | 'assigned_load_failed'
  | 'assign_failed';

export interface ShelfFlowState {
  stage: ShelfFlowStage;
  assigned: boolean;
  sessionId?: number;
  errorMessage?: string;
  warningMessage?: string;
}

export interface ShelfAssignLoadApi {
  assignStudentShelf: (studentId: number, shelfId: number) => Promise<unknown>;
  createExamSession: (payload: {
    student_id: number;
    shelf_id: number;
    exam_date: string;
  }) => Promise<{ data: ExamSession }>;
}

export interface ExecuteAssignAndLoadParams {
  studentId: number;
  shelf: LernitoShelf;
  examDate: string;
  api: ShelfAssignLoadApi;
  /** When true (e.g. retrying Step 2 after Step 1 already succeeded), skips assignStudentShelf. */
  skipAssign?: boolean;
  onStageChange?: (stage: 'assigning' | 'loading_questions') => void;
}

export interface ExecuteAssignAndLoadResult {
  stage: 'connected' | 'connected_incomplete' | 'assigned_load_failed' | 'assign_failed';
  assigned: boolean;
  /** True if this invocation newly assigned (or confirmed idempotent assignment of) the shelf. */
  didAssign: boolean;
  session: ExamSession | null;
  errorMessage?: string;
  warningMessage?: string;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message ?? '').trim();
    if (msg) return msg;
  }
  return fallback;
}

/**
 * Detects idempotent "already assigned" responses (HTTP 409 or duplicate message)
 * so repeated clicks or retries never fail on Step 1.
 */
export function isAlreadyAssignedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = (err as { status?: unknown; statusCode?: unknown }).status ??
    (err as { statusCode?: unknown }).statusCode;
  if (status === 409) return true;

  const message = extractErrorMessage(err, '').toLowerCase();
  return (
    message.includes('already assigned') ||
    message.includes('already exists') ||
    message.includes('duplicate') ||
    message.includes('قبلاً منتسب') ||
    message.includes('قبلا منتسب') ||
    message.includes('منتسب شده است')
  );
}

/**
 * Checks whether a connected shelf/session actually has synced questions & topics in DB.
 * Prevents showing a false green "success" message when shelf questions are missing/unsynced.
 */
export function checkShelfSessionCompleteness(
  shelf: Pick<LernitoShelf, 'question_count'>,
  session: Pick<ExamSession, 'topics' | 'question_count'>
): { incomplete: boolean; warningMessage?: string } {
  const shelfCount = Number(shelf.question_count ?? 0);
  const sessionCount = Number(session.question_count ?? 0);
  const topicCount = Array.isArray(session.topics) ? session.topics.length : 0;

  if (shelfCount <= 0 && sessionCount <= 0) {
    return {
      incomplete: true,
      warningMessage:
        'شلف منتسب و متصل شد، اما هیچ سوالی برای این شلف در دیتابیس همگام‌سازی نشده است.',
    };
  }

  if (topicCount === 0) {
    return {
      incomplete: true,
      warningMessage:
        'شلف منتسب و متصل شد، اما سوال یا مبحثی برای پرکردن فرم در دیتابیس یافت نشد؛ می‌توانید همگام‌سازی شلف را بررسی کنید یا دروس را دستی اضافه کنید.',
    };
  }

  return { incomplete: false };
}

/**
 * Unified idempotent two-step orchestrator:
 * Step 1: Ensure shelf is assigned to student (skipped if already assigned or retrying Step 2).
 * Step 2: Create or load the exam session and its questions/topics for (student, shelf, examDate).
 *
 * Guarantees:
 * - Never creates an exam session without assigning the shelf first.
 * - If Step 2 fails after Step 1 succeeds, assignment stays intact and returns `assigned_load_failed`
 *   so the UI clearly shows "منتسب شده، سوالات بارگذاری نشده" with a dedicated Step-2 retry button.
 * - Never reports false success when shelf questions/topics are missing in DB.
 */
export async function executeAssignAndLoadShelf({
  studentId,
  shelf,
  examDate,
  api,
  skipAssign = false,
  onStageChange,
}: ExecuteAssignAndLoadParams): Promise<ExecuteAssignAndLoadResult> {
  let assigned = Boolean(shelf.is_assigned) || skipAssign;
  let didAssign = false;

  if (!assigned) {
    onStageChange?.('assigning');
    try {
      await api.assignStudentShelf(studentId, shelf.id);
      assigned = true;
      didAssign = true;
    } catch (err) {
      if (isAlreadyAssignedError(err)) {
        assigned = true;
        didAssign = true;
      } else {
        return {
          stage: 'assign_failed',
          assigned: false,
          didAssign: false,
          session: null,
          errorMessage: extractErrorMessage(err, 'خطا در انتساب شلف به دانش‌آموز'),
        };
      }
    }
  }

  onStageChange?.('loading_questions');
  try {
    const res = await api.createExamSession({
      student_id: studentId,
      shelf_id: shelf.id,
      exam_date: examDate,
    });
    const session: ExamSession = {
      ...res.data,
      shelf_title: res.data.shelf_title || shelf.title,
    };

    const completeness = checkShelfSessionCompleteness(shelf, session);
    if (completeness.incomplete) {
      return {
        stage: 'connected_incomplete',
        assigned: true,
        didAssign,
        session,
        warningMessage: completeness.warningMessage,
      };
    }

    return {
      stage: 'connected',
      assigned: true,
      didAssign,
      session,
    };
  } catch (err) {
    return {
      stage: 'assigned_load_failed',
      assigned: true,
      didAssign,
      session: null,
      errorMessage: extractErrorMessage(err, 'خطا در بارگذاری سوالات و اتصال شلف'),
    };
  }
}
