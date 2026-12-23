import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  ExamAnswerSheetExcludedUnit,
  ExamAnswerSheetGradedSubject,
  ExamAnswerSheetQuestion,
  ExamSessionTopic,
} from '@famo/feature-core';
import {
  answerSheetSubjectsToDraftRows,
  buildExcludedUnitsPayload,
  computeAnswerSheetStats,
  restoreExclusionsFromSheet,
  rowsContainAnswerSheetImport,
  rowsHaveEnteredScores,
} from './answer-sheet-results';
import {
  mergeSingleRowIntoTarget,
  openQuickMergeMenu,
  setQuickMergeIncludeTopicsState,
  toggleQuickMergeMenu,
} from './exam-entry-helpers';

function graded(overrides: Partial<ExamAnswerSheetGradedSubject> = {}): ExamAnswerSheetGradedSubject {
  return {
    subject: 'مطالعات اجتماعی',
    chapter: 'درس ۴: وظایف دولت',
    total_q: 7,
    correct: 4,
    wrong: 2,
    skipped: 1,
    subject_id: 41,
    exam_session_topic_id: 91,
    topic_ids: [4101],
    ...overrides,
  };
}

function topic(overrides: Partial<ExamSessionTopic> = {}): ExamSessionTopic {
  return {
    id: 91,
    subject_id: 41,
    lesson: 'مطالعات اجتماعی',
    topic_ids: [4101],
    topic: 'درس ۴: وظایف دولت',
    topic_labels: ['درس ۴: وظایف دولت'],
    auto_count: 7,
    final_count: 7,
    is_manual: false,
    merged_sources: [],
    ...overrides,
  };
}

test('answerSheetSubjectsToDraftRows keeps every graded bucket as its own row', () => {
  const rows = answerSheetSubjectsToDraftRows(
    [
      graded(),
      graded({
        subject: 'مطالعات اجتماعی',
        chapter: 'درس ۶: قوه قضائیه',
        total_q: 3,
        correct: 3,
        wrong: 0,
        skipped: 0,
        exam_session_topic_id: 92,
        topic_ids: [4102],
      }),
    ],
    [topic(), topic({ id: 92, topic: 'درس ۶: قوه قضائیه', topic_ids: [4102] })]
  );

  assert.equal(rows.length, 2);
  assert.deepEqual(
    rows.map((r) => [r.subject, r.total_q, r.correct, r.wrong]),
    [
      ['مطالعات اجتماعی', '7', '4', '2'],
      ['مطالعات اجتماعی', '3', '3', '0'],
    ]
  );
  // Duplicate lessons must never be auto-merged: the admin decides.
  assert.equal(rows[0].subject_id, rows[1].subject_id);
  assert.notEqual(rows[0].id, rows[1].id);
  assert.ok(rows.every((r) => r.origin === 'answer_sheet'));
});

test('answerSheetSubjectsToDraftRows enriches rows from session topics but keeps graded counts', () => {
  const [row] = answerSheetSubjectsToDraftRows([graded()], [topic({ auto_count: 9 })]);

  assert.equal(row.exam_session_topic_id, 91);
  assert.equal(row.subject_id, 41);
  assert.deepEqual(row.topic_ids, [4101]);
  assert.deepEqual(row.topic_labels, ['درس ۴: وظایف دولت']);
  assert.equal(row.auto_count, 9, 'suggested count stays reference-only');
  assert.equal(row.total_q, '7', 'graded total wins over the suggested count');
  assert.equal(row.chapter, 'درس ۴: وظایف دولت');
});

test('answerSheetSubjectsToDraftRows falls back to lesson-name matching when ids are missing', () => {
  const [row] = answerSheetSubjectsToDraftRows(
    [graded({ exam_session_topic_id: null, subject_id: null, topic_ids: [] })],
    [topic()]
  );

  assert.equal(row.exam_session_topic_id, 91);
  assert.equal(row.subject_id, 41);
  assert.deepEqual(row.topic_ids, [4101]);
});

