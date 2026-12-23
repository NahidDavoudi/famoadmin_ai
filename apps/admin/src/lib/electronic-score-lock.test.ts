import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpdateExamResultPayload,
  normalizeExamListItem,
  normalizeExamSubject,
} from '@famo/feature-core';

test('normalizeExamSubject and normalizeExamListItem preserve result_source cleanly', () => {
  const listElectronic = normalizeExamListItem({
    id: 42,
    student_id: 10,
    exam_date: '2026-12-20',
    subject: 'زیست‌شناسی',
    total_q: 20,
    correct: 15,
    wrong: 3,
    skipped: 2,
    percentage: 70,
    result_source: 'electronic',
  });
  assert.equal(listElectronic.result_source, 'electronic');

  const subManual = normalizeExamSubject({
    id: 43,
    subject: 'شیمی',
    total_q: 10,
    correct: 8,
    wrong: 1,
    skipped: 1,
    percentage: 76.7,
    result_source: 'manual',
  });
  assert.equal(subManual.result_source, 'manual');

  const unknownSource = normalizeExamListItem({
    id: 44,
    student_id: 10,
    exam_date: '2026-12-20',
    subject: 'فیزیک',
    total_q: 10,
    correct: 5,
    wrong: 0,
    skipped: 5,
    percentage: 50,
  });
  assert.equal(unknownSource.result_source, undefined);
});

test('buildUpdateExamResultPayload omits score counts when result_source is electronic or locked', () => {
  const baseInput = {
    exam_date: '2026-12-21',
    subject_id: 3,
    topic_ids: [11, 12],
    subject: 'ریاضی',
    chapter: 'تابع',
    total_q: '20',
    correct: '15',
    wrong: '3',
    skipped: '2',
    student_id: 10,
  };

  const manualPayload = buildUpdateExamResultPayload({
    ...baseInput,
    result_source: 'manual',
  });
  assert.equal(manualPayload.total_q, 20);
  assert.equal(manualPayload.correct, 15);
  assert.equal(manualPayload.wrong, 3);
  assert.equal(manualPayload.skipped, 2);

  const electronicPayload = buildUpdateExamResultPayload(
    { ...baseInput, result_source: 'electronic' },
    { omitScoreFields: true }
  );
  assert.equal(electronicPayload.exam_date, '2026-12-21');
  assert.equal(electronicPayload.subject, 'ریاضی');
  assert.equal(electronicPayload.chapter, 'تابع');
  assert.equal('total_q' in electronicPayload, false);
  assert.equal('correct' in electronicPayload, false);
  assert.equal('wrong' in electronicPayload, false);
  assert.equal('skipped' in electronicPayload, false);

  // Even without options flag, result_source === 'electronic' on form input omits score fields
  const autoOmittedPayload = buildUpdateExamResultPayload({
    ...baseInput,
    result_source: 'electronic',
  });
  assert.equal('correct' in autoOmittedPayload, false);
});
