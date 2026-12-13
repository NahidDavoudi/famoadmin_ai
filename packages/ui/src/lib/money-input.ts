import { toEnglishDigits, toPersianDigits } from './jalali';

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

  let normalized = toEnglishDigits(trimmed)
    .replace(/تومان/g, '')
    .replace(/[\u066C,\u060C\s_\u200c\u200d\u00a0]/g, '');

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
