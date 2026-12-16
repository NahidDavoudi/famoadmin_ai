import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANSWER_SHEET_BLOCK_SIZE,
  chunkQuestionsIntoBlocks,
  getChoiceLabel,
  parseAnswerSheetKey,
} from './answer-sheet-layout';

test('chunkQuestionsIntoBlocks splits 55 questions into 5 blocks of 10 and 1 block of 5', () => {
  // API answer-sheet unit positions and displayed block numbers are both 1-based.
  const questions = Array.from({ length: 55 }, (_, i) => ({
    position: i + 1,
    choice_count: 4,
  }));

  const blocks = chunkQuestionsIntoBlocks(questions, ANSWER_SHEET_BLOCK_SIZE);

  assert.equal(blocks.length, 6);
  assert.deepEqual(
    blocks.map((b) => b.items.length),
    [10, 10, 10, 10, 10, 5]
  );
  assert.deepEqual(
    blocks.map((b) => [b.startNumber, b.endNumber]),
    [
      [1, 10],
      [11, 20],
      [21, 30],
      [31, 40],
      [41, 50],
      [51, 55],
    ]
  );
  assert.equal(blocks[5].items[4].flatIndex, 54);
  assert.equal(blocks[5].items[4].indexInBlock, 4);
});

test('chunkQuestionsIntoBlocks returns empty array for 0 questions', () => {
  assert.deepEqual(chunkQuestionsIntoBlocks([]), []);
});

test('getChoiceLabel formats arbitrary choice counts into Persian digits', () => {
  assert.equal(getChoiceLabel(0), '۱');
  assert.equal(getChoiceLabel(3), '۴');
  assert.equal(getChoiceLabel(4), '۵');
  assert.equal(getChoiceLabel(5), '۶');
});

test('parseAnswerSheetKey handles Latin/Persian digits bounded by choiceCount, clear, and arrows', () => {
  assert.deepEqual(parseAnswerSheetKey('1', 4, 0, 55), { type: 'select', choiceIndex: 0 });
  assert.deepEqual(parseAnswerSheetKey('۴', 4, 0, 55), { type: 'select', choiceIndex: 3 });
  assert.equal(parseAnswerSheetKey('5', 4, 0, 55), null);
  assert.deepEqual(parseAnswerSheetKey('5', 5, 0, 55), { type: 'select', choiceIndex: 4 });

  assert.deepEqual(parseAnswerSheetKey('Backspace', 4, 3, 55), { type: 'clear' });
  assert.deepEqual(parseAnswerSheetKey('Delete', 4, 3, 55), { type: 'clear' });

  assert.deepEqual(parseAnswerSheetKey('ArrowDown', 4, 0, 55), { type: 'move', targetIndex: 1 });
  assert.deepEqual(parseAnswerSheetKey('ArrowUp', 4, 0, 55), { type: 'move', targetIndex: 0 });
  // Blocks are laid out LTR: ArrowRight -> next block, ArrowLeft -> previous block
  assert.deepEqual(parseAnswerSheetKey('ArrowRight', 4, 2, 55), { type: 'move', targetIndex: 12 });
  assert.deepEqual(parseAnswerSheetKey('ArrowLeft', 4, 12, 55), { type: 'move', targetIndex: 2 });
  // Jump from block 5 row 8 (index 47) right to partial block 6 clamps to last question (index 54)
  assert.deepEqual(parseAnswerSheetKey('ArrowRight', 4, 47, 55), { type: 'move', targetIndex: 54 });
  assert.equal(parseAnswerSheetKey('Enter', 4, 0, 55), null);
});
