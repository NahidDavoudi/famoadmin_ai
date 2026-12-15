import { isApiError } from '@famo/api-client';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';

export type ReferralStatus =
  | 'referred'
  | 'in_progress'
  | 'completed'
  | 'no_show'
  | 'cancelled';

export type VisibleReferralStatus = Exclude<ReferralStatus, 'cancelled'>;

export type TeacherTutoringStatus = 'ready' | 'break' | 'absent';

export type CheckinMethod = 'qr' | 'manual';

export interface TeacherDailySessionInfo {
  id: number;
  session_date: string;
  status: 'open' | 'closed';
  template_name: string | null;
}

export interface TeacherClassroom {
  classroom_id: number;
  name: string;
  field: string | null;
  sort_order: number;
  instructor_id: number | null;
}

export interface TeacherReferralItem {
  id: number;
  student_id: number;
  student_name: string;
  grade: number | null;
  field: string | null;
  classroom_id: number;
  classroom_name: string;
  instructor_id: number | null;
  status: VisibleReferralStatus;
  report_card_ready: boolean;
  referred_at: string | null;
  started_at: string | null;
  ended_at: string | null;
}

export interface TeacherClassroomSection {
  classroom: TeacherClassroom;
  referrals: TeacherReferralItem[];
}

export interface TeacherCheckinState {
  checked_in: boolean;
  method: CheckinMethod | null;
  checked_in_at: string | null;
}

export interface TeacherReferralsSnapshot {
  session: TeacherDailySessionInfo | null;
  sections: TeacherClassroomSection[];
  checkin: TeacherCheckinState | null;
  instructor_id: number | null;
  tutoring_status: TeacherTutoringStatus | null;
  server_time: string | null;
}

export interface ReferralStatusViewModel {
  status: VisibleReferralStatus;
  label: string;
  icon: 'clock' | 'play' | 'check' | 'x';
  badgeClass: string;
  textClass: string;
}

export interface ParsedCheckinParams {
  /** True if any check-in query parameter was present in the URL. */
  hasParams: boolean;
  /** True if both a positive daily_session_id and a non-empty token were extracted. */
  valid: boolean;
  daily_session_id: number | null;
  token: string | null;
  /** URL with all sensitive check-in query parameters stripped. */
  cleanUrl: string;
  /** True if history.replaceState was invoked to scrub the URL. */
  scrubbed: boolean;
}

export type CheckinOutcomeKind =
  | 'success'
  | 'already_checked_in'
  | 'expired'
  | 'invalid_token'
  | 'not_found_or_forbidden'
  | 'session_closed'
  | 'invalid_params'
  | 'error';

export interface CheckinOutcome {
  kind: CheckinOutcomeKind;
  title: string;
  message: string;
  checked_in_at: string | null;
  method: CheckinMethod | null;
}

export type CheckinLogReason =
  | 'checked_in'
  | 'already_checked_in'
  | 'expired'
  | 'invalid_token'
  | 'not_found_or_forbidden'
  | 'session_closed'
  | 'invalid_params'
  | 'offline'
  | 'network_error'
  | 'server_error';

export interface CheckinAuditLogEntry {
  event: 'teacher_checkin_succeeded' | 'teacher_checkin_rejected';
  reason: CheckinLogReason;
  daily_session_id: number | null;
  http_status: number | null;
  timestamp: string;
}

export interface ReferralActionErrorResult {
  isConflict: boolean;
  isForbidden: boolean;
  isOffline: boolean;
  shouldRefresh: boolean;
  message: string;
}

export interface TutoringStatusOption {
  value: TeacherTutoringStatus;
  label: string;
  description: string;
}

export const TUTORING_STATUS_OPTIONS: readonly TutoringStatusOption[] = [
  { value: 'ready', label: 'آماده', description: 'آماده پذیرش دانش‌آموز' },
  { value: 'break', label: 'استراحت', description: 'در زمان استراحت کوتاه' },
  { value: 'absent', label: 'غایب', description: 'عدم حضور در کلاس' },
];

const CHECKIN_QUERY_KEYS = [
  'session',
  'token',
  't',
  'daily_session_id',
  'session_id',
  'sid',
  's',
  'qr',
  'payload',
] as const;

