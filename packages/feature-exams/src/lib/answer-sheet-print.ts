import type { AnswerSheetPrintQuestion } from '@famo/feature-core';

export type PrintBubbleMark = 'empty' | 'correct' | 'wrong' | 'correct_key';

export interface PrintSheetLayoutSpec {
  columns: number;
  rowsPerColumn: number;
  rowHeightMm: number;
  bubbleSizeMm: number;
  fontSizePt: number;
  estimatedGridHeightMm: number;
}

/**
 * Computes an ink-saving single-A4-page grid layout for up to 200+ questions.
 * Usable A4 portrait height with 10mm top/bottom margins ≈ 277mm; header (~18mm)
 * + legend (~11mm) leave ~248mm for the question grid.
 */
export function computePrintSheetLayout(questionCount: number): PrintSheetLayoutSpec {
  const n = Math.max(0, Math.floor(questionCount));
  if (n <= 80) {
    const columns = 4;
    const rowsPerColumn = Math.max(1, Math.ceil(n / columns));
    const rowHeightMm = rowsPerColumn <= 15 ? 10 : 8.5;
    return {
      columns,
      rowsPerColumn,
      rowHeightMm,
      bubbleSizeMm: 4.8,
      fontSizePt: 8.5,
      estimatedGridHeightMm: rowsPerColumn * rowHeightMm,
    };
  }
  if (n <= 120) {
    const columns = 5;
    const rowsPerColumn = Math.ceil(n / columns);
    const rowHeightMm = 7.8;
    return {
      columns,
      rowsPerColumn,
      rowHeightMm,
      bubbleSizeMm: 4.2,
      fontSizePt: 7.5,
      estimatedGridHeightMm: rowsPerColumn * rowHeightMm,
    };
  }
  if (n <= 160) {
    const columns = 5;
    const rowsPerColumn = Math.ceil(n / columns);
    const rowHeightMm = 6.6;
    return {
      columns,
      rowsPerColumn,
      rowHeightMm,
      bubbleSizeMm: 3.8,
      fontSizePt: 7,
      estimatedGridHeightMm: rowsPerColumn * rowHeightMm,
    };
  }
  // 161..200+ questions: 5 columns x up to 40+ rows, guaranteed <= 240mm for 200 Qs.
  const columns = n > 200 ? 6 : 5;
  const rowsPerColumn = Math.ceil(n / columns);
  const rowHeightMm = Math.min(5.7, Math.floor((235 / Math.max(1, rowsPerColumn)) * 10) / 10);
  return {
    columns,
    rowsPerColumn,
    rowHeightMm,
    bubbleSizeMm: rowHeightMm >= 5.2 ? 3.5 : 3.1,
    fontSizePt: rowHeightMm >= 5.2 ? 6.5 : 6,
    estimatedGridHeightMm: rowsPerColumn * rowHeightMm,
  };
}

/**
 * Small status mark printed next to the question number:
 * - correct  -> '✓'
 * - wrong    -> '✗'
 * - excluded / no_key -> '—'
 * - blank    -> '' (blank questions carry NO mark at all)
 */
export function getQuestionNumberMark(q: Pick<AnswerSheetPrintQuestion, 'outcome' | 'excluded'>): string {
  if (q.excluded || q.outcome === 'excluded' || q.outcome === 'no_key') {
    return '—';
  }
  if (q.outcome === 'correct') return '✓';
  if (q.outcome === 'wrong') return '✗';
  return '';
}

/**
 * Mark rendered inside a single option box/circle (100% ink-saving, no solid fills):
 * - correct question: chosen option -> 'correct' (✓)
 * - wrong question: chosen option -> 'wrong' (✗), correct key option -> 'correct_key' (○)
 * - blank / excluded / no_key: all options remain 'empty'
 */
export function getBubbleMark(
  q: Pick<AnswerSheetPrintQuestion, 'choice' | 'correct' | 'outcome' | 'excluded'>,
  optionIndex: number
): PrintBubbleMark {
  if (q.excluded || q.outcome === 'excluded' || q.outcome === 'no_key' || q.outcome === 'blank') {
    return 'empty';
  }
  if (q.outcome === 'correct') {
    return q.choice === optionIndex ? 'correct' : 'empty';
  }
  if (q.outcome === 'wrong') {
    if (q.choice === optionIndex) return 'wrong';
    if (q.correct === optionIndex) return 'correct_key';
    return 'empty';
  }
  return 'empty';
}

/**
 * Splits questions column-major (Q1..Qk in column 1, Qk+1..Q2k in column 2, ...)
 * matching traditional Iranian Konkur optical answer sheets.
 */
export function splitQuestionsIntoColumns<T>(items: readonly T[], columns: number): T[][] {
  const safeCols = Math.max(1, Math.floor(columns));
  const perCol = Math.ceil(items.length / safeCols);
  const result: T[][] = [];
  for (let c = 0; c < safeCols; c++) {
    const start = c * perCol;
    if (start >= items.length) break;
    result.push(items.slice(start, start + perCol));
  }
  return result;
}
