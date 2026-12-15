export const TEHRAN_TIMEZONE = 'Asia/Tehran';
/** Iran abolished DST permanently in 2022; Asia/Tehran is fixed UTC+03:30 (+210 min). */
export const TEHRAN_OFFSET_MINUTES = 210;
export const TEHRAN_OFFSET_ISO = '+03:30';

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_ONLY_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const NAIVE_DATETIME_RE =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?$/;
const EXPLICIT_TZ_DATETIME_RE =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)\s*([zZ]|[+-]\d{2}:?\d{2})$/;

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface TehranDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** JS weekday: 0=Sun, 1=Mon, ..., 4=Thu, 5=Fri, 6=Sat */
  weekday: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isDateOnlyString(value: unknown): boolean {
  return typeof value === 'string' && DATE_ONLY_RE.test(value.trim());
}

export function isTimeOnlyString(value: unknown): boolean {
  return typeof value === 'string' && TIME_ONLY_RE.test(value.trim());
}

/**
 * Parses a server timestamp (ISO-8601 with offset/Z, or MySQL naive UTC string
 * like `"2026-12-15 18:07:31"`) into an exact `Date` instant.
 *
 * - Naive SQL/ISO strings without a timezone suffix are treated as **UTC** (`Z`).
 * - Strings with an explicit offset (`Z`, `+03:30`, `+00:00`, etc.) honor that offset
 *   without double-shifting.
 * - Pure date (`"2026-12-15"`) or pure time (`"14:30"`) strings return `null` because
 *   they are calendar values, not UTC instants.
 */
export function parseServerTimestamp(
  raw: string | Date | number | null | undefined
): Date | null {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  if (DATE_ONLY_RE.test(trimmed) || TIME_ONLY_RE.test(trimmed)) {
    return null;
  }

  const explicitMatch = trimmed.match(EXPLICIT_TZ_DATETIME_RE);
  if (explicitMatch) {
    const [, datePart, timePart, tzRaw] = explicitMatch;
    const tzNormalized =
      tzRaw === 'z' || tzRaw === 'Z'
        ? 'Z'
        : /^[+-]\d{4}$/.test(tzRaw)
          ? `${tzRaw.slice(0, 3)}:${tzRaw.slice(3)}`
          : tzRaw;
    const d = new Date(`${datePart}T${timePart}${tzNormalized}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const naiveMatch = trimmed.match(NAIVE_DATETIME_RE);
  if (naiveMatch) {
    const [, datePart, hmPart, secPart, fracPart] = naiveMatch;
    const seconds = secPart ?? '00';
    const ms = fracPart ? `.${fracPart.slice(0, 3).padEnd(3, '0')}` : '';
    const d = new Date(`${datePart}T${hmPart}:${seconds}${ms}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Extracts calendar & clock parts of a `Date` in `Asia/Tehran` timezone,
 * completely independent of the browser or server local timezone.
 */
export function getTehranDateTimeParts(date: Date): TehranDateTimeParts {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TEHRAN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    }).formatToParts(date);

    const get = (type: Intl.DateTimeFormatPartTypes): string | undefined =>
      parts.find((p) => p.type === type)?.value;

    const year = Number(get('year'));
    const month = Number(get('month'));
    const day = Number(get('day'));
    const rawHour = Number(get('hour'));
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(get('minute'));
    const second = Number(get('second'));
    const weekdayShort = get('weekday') ?? '';
    const weekday = weekdayShort in WEEKDAY_MAP ? WEEKDAY_MAP[weekdayShort] : -1;

    if (
      Number.isFinite(year) &&
      Number.isFinite(month) &&
      Number.isFinite(day) &&
      Number.isFinite(hour) &&
      Number.isFinite(minute) &&
      Number.isFinite(second) &&
      weekday >= 0
    ) {
      return { year, month, day, hour, minute, second, weekday };
    }
  } catch {
    // Fallback to fixed +03:30 UTC offset math below
  }

  const shifted = new Date(date.getTime() + TEHRAN_OFFSET_MINUTES * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: shifted.getUTCDay(),
  };
}

/** Returns Gregorian `YYYY-MM-DD` for `now` in `Asia/Tehran`. */
export function getTehranTodayIso(now: Date = new Date()): string {
  const { year, month, day } = getTehranDateTimeParts(now);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Returns JS weekday (`0=Sun..6=Sat`) for `now` in `Asia/Tehran`. */
export function getTehranWeekday(now: Date = new Date()): number {
  return getTehranDateTimeParts(now).weekday;
}

/** Returns `HH:mm` or `HH:mm:ss` for `now` in `Asia/Tehran` (Latin digits). */
export function getTehranNowTime(includeSeconds = false, now: Date = new Date()): string {
  const { hour, minute, second } = getTehranDateTimeParts(now);
  return includeSeconds
    ? `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
    : `${pad2(hour)}:${pad2(minute)}`;
}

/** Returns an ISO-8601 timestamp string with explicit Tehran offset (`YYYY-MM-DDTHH:mm:ss+03:30`). */
export function getTehranIsoWithOffset(now: Date = new Date()): string {
  const { year, month, day, hour, minute, second } = getTehranDateTimeParts(now);
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${TEHRAN_OFFSET_ISO}`;
}

/**
 * Converts a server date or timestamp into its Gregorian `YYYY-MM-DD` date in `Asia/Tehran`.
 *
 * - Pure `DATE` strings (`"2026-12-15"`) are returned unchanged (no timezone shift).
 * - Timestamps (`"2026-12-15 21:00:00"`, `"2026-12-15T21:00:00Z"`, etc.) are converted to
 *   `Asia/Tehran` first so `20:30–23:59 UTC` properly maps to the next Tehran calendar day.
 */
export function toTehranGregorianIsoDate(
  raw: string | Date | number | null | undefined
): string {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? '' : getTehranTodayIso(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (DATE_ONLY_RE.test(trimmed)) {
      return trimmed;
    }
  }
  const parsed = parseServerTimestamp(raw);
  if (!parsed) return '';
  return getTehranTodayIso(parsed);
}

/**
 * Extracts `HH:mm` (or `HH:mm:ss`) in `Asia/Tehran` (Latin digits), or `null` if no time component exists.
 * Pure time-only strings (`"14:30"`, `"09:00:00"`) are preserved without timezone shifting.
 */
export function extractTehranTimeLatin(
  raw: string | Date | number | null | undefined,
  includeSeconds = false
): string | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || DATE_ONLY_RE.test(trimmed)) return null;

    const timeOnly = trimmed.match(TIME_ONLY_RE);
    if (timeOnly) {
      const hh = pad2(Number(timeOnly[1]));
      const mm = timeOnly[2];
      const ss = timeOnly[3] ?? '00';
      return includeSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
    }
  }

  const parsed = parseServerTimestamp(raw);
  if (!parsed) return null;

  const { hour, minute, second } = getTehranDateTimeParts(parsed);
  return includeSeconds
    ? `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
    : `${pad2(hour)}:${pad2(minute)}`;
}