test('answerSheetSubjectsToDraftRows ignores empty buckets and survives a missing topic list', () => {
  assert.deepEqual(answerSheetSubjectsToDraftRows([], []), []);
  assert.deepEqual(
    answerSheetSubjectsToDraftRows([
      graded({ subject: '', total_q: 0, correct: 0, wrong: 0, skipped: 0 }),
    ]),
    []
  );

  const [row] = answerSheetSubjectsToDraftRows([graded()]);
  assert.equal(row.exam_session_topic_id, 91);
  assert.deepEqual(row.topic_labels, ['درس ۴: وظایف دولت']);
});

test('rowsHaveEnteredScores detects typed scores and rowsContainAnswerSheetImport detects imports', () => {
  const rows = answerSheetSubjectsToDraftRows([graded()]);
  assert.equal(rowsContainAnswerSheetImport(rows), true);
  assert.equal(rowsHaveEnteredScores(rows), true, 'graded rows always carry correct/wrong');

  assert.equal(
    rowsContainAnswerSheetImport([{ ...rows[0], origin: 'shelf' }]),
    false
  );
  assert.equal(
    rowsHaveEnteredScores([{ ...rows[0], correct: '', wrong: '' }]),
    false
  );
});

test('merging two answered split rows sums counts and percentage inputs', () => {
  const rows = answerSheetSubjectsToDraftRows(
    [
      graded(),
      graded({
        chapter: 'درس ۶: قوه قضائیه',
        total_q: 3,
        correct: 3,
        wrong: 0,
        skipped: 0,
        exam_session_topic_id: 92,
        topic_ids: [4102],
      }),
    ],
    [topic(), topic({ id: 92, topic: 'درس ۶: قوه قضائیه', topic_ids: [4102] })]
  );

  const result = mergeSingleRowIntoTarget(rows, rows[1].id, rows[0].id);
  assert.equal(result.merged, true);
  assert.equal(result.rows.length, 1);

  const merged = result.rows[0];
  assert.equal(merged.total_q, '10');
  assert.equal(merged.correct, '7');
  assert.equal(merged.wrong, '2');
  assert.equal(merged.exam_session_topic_id, 91);
  assert.deepEqual(merged.topic_ids, [4101]);
  assert.equal(merged.merged_sources?.length, 1);
  assert.equal(merged.merged_sources?.[0].lesson, 'مطالعات اجتماعی');
  assert.equal(merged.merged_sources?.[0].count, 3);
});

test('quick-merge defaults to copying source topics into destination and resets after unchecking', () => {
  const rows = answerSheetSubjectsToDraftRows(
    [
      graded(),
      graded({
        chapter: 'درس ۶: قوه قضائیه',
        total_q: 3,
        correct: 3,
        wrong: 0,
        skipped: 0,
        exam_session_topic_id: 92,
        topic_ids: [4102],
      }),
      graded({
        chapter: 'درس ۷: حقوق شهروندی',
        total_q: 2,
        correct: 1,
        wrong: 1,
        skipped: 0,
        exam_session_topic_id: 93,
        topic_ids: [4103],
      }),
    ],
    [
      topic(),
      topic({ id: 92, topic: 'درس ۶: قوه قضائیه', topic_ids: [4102] }),
      topic({ id: 93, topic: 'درس ۷: حقوق شهروندی', topic_ids: [4103] }),
    ]
  );

  // First merge opens with source topics checked by default.
  let menuState = openQuickMergeMenu(rows[1].id);
  assert.equal(menuState.includeSecondaryTopics, true);

  const firstMerge = mergeSingleRowIntoTarget(
    rows,
    rows[1].id,
    rows[0].id,
    menuState.includeSecondaryTopics
  );
  assert.equal(firstMerge.merged, true);
  assert.deepEqual(firstMerge.rows[0].topic_ids, [4101, 4102]);
  assert.equal(firstMerge.rows[0].chapter, 'درس ۴: وظایف دولت | درس ۶: قوه قضائیه');

  // If the admin unchecks the box for one merge, starting the next merge resets it to checked.
  menuState = setQuickMergeIncludeTopicsState(menuState, false);
  assert.equal(menuState.includeSecondaryTopics, false);
  menuState = toggleQuickMergeMenu(menuState, firstMerge.rows[1].id);
  assert.equal(menuState.rowId, firstMerge.rows[1].id);
  assert.equal(menuState.includeSecondaryTopics, true);
});

