import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  QuickMergePopover,
  closeQuickMergeMenu,
  createInitialQuickMergeState,
  openQuickMergeMenu,
  setQuickMergeIncludeTopicsState,
  toggleQuickMergeMenu,
} from '@famo/feature-exams';
import {
  buildSubmittedExamSummary,
  filterShelvesByMode,
  getNextExamEntryFocusTarget,
  mergeSingleRowIntoTarget,
  prependSessionSubmission,
} from './exam-entry-helpers';
import type { SubjectDraft } from './exam-math';
import type { LernitoShelf } from '../types';

function makeDraft(overrides: Partial<SubjectDraft> & { id: string }): SubjectDraft {
  return {
    id: overrides.id,
    subject_id: overrides.subject_id ?? null,
    topic_ids: overrides.topic_ids ?? [],
    topic_labels: overrides.topic_labels ?? [],
    exam_session_topic_id: overrides.exam_session_topic_id ?? null,
    auto_count: overrides.auto_count ?? null,
    is_manual: overrides.is_manual ?? false,
    origin: overrides.origin ?? 'shelf',
    subject: overrides.subject ?? '',
    chapter: overrides.chapter ?? '',
    total_q: overrides.total_q ?? '',
    correct: overrides.correct ?? '',
    wrong: overrides.wrong ?? '',
    merged_sources: overrides.merged_sources ?? [],
  };
}

test('getNextExamEntryFocusTarget traverses total_q -> correct -> wrong -> next row correct -> submit', () => {
  assert.deepEqual(getNextExamEntryFocusTarget(0, 'total_q', 3), {
    type: 'field',
    rowIndex: 0,
    field: 'correct',
  });
  assert.deepEqual(getNextExamEntryFocusTarget(0, 'correct', 3), {
    type: 'field',
    rowIndex: 0,
    field: 'wrong',
  });
  assert.deepEqual(getNextExamEntryFocusTarget(0, 'wrong', 3), {
    type: 'field',
    rowIndex: 1,
    field: 'correct',
  });
  assert.deepEqual(getNextExamEntryFocusTarget(2, 'wrong', 3), {
    type: 'submit',
  });
  assert.deepEqual(getNextExamEntryFocusTarget(0, 'wrong', 1), {
    type: 'submit',
  });
});

test('mergeSingleRowIntoTarget merges dragged/quick-selected row into target and preserves target topics by default', () => {
  const rows: SubjectDraft[] = [
    makeDraft({
      id: 'r1',
      subject_id: 10,
      subject: 'ریاضی',
      chapter: 'فصل ۱، درس ۲',
      topic_ids: [101],
      topic_labels: ['فصل ۱، درس ۲'],
      total_q: '10',
      correct: '6',
      wrong: '1',
    }),
    makeDraft({
      id: 'r2',
      subject_id: 20,
      subject: 'حسابان',
      chapter: 'فصل ۳، درس ۱',
      topic_ids: [201],
      topic_labels: ['فصل ۳، درس ۱'],
      total_q: '5',
      correct: '3',
      wrong: '1',
    }),
  ];

  // Self-drop is a safe no-op
  const selfDrop = mergeSingleRowIntoTarget(rows, 'r1', 'r1');
  assert.equal(selfDrop.merged, false);
  assert.equal(selfDrop.rows.length, 2);

  // Merge r2 (حسابان) into r1 (ریاضی) without secondary topics
  const res = mergeSingleRowIntoTarget(rows, 'r2', 'r1', false);
  assert.equal(res.merged, true);
  assert.equal(res.sourceLabel, 'حسابان');
  assert.equal(res.targetLabel, 'ریاضی');
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0].total_q, '15');
  assert.equal(res.rows[0].correct, '9');
  assert.equal(res.rows[0].wrong, '2');
  assert.deepEqual(res.rows[0].topic_ids, [101]);
  assert.equal(res.rows[0].chapter, 'فصل ۱، درس ۲');
  assert.equal(res.rows[0].merged_sources?.length, 1);
  assert.equal(res.rows[0].merged_sources?.[0].lesson, 'حسابان');
  assert.equal(res.rows[0].merged_sources?.[0].count, 5);

  // Merge with includeSecondaryTopics = true appends secondary topics
  const resWithTopics = mergeSingleRowIntoTarget(rows, 'r2', 'r1', true);
  assert.deepEqual(resWithTopics.rows[0].topic_ids, [101, 201]);
  assert.match(resWithTopics.rows[0].chapter, /فصل ۳، درس ۱/);
});