const TODAY_CHECKIN_STORAGE_KEY = 'famo_teacher_checkin_status_v1';

const GRADE_LABELS: Record<number, string> = {
  10: 'دهم',
  11: 'یازدهم',
  12: 'دوازدهم',
  13: 'پشت‌کنکور',
};

function safeNum(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function safeNullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function safeStr(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return fallback;
}

function safeBool(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
  }
  return fallback;
}

function extractArray(value: unknown, nestedKeys: string[] = ['items', 'data']): unknown[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of nestedKeys) {
      if (Array.isArray(obj[key])) return obj[key] as unknown[];
    }
  }
  return [];
}

/** Returns today's date in Iran timezone (`Asia/Tehran`) as YYYY-MM-DD. */
export function getIranTodayIso(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return now.toISOString().slice(0, 10);
}

/** Formats an ISO timestamp as HH:mm in Iran time using Persian digits. */
export function formatIranTime(iso?: string | null): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (!trimmed) return '—';
  const parsed = new Date(trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) {
    const match = trimmed.match(/(\d{2}:\d{2})/);
    return match ? toPersianDigits(match[1]) : toPersianDigits(trimmed);
  }
  try {
    const formatted = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
    return toPersianDigits(formatted);
  } catch {
    return toPersianDigits(
      `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`
    );
  }
}

export function formatJalaliDateLabel(isoDate?: string | null): string {
  if (!isoDate) return '';
  return toPersianDigits(formatGregorianToJalali(isoDate.slice(0, 10)));
}

export function formatGradeLabel(grade: number | null): string {
  if (grade === null) return '';
  return GRADE_LABELS[grade] ? `پایه ${GRADE_LABELS[grade]}` : `پایه ${toPersianDigits(grade)}`;
}

export function normalizeTutoringStatus(raw: unknown): TeacherTutoringStatus | null {
  const s = safeStr(raw).toLowerCase();
  if (s === 'ready' || s === 'break' || s === 'absent') return s;
  return null;
}

export function normalizeReferralStatus(raw: unknown): ReferralStatus {
  const s = safeStr(raw).toLowerCase();
  if (
    s === 'referred' ||
    s === 'in_progress' ||
    s === 'completed' ||
    s === 'no_show' ||
    s === 'cancelled'
  ) {
    return s;
  }
  return 'referred';
}

function normalizeCheckinMethod(raw: unknown): CheckinMethod | null {
  const s = safeStr(raw).toLowerCase();
  if (s === 'qr') return 'qr';
  if (s === 'manual') return 'manual';
  return null;
}

function normalizeDailySession(raw: Record<string, unknown>): TeacherDailySessionInfo | null {
  const candidate =
    raw.daily_session && typeof raw.daily_session === 'object'
      ? (raw.daily_session as Record<string, unknown>)
      : raw.session && typeof raw.session === 'object'
        ? (raw.session as Record<string, unknown>)
        : null;

  if (!candidate) return null;
  const id = safeNum(candidate.id ?? candidate.daily_session_id, 0);
  if (id <= 0) return null;

  return {
    id,
    session_date: safeStr(candidate.session_date ?? candidate.date, getIranTodayIso()),
    status: safeStr(candidate.status).toLowerCase() === 'closed' ? 'closed' : 'open',
    template_name: safeStr(candidate.template_name ?? '') || null,
  };
}

function normalizeCheckinState(raw: Record<string, unknown>): TeacherCheckinState | null {
  const obj =
    raw.checkin && typeof raw.checkin === 'object'
      ? (raw.checkin as Record<string, unknown>)
      : raw.teacher_checkin && typeof raw.teacher_checkin === 'object'
        ? (raw.teacher_checkin as Record<string, unknown>)
        : null;

  if (obj) {
    const checkedInAt = safeStr(obj.checked_in_at ?? obj.created_at ?? '') || null;
    const method = normalizeCheckinMethod(obj.method);
    const explicit =
      obj.checked_in !== undefined
        ? safeBool(obj.checked_in)
        : Boolean(checkedInAt || method || safeNum(obj.id, 0) > 0);
    return {
      checked_in: explicit,
      method,
      checked_in_at: checkedInAt,
    };
  }

  if (raw.checked_in !== undefined || raw.is_checked_in !== undefined) {
    const checkedIn = safeBool(raw.checked_in ?? raw.is_checked_in, false);
    return {
      checked_in: checkedIn,
      method: normalizeCheckinMethod(raw.checkin_method ?? raw.method),
      checked_in_at: safeStr(raw.checked_in_at ?? '') || null,
    };
  }

  if (raw.checkin === null || raw.teacher_checkin === null) {
    return { checked_in: false, method: null, checked_in_at: null };
  }

  return null;
}

