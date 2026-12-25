import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computePrintSheetLayout,
  getBubbleMark,
  getQuestionNumberMark,
  splitQuestionsIntoColumns,
} from './answer-sheet-print';

test('computePrintSheetLayout fits 40, 120, and 200 questions inside single A4 back page height', () => {
  for (const count of [40, 80, 120, 160, 200]) {
    const spec = computePrintSheetLayout(count);
    assert.ok(spec.columns >= 4);
    assert.ok(spec.rowsPerColumn * spec.columns >= count);
    assert.ok(
      spec.estimatedGridHeightMm <= 245,
      `Expected grid height <= 245mm for ${count} Qs, got ${spec.estimatedGridHeightMm}mm`
    );
  }
});

test('marking rules match ink-saving B&W specification exactly', () => {
  // Correct question: ✓ on chosen option and next to question number
  const correctQ = { choice: 2, correct: 2, outcome: 'correct', excluded: false };
  assert.equal(getQuestionNumberMark(correctQ), '✓');
  assert.equal(getBubbleMark(correctQ, 2), 'correct');
  assert.equal(getBubbleMark(correctQ, 0), 'empty');

  // Wrong question: ✗ on chosen, ○ on correct key, ✗ next to number
  const wrongQ = { choice: 0, correct: 3, outcome: 'wrong', excluded: false };
  assert.equal(getQuestionNumberMark(wrongQ), '✗');
  assert.equal(getBubbleMark(wrongQ, 0), 'wrong');
  assert.equal(getBubbleMark(wrongQ, 3), 'correct_key');
  assert.equal(getBubbleMark(wrongQ, 1), 'empty');

  // Blank question: NO mark anywhere
  const blankQ = { choice: null, correct: 1, outcome: 'blank', excluded: false };
  assert.equal(getQuestionNumberMark(blankQ), '');
  for (let i = 0; i < 4; i++) {
    assert.equal(getBubbleMark(blankQ, i), 'empty');
  }

  // Excluded / no_key: — next to number, empty options
  const exclQ = { choice: 1, correct: 2, outcome: 'excluded', excluded: true };
  assert.equal(getQuestionNumberMark(exclQ), '—');
  assert.equal(getBubbleMark(exclQ, 1), 'empty');
  assert.equal(getBubbleMark(exclQ, 2), 'empty');

  const noKeyQ = { choice: 0, correct: null, outcome: 'no_key', excluded: false };
  assert.equal(getQuestionNumberMark(noKeyQ), '—');
  assert.equal(getBubbleMark(noKeyQ, 0), 'empty');
});

test('splitQuestionsIntoColumns distributes questions column-major', () => {
  const qs = Array.from({ length: 10 }, (_, i) => i + 1);
  assert.deepEqual(splitQuestionsIntoColumns(qs, 4), [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10],
  ]);
});
