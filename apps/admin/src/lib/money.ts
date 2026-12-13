export {
  formatMoneyInputDisplay,
  formatToman,
  parseMoneyInput,
} from '@famo/ui';

export type TuitionSettlement = 'paid' | 'partial' | 'unpaid' | 'exempt';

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