function normalizeClassroom(raw: Record<string, unknown>): TeacherClassroom | null {
  const id = safeNum(raw.classroom_id ?? raw.id, 0);
  if (id <= 0) return null;
  const instructorObj =
    raw.instructor && typeof raw.instructor === 'object'
      ? (raw.instructor as Record<string, unknown>)
      : null;

  return {
    classroom_id: id,
    name: safeStr(raw.name ?? raw.classroom_name ?? raw.title, `کلاس ${toPersianDigits(id)}`),
    field: safeStr(raw.field ?? '') || null,
    sort_order: safeNum(raw.sort_order, 0),
    instructor_id: safeNullableNum(raw.instructor_id ?? instructorObj?.id),
  };
}

function normalizeReferralItem(
  raw: Record<string, unknown>,
  fallbackClassroom?: TeacherClassroom
): TeacherReferralItem | null {
  const id = safeNum(raw.id ?? raw.referral_id, 0);
  const studentObj =
    raw.student && typeof raw.student === 'object'
      ? (raw.student as Record<string, unknown>)
      : null;
  const classroomObj =
    raw.classroom && typeof raw.classroom === 'object'
      ? (raw.classroom as Record<string, unknown>)
      : null;

  const studentId = safeNum(raw.student_id ?? studentObj?.id ?? studentObj?.student_id, 0);
  const classroomId = safeNum(
    raw.classroom_id ?? classroomObj?.classroom_id ?? classroomObj?.id ?? fallbackClassroom?.classroom_id,
    0
  );

  if (id <= 0 || studentId <= 0 || classroomId <= 0) return null;

  const status = normalizeReferralStatus(raw.status);
  if (status === 'cancelled') return null;

  const studentName =
    safeStr(
      raw.student_name ??
        studentObj?.name ??
        studentObj?.full_name ??
        raw.full_name ??
        raw.name
    ) || `دانش‌آموز ${toPersianDigits(studentId)}`;

  const classroomName =
    safeStr(
      raw.classroom_name ??
        classroomObj?.name ??
        classroomObj?.title ??
        fallbackClassroom?.name
    ) || `کلاس ${toPersianDigits(classroomId)}`;

  return {
    id,
    student_id: studentId,
    student_name: studentName,
    grade: safeNullableNum(raw.grade ?? studentObj?.grade),
    field: safeStr(raw.field ?? studentObj?.field ?? fallbackClassroom?.field ?? '') || null,
    classroom_id: classroomId,
    classroom_name: classroomName,
    instructor_id: safeNullableNum(
      raw.instructor_id ?? classroomObj?.instructor_id ?? fallbackClassroom?.instructor_id
    ),
    status,
    report_card_ready: safeBool(
      raw.report_card_ready ?? studentObj?.report_card_ready ?? raw.has_report_card,
      false
    ),
    referred_at: safeStr(raw.referred_at ?? raw.created_at ?? '') || null,
    started_at: safeStr(raw.started_at ?? '') || null,
    ended_at: safeStr(raw.ended_at ?? raw.completed_at ?? '') || null,
  };
}

const STATUS_SORT_PRIORITY: Record<VisibleReferralStatus, number> = {
  in_progress: 0,
  referred: 1,
  completed: 2,
  no_show: 3,
};

function compareReferrals(a: TeacherReferralItem, b: TeacherReferralItem): number {
  const prioDiff = STATUS_SORT_PRIORITY[a.status] - STATUS_SORT_PRIORITY[b.status];
  if (prioDiff !== 0) return prioDiff;
  const timeA = a.referred_at ? Date.parse(a.referred_at) : 0;
  const timeB = b.referred_at ? Date.parse(b.referred_at) : 0;
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
    return timeA - timeB;
  }
  return a.id - b.id;
}