test('buildSubmittedExamSummary and prependSessionSubmission compute rounded average and deduplicate', () => {
  const s1 = buildSubmittedExamSummary({
    student: { id: 42, name: 'سارا احمدی', grade: 12, field: 'تجربی' },
    examDate: '2026-12-10',
    subjects: [{ percentage: 66.7 }, { percentage: 83.3 }, { percentage: 50 }],
    nowIso: '2026-12-10T10:00:00.000Z',
  });
  assert.equal(s1.key, '2026-12-10:42');
  assert.equal(s1.subjectCount, 3);
  assert.equal(s1.avgPercentage, 66.7);

  const s2 = buildSubmittedExamSummary({
    student: { id: 43, name: 'علی رضایی', grade: 11, field: 'ریاضی' },
    examDate: '2026-12-10',
    subjects: [{ percentage: 90 }],
    nowIso: '2026-12-10T10:05:00.000Z',
  });

  const s1Updated = buildSubmittedExamSummary({
    student: { id: 42, name: 'سارا احمدی', grade: 12, field: 'تجربی' },
    examDate: '2026-12-10',
    subjects: [{ percentage: 80 }],
    nowIso: '2026-12-10T10:10:00.000Z',
  });

  let history = prependSessionSubmission([], s1);
  history = prependSessionSubmission(history, s2);
  history = prependSessionSubmission(history, s1Updated);

  assert.equal(history.length, 2);
  assert.equal(history[0].studentId, 42);
  assert.equal(history[0].avgPercentage, 80);
  assert.equal(history[1].studentId, 43);
});

test('filterShelvesByMode returns all shelves or only assigned shelves', () => {
  const shelves: LernitoShelf[] = [
    { id: 1, title: 'زیست هفته ۴', question_count: 30, is_active: true, is_assigned: true },
    { id: 2, title: 'فیزیک جامع', question_count: 25, is_active: true, is_assigned: false },
  ];
  assert.equal(filterShelvesByMode(shelves, 'all').length, 2);
  assert.deepEqual(
    filterShelvesByMode(shelves, 'assigned').map((s) => s.id),
    [1]
  );
});

test('feature-exams QuickMergePopover checks topic inclusion by default and resets per new merge', () => {
  const rows: SubjectDraft[] = [
    makeDraft({ id: 'r1', subject: 'مطالعات اجتماعی', topic_ids: [101], chapter: 'درس ۴', total_q: '7' }),
    makeDraft({ id: 'r2', subject: 'مطالعات اجتماعی', topic_ids: [102], chapter: 'درس ۶', total_q: '3' }),
  ];

  let quickMerge = createInitialQuickMergeState();
  assert.equal(quickMerge.includeSecondaryTopics, true);

  quickMerge = openQuickMergeMenu('r2');
  assert.equal(quickMerge.includeSecondaryTopics, true);

  const checkedHtml = renderToStaticMarkup(
    React.createElement(QuickMergePopover, {
      sourceRow: rows[1],
      sourceIndex: 1,
      rows,
      includeSecondaryTopics: quickMerge.includeSecondaryTopics,
      onIncludeSecondaryTopicsChange: () => {},
      onSelectTarget: () => {},
      onClose: () => {},
    })
  );
  assert.match(checkedHtml, /مباحث این ردیف هم به درس مقصد اضافه شود/);
  assert.match(checkedHtml, /<input[^>]*type="checkbox"[^>]*checked=""/);

  // Unchecking affects only the current merge; completing/closing/switching resets to checked.
  quickMerge = setQuickMergeIncludeTopicsState(quickMerge, false);
  assert.equal(quickMerge.includeSecondaryTopics, false);
  quickMerge = closeQuickMergeMenu();
  assert.equal(quickMerge.includeSecondaryTopics, true);

  quickMerge = openQuickMergeMenu('r1');
  quickMerge = setQuickMergeIncludeTopicsState(quickMerge, false);
  quickMerge = toggleQuickMergeMenu(quickMerge, 'r2');
  assert.equal(quickMerge.rowId, 'r2');
  assert.equal(quickMerge.includeSecondaryTopics, true);
});
