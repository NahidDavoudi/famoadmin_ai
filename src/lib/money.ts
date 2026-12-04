import { toEnglishDigits, toPersianDigits } from './jalali';

export type TuitionSettlement = 'paid' | 'partial' | 'unpaid' | 'exempt';

const PERSIAN_THOUSANDS_SEP = '٬';

function formatGroupedDigits(absInt: number): string {
  const digits = String(Math.trunc(Math.abs(absInt)));
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, PERSIAN_THOUSANDS_SEP);
  return toPersianDigits(grouped);
}

/**
 * Formats an integer Toman amount with Persian digits and thousands separator,
 * optionally appending `تومان`.
 */
export function formatToman(
  value: number | null | undefined,
  options: { showUnit?: boolean; signed?: boolean } = {}
): string {
  const { showUnit = true, signed = false } = options;
  const num =
    typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 0;

  const grouped = formatGroupedDigits(num);
  const signPrefix = num < 0 ? '−' : signed && num > 0 ? '+' : '';
  const body = `${signPrefix}${grouped}`;
  return showUnit ? `${body} تومان` : body;
}

/**
 * Formats an integer for live input display (Persian digits + thousands separator, no unit).
 * Returns empty string for null/undefined/NaN.
 */
export function formatMoneyInputDisplay(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  const intVal = Math.trunc(value);
  const signPrefix = intVal < 0 ? '-' : '';
  return `${signPrefix}${formatGroupedDigits(intVal)}`;
}

/**
 * Parses user-typed money string into a safe integer (Toman) or null.
 * Accepts Persian (۰-۹), Arabic-Indic (٠-٩), full-width, and ASCII digits,
 * plus Persian/Arabic/English thousands separators (`٬`, `,`, `،`, spaces, `_`, `\u200c`),
 * and optional `تومان` suffix. Rejects decimals or arbitrary letters.
 */
export function parseMoneyInput(
  raw: string | number | null | undefined,
  options: { allowNegative?: boolean } = {}
): number | null {
  const { allowNegative = false } = options;
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) return null;
    if (!allowNegative && raw < 0) return null;
    return Number.isSafeInteger(raw) ? raw : null;
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  // Normalize digits and strip directional/format marks, separators, and optional "تومان"
  let normalized = toEnglishDigits(trimmed)
    .replace(/تومان/g, '')
    .replace(/[\u066C,\u060C\s_\u200c\u200d\u00a0]/g, '');

  // Normalize Unicode minus sign
  normalized = normalized.replace(/[\u2212\u2013\u2014]/g, '-');

  if (!normalized || normalized === '-') return null;

  const pattern = allowNegative ? /^-?\d+$/ : /^\d+$/;
  if (!pattern.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }
  return parsed === 0 ? 0 : parsed;
}

/**
 * Computes remaining tuition amount: amount - paid_total (always integer).
 */
export function computeTuitionRemaining(amount: number, paidTotal: number): number {
  const a = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const p = Number.isFinite(paidTotal) ? Math.trunc(paidTotal) : 0;
  return a - p;
}

/**
 * Derives settlement status strictly per API contract:
 * - amount === 0 -> "exempt"
 * - remaining <= 0 -> "paid"
 * - paid_total > 0 -> "partial"
 * - otherwise -> "unpaid"
 */
export function computeTuitionSettlement(amount: number, paidTotal: number): TuitionSettlement {
  const a = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const p = Number.isFinite(paidTotal) ? Math.trunc(paidTotal) : 0;
  if (a === 0) return 'exempt';
  const remaining = a - p;
  if (remaining <= 0) return 'paid';
  if (p > 0) return 'partial';
  return 'unpaid';
}

/**
 * Checks whether a term is overdue: due_date < todayIso && remaining > 0.
 */
export function isTuitionTermOverdue(
  dueDate: string | null | undefined,
  remaining: number,
  todayIso: string
): boolean {
  if (!dueDate || remaining <= 0) return false;
  const cleanDue = String(dueDate).trim().split(' ')[0].split('T')[0];
  const cleanToday = String(todayIso).trim().split(' ')[0].split('T')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDue) || !/^\d{4}-\d{2}-\d{2}$/.test(cleanToday)) {
    return false;
  }
  return cleanDue < cleanToday;
}

/**
 * Adds `days` to a Gregorian ISO date (YYYY-MM-DD) using UTC arithmetic.
 */
export function addDaysToGregorianIso(isoDate: string, days: number): string {
  const clean = String(isoDate || '').trim().split(' ')[0].split('T')[0];
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return clean;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 28-day tuition term rule: end_date = start_date + 27 days.
 */
export function computeTuitionTermEndDate(startDate: string): string {
  return addDaysToGregorianIso(startDate, 27);
}

/**
 * Next term starts the day after previous term ends: start = prev_end + 1 day.
 */
export function computeNextTuitionTermStartDate(prevEndDate: string): string {
  return addDaysToGregorianIso(prevEndDate, 1);
}