export interface NormalizeTeacherReferralsOptions {
  /** Optional explicit list of classroom IDs owned by the authenticated teacher. */
  allowedClassroomIds?: readonly number[] | null;
  /** Optional authenticated instructor ID for strict client-side isolation. */
  currentInstructorId?: number | null;
}

/**
 * Normalizes `GET /api/v1/teacher/referrals` into per-classroom sections and
 * enforces strict classroom & instructor scoping so students from other classrooms
 * are never displayed.
 */
export function normalizeTeacherReferralsResponse(
  raw: unknown,
  options: NormalizeTeacherReferralsOptions = {}
): TeacherReferralsSnapshot {
  if (!raw || typeof raw !== 'object') {
    return {
      session: null,
      sections: [],
      checkin: null,
      instructor_id: options.currentInstructorId ?? null,
      tutoring_status: null,
      server_time: null,
    };
  }

  const obj = Array.isArray(raw) ? { referrals: raw } : (raw as Record<string, unknown>);
  const session = normalizeDailySession(obj);
  const checkin = normalizeCheckinState(obj);

  const instructorObj =
    obj.instructor && typeof obj.instructor === 'object'
      ? (obj.instructor as Record<string, unknown>)
      : null;
  const effectiveInstructorId =
    options.currentInstructorId ?? safeNullableNum(obj.instructor_id ?? instructorObj?.id);

  const statusObj =
    obj.tutoring_status && typeof obj.tutoring_status === 'object'
      ? (obj.tutoring_status as Record<string, unknown>)
      : obj.status && typeof obj.status === 'object'
        ? (obj.status as Record<string, unknown>)
        : null;
  const tutoringStatus = normalizeTutoringStatus(
    statusObj?.status ?? obj.tutoring_status ?? (typeof obj.teacher_status === 'string' ? obj.teacher_status : null)
  );

  const explicitAllowedSet =
    options.allowedClassroomIds && options.allowedClassroomIds.length > 0
      ? new Set(options.allowedClassroomIds.filter((id) => Number.isFinite(id) && id > 0))
      : null;

  const classroomsById = new Map<number, TeacherClassroom>();
  const referralsById = new Map<number, TeacherReferralItem>();

  const rawClassrooms = extractArray(obj.classrooms, ['items', 'classrooms']);
  const hasServerClassroomsList = Array.isArray(obj.classrooms) || rawClassrooms.length > 0;

  for (const entry of rawClassrooms) {
    if (!entry || typeof entry !== 'object') continue;
    const rawCls = entry as Record<string, unknown>;
    const classroom = normalizeClassroom(rawCls);
    if (!classroom) continue;

    // Enforce strict instructor & classroom ownership
    if (
      effectiveInstructorId !== null &&
      classroom.instructor_id !== null &&
      classroom.instructor_id !== effectiveInstructorId
    ) {
      continue;
    }
    if (explicitAllowedSet && !explicitAllowedSet.has(classroom.classroom_id)) {
      continue;
    }

    classroomsById.set(classroom.classroom_id, classroom);

    // Support nested `classrooms[].referrals` shape
    if (Array.isArray(rawCls.referrals)) {
      for (const rawNested of rawCls.referrals) {
        if (!rawNested || typeof rawNested !== 'object') continue;
        const item = normalizeReferralItem(rawNested as Record<string, unknown>, classroom);
        if (!item) continue;
        if (item.classroom_id !== classroom.classroom_id) continue;
        if (
          effectiveInstructorId !== null &&
          item.instructor_id !== null &&
          item.instructor_id !== effectiveInstructorId
        ) {
          continue;
        }
        referralsById.set(item.id, item);
      }
    }
  }

  const rawReferrals = extractArray(obj.referrals ?? obj.items, ['items', 'referrals']);
  for (const entry of rawReferrals) {
    if (!entry || typeof entry !== 'object') continue;
    const rawRef = entry as Record<string, unknown>;
    const tempClassroomId = safeNum(
      rawRef.classroom_id ??
        (rawRef.classroom && typeof rawRef.classroom === 'object'
          ? (rawRef.classroom as Record<string, unknown>).classroom_id ??
            (rawRef.classroom as Record<string, unknown>).id
          : 0),
      0
    );

    const existingClassroom = classroomsById.get(tempClassroomId);
    const item = normalizeReferralItem(rawRef, existingClassroom);
    if (!item) continue;

    // Strict defense-in-depth isolation:
    // 1. If the referral belongs to a foreign instructor, always drop it.
    if (
      effectiveInstructorId !== null &&
      item.instructor_id !== null &&
      item.instructor_id !== effectiveInstructorId
    ) {
      continue;
    }

    // 2. If explicit allowed classrooms are specified, strictly enforce membership.
    if (explicitAllowedSet && !explicitAllowedSet.has(item.classroom_id)) {
      continue;
    }

    // 3. If the server provided the teacher's `classrooms` list, reject referrals from any other classroom.
    if (hasServerClassroomsList && !classroomsById.has(item.classroom_id)) {
      continue;
    }

    if (!classroomsById.has(item.classroom_id)) {
      classroomsById.set(item.classroom_id, {
        classroom_id: item.classroom_id,
        name: item.classroom_name,
        field: item.field,
        sort_order: 0,
        instructor_id: item.instructor_id,
      });
    }

    referralsById.set(item.id, item);
  }

  const sortedClassrooms = Array.from(classroomsById.values()).sort(
    (a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id
  );

  const grouped = new Map<number, TeacherReferralItem[]>();
  for (const cls of sortedClassrooms) {
    grouped.set(cls.classroom_id, []);
  }
  for (const ref of referralsById.values()) {
    const bucket = grouped.get(ref.classroom_id);
    if (bucket) {
      bucket.push(ref);
    }
  }

  const sections: TeacherClassroomSection[] = sortedClassrooms.map((classroom) => ({
    classroom,
    referrals: (grouped.get(classroom.classroom_id) ?? []).sort(compareReferrals),
  }));

  return {
    session,
    sections,
    checkin,
    instructor_id: effectiveInstructorId,
    tutoring_status: tutoringStatus,
    server_time: safeStr(obj.server_time ?? '') || null,
  };
}

export interface TutoringMeSnapshot {
  status: TeacherTutoringStatus | null;
  classroom: TeacherClassroom | null;
}

export function normalizeTutoringMeResponse(raw: unknown): TutoringMeSnapshot {
  if (!raw || typeof raw !== 'object') {
    return { status: null, classroom: null };
  }
  const obj = raw as Record<string, unknown>;
  const statusObj =
    obj.status && typeof obj.status === 'object'
      ? (obj.status as Record<string, unknown>)
      : null;
  const classroomObj =
    obj.classroom && typeof obj.classroom === 'object'
      ? (obj.classroom as Record<string, unknown>)
      : null;

  return {
    status: normalizeTutoringStatus(statusObj?.status ?? obj.status),
    classroom: classroomObj ? normalizeClassroom(classroomObj) : null,
  };
}

/** Accessible view model for each referral status (always icon + Persian label, never color alone). */
export function getTeacherReferralStatusView(
  status: VisibleReferralStatus
): ReferralStatusViewModel {
  switch (status) {
    case 'referred':
      return {
        status,
        label: 'ارجاع‌شده',
        icon: 'clock',
        badgeClass: 'bg-slate-100 text-slate-800 border border-slate-300',
        textClass: 'text-slate-700',
      };
    case 'in_progress':
      return {
        status,
        label: 'در حال رفع اشکال',
        icon: 'play',
        badgeClass: 'bg-sky-50 text-sky-900 border border-sky-300',
        textClass: 'text-sky-800',
      };
    case 'completed':
      return {
        status,
        label: 'تمام‌شده',
        icon: 'check',
        badgeClass: 'bg-emerald-50 text-emerald-900 border border-emerald-300',
        textClass: 'text-emerald-800',
      };
    case 'no_show':
      return {
        status,
        label: 'غایب',
        icon: 'x',
        badgeClass: 'bg-red-50 text-red-900 border border-red-300',
        textClass: 'text-red-800',
      };
  }
}

/** Resolves HTTP 409 conflict and other mutation errors for start/end referral actions. */
export function resolveReferralActionError(err: unknown): ReferralActionErrorResult {
  if (isApiError(err)) {
    if (err.status === 409) {
      return {
        isConflict: true,
        isForbidden: false,
        isOffline: false,
        shouldRefresh: true,
        message:
          err.message?.trim() ||
          'این دانش‌آموز هم‌اکنون در حال رفع اشکال نزد مدرس دیگری است.',
      };
    }
    if (err.status === 403) {
      return {
        isConflict: false,
        isForbidden: true,
        isOffline: false,
        shouldRefresh: false,
        message: err.message?.trim() || 'شما مجاز به انجام این عملیات برای این کلاس نیستید.',
      };
    }
    if (err.status === 0 || err.code === 'NETWORK_ERROR') {
      return {
        isConflict: false,
        isForbidden: false,
        isOffline: true,
        shouldRefresh: false,
        message: 'اتصال اینترنت برقرار نیست. لطفاً پس از اتصال دوباره تلاش کنید.',
      };
    }
    return {
      isConflict: false,
      isForbidden: false,
      isOffline: false,
      shouldRefresh: false,
      message: err.message?.trim() || 'انجام عملیات با خطا مواجه شد.',
    };
  }

  return {
    isConflict: false,
    isForbidden: false,
    isOffline: false,
    shouldRefresh: false,
    message: err instanceof Error && err.message ? err.message : 'خطای غیرمنتظره رخ داد.',
  };
}

/**
 * Extracts `session` (or `daily_session_id`) and `token` from `/checkin` or `/teacher/checkin`
 * query parameters and IMMEDIATELY scrubs all sensitive check-in parameters from the URL via
 * `history.replaceState`.
 *
 * Security guarantee: QR tokens must never remain in browser address bar or history.
 */
export function extractAndScrubCheckinParams(
  locationLike: { pathname: string; search: string; hash?: string },
  replaceState?: (data: unknown, unused: string, url?: string | URL | null) => void
): ParsedCheckinParams {
  const rawSearch = locationLike.search || '';
  const params = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch);

  let hasParams = false;
  for (const key of CHECKIN_QUERY_KEYS) {
    if (params.has(key)) {
      hasParams = true;
      break;
    }
  }

  const dailySessionId = safeNullableNum(
    params.get('session') ??
      params.get('daily_session_id') ??
      params.get('session_id') ??
      params.get('sid') ??
      params.get('s')
  );
  const token = safeStr(params.get('token') ?? params.get('t') ?? '');

  // Build scrubbed URL preserving pathname, any unrelated query params, and hash
  const cleanedParams = new URLSearchParams(params.toString());
  for (const key of CHECKIN_QUERY_KEYS) {
    cleanedParams.delete(key);
  }
  const remainingQuery = cleanedParams.toString();
  const cleanUrl = `${locationLike.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${
    locationLike.hash || ''
  }`;

  let scrubbed = false;
  if (hasParams) {
    const replacer =
      replaceState ??
      (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function'
        ? (d, u, url) => window.history.replaceState(d, u, url)
        : undefined);
    if (replacer) {
      replacer(null, '', cleanUrl);
      scrubbed = true;
    }
  }

  const normalizedId =
    dailySessionId !== null && Number.isInteger(dailySessionId) && dailySessionId > 0
      ? dailySessionId
      : null;
  const normalizedToken = token.length > 0 ? token : null;

  return {
    hasParams,
    valid: normalizedId !== null && normalizedToken !== null,
    daily_session_id: normalizedId,
    token: normalizedToken,
    cleanUrl,
    scrubbed,
  };
}

