import {
  extractTehranTimeLatin,
  getTehranDateTimeParts,
  getTehranTodayIso,
  isDateOnlyString,
  toTehranGregorianIsoDate,
} from './tehran-time';

const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export function toJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    g_d_m[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm: number;
  let jd: number;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return [jy, jm, jd];
}

export function toGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const jy2 = jy - 979;
  const jm2 = jm - 1;
  const jd2 = jd - 1;

  let j_day_no = 365 * jy2 + Math.floor(jy2 / 33) * 8 + Math.floor(((jy2 % 33) + 3) / 4);
  for (let i = 0; i < jm2; i++) j_day_no += i < 6 ? 31 : 30;
  j_day_no += jd2;

  let g_day_no = j_day_no + 79;
  let gy = 1600 + 400 * Math.floor(g_day_no / 146097);
  g_day_no %= 146097;

  let leap = true;
  if (g_day_no >= 36525) {
    g_day_no--;
    gy += 100 * Math.floor(g_day_no / 36524);
    g_day_no %= 36524;
    if (g_day_no >= 365) g_day_no++;
    else leap = false;
  }

  gy += 4 * Math.floor(g_day_no / 1461);
  g_day_no %= 1461;

  if (g_day_no >= 366) {
    leap = false;
    g_day_no--;
    gy += Math.floor(g_day_no / 365);
    g_day_no %= 365;
  }

  const g_d_m = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (; gm < 12 && g_day_no >= g_d_m[gm]; gm++) {
    g_day_no -= g_d_m[gm];
  }

  return [gy, gm + 1, g_day_no + 1];
}

export function isJalaliLeap(jy: number): boolean {
  const breaks = [1, 5, 9, 13, 17, 22, 26, 30];
  return breaks.includes(jy % 33);
}

export function jalaliMonthDays(jm: number, jy: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeap(jy) ? 30 : 29;
}

function resolveGregorianYmdForJalali(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (!trimmed) return '';
  if (isDateOnlyString(trimmed)) {
    return trimmed;
  }
  const tehranIso = toTehranGregorianIsoDate(trimmed);
  if (tehranIso) {
    return tehranIso;
  }
  return trimmed.split(' ')[0].split('T')[0];
}

export function formatGregorianToJalali(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const clean = resolveGregorianYmdForJalali(dateStr);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  const [gy, gm, gd] = parts.map(Number);
  if (isNaN(gy) || isNaN(gm) || isNaN(gd)) return dateStr;
  const [jy, jm, jd] = toJalali(gy, gm, gd);
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export function formatJalaliLong(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const clean = resolveGregorianYmdForJalali(dateStr);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  const [gy, gm, gd] = parts.map(Number);
  if (isNaN(gy) || isNaN(gm) || isNaN(gd)) return dateStr;
  const [jy, jm, jd] = toJalali(gy, gm, gd);
  return `${jd} ${JALALI_MONTHS[jm - 1]} ${jy}`;
}

export function getTodayJalali(now: Date = new Date()): [number, number, number] {
  const { year, month, day } = getTehranDateTimeParts(now);
  return toJalali(year, month, day);
}

export function getJalaliMonths(): string[] {
  return [...JALALI_MONTHS];
}

export function jalaliToGregorianIso(jy: number, jm: number, jd: number): string {
  const [gy, gm, gd] = toGregorian(jy, jm, jd);
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export const JALALI_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
] as const;

export function getTodayGregorianIso(now: Date = new Date()): string {
  return getTehranTodayIso(now);
}

export interface FormatTehranTimeOptions {
  persianDigits?: boolean;
  includeSeconds?: boolean;
  fallback?: string;
}

/**
 * Formats a server timestamp (UTC naive or ISO with offset) or pure `HH:mm` time string
 * into `Asia/Tehran` clock time (`HH:mm` or `HH:mm:ss`).
 */
export function formatTehranTime(
  raw: string | Date | number | null | undefined,
  options: FormatTehranTimeOptions = {}
): string {
  const { persianDigits = true, includeSeconds = false, fallback = '—' } = options;
  const latin = extractTehranTimeLatin(raw, includeSeconds);
  if (!latin) return fallback;
  return persianDigits ? toPersianDigits(latin) : latin;
}

export interface FormatTehranJalaliDateTimeOptions {
  persianDigits?: boolean;
  longDate?: boolean;
  separator?: string;
  includeSeconds?: boolean;
  fallback?: string;
}

/**
 * Formats a server timestamp or date into Jalali date (+ Tehran clock time if present).
 */
export function formatTehranJalaliDateTime(
  raw: string | Date | number | null | undefined,
  options: FormatTehranJalaliDateTimeOptions = {}
): string {
  const {
    persianDigits = false,
    longDate = false,
    separator = ' - ',
    includeSeconds = false,
    fallback = '-',
  } = options;

  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string' && !raw.trim()) return fallback;

  const tehranDateIso = toTehranGregorianIsoDate(raw);
  if (!tehranDateIso) return fallback;

  const dateLabel = longDate
    ? formatJalaliLong(tehranDateIso)
    : formatGregorianToJalali(tehranDateIso);
  if (!dateLabel || dateLabel === '-') return fallback;

  const timeLatin = extractTehranTimeLatin(raw, includeSeconds);
  const combined = timeLatin ? `${dateLabel}${separator}${timeLatin}` : dateLabel;
  return persianDigits ? toPersianDigits(combined) : combined;
}

/**
 * Splits a server timestamp or date into separate Jalali `dateLabel` and Tehran `timeLabel`
 * (Persian digits by default).
 */
export function splitTehranJalaliDateTime(
  raw: string | Date | number | null | undefined,
  options: { persianDigits?: boolean; fallback?: string } = {}
): { dateLabel: string; timeLabel: string } {
  const { persianDigits = true, fallback = '—' } = options;
  if (raw === null || raw === undefined) {
    return { dateLabel: fallback, timeLabel: fallback };
  }
  if (typeof raw === 'string' && !raw.trim()) {
    return { dateLabel: fallback, timeLabel: fallback };
  }

  const tehranDateIso = toTehranGregorianIsoDate(raw);
  const rawDateLabel = tehranDateIso ? formatGregorianToJalali(tehranDateIso) : '';
  const dateLabel =
    rawDateLabel && rawDateLabel !== '-'
      ? persianDigits
        ? toPersianDigits(rawDateLabel)
        : rawDateLabel
      : fallback;

  const timeLatin = extractTehranTimeLatin(raw, false);
  const timeLabel = timeLatin
    ? persianDigits
      ? toPersianDigits(timeLatin)
      : timeLatin
    : fallback;

  return { dateLabel, timeLabel };
}

export function toPersianDigits(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(val).replace(/\d/g, (d) => persian[Number(d)] || d);
}

export function toEnglishDigits(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10));
}

export function normalizeIntegerInput(
  val: string | number | null | undefined,
  maxLength?: number
): string {
  const digits = toEnglishDigits(val).replace(/[^\d]/g, '');
  if (maxLength && maxLength > 0) {
    return digits.slice(0, maxLength);
  }
  return digits;
}

export function parseStrictInteger(val: string | number | null | undefined): number | null {
  const cleaned = toEnglishDigits(val).trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isSafeInteger(num) ? num : null;
}
