import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_QUESTION_FILTER,
  computeQuestionCounts,
  extractReviewRouteParams,
  filterReviewQuestions,
  getFilterCount,
  sanitizeRichQuestionHtml,
  toggleTagSelection,
  type TeacherReviewQuestion,
} from './question-marking';

function makeQuestion(
  overrides: Partial<TeacherReviewQuestion> = {}
): TeacherReviewQuestion {
  return {
    lernito_question_id: 'q1',
    sub_part_index: null,
    unit_key: 'single',
    position: 1,
    parent_position: 0,
    outcome: 'wrong',
    standard_lesson: 'فیزیک',
    raw_lesson: 'فیزیک',
    lesson_source: 'grading_json',
    chapter: null,
    parent_question_html: '',
    question_html: '<p>سؤال</p>',
    choices: ['الف', 'ب', 'ج', 'د'],
    student_choice: 0,
    student_answer: 'الف',
    correct_choice: 1,
    correct_answer: 'ب',
    content_available: true,
    is_marked: false,
    mark: null,
    ...overrides,
  };
}

test('default filter is wrong_blank and hides correct questions', () => {
  assert.equal(DEFAULT_QUESTION_FILTER, 'wrong_blank');

  const items: TeacherReviewQuestion[] = [
    makeQuestion({ lernito_question_id: 'q1', outcome: 'correct', is_marked: true }),
    makeQuestion({ lernito_question_id: 'q2', outcome: 'wrong', is_marked: false }),
    makeQuestion({ lernito_question_id: 'q3', outcome: 'blank', is_marked: true }),
  ];

  const defaultFiltered = filterReviewQuestions(items, DEFAULT_QUESTION_FILTER);
  assert.deepEqual(
    defaultFiltered.map((q) => q.lernito_question_id),
    ['q2', 'q3']
  );

  assert.deepEqual(
    filterReviewQuestions(items, 'correct').map((q) => q.lernito_question_id),
    ['q1']
  );
  assert.deepEqual(
    filterReviewQuestions(items, 'marked').map((q) => q.lernito_question_id),
    ['q1', 'q3']
  );
  assert.equal(filterReviewQuestions(items, 'all').length, 3);

  const counts = computeQuestionCounts(items);
  assert.deepEqual(counts, { total: 3, correct: 1, wrong: 1, blank: 1, marked: 2 });
  assert.equal(getFilterCount(counts, 'wrong_blank'), 2);
  assert.equal(getFilterCount(counts, 'marked'), 2);
});

test('toggleTagSelection toggles multiple tags cleanly without duplicates', () => {
  let tags: number[] = [];
  tags = toggleTagSelection(tags, 2);
  assert.deepEqual(tags, [2]);
  tags = toggleTagSelection(tags, 5);
  assert.deepEqual(tags, [2, 5]);
  tags = toggleTagSelection(tags, 2);
  assert.deepEqual(tags, [5]);
});

test('extractReviewRouteParams parses /questions routes safely', () => {
  assert.deepEqual(extractReviewRouteParams('/questions', '?student_id=12&referral_id=34&exam_session_id=56'), {
    studentId: 12,
    referralId: 34,
    examSessionId: 56,
  });
  assert.deepEqual(extractReviewRouteParams('/questions/', '?student_id=7'), {
    studentId: 7,
    referralId: null,
    examSessionId: null,
  });
  assert.equal(extractReviewRouteParams('/checkin', '?student_id=7'), null);
  assert.equal(extractReviewRouteParams('/questions', '?student_id=abc'), null);
});

test('sanitizeRichQuestionHtml fails closed to escaped text without DOMParser', () => {
  const escaped = sanitizeRichQuestionHtml('<script>alert(1)</script>');
  assert.equal(escaped.includes('<script>'), false);
  assert.equal(escaped.includes('&lt;script&gt;'), true);
});