/** Classifies a successful HTTP 200/201 response from `POST /api/v1/checkin`. */
export function classifyCheckinResponse(status: number, rawData: unknown): CheckinOutcome {
  const obj = rawData && typeof rawData === 'object' ? (rawData as Record<string, unknown>) : {};
  const checkinObj =
    obj.checkin && typeof obj.checkin === 'object'
      ? (obj.checkin as Record<string, unknown>)
      : obj;

  const checkedInAt = safeStr(checkinObj.checked_in_at ?? checkinObj.created_at ?? '') || null;
  const method = normalizeCheckinMethod(checkinObj.method) ?? 'qr';

  const explicitlyAlready =
    obj.already_checked_in !== undefined
      ? safeBool(obj.already_checked_in)
      : checkinObj.already_checked_in !== undefined
        ? safeBool(checkinObj.already_checked_in)
        : status === 200 && safeBool(obj.created, false) === false;

  if (status === 201 || !explicitlyAlready) {
    return {
      kind: 'success',
      title: 'ورود ثبت شد ✓',
      message: checkedInAt
        ? `حضور شما در این جلسه ساعت ${formatIranTime(checkedInAt)} با موفقیت ثبت شد.`
        : 'حضور شما در این جلسه با موفقیت ثبت شد.',
      checked_in_at: checkedInAt,
      method,
    };
  }

  return {
    kind: 'already_checked_in',
    title: 'قبلاً ثبت شده',
    message: checkedInAt
      ? `ورود شما پیش‌تر در ساعت ${formatIranTime(checkedInAt)} ثبت شده است.`
      : 'ورود شما برای این جلسه پیش‌تر ثبت شده است و نیاز به ثبت مجدد نیست.',
    checked_in_at: checkedInAt,
    method,
  };
}

