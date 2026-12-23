import type { ExamEntrySubmitSubject, LernitoShelf, Student } from '@famo/feature-core';
import { safeNumber, safeTrim, type SubjectDraft } from '@famo/feature-core';
import { mergeSubjectDraftRows } from './exam-curriculum';

export type ExamEntryFocusField = 'total_q' | 'correct' | 'wrong';

export type NextExamEntryFocusTarget =
  | { type: 'field'; rowIndex: number; field: ExamEntryFocusField }
  | { type: 'submit' };

/**
 * Computes the next focus target when pressing Enter in a numeric score field:
 * `total_q -> correct -> wrong -> next row's correct -> submit button (on last row)`.
 */
export function getNextExamEntryFocusTarget(
  rowIndex: number,
  currentField: ExamEntryFocusField,
  totalRows: number
): NextExamEntryFocusTarget {
  if (totalRows <= 0 || rowIndex < 0) {
    return { type: 'submit' };
  }
  if (currentField === 'total_q') {
    return { type: 'field', rowIndex, field: 'correct' };
  }
  if (currentField === 'correct') {
    return { type: 'field', rowIndex, field: 'wrong' };
  }
  if (rowIndex + 1 < totalRows) {
    return { type: 'field', rowIndex: rowIndex + 1, field: 'correct' };
  }
  return { type: 'submit' };
}

export const DEFAULT_QUICK_MERGE_INCLUDE_TOPICS = true;

export interface QuickMergeMenuState {
  rowId: string | null;
  includeSecondaryTopics: boolean;
}

/** Returns the default closed state for the row quick-merge popover. */
export function createInitialQuickMergeState(): QuickMergeMenuState {
  return {
    rowId: null,
    includeSecondaryTopics: DEFAULT_QUICK_MERGE_INCLUDE_TOPICS,
  };
}

/** Opens the quick-merge popover for a row with topic inclusion reset to checked. */
export function openQuickMergeMenu(rowId: string): QuickMergeMenuState {
  return {
    rowId,
    includeSecondaryTopics: DEFAULT_QUICK_MERGE_INCLUDE_TOPICS,
  };
}

/** Closes the quick-merge popover and resets topic inclusion to its checked default. */
export function closeQuickMergeMenu(): QuickMergeMenuState {
  return {
    rowId: null,
    includeSecondaryTopics: DEFAULT_QUICK_MERGE_INCLUDE_TOPICS,
  };
}

/** Toggles the quick-merge popover for a row, always resetting topic inclusion on switch or close. */
export function toggleQuickMergeMenu(
  state: QuickMergeMenuState,
  rowId: string
): QuickMergeMenuState {
  return state.rowId === rowId ? closeQuickMergeMenu() : openQuickMergeMenu(rowId);
}

/** Updates whether the active quick-merge operation copies source row topics to the target row. */
export function setQuickMergeIncludeTopicsState(
  state: QuickMergeMenuState,
  includeSecondaryTopics: boolean
): QuickMergeMenuState {
  return {
    ...state,
    includeSecondaryTopics,
  };
}

export interface SingleRowMergeResult {
  rows: SubjectDraft[];
  merged: boolean;
  sourceLabel: string;
  targetLabel: string;
}

/**
 * Merges a single dragged or quick-merged source row into a chosen target row.
 * Delegates to `mergeSubjectDraftRows` to preserve all question summation,
 * topic preservation, and `merged_sources` tracking invariants.
 */
export function mergeSingleRowIntoTarget(
  rows: SubjectDraft[],
  sourceRowId: string,
  targetRowId: string,
  includeSecondaryTopics = false
): SingleRowMergeResult {
  if (!sourceRowId || !targetRowId || sourceRowId === targetRowId) {
    return { rows, merged: false, sourceLabel: '', targetLabel: '' };
  }
  const source = rows.find((r) => r.id === sourceRowId);
  const target = rows.find((r) => r.id === targetRowId);
  if (!source || !target) {
    return { rows, merged: false, sourceLabel: '', targetLabel: '' };
  }

  const nextRows = mergeSubjectDraftRows(
    rows,
    [sourceRowId, targetRowId],
    targetRowId,
    includeSecondaryTopics
  );

  return {
    rows: nextRows,
    merged: nextRows.length < rows.length,
    sourceLabel: safeTrim(source.subject) || 'درس فرعی',
    targetLabel: safeTrim(target.subject) || 'درس مقصد',
  };
}

export interface SessionSubmittedExam {
  key: string;
  studentId: number;
  studentName: string;
  grade: number | null;
  field: string | null;
  examDate: string;
  subjectCount: number;
  avgPercentage: number | null;
  submittedAtIso: string;
}

/**
 * Builds a concise summary record right after submitting an exam entry
 * for the post-submit print banner and current-session history list.
 */
export function buildSubmittedExamSummary(input: {
  student: Pick<Student, 'id' | 'name' | 'grade' | 'field'>;
  examDate: string;
  subjects: Pick<ExamEntrySubmitSubject, 'percentage'>[];
  nowIso?: string;
}): SessionSubmittedExam {
  const validPercentages = (input.subjects || [])
    .map((s) => safeNumber(s.percentage, Number.NaN))
    .filter((n) => Number.isFinite(n));

  const avgPercentage =
    validPercentages.length > 0
      ? Math.round(
          (validPercentages.reduce((sum, n) => sum + n, 0) / validPercentages.length) * 10
        ) / 10
      : null;

  return {
    key: `${input.examDate}:${input.student.id}`,
    studentId: input.student.id,
    studentName: safeTrim(input.student.name) || `دانش‌آموز #${input.student.id}`,
    grade: Number.isFinite(Number(input.student.grade)) ? Number(input.student.grade) : null,
    field: safeTrim(input.student.field) || null,
    examDate: input.examDate,
    subjectCount: (input.subjects || []).length,
    avgPercentage,
    submittedAtIso: input.nowIso || new Date().toISOString(),
  };
}

/**
 * Prepends a submitted exam summary to the current session list,
 * deduplicating by `(examDate, studentId)` and capping the list length.
 */
export function prependSessionSubmission(
  list: SessionSubmittedExam[],
  item: SessionSubmittedExam,
  maxItems = 25
): SessionSubmittedExam[] {
  const filtered = list.filter((existing) => existing.key !== item.key);
  return [item, ...filtered].slice(0, Math.max(1, maxItems));
}

/**
 * Filters shelves in the left sidebar by assignment mode.
 */
export function filterShelvesByMode(
  shelves: LernitoShelf[],
  mode: 'all' | 'assigned'
): LernitoShelf[] {
  if (mode === 'assigned') {
    return shelves.filter((s) => Boolean(s.is_assigned));
  }
  return shelves;
}
