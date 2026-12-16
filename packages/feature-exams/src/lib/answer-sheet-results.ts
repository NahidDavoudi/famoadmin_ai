/**
 * Bridges the electronic answer sheet grading report to editable form rows.
 *
 * The answer sheet is a fast data-entry surface: the server grades raw answers
 * against the shelf key and returns one bucket per `(lesson, chapter)`. Those
 * buckets can split one logical lesson into several rows (e.g. «مطالعات اجتماعی»
 * twice). This module turns them into `SubjectDraft` rows so the existing
 * form-level merge tools (drag & drop / quick merge) can combine them BEFORE
 * the final `POST /api/v1/exams` submission.
 */

import type {
  ExamAnswerSheetExcludedUnit,
  ExamAnswerSheetExclusionReason,
  ExamAnswerSheetGradedSubject,
  ExamAnswerSheetQuestion,
  ExamSessionTopic,
  SubjectDraft,
} from '@famo/feature-core';
import { normalizeDigitsToEnglish, safeTrim } from '@famo/feature-core';
import { getAnswerSheetUnitKey } from './answer-sheet-layout';
import { normalizePersianText } from './exam-curriculum';

/** Everything the answer sheet hands over after a successful draft save. */
export interface AnswerSheetTransferPayload {
  sessionId: number;
  answers: Array<{ position: number; choice: number }>;
  subjects: ExamAnswerSheetGradedSubject[];
  /** Question units excluded from the grading denominator (audit + final apply). */
  excludedUnits: ExamAnswerSheetExcludedUnit[];
  questionCount: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  noKeyCount: number;
}

/** Pending exclusion decision for one effective unit (keyed by stable unit key). */
export interface AnswerSheetExclusionState {
  reason: ExamAnswerSheetExclusionReason;
  note?: string;
}

/** Local exclusion edits keyed by stable unit key. */
export type AnswerSheetExclusionMap = Record<string, AnswerSheetExclusionState>;

/** Form-level state kept while imported rows exist (cleared on session reset). */
export type AnswerSheetImportContext = Omit<AnswerSheetTransferPayload, 'subjects'>;