function sheetQuestion(
  overrides: Partial<ExamAnswerSheetQuestion> & { position: number }
): ExamAnswerSheetQuestion {
  return {
    parent_position: overrides.position - 1,
    sub_part_index: null,
    question_id: `q${overrides.position}`,
    gradeable: true,
    correct: 1,
    choice_count: 4,
    lesson: 'مطالعات اجتماعی',
    chapter: 'درس ۴',
    warning_code: null,
    ...overrides,
  };
}

test('computeAnswerSheetStats leaves excluded units out of every denominator', () => {
  const questions = [
    sheetQuestion({ position: 1 }),
    sheetQuestion({ position: 2 }),
    sheetQuestion({ position: 3, gradeable: false, correct: null, warning_code: 'KEY_MISSING' }),
  ];
  const entries: Record<number, number> = { 1: 1, 2: 2, 3: 0 };
  const excluded = new Set([`q2:1:single`]);

  const stats = computeAnswerSheetStats(questions, entries, excluded);

  assert.equal(stats.totalUnits, 3);
  assert.equal(stats.activeTotal, 2);
  assert.equal(stats.excluded, 1);
  assert.equal(stats.answered, 2, 'only active answered units count');
  assert.equal(stats.gradeable, 1, 'the excluded unit leaves gradeable count too');
  assert.equal(stats.noKey, 1, 'active no-key still blocks apply');
});

test('buildExcludedUnitsPayload and restoreExclusionsFromSheet roundtrip by stable unit key', () => {
  const questions = [
    sheetQuestion({ position: 1 }),
    sheetQuestion({ position: 2, sub_part_index: 1, question_id: 'multi' }),
    sheetQuestion({ position: 3, sub_part_index: 2, question_id: 'multi' }),
  ];
  const exclusions = {
    'q1:0:single': { reason: 'out_of_scope' as const },
    'multi:1:1': { reason: 'other' as const, note: 'گزینه‌ها مبهم بود' },
    'ghost:9:9': { reason: 'flawed_question' as const },
  };

  const payload = buildExcludedUnitsPayload(exclusions, questions);
  assert.deepEqual(payload, [
    { question_id: 'q1', parent_position: 0, sub_part_index: null, reason: 'out_of_scope' },
    {
      question_id: 'multi',
      parent_position: 1,
      sub_part_index: 1,
      reason: 'other',
      note: 'گزینه‌ها مبهم بود',
    },
  ]);

  const restored = restoreExclusionsFromSheet(
    payload as unknown as ExamAnswerSheetExcludedUnit[],
    questions
  );
  assert.deepEqual(restored, {
    'q1:0:single': { reason: 'out_of_scope' },
    'multi:1:1': { reason: 'other', note: 'گزینه‌ها مبهم بود' },
  });

  // Unknown/stale persisted units are dropped defensively.
  const stale = restoreExclusionsFromSheet(
    [
      ...payload,
      {
        question_id: 'ghost',
        parent_position: 9,
        sub_part_index: null,
        reason: 'flawed_question',
      } as ExamAnswerSheetExcludedUnit,
    ],
    questions
  );
  assert.deepEqual(Object.keys(stale).sort(), ['multi:1:1', 'q1:0:single']);
});