/** Classifies an error returned by `POST /api/v1/checkin`. */
export function classifyCheckinError(err: unknown): CheckinOutcome {
  if (isApiError(err)) {
    const rawMsg = err.message?.trim() || '';
    const lowerCode = (err.code || '').toLowerCase();
    const lowerMsg = rawMsg.toLowerCase();

    const isNotFoundOrForbidden =
      err.status === 403 ||
      err.status === 404 ||
      lowerCode === 'forbidden' ||
      lowerCode === 'not_found' ||
      lowerCode.includes('not_owned') ||
      lowerCode.includes('not_assigned') ||
      lowerMsg.includes('not belong') ||
      lowerMsg.includes('متعلق به شما') ||
      lowerMsg.includes('مال شما نیست') ||
      lowerMsg.includes('یافت نشد');

    if (isNotFoundOrForbidden) {
      return {
        kind: 'not_found_or_forbidden',
        title: 'جلسه یافت نشد یا متعلق به شما نیست',
        message:
          rawMsg || 'این جلسه در سیستم یافت نشد یا به حساب مدرس شما اختصاص داده نشده است.',
        checked_in_at: null,
        method: null,
      };
    }

    const isDuplicateConflict =
      err.status === 409 &&
      (lowerCode.includes('already') ||
        lowerMsg.includes('already') ||
        lowerMsg.includes('قبلاً') ||
        lowerMsg.includes('قبلا') ||
        lowerMsg.includes('تکراری'));

    if (isDuplicateConflict) {
      return {
        kind: 'already_checked_in',
        title: 'قبلاً ثبت شده',
        message: rawMsg || 'ورود شما برای این جلسه قبلاً ثبت شده است.',
        checked_in_at: null,
        method: 'qr',
      };
    }

    if (err.status === 409) {
      return {
        kind: 'session_closed',
        title: 'جلسه‌ی امروز بسته شده است',
        message: rawMsg || 'امکان ثبت ورود پس از بسته‌شدن جلسه‌ی امروز وجود ندارد.',
        checked_in_at: null,
        method: null,
      };
    }

    const mentionsExpired = lowerCode.includes('expired') || lowerMsg.includes('expired') || lowerMsg.includes('منقضی');
    const mentionsInvalidOnly =
      !mentionsExpired &&
      (lowerCode.includes('invalid_token') ||
        lowerCode.includes('invalid_qr') ||
        lowerMsg.includes('invalid token') ||
        lowerMsg.includes('توکن نامعتبر') ||
        lowerMsg.includes('کد نامعتبر'));

    if (mentionsInvalidOnly) {
      return {
        kind: 'invalid_token',
        title: 'کد نامعتبر است',
        message:
          rawMsg ||
          'کد ورود معتبر نیست. لطفاً کد QR روی صفحه‌ی مدیر داخلی را مجدداً با دوربین گوشی اسکن کنید.',
        checked_in_at: null,
        method: null,
      };
    }

    const looksExpired = err.status === 422 || mentionsExpired || lowerMsg.includes('نامعتبر');

    if (looksExpired) {
      return {
        kind: 'expired',
        title: 'کد منقضی شده',
        message:
          'اعتبار این کد QR به پایان رسیده است. لطفاً کد QR جدید روی صفحه‌ی مدیر داخلی را دوباره با دوربین گوشی اسکن کنید.',
        checked_in_at: null,
        method: null,
      };
    }

    if (err.status === 0 || err.code === 'NETWORK_ERROR') {
      return {
        kind: 'error',
        title: 'اتصال اینترنت قطع است',
        message: 'ارتباط با سرور برقرار نشد. پس از اتصال به اینترنت، دوباره تلاش کنید.',
        checked_in_at: null,
        method: null,
      };
    }

    return {
      kind: 'error',
      title: 'خطا در ثبت ورود',
      message: rawMsg || 'ثبت ورود با خطا مواجه شد. لطفاً دوباره کد QR را اسکن کنید.',
      checked_in_at: null,
      method: null,
    };
  }

  return {
    kind: 'error',
    title: 'خطا در ثبت ورود',
    message:
      err instanceof Error && err.message
        ? err.message
        : 'خطای غیرمنتظره‌ای هنگام ثبت ورود رخ داد.',
    checked_in_at: null,
    method: null,
  };
}