function toNonNegativeInt(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
  }
  const parsed = parseInt(normalizeDigitsToEnglish(String(value ?? '')), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function toPositiveId(value: unknown): number | null {
  const parsed = toNonNegativeInt(value);
  return parsed > 0 ? parsed : null;
}

function uniquePositiveIds(values: unknown): number[] {
  if (!Array.isArray(values)) return [];
  const out: number[] = [];
  for (const raw of values) {
    const id = toPositiveId(raw);
    if (id !== null && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Finds the best matching session topic for a graded bucket:
 * topic row id -> subject id -> normalized lesson name.
 */
function findSessionTopic(
  graded: ExamAnswerSheetGradedSubject,
  sessionTopics: readonly ExamSessionTopic[]
): ExamSessionTopic | null {
  if (sessionTopics.length === 0) return null;

  const topicId = toPositiveId(graded.exam_session_topic_id);
  if (topicId !== null) {
    const byTopicId = sessionTopics.find((t) => t.id === topicId);
    if (byTopicId) return byTopicId;
  }

  const subjectId = toPositiveId(graded.subject_id);
  if (subjectId !== null) {
    const bySubjectId = sessionTopics.find((t) => t.subject_id === subjectId);
    if (bySubjectId) return bySubjectId;
  }

  const lessonKey = normalizePersianText(graded.subject);
  if (!lessonKey) return null;
  return sessionTopics.find((t) => normalizePersianText(t.lesson) === lessonKey) ?? null;
}

/**
 * Converts graded answer-sheet buckets into editable form rows.
 * Never merges on its own: duplicate rows must stay visible so the admin can
 * review and merge them manually.
 */
export function answerSheetSubjectsToDraftRows(
  subjects: readonly ExamAnswerSheetGradedSubject[] | null | undefined,
  sessionTopics: readonly ExamSessionTopic[] = []
): SubjectDraft[] {
  const rows: SubjectDraft[] = [];
  const usedIds = new Set<string>();
  const topics = Array.isArray(sessionTopics) ? sessionTopics : [];

  (Array.isArray(subjects) ? subjects : []).forEach((subject, index) => {
    const graded = subject ?? ({} as ExamAnswerSheetGradedSubject);
    const label = safeTrim(graded.subject);
    const total = toNonNegativeInt(graded.total_q);
    const correct = toNonNegativeInt(graded.correct);
    const wrong = toNonNegativeInt(graded.wrong);

    if (!label && total === 0) return;

    const matched = findSessionTopic(graded, topics);
    const chapterText = safeTrim(graded.chapter) || safeTrim(matched?.topic) || '';
    const topicLabels =
      matched && matched.topic_labels.length > 0
        ? [...matched.topic_labels]
        : chapterText
          ? [chapterText]
          : [];
    const gradedTopicIds = uniquePositiveIds(graded.topic_ids);
    const topicIds =
      gradedTopicIds.length > 0 ? gradedTopicIds : matched ? [...matched.topic_ids] : [];
    const sessionTopicId = toPositiveId(graded.exam_session_topic_id) ?? matched?.id ?? null;
    const subjectId = toPositiveId(graded.subject_id) ?? matched?.subject_id ?? null;

    const baseKey = sessionTopicId ?? subjectId ?? `idx${index}`;
    let rowId = `answer-sheet-${baseKey}`;
    let duplicate = 2;
    while (usedIds.has(rowId)) {
      rowId = `answer-sheet-${baseKey}-${duplicate}`;
      duplicate += 1;
    }
    usedIds.add(rowId);

    rows.push({
      id: rowId,
      subject_id: subjectId,
      topic_ids: topicIds,
      topic_labels: topicLabels,
      exam_session_topic_id: sessionTopicId,
      // Suggested shelf counts stay reference-only; graded counts drive the row.
      auto_count: matched ? matched.auto_count : null,
      is_manual: false,
      origin: 'answer_sheet',
      merged_sources: [],
      subject: label || 'درس بدون عنوان',
      chapter: chapterText,
      total_q: String(total),
      correct: String(correct),
      wrong: String(wrong),
    });
  });

  return rows;
}

/** True when the form already holds typed scores that a transfer would replace. */
export function rowsHaveEnteredScores(rows: readonly SubjectDraft[]): boolean {
  return rows.some(
    (row) => safeTrim(row?.correct) !== '' || safeTrim(row?.wrong) !== ''
  );
}

/** True when at least one visible row came from the electronic answer sheet. */
export function rowsContainAnswerSheetImport(rows: readonly SubjectDraft[]): boolean {
  return rows.some((row) => row?.origin === 'answer_sheet');
}

/**
 * Live entry stats over the ACTIVE (non-excluded) units only. Excluded units
 * leave the answered/gradeable/no-key counts and the percentage denominator.
 */
export interface AnswerSheetActiveStats {
  /** All effective units on the sheet (before exclusions). */
  totalUnits: number;
  /** Units still inside the grading denominator. */
  activeTotal: number;
  excluded: number;
  answered: number;
  gradeable: number;
  noKey: number;
}

export function computeAnswerSheetStats(
  questions: readonly ExamAnswerSheetQuestion[],
  entries: Readonly<Record<number, number>>,
  exclusionKeys: ReadonlySet<string>
): AnswerSheetActiveStats {
  const stats: AnswerSheetActiveStats = {
    totalUnits: questions.length,
    activeTotal: 0,
    excluded: 0,
    answered: 0,
    gradeable: 0,
    noKey: 0,
  };

  for (const q of questions) {
    if (exclusionKeys.has(getAnswerSheetUnitKey(q))) {
      stats.excluded += 1;
      continue;
    }
    stats.activeTotal += 1;
    if (q.gradeable) stats.gradeable += 1;
    else stats.noKey += 1;
    if (entries[q.position] !== undefined) stats.answered += 1;
  }

  return stats;
}

/** Serializes local exclusion edits into the `excluded_units` API payload. */
export function buildExcludedUnitsPayload(
  exclusions: AnswerSheetExclusionMap,
  questions: readonly ExamAnswerSheetQuestion[]
): ExamAnswerSheetExcludedUnit[] {
  const payload: ExamAnswerSheetExcludedUnit[] = [];
  if (!exclusions) return payload;

  for (const q of questions) {
    const state = exclusions[getAnswerSheetUnitKey(q)];
    if (!state) continue;
    payload.push({
      question_id: q.question_id,
      parent_position: q.parent_position,
      sub_part_index: q.sub_part_index,
      reason: state.reason,
      ...(state.note ? { note: state.note } : {}),
    });
  }

  return payload;
}

/**
 * Restores exclusion decisions from a persisted draft. Units that no longer
 * exist in the current sheet are ignored defensively.
 */
export function restoreExclusionsFromSheet(
  units: readonly ExamAnswerSheetExcludedUnit[] | null | undefined,
  questions: readonly ExamAnswerSheetQuestion[]
): AnswerSheetExclusionMap {
  const restored: AnswerSheetExclusionMap = {};
  if (!Array.isArray(units)) return restored;

  const validKeys = new Set(questions.map((q) => getAnswerSheetUnitKey(q)));
  for (const unit of units) {
    if (!unit || typeof unit !== 'object') continue;
    const key = getAnswerSheetUnitKey(unit);
    if (!validKeys.has(key)) continue;
    const reason = unit.reason;
    if (reason !== 'out_of_scope' && reason !== 'flawed_question' && reason !== 'other') {
      continue;
    }
    restored[key] = {
      reason,
      ...(safeTrim(unit.note) ? { note: safeTrim(unit.note) } : {}),
    };
  }

  return restored;
}
