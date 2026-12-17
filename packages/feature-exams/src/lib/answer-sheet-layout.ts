/**
 * Pure layout & keyboard helpers for ElectronicAnswerSheet.
 * Presentation-only: does not touch grading math or API payloads.
 */

export const ANSWER_SHEET_BLOCK_SIZE = 10;
export const ANSWER_SHEET_SUBGROUP_SIZE = 5;

/** Stable identity for a question unit; unlike the visible position it survives reordering. */
export function getAnswerSheetUnitKey(unit: {
  question_id: string;
  parent_position: number;
  sub_part_index: number | null;
}): string {
  return `${unit.question_id}:${unit.parent_position}:${unit.sub_part_index ?? 'single'}`;
}

const PERSIAN_DIGIT_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export interface AnswerSheetBlockItem<T> {
  question: T;
  /** Zero-based index across the entire question list. */
  flatIndex: number;
  /** Zero-based index inside the current 10-question block (0..9). */
  indexInBlock: number;
}

export interface AnswerSheetBlock<T> {
  /** Zero-based block number (0 => Q1-10, 1 => Q11-20, ...). */
  blockIndex: number;
  /** Displayed starting question number for the block header. */
  startNumber: number;
  /** Displayed ending question number for the block header. */
  endNumber: number;
  items: AnswerSheetBlockItem<T>[];
}

/**
 * Splits questions into fixed-size blocks (default 10).
 * The final block contains only the remaining questions (e.g. 55 -> 5x10 + 1x5).
 */
export function chunkQuestionsIntoBlocks<T extends { position: number }>(
  questions: readonly T[],
  blockSize = ANSWER_SHEET_BLOCK_SIZE
): AnswerSheetBlock<T>[] {
  const safeSize = Math.max(1, Math.floor(blockSize));
  const blocks: AnswerSheetBlock<T>[] = [];

  for (let start = 0; start < questions.length; start += safeSize) {
    const slice = questions.slice(start, start + safeSize);
    if (slice.length === 0) continue;

    const items: AnswerSheetBlockItem<T>[] = slice.map((question, offset) => ({
      question,
      flatIndex: start + offset,
      indexInBlock: offset,
    }));

    blocks.push({
      blockIndex: blocks.length,
      // API answer-sheet unit positions and displayed numbers are sequential 1-based.
      startNumber: slice[0].position,
      endNumber: slice[slice.length - 1].position,
      items,
    });
  }

  return blocks;
}

/**
 * Converts a 0-based choice index into its 1-based Persian numeral label.
 * Supports arbitrary choice_count values (e.g. 2, 4, 5, 6, ...).
 */
export function getChoiceLabel(choiceIndex: number): string {
  const oneBased = String(choiceIndex + 1);
  return oneBased.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export type AnswerSheetKeyAction =
  | { type: 'select'; choiceIndex: number }
  | { type: 'clear' }
  | { type: 'move'; targetIndex: number };

/**
 * Interprets a keyboard event key on a focused question row.
 * - Digits 1..9 (Latin, Persian, Arabic-Indic) within choiceCount -> select choice
 * - Backspace / Delete -> clear current choice
 * - ArrowDown / ArrowUp -> move +1 / -1 question
 * - ArrowRight / ArrowLeft (LTR block order) -> jump to next / previous 10-question block
 */
export function parseAnswerSheetKey(
  key: string,
  choiceCount: number,
  flatIndex: number,
  totalQuestions: number,
  blockSize = ANSWER_SHEET_BLOCK_SIZE
): AnswerSheetKeyAction | null {
  if (totalQuestions <= 0) return null;

  if (key === 'Backspace' || key === 'Delete') {
    return { type: 'clear' };
  }

  if (key === 'ArrowDown') {
    return { type: 'move', targetIndex: Math.min(totalQuestions - 1, flatIndex + 1) };
  }
  if (key === 'ArrowUp') {
    return { type: 'move', targetIndex: Math.max(0, flatIndex - 1) };
  }
  // Blocks are laid out LTR (left-to-right). ArrowRight moves to the NEXT
  // block, ArrowRight at the block end jumps to the last question overall.
  if (key === 'ArrowLeft') {
    const prevIdx = flatIndex - blockSize;
    if (prevIdx >= 0) {
      return { type: 'move', targetIndex: prevIdx };
    }
    return null;
  }
  if (key === 'ArrowRight') {
    const nextIdx = flatIndex + blockSize;
    if (nextIdx < totalQuestions) {
      return { type: 'move', targetIndex: nextIdx };
    }
    const currentBlock = Math.floor(flatIndex / blockSize);
    const lastBlock = Math.floor((totalQuestions - 1) / blockSize);
    if (currentBlock < lastBlock) {
      return { type: 'move', targetIndex: totalQuestions - 1 };
    }
    return null;
  }

  const normalized = PERSIAN_DIGIT_MAP[key] ?? key;
  if (/^[1-9]$/.test(normalized)) {
    const idx = Number(normalized) - 1;
    if (idx >= 0 && idx < choiceCount) {
      return { type: 'select', choiceIndex: idx };
    }
  }

  return null;
}