/**
 * Builds a structured check-in audit log entry without ever including the raw QR token.
 */
export function buildCheckinAuditEntry(
  outcome: CheckinOutcome,
  dailySessionId: number | null,
  httpStatus: number | null,
  now: Date = new Date()
): CheckinAuditLogEntry {
  let reason: CheckinLogReason;
  switch (outcome.kind) {
    case 'success':
      reason = 'checked_in';
      break;
    case 'already_checked_in':
      reason = 'already_checked_in';
      break;
    case 'expired':
      reason = 'expired';
      break;
    case 'invalid_token':
      reason = 'invalid_token';
      break;
    case 'not_found_or_forbidden':
      reason = 'not_found_or_forbidden';
      break;
    case 'session_closed':
      reason = 'session_closed';
      break;
    case 'invalid_params':
      reason = 'invalid_params';
      break;
    case 'error':
      reason = httpStatus === 0 ? 'network_error' : 'server_error';
      break;
  }

  const succeeded = outcome.kind === 'success' || outcome.kind === 'already_checked_in';

  return {
    event: succeeded ? 'teacher_checkin_succeeded' : 'teacher_checkin_rejected',
    reason,
    daily_session_id: dailySessionId,
    http_status: httpStatus,
    timestamp: now.toISOString(),
  };
}

/**
 * Logs every successful check-in and every rejected attempt with its reason.
 * Never logs the raw QR token or user credentials.
 */
export function logCheckinAttempt(
  entry: CheckinAuditLogEntry,
  sink?: (level: 'info' | 'warn', payload: CheckinAuditLogEntry) => void
): void {
  const level: 'info' | 'warn' = entry.event === 'teacher_checkin_succeeded' ? 'info' : 'warn';
  if (sink) {
    sink(level, entry);
    return;
  }
  if (level === 'info') {
    console.info('[teacher-checkin]', entry);
  } else {
    console.warn('[teacher-checkin]', entry);
  }
}

/**
 * Stores ONLY today's non-sensitive check-in status (never any QR token!)
 * so the main page can immediately reflect check-in status after returning from `/checkin`.
 */
export function saveTodayCachedCheckin(state: {
  checked_in_at: string | null;
  method: CheckinMethod | null;
}): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      TODAY_CHECKIN_STORAGE_KEY,
      JSON.stringify({
        date: getIranTodayIso(),
        checked_in: true,
        checked_in_at: state.checked_in_at,
        method: state.method ?? 'qr',
      })
    );
  } catch {
    // ignore storage restrictions
  }
}

export function readTodayCachedCheckin(): TeacherCheckinState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(TODAY_CHECKIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      date?: string;
      checked_in?: boolean;
      checked_in_at?: string | null;
      method?: CheckinMethod | null;
    };
    if (parsed.date !== getIranTodayIso() || !parsed.checked_in) {
      window.sessionStorage.removeItem(TODAY_CHECKIN_STORAGE_KEY);
      return null;
    }
    return {
      checked_in: true,
      method: normalizeCheckinMethod(parsed.method) ?? 'qr',
      checked_in_at: typeof parsed.checked_in_at === 'string' ? parsed.checked_in_at : null,
    };
  } catch {
    return null;
  }
}

export function clearTodayCachedCheckin(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(TODAY_CHECKIN_STORAGE_KEY);
  } catch {
    // ignore
  }
}
