import { isApiError } from '@famo/api-client';
import {
  formatGregorianToJalali,
  formatTehranTime,
  getTehranDateTimeParts,
  getTehranTodayIso,
  getTehranWeekday,
  toPersianDigits,
  toTehranGregorianIsoDate,
} from '@famo/ui';

export type DailySessionStatus = 'open' | 'closed';

export type ReferralStatus =
  | 'referred'
  | 'in_progress'
  | 'completed'
  | 'no_show'
  | 'cancelled';

export type CellDisplayStatus = 'empty' | 'referred' | 'in_progress' | 'completed' | 'no_show';

export type CheckinMethod = 'qr' | 'manual';

export interface DailySessionInfo {
  id: number;
  session_date: string;
  status: DailySessionStatus;
  template_id: number | null;
  template_name: string | null;
  opened_at: string | null;
  closed_at: string | null;
}

export interface DailySessionHistoryItem extends DailySessionInfo {
  student_count: number;
  present_count: number;
  absent_count: number;
  exam_entered_count: number;
  classroom_count: number;
  referral_count: number;
  completed_referral_count: number;
  no_show_count: number;
  teacher_checkin_count: number;
}

export type StudentAttendanceStatus = 'present' | 'absent';

export type ExamCellDisplayStatus = 'absent' | 'not_started' | 'in_progress' | 'completed';

export interface SessionStudentExamSummary {
  id: number;
  shelf_id: number;
  shelf_name: string;
  answer_sheet_status: string | null;
  applied_at: string | null;
}

export interface SessionStudentSubjectAlert {
  subject: string;
  total_q: number;
  correct: number;
  wrong: number;
  skipped: number;
  percentage: number | null;
}

export interface SessionStudent {
  student_id: number;
  name: string;
  grade: number | null;
  field: string;
  phone?: string | null;
  source?: string | null;
  report_card_ready: boolean;
  report_card_issued_at?: string | null;
  exam_sessions_today?: SessionStudentExamSummary[];
  subject_alerts?: SessionStudentSubjectAlert[];
  attendance_status: StudentAttendanceStatus;
  absent_at: string | null;
  exam_started_at: string | null;
  exam_ended_at: string | null;
}

export type SessionTeacherMode = 'default' | 'official_substitute' | 'guest';

export interface SessionClassroom {
  classroom_id: number;
  name: string;
  field: string;
  sort_order: number;
  /** Effective official instructor id (`override_instructor_id ?? default_instructor_id`, or `null` when guest/unassigned). */
  instructor_id: number | null;
  /** Effective display teacher name (guest name, substitute name, or default teacher name). */
  teacher_name: string | null;
  default_instructor_id: number | null;
  default_teacher_name: string | null;
  override_instructor_id: number | null;
  override_teacher_name: string | null;
  guest_teacher_name: string | null;
  is_guest_teacher: boolean;
  teacher_mode: SessionTeacherMode;
  lessons?: string[];
}

export interface SessionReferral {
  id: number;
  student_id: number;
  classroom_id: number;
  exam_session_id?: number | null;
  status: ReferralStatus;
  teacher_comment?: string | null;
  comment_updated_at?: string | null;
  marked_question_count?: number;
  created_at: string | null;
  updated_at: string | null;
  started_at: string | null;
  ended_at: string | null;
  cancelled_at: string | null;
}

export interface SessionCheckin {
  id: number;
  key: string;
  instructor_id: number | null;
  instructor_name: string;
  is_guest: boolean;
  guest_teacher_name: string | null;
  classroom_id: number | null;
  method: CheckinMethod;
  checked_in_at: string | null;
  recorded_by_name: string | null;
  reason: string | null;
}

export interface DailySessionBoardState {
  session: DailySessionInfo;
  students: SessionStudent[];
  classrooms: SessionClassroom[];
  /** Keyed by referral `id` for deterministic incremental `since` merging. */
  referralsById: Record<number, SessionReferral>;
  /** Keyed by `instructor_id` for official teacher check-ins. */
  checkinsByInstructorId: Record<number, SessionCheckin>;
  /** Keyed by synthetic guest key for manual guest teacher check-ins. */
  guestCheckinsByKey: Record<string, SessionCheckin>;
  server_time: string | null;
}

export interface SessionTemplateOption {
  id: number;
  name: string;
  weekday: number;
  is_active: boolean;
  student_count?: number;
  classroom_count?: number;
}

export interface CatalogStudent {
  id: number;
  name: string;
  phone: string;
  national_id: string;
  grade: number | null;
  field: string;
  is_active: boolean;
}

export interface CatalogClassroom {
  id: number;
  name: string;
  field: string | null;
  instructor_id: number | null;
  teacher_name: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface CatalogInstructor {
  id: number;
  name: string;
  title: string | null;
  phone: string | null;
}

export interface CheckinQrData {
  daily_session_id: number;
  token: string;
  qr_payload: string;
  expires_in: number;
  period_seconds: number;
  expires_at: string | null;
  server_time: string | null;
}

export const DEFAULT_QR_PERIOD_SECONDS = 60;

export interface TeacherRosterItem {
  key: string;
  instructor_id: number | null;
  name: string;
  is_guest: boolean;
  is_substitute: boolean;
  classroom_id: number | null;
  classroom_names: string[];
  checkin: SessionCheckin | null;
}

export interface ReferralCellView {
  status: CellDisplayStatus;
  label: string;
  ariaLabel: string;
  iconName: 'plus' | 'clock' | 'play' | 'check' | 'x';
  containerClass: string;
  interactive: boolean;
  canRefer: boolean;
  canCancel: boolean;
  referral: SessionReferral | null;
}

export interface ExamCellView {
  status: ExamCellDisplayStatus;
  label: string;
  timeLabel: string | null;
  ariaLabel: string;
  iconName: 'play' | 'clock' | 'check' | 'x';
  containerClass: string;
  interactive: boolean;
  canStart: boolean;
  canFinish: boolean;
  canResetToInProgress: boolean;
  canResetToNotStarted: boolean;
}

export interface ReferralBreakdown {
  total: number;
  referred: number;
  inProgress: number;
  completed: number;
  noShow: number;
}

export interface SubjectSessionStat extends ReferralBreakdown {
  key: string;
  name: string;
  classroomIds: number[];
  teacherNames: string[];
}

export interface TodaySessionStatsSummary {
  scopeField: string | null;
  students: {
    total: number;
    present: number;
    absent: number;
  };
  exam: {
    notStarted: number;
    inProgress: number;
    completed: number;
    enteredTotal: number;
  };
  remedial: ReferralBreakdown;
  counseling: ReferralBreakdown;
  overallReferrals: ReferralBreakdown;
  subjects: SubjectSessionStat[];
  teachers: {
    total: number;
    checkedIn: number;
  };
}

export interface MutationErrorResolution {
  status: number | null;
  code: string | null;
  message: string;
  isConflict: boolean;
  isForbidden: boolean;
  isNetworkError: boolean;
  shouldRefetchBoard: boolean;
}

export const ACADEMIC_FIELD_ORDER: readonly string[] = [
  'تجربی',
  'ریاضی',
  'انسانی',
  'راهنمایی',
  'زبان',
  'هنر',
  'عمومی',
];

function safeStr(val: unknown): string {
  return val === null || val === undefined ? '' : String(val).trim();
}

function toBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val === 1;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === '1' || clean === 'true' || clean === 'yes';
  }
  return false;
}

function extractArray(raw: unknown, keys: readonly string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as unknown[];
    }
    if (Array.isArray(obj.data)) return obj.data as unknown[];
  }
  return [];
}

/**
 * Returns today's Gregorian ISO date (`YYYY-MM-DD`) in `Asia/Tehran` timezone.
 */
export function getIranTodayIso(now: Date = new Date()): string {
  return getTehranTodayIso(now);
}

/**
 * Returns JS weekday (0=Sun..4=Thu, 5=Fri, 6=Sat) in `Asia/Tehran` timezone.
 */
export function getIranWeekday(now: Date = new Date()): number {
  return getTehranWeekday(now);
}

export function getWeekdayLabelFa(weekday: number): string {
  switch (weekday) {
    case 0:
      return 'یکشنبه';
    case 1:
      return 'دوشنبه';
    case 2:
      return 'سه‌شنبه';
    case 3:
      return 'چهارشنبه';
    case 4:
      return 'پنجشنبه';
    case 5:
      return 'جمعه';
    case 6:
      return 'شنبه';
    default:
      return `روز ${toPersianDigits(weekday)}`;
  }
}

/**
 * Picks the default session template for today based on Iran weekday (e.g. Thu=4, Fri=5),
 * falling back to the first active template if today's weekday has no matching template.
 */
export function selectDefaultTemplateId(
  templates: readonly SessionTemplateOption[],
  weekday: number
): number | null {
  const active = templates.filter((t) => t.is_active);
  const pool = active.length > 0 ? active : templates;
  if (pool.length === 0) return null;

  const exact = pool.find((t) => Number(t.weekday) === weekday);
  if (exact) return exact.id;
  return pool[0].id;
}

export function normalizeSessionInfo(raw: unknown): DailySessionInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const source =
    obj.session && typeof obj.session === 'object'
      ? (obj.session as Record<string, unknown>)
      : obj.daily_session && typeof obj.daily_session === 'object'
        ? (obj.daily_session as Record<string, unknown>)
        : obj;

  const id = Number(source.id ?? source.daily_session_id ?? 0);
  if (!Number.isInteger(id) || id <= 0) return null;

  const statusRaw = safeStr(source.status || 'open').toLowerCase();
  const status: DailySessionStatus =
    statusRaw === 'closed' || Boolean(source.closed_at) ? 'closed' : 'open';

  return {
    id,
    session_date: safeStr(source.session_date || getIranTodayIso()).slice(0, 10),
    status,
    template_id:
      source.template_id !== undefined && source.template_id !== null
        ? Number(source.template_id) || null
        : null,
    template_name: safeStr(source.template_name || '') || null,
    opened_at: safeStr(source.opened_at ?? source.created_at ?? '') || null,
    closed_at: safeStr(source.closed_at ?? '') || null,
  };
}

export function normalizeSessionStudent(raw: Record<string, unknown>): SessionStudent | null {
  const studentId = Number(raw.student_id ?? raw.id ?? 0);
  if (!Number.isInteger(studentId) || studentId <= 0) return null;
  const attRaw = safeStr(raw.attendance_status ?? 'present').toLowerCase();
  const attendanceStatus: StudentAttendanceStatus = attRaw === 'absent' ? 'absent' : 'present';
  return {
    student_id: studentId,
    name: safeStr(raw.name ?? raw.student_name ?? raw.full_name) || `دانش‌آموز #${studentId}`,
    grade:
      raw.grade !== undefined && raw.grade !== null && String(raw.grade) !== ''
        ? Number(raw.grade)
        : null,
    field: safeStr(raw.field || 'عمومی') || 'عمومی',
    phone: safeStr(raw.phone || '') || null,
    source: safeStr(raw.source || '') || null,
    report_card_ready: toBool(
      raw.report_card_ready !== undefined ? raw.report_card_ready : raw.has_report_card
    ),
    report_card_issued_at: safeStr(raw.report_card_issued_at ?? '') || null,
    exam_sessions_today: Array.isArray(raw.exam_sessions_today)
      ? (raw.exam_sessions_today as Record<string, unknown>[]).map((es) => ({
          id: Number(es.id ?? 0),
          shelf_id: Number(es.shelf_id ?? 0),
          shelf_name: safeStr(es.shelf_name ?? ''),
          answer_sheet_status: safeStr(es.answer_sheet_status ?? '') || null,
          applied_at: safeStr(es.applied_at ?? '') || null,
        }))
      : [],
    subject_alerts: Array.isArray(raw.subject_alerts)
      ? (raw.subject_alerts as Record<string, unknown>[]).map((sa) => ({
          subject: safeStr(sa.subject ?? ''),
          total_q: Number(sa.total_q ?? 0),
          correct: Number(sa.correct ?? 0),
          wrong: Number(sa.wrong ?? 0),
          skipped: Number(sa.skipped ?? 0),
          percentage:
            sa.percentage !== null && sa.percentage !== undefined && sa.percentage !== ''
              ? Number(sa.percentage)
              : null,
        }))
      : [],
    attendance_status: attendanceStatus,
    absent_at: safeStr(raw.absent_at ?? '') || null,
    exam_started_at: safeStr(raw.exam_started_at ?? '') || null,
    exam_ended_at: safeStr(raw.exam_ended_at ?? '') || null,
  };
}

/**
 * Orders session students so present students appear first (Persian alphabetical)
 * and absent students appear at the very bottom of the table.
 */
export function sortSessionStudents(students: readonly SessionStudent[]): SessionStudent[] {
  return [...students].sort((a, b) => {
    const aAbsent = a.attendance_status === 'absent' ? 1 : 0;
    const bAbsent = b.attendance_status === 'absent' ? 1 : 0;
    if (aAbsent !== bAbsent) return aAbsent - bAbsent;
    const nameCmp = a.name.localeCompare(b.name, 'fa');
    if (nameCmp !== 0) return nameCmp;
    return a.student_id - b.student_id;
  });
}

export function buildGuestCheckinKey(
  classroomId: number | null | undefined,
  guestName: string
): string {
  const normalizedName = guestName.trim().toLowerCase().replace(/\s+/g, ' ');
  return `guest:${classroomId && classroomId > 0 ? classroomId : 0}:${normalizedName}`;
}

function parseOptionalId(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function normalizeSessionClassroom(raw: Record<string, unknown>): SessionClassroom | null {
  const classroomId = Number(raw.classroom_id ?? raw.id ?? 0);
  if (!Number.isInteger(classroomId) || classroomId <= 0) return null;

  const defaultInstructorId = parseOptionalId(
    raw.default_instructor_id ?? raw.instructor_id ?? raw.teacher_id
  );
  const overrideInstructorId = parseOptionalId(
    raw.override_instructor_id ?? raw.override_teacher_id
  );
  const guestTeacherName = safeStr(raw.guest_teacher_name ?? raw.guest_name ?? '') || null;
  const isGuestTeacher =
    toBool(raw.is_guest_teacher ?? raw.is_guest ?? false) ||
    (overrideInstructorId === null && Boolean(guestTeacherName));

  const defaultTeacherName =
    safeStr(raw.default_teacher_name ?? raw.teacher_name ?? raw.instructor_name ?? '') || null;
  const overrideTeacherName =
    safeStr(raw.override_teacher_name ?? raw.override_instructor_name ?? '') || null;

  let teacherMode: SessionTeacherMode = 'default';
  let effectiveInstructorId: number | null = defaultInstructorId;
  let effectiveTeacherName: string | null = defaultTeacherName;

  if (isGuestTeacher && guestTeacherName) {
    teacherMode = 'guest';
    effectiveInstructorId = null;
    effectiveTeacherName = guestTeacherName;
  } else if (overrideInstructorId !== null) {
    teacherMode = 'official_substitute';
    effectiveInstructorId = overrideInstructorId;
    effectiveTeacherName =
      overrideTeacherName ||
      safeStr(raw.effective_teacher_name ?? raw.teacher_name ?? '') ||
      null;
  }

  return {
    classroom_id: classroomId,
    name:
      safeStr(raw.classroom_name ?? raw.name ?? raw.class_name) || `کلاس #${classroomId}`,
    field: safeStr(raw.field || 'عمومی') || 'عمومی',
    sort_order: Number(raw.sort_order ?? 0) || 0,
    instructor_id: effectiveInstructorId,
    teacher_name: effectiveTeacherName,
    default_instructor_id: defaultInstructorId,
    default_teacher_name: defaultTeacherName,
    override_instructor_id: teacherMode === 'official_substitute' ? overrideInstructorId : null,
    override_teacher_name: teacherMode === 'official_substitute' ? overrideTeacherName : null,
    guest_teacher_name: teacherMode === 'guest' ? guestTeacherName : null,
    is_guest_teacher: teacherMode === 'guest',
    teacher_mode: teacherMode,
    lessons: Array.isArray(raw.lessons)
      ? (raw.lessons as unknown[]).map((l) => safeStr(l)).filter(Boolean)
      : [],
  };
}

export function normalizeReferralStatus(rawStatus: unknown): ReferralStatus {
  const clean = safeStr(rawStatus).toLowerCase();
  switch (clean) {
    case 'in_progress':
    case 'in-progress':
    case 'active':
      return 'in_progress';
    case 'completed':
    case 'done':
      return 'completed';
    case 'no_show':
    case 'no-show':
    case 'absent':
      return 'no_show';
    case 'cancelled':
    case 'canceled':
      return 'cancelled';
    default:
      return 'referred';
  }
}

export function normalizeSessionReferral(raw: Record<string, unknown>): SessionReferral | null {
  const id = Number(raw.id ?? raw.referral_id ?? 0);
  const studentId = Number(raw.student_id ?? 0);
  const classroomId = Number(raw.classroom_id ?? 0);
  if (id <= 0 || studentId <= 0 || classroomId <= 0) return null;

  return {
    id,
    student_id: studentId,
    classroom_id: classroomId,
    exam_session_id: parseOptionalId(raw.exam_session_id),
    status: normalizeReferralStatus(raw.status),
    teacher_comment: safeStr(raw.teacher_comment ?? '') || null,
    comment_updated_at: safeStr(raw.comment_updated_at ?? '') || null,
    marked_question_count: Number(raw.marked_question_count ?? 0) || 0,
    created_at: safeStr(raw.created_at ?? '') || null,
    updated_at: safeStr(raw.updated_at ?? raw.created_at ?? '') || null,
    started_at: safeStr(raw.started_at ?? '') || null,
    ended_at: safeStr(raw.ended_at ?? '') || null,
    cancelled_at: safeStr(raw.cancelled_at ?? '') || null,
  };
}

export function normalizeSessionCheckin(raw: Record<string, unknown>): SessionCheckin | null {
  const instructorObj =
    raw.instructor && typeof raw.instructor === 'object'
      ? (raw.instructor as Record<string, unknown>)
      : null;
  const recordedObj =
    raw.recorded_by_user && typeof raw.recorded_by_user === 'object'
      ? (raw.recorded_by_user as Record<string, unknown>)
      : raw.recorded_by && typeof raw.recorded_by === 'object'
        ? (raw.recorded_by as Record<string, unknown>)
        : null;

  const instructorId = parseOptionalId(raw.instructor_id ?? instructorObj?.id);
  const guestName = safeStr(raw.guest_teacher_name ?? raw.guest_name ?? '') || null;
  const isGuest =
    toBool(raw.is_guest ?? raw.is_guest_teacher ?? false) ||
    (instructorId === null && Boolean(guestName));
  const classroomId = parseOptionalId(raw.classroom_id);

  if (!isGuest && instructorId === null) return null;

  const methodRaw = safeStr(raw.method ?? raw.checkin_method ?? (isGuest ? 'manual' : 'qr')).toLowerCase();
  const method: CheckinMethod = isGuest || methodRaw === 'manual' ? 'manual' : 'qr';

  const resolvedName = isGuest
    ? guestName || safeStr(raw.teacher_name ?? raw.instructor_name ?? '') || 'مدرس مهمان'
    : safeStr(
        raw.instructor_name ??
          raw.teacher_name ??
          instructorObj?.name ??
          instructorObj?.full_name
      ) || `مدرس #${instructorId}`;

  const key = isGuest
    ? buildGuestCheckinKey(classroomId, resolvedName)
    : `official:${instructorId}`;

  return {
    id: Number(raw.id ?? instructorId ?? 0) || 0,
    key,
    instructor_id: isGuest ? null : instructorId,
    instructor_name: resolvedName,
    is_guest: isGuest,
    guest_teacher_name: isGuest ? resolvedName : null,
    classroom_id: classroomId,
    method,
    checked_in_at: safeStr(raw.checked_in_at ?? raw.created_at ?? '') || null,
    recorded_by_name:
      safeStr(
        raw.recorded_by_name ??
          recordedObj?.full_name ??
          recordedObj?.name ??
          recordedObj?.username
      ) || null,
    reason: safeStr(raw.reason ?? raw.note ?? '') || null,
  };
}

/**
 * Parses a full (non-incremental) response from `GET /api/v1/daily-sessions/{id}/board`.
 */
export function normalizeFullBoardResponse(
  raw: unknown,
  fallbackSession?: DailySessionInfo | null
): DailySessionBoardState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const session = normalizeSessionInfo(obj) ?? fallbackSession ?? null;
  if (!session) return null;

  const students = sortSessionStudents(
    extractArray(obj.students, ['items', 'students'])
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map(normalizeSessionStudent)
      .filter((s): s is SessionStudent => s !== null)
  );

  const classrooms = extractArray(obj.classrooms, ['items', 'classrooms'])
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map(normalizeSessionClassroom)
    .filter((c): c is SessionClassroom => c !== null)
    .sort((a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id);

  const referralsById: Record<number, SessionReferral> = {};
  for (const rawRef of extractArray(obj.referrals, ['items', 'referrals'])) {
    if (rawRef && typeof rawRef === 'object') {
      const ref = normalizeSessionReferral(rawRef as Record<string, unknown>);
      if (ref) referralsById[ref.id] = ref;
    }
  }

  const checkinsByInstructorId: Record<number, SessionCheckin> = {};
  const guestCheckinsByKey: Record<string, SessionCheckin> = {};
  for (const rawCheckin of extractArray(obj.checkins, ['items', 'checkins'])) {
    if (rawCheckin && typeof rawCheckin === 'object') {
      const checkin = normalizeSessionCheckin(rawCheckin as Record<string, unknown>);
      if (!checkin) continue;
      if (checkin.is_guest) {
        guestCheckinsByKey[checkin.key] = checkin;
      } else if (checkin.instructor_id !== null) {
        checkinsByInstructorId[checkin.instructor_id] = checkin;
      }
    }
  }

  return {
    session,
    students,
    classrooms,
    referralsById,
    checkinsByInstructorId,
    guestCheckinsByKey,
    server_time: safeStr(obj.server_time ?? '') || null,
  };
}

/**
 * Merges an incremental `?since=` response from `GET /api/v1/daily-sessions/{id}/board`
 * onto the existing board state WITHOUT discarding unchanged referrals or check-ins.
 */
export function mergeBoardIncrementalUpdate(
  prev: DailySessionBoardState,
  rawDelta: unknown
): DailySessionBoardState {
  if (!rawDelta || typeof rawDelta !== 'object') {
    return prev;
  }
  const obj = rawDelta as Record<string, unknown>;

  const nextSession = normalizeSessionInfo(obj) ?? prev.session;

  // Students and classrooms are active snapshots returned by the board endpoint;
  // replace only when explicitly included as arrays, otherwise preserve previous lists.
  const nextStudents = Array.isArray(obj.students)
    ? sortSessionStudents(
        obj.students
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map(normalizeSessionStudent)
          .filter((s): s is SessionStudent => s !== null)
      )
    : prev.students;

  const nextClassrooms = Array.isArray(obj.classrooms)
    ? obj.classrooms
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map(normalizeSessionClassroom)
        .filter((c): c is SessionClassroom => c !== null)
        .sort((a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id)
    : prev.classrooms;

  // Merge referrals by referral ID (never wipe unchanged referrals!)
  const nextReferralsById: Record<number, SessionReferral> = { ...prev.referralsById };
  const deltaReferrals = extractArray(obj.referrals, ['items', 'referrals']);
  for (const rawRef of deltaReferrals) {
    if (rawRef && typeof rawRef === 'object') {
      const ref = normalizeSessionReferral(rawRef as Record<string, unknown>);
      if (ref) {
        nextReferralsById[ref.id] = ref;
      }
    }
  }

  // Merge check-ins (official by instructor_id, guest by synthetic key — never wipe unchanged!)
  const nextCheckinsByInstructorId: Record<number, SessionCheckin> = {
    ...prev.checkinsByInstructorId,
  };
  const nextGuestCheckinsByKey: Record<string, SessionCheckin> = {
    ...(prev.guestCheckinsByKey || {}),
  };
  const deltaCheckins = extractArray(obj.checkins, ['items', 'checkins']);
  for (const rawCheckin of deltaCheckins) {
    if (rawCheckin && typeof rawCheckin === 'object') {
      const checkin = normalizeSessionCheckin(rawCheckin as Record<string, unknown>);
      if (!checkin) continue;
      if (checkin.is_guest) {
        nextGuestCheckinsByKey[checkin.key] = checkin;
      } else if (checkin.instructor_id !== null) {
        nextCheckinsByInstructorId[checkin.instructor_id] = checkin;
      }
    }
  }

  const nextServerTime = safeStr(obj.server_time ?? '') || prev.server_time;

  return {
    session: nextSession,
    students: nextStudents,
    classrooms: nextClassrooms,
    referralsById: nextReferralsById,
    checkinsByInstructorId: nextCheckinsByInstructorId,
    guestCheckinsByKey: nextGuestCheckinsByKey,
    server_time: nextServerTime,
  };
}

/**
 * Resolves the latest non-cancelled referral for a given `(student_id, classroom_id)` cell.
 * If all referrals for the cell are `cancelled` (or none exist), returns `null` (cell is empty).
 */
export function resolveCellReferral(
  referralsById: Record<number, SessionReferral>,
  studentId: number,
  classroomId: number
): SessionReferral | null {
  let matched: SessionReferral | null = null;
  for (const ref of Object.values(referralsById)) {
    if (ref.student_id !== studentId || ref.classroom_id !== classroomId) continue;
    if (ref.status === 'cancelled') continue;
    if (!matched) {
      matched = ref;
      continue;
    }
    const prevKey = matched.updated_at || matched.created_at || '';
    const nextKey = ref.updated_at || ref.created_at || '';
    if (nextKey > prevKey || (nextKey === prevKey && ref.id > matched.id)) {
      matched = ref;
    }
  }
  return matched;
}

/**
 * Computes the accessible cell view model (status, Persian label, icon key, styling, interactivity)
 * for any cell in the referral matrix. Every non-empty status combines a distinct icon + text label
 * so color is never the sole differentiator.
 */
export function getReferralCellView(
  referral: SessionReferral | null,
  options: { isSessionClosed?: boolean; isStudentAbsent?: boolean } = {}
): ReferralCellView {
  const isClosed = Boolean(options.isSessionClosed);
  const isAbsent = Boolean(options.isStudentAbsent);
  const status: CellDisplayStatus =
    !referral || referral.status === 'cancelled' ? 'empty' : referral.status;

  if (isAbsent && status === 'empty') {
    return {
      status: 'empty',
      label: 'غایب',
      ariaLabel: 'دانش‌آموز غایب است — امکان ارجاع غیرفعال است',
      iconName: 'x',
      containerClass: 'bg-slate-100/80 text-slate-400 border-slate-200',
      interactive: false,
      canRefer: false,
      canCancel: false,
      referral: null,
    };
  }

  switch (status) {
    case 'referred':
      return {
        status: 'referred',
        label: 'ارجاع‌شده',
        ariaLabel: isClosed
          ? 'وضعیت: ارجاع‌شده (جلسه بسته شده)'
          : isAbsent
            ? 'وضعیت: ارجاع‌شده (دانش‌آموز غایب است)'
            : 'وضعیت: ارجاع‌شده — کلیک برای لغو ارجاع',
        iconName: 'clock',
        containerClass: isAbsent
          ? 'bg-slate-100 text-slate-400 border-slate-200'
          : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200/80',
        interactive: !isClosed && !isAbsent,
        canRefer: false,
        canCancel: !isClosed && !isAbsent,
        referral,
      };
    case 'in_progress':
      return {
        status: 'in_progress',
        label: 'در حال رفع اشکال',
        ariaLabel: 'وضعیت: در حال رفع اشکال (فقط نمایش)',
        iconName: 'play',
        containerClass: 'bg-blue-50 text-blue-800 border-blue-200',
        interactive: false,
        canRefer: false,
        canCancel: false,
        referral,
      };
    case 'completed':
      return {
        status: 'completed',
        label: 'تمام‌شده',
        ariaLabel: 'وضعیت: تمام‌شده (فقط نمایش)',
        iconName: 'check',
        containerClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        interactive: false,
        canRefer: false,
        canCancel: false,
        referral,
      };
    case 'no_show':
      return {
        status: 'no_show',
        label: 'غایب',
        ariaLabel: 'وضعیت: غایب (فقط نمایش)',
        iconName: 'x',
        containerClass: 'bg-rose-50 text-rose-700 border-rose-200',
        interactive: false,
        canRefer: false,
        canCancel: false,
        referral,
      };
    case 'empty':
    default:
      return {
        status: 'empty',
        label: 'ارجاع',
        ariaLabel: isClosed ? 'خالی (جلسه بسته شده)' : 'خالی — کلیک برای ثبت ارجاع',
        iconName: 'plus',
        containerClass: isClosed
          ? 'bg-slate-50/50 text-slate-300 border-dashed border-slate-200'
          : 'bg-white text-slate-500 border-dashed border-slate-300 hover:border-accent hover:text-accent hover:bg-accent/5',
        interactive: !isClosed,
        canRefer: !isClosed,
        canCancel: false,
        referral: null,
      };
  }
}

/**
 * Computes the accessible cell view model for the first "آزمون" column inside ReferralMatrix.
 */
export function getExamCellView(
  student: Pick<SessionStudent, 'attendance_status' | 'exam_started_at' | 'exam_ended_at'>,
  options: { isSessionClosed?: boolean } = {}
): ExamCellView {
  const isClosed = Boolean(options.isSessionClosed);
  if (student.attendance_status === 'absent') {
    return {
      status: 'absent',
      label: 'غایب',
      timeLabel: null,
      ariaLabel: 'دانش‌آموز غایب است — آزمون غیرفعال است',
      iconName: 'x',
      containerClass: 'bg-slate-100/80 text-slate-400 border-slate-200',
      interactive: false,
      canStart: false,
      canFinish: false,
      canResetToInProgress: false,
      canResetToNotStarted: false,
    };
  }

  if (!student.exam_started_at) {
    return {
      status: 'not_started',
      label: 'ورود به آزمون',
      timeLabel: null,
      ariaLabel: isClosed ? 'آزمون (جلسه بسته شده)' : 'کلیک برای ثبت ورود به آزمون',
      iconName: 'play',
      containerClass: isClosed
        ? 'bg-slate-50/50 text-slate-300 border-dashed border-slate-200'
        : 'bg-white text-slate-600 border-dashed border-slate-300 hover:border-primary hover:text-primary hover:bg-primary/5',
      interactive: !isClosed,
      canStart: !isClosed,
      canFinish: false,
      canResetToInProgress: false,
      canResetToNotStarted: false,
    };
  }

  const startLabel = formatTimePersian(student.exam_started_at);

  if (!student.exam_ended_at) {
    return {
      status: 'in_progress',
      label: 'در حال آزمون',
      timeLabel: `ورود ${startLabel}`,
      ariaLabel: isClosed
        ? `در حال آزمون (ورود ${startLabel})`
        : `در حال آزمون (ورود ${startLabel}) — کلیک برای ثبت خروج یا لغو`,
      iconName: 'clock',
      containerClass: isClosed
        ? 'bg-blue-50 text-blue-800 border-blue-200'
        : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100/80',
      interactive: !isClosed,
      canStart: false,
      canFinish: !isClosed,
      canResetToInProgress: false,
      canResetToNotStarted: !isClosed,
    };
  }

  const endLabel = formatTimePersian(student.exam_ended_at);
  return {
    status: 'completed',
    label: 'اتمام آزمون',
    timeLabel: `${startLabel} تا ${endLabel}`,
    ariaLabel: isClosed
      ? `اتمام آزمون (${startLabel} تا ${endLabel})`
      : `اتمام آزمون (${startLabel} تا ${endLabel}) — کلیک برای ویرایش`,
    iconName: 'check',
    containerClass: isClosed
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80',
    interactive: !isClosed,
    canStart: false,
    canFinish: false,
    canResetToInProgress: !isClosed,
    canResetToNotStarted: !isClosed,
  };
}

export function isCounselingClassroomName(name: string): boolean {
  const normalized = safeStr(name).replace(/\s+/g, ' ');
  return normalized.includes('مشاوره');
}

function emptyBreakdown(): ReferralBreakdown {
  return { total: 0, referred: 0, inProgress: 0, completed: 0, noShow: 0 };
}

function addReferralToBreakdown(target: ReferralBreakdown, status: ReferralStatus): void {
  if (status === 'cancelled') return;
  if (status === 'no_show') {
    target.noShow += 1;
    return;
  }
  target.total += 1;
  if (status === 'referred') target.referred += 1;
  else if (status === 'in_progress') target.inProgress += 1;
  else if (status === 'completed') target.completed += 1;
}

/**
 * Computes summary stats for Today's Session (attendance, exam, counseling, and per-subject remedial counts).
 * Deduplicates classrooms shared across academic fields so referrals are never double-counted.
 */
export function computeTodaySessionStats(
  board: DailySessionBoardState,
  roster: readonly TeacherRosterItem[],
  scopeField: string | null = null
): TodaySessionStatsSummary {
  const cleanField = scopeField && scopeField.trim() !== '' ? scopeField.trim() : null;

  const scopedStudents = cleanField
    ? board.students.filter((s) => s.field === cleanField)
    : board.students;
  const scopedStudentIds = new Set(scopedStudents.map((s) => s.student_id));

  let presentCount = 0;
  let absentCount = 0;
  let examNotStarted = 0;
  let examInProgress = 0;
  let examCompleted = 0;

  for (const student of scopedStudents) {
    if (student.attendance_status === 'absent') {
      absentCount += 1;
      continue;
    }
    presentCount += 1;
    if (!student.exam_started_at) {
      examNotStarted += 1;
    } else if (!student.exam_ended_at) {
      examInProgress += 1;
    } else {
      examCompleted += 1;
    }
  }

  const scopedClassrooms = cleanField
    ? board.classrooms.filter((c) => c.field === cleanField)
    : board.classrooms;

  interface ClassroomGroupAccumulator {
    key: string;
    name: string;
    isCounseling: boolean;
    sortOrder: number;
    classroomIds: Set<number>;
    teacherNames: Set<string>;
    breakdown: ReferralBreakdown;
  }

  const groupsByKey = new Map<string, ClassroomGroupAccumulator>();
  const classroomIdToGroupKey = new Map<number, string>();

  const sortedClassrooms = [...scopedClassrooms].sort(
    (a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id
  );

  for (const cls of sortedClassrooms) {
    const cleanName = safeStr(cls.name).replace(/\s+/g, ' ') || `کلاس #${cls.classroom_id}`;
    const isCounseling = isCounselingClassroomName(cleanName);
    const key = isCounseling ? '__counseling__' : cleanName;

    let group = groupsByKey.get(key);
    if (!group) {
      group = {
        key,
        name: isCounseling ? 'مشاوره' : cleanName,
        isCounseling,
        sortOrder: cls.sort_order,
        classroomIds: new Set<number>(),
        teacherNames: new Set<string>(),
        breakdown: emptyBreakdown(),
      };
      groupsByKey.set(key, group);
    }

    group.classroomIds.add(cls.classroom_id);
    if (cls.teacher_name) {
      group.teacherNames.add(cls.teacher_name);
    }
    classroomIdToGroupKey.set(cls.classroom_id, key);
  }

  const remedial = emptyBreakdown();
  const counseling = emptyBreakdown();
  const overallReferrals = emptyBreakdown();

  for (const ref of Object.values(board.referralsById)) {
    if (ref.status === 'cancelled') continue;
    if (cleanField && !scopedStudentIds.has(ref.student_id)) continue;

    const groupKey = classroomIdToGroupKey.get(ref.classroom_id);
    if (!groupKey) continue;

    const group = groupsByKey.get(groupKey);
    if (!group) continue;

    addReferralToBreakdown(group.breakdown, ref.status);
    addReferralToBreakdown(overallReferrals, ref.status);
    if (group.isCounseling) {
      addReferralToBreakdown(counseling, ref.status);
    } else {
      addReferralToBreakdown(remedial, ref.status);
    }
  }

  const subjects: SubjectSessionStat[] = Array.from(groupsByKey.values())
    .filter((g) => !g.isCounseling)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'fa'))
    .map((g) => ({
      key: g.key,
      name: g.name,
      classroomIds: Array.from(g.classroomIds),
      teacherNames: Array.from(g.teacherNames),
      ...g.breakdown,
    }));

  const checkedInTeachers = roster.filter((t) => Boolean(t.checkin)).length;

  return {
    scopeField: cleanField,
    students: {
      total: scopedStudents.length,
      present: presentCount,
      absent: absentCount,
    },
    exam: {
      notStarted: examNotStarted,
      inProgress: examInProgress,
      completed: examCompleted,
      enteredTotal: examInProgress + examCompleted,
    },
    remedial,
    counseling,
    overallReferrals,
    subjects,
    teachers: {
      total: roster.length,
      checkedIn: checkedInTeachers,
    },
  };
}

/**
 * Counts remaining `referred` referrals (which will become `no_show`) and currently open
 * `in_progress` sessions before closing the daily session.
 */
export function computeCloseSessionSummary(
  referralsById: Record<number, SessionReferral>
): {
  referredCount: number;
  inProgressCount: number;
  completedCount: number;
  noShowCount: number;
} {
  let referredCount = 0;
  let inProgressCount = 0;
  let completedCount = 0;
  let noShowCount = 0;

  for (const ref of Object.values(referralsById)) {
    if (ref.status === 'referred') referredCount += 1;
    else if (ref.status === 'in_progress') inProgressCount += 1;
    else if (ref.status === 'completed') completedCount += 1;
    else if (ref.status === 'no_show') noShowCount += 1;
  }

  return { referredCount, inProgressCount, completedCount, noShowCount };
}

/**
 * Builds today's unique teacher roster by combining effective classroom instructors
 * (default official, official substitute, or guest), existing check-ins (official & guest),
 * and optional catalog instructors for display names.
 */
export function buildTeacherRoster(
  classrooms: readonly SessionClassroom[],
  checkinsByInstructorId: Record<number, SessionCheckin>,
  catalogInstructors: readonly CatalogInstructor[] = [],
  guestCheckinsByKey: Record<string, SessionCheckin> = {}
): TeacherRosterItem[] {
  const catalogById = new Map<number, CatalogInstructor>();
  for (const inst of catalogInstructors) {
    catalogById.set(inst.id, inst);
  }

  const map = new Map<string, TeacherRosterItem>();

  for (const cls of classrooms) {
    if (cls.is_guest_teacher && cls.guest_teacher_name) {
      const guestKey = buildGuestCheckinKey(cls.classroom_id, cls.guest_teacher_name);
      const fallbackGuestKey = buildGuestCheckinKey(null, cls.guest_teacher_name);
      const matchedCheckin =
        guestCheckinsByKey[guestKey] || guestCheckinsByKey[fallbackGuestKey] || null;
      const existing = map.get(guestKey);
      if (existing) {
        if (!existing.classroom_names.includes(cls.name)) {
          existing.classroom_names.push(cls.name);
        }
      } else {
        map.set(guestKey, {
          key: guestKey,
          instructor_id: null,
          name: cls.guest_teacher_name,
          is_guest: true,
          is_substitute: false,
          classroom_id: cls.classroom_id,
          classroom_names: [cls.name],
          checkin: matchedCheckin,
        });
      }
      continue;
    }

    const effectiveId = cls.instructor_id;
    if (!effectiveId) continue;

    const officialKey = `official:${effectiveId}`;
    const existing = map.get(officialKey);
    if (existing) {
      if (!existing.classroom_names.includes(cls.name)) {
        existing.classroom_names.push(cls.name);
      }
      if (cls.teacher_mode === 'official_substitute') {
        existing.is_substitute = true;
      }
    } else {
      map.set(officialKey, {
        key: officialKey,
        instructor_id: effectiveId,
        name:
          cls.teacher_name ||
          catalogById.get(effectiveId)?.name ||
          `مدرس #${toPersianDigits(effectiveId)}`,
        is_guest: false,
        is_substitute: cls.teacher_mode === 'official_substitute',
        classroom_id: cls.classroom_id,
        classroom_names: [cls.name],
        checkin: checkinsByInstructorId[effectiveId] || null,
      });
    }
  }

  // Include any official instructor who checked in even without a classroom column
  for (const checkin of Object.values(checkinsByInstructorId)) {
    if (checkin.instructor_id === null) continue;
    const officialKey = `official:${checkin.instructor_id}`;
    const existing = map.get(officialKey);
    if (existing) {
      existing.checkin = checkin;
      if (!existing.name || existing.name.startsWith('مدرس #')) {
        existing.name = checkin.instructor_name;
      }
    } else {
      map.set(officialKey, {
        key: officialKey,
        instructor_id: checkin.instructor_id,
        name:
          checkin.instructor_name ||
          catalogById.get(checkin.instructor_id)?.name ||
          `مدرس #${toPersianDigits(checkin.instructor_id)}`,
        is_guest: false,
        is_substitute: false,
        classroom_id: checkin.classroom_id,
        classroom_names: [],
        checkin,
      });
    }
  }

  // Include any guest check-in not already attached to a classroom row
  for (const guestCheckin of Object.values(guestCheckinsByKey)) {
    const existing = map.get(guestCheckin.key);
    if (existing) {
      existing.checkin = guestCheckin;
    } else {
      // Check if an existing guest row has the same normalized name (without classroom_id)
      const byName = Array.from(map.values()).find(
        (item) =>
          item.is_guest &&
          item.name.trim().toLowerCase() === guestCheckin.instructor_name.trim().toLowerCase() &&
          (!guestCheckin.classroom_id || item.classroom_id === guestCheckin.classroom_id)
      );
      if (byName) {
        byName.checkin = guestCheckin;
      } else {
        map.set(guestCheckin.key, {
          key: guestCheckin.key,
          instructor_id: null,
          name: guestCheckin.instructor_name,
          is_guest: true,
          is_substitute: false,
          classroom_id: guestCheckin.classroom_id,
          classroom_names: [],
          checkin: guestCheckin,
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    // Checked-in teachers first, then alphabetical
    if (Boolean(a.checkin) !== Boolean(b.checkin)) {
      return a.checkin ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'fa');
  });
}

/**
 * Extracts ordered unique field tabs from session students and classrooms.
 */
export function extractSessionFields(
  students: readonly SessionStudent[],
  classrooms: readonly SessionClassroom[]
): string[] {
  const present = new Set<string>();
  for (const s of students) {
    if (s.field) present.add(s.field);
  }
  for (const c of classrooms) {
    if (c.field) present.add(c.field);
  }

  const ordered: string[] = [];
  for (const f of ACADEMIC_FIELD_ORDER) {
    if (present.has(f)) {
      ordered.push(f);
      present.delete(f);
    }
  }
  for (const extra of Array.from(present).sort((a, b) => a.localeCompare(b, 'fa'))) {
    ordered.push(extra);
  }
  return ordered;
}

/**
 * Translates mutation errors (especially HTTP 409 conflicts such as "student is already with
 * another teacher" or "session closed") into structured Persian messages and instructs the caller
 * to re-fetch the live board without optimistic state.
 */
export function resolveMutationError(
  err: unknown,
  fallbackMessage = 'عملیات با خطا مواجه شد'
): MutationErrorResolution {
  if (isApiError(err)) {
    const serverMsg = safeStr(err.message);
    if (err.isConflict) {
      return {
        status: 409,
        code: err.code,
        message: serverMsg || 'تداخل در وضعیت فعلی رخ داده است؛ جدول دوباره همگام‌سازی شد.',
        isConflict: true,
        isForbidden: false,
        isNetworkError: false,
        shouldRefetchBoard: true,
      };
    }
    if (err.isForbidden) {
      return {
        status: 403,
        code: err.code,
        message: serverMsg || 'شما مجوز انجام این عملیات را ندارید',
        isConflict: false,
        isForbidden: true,
        isNetworkError: false,
        shouldRefetchBoard: false,
      };
    }
    if (err.isNetworkError) {
      return {
        status: 0,
        code: err.code,
        message: 'اتصال اینترنت برقرار نیست. لطفاً اتصال شبکه را بررسی کنید.',
        isConflict: false,
        isForbidden: false,
        isNetworkError: true,
        shouldRefetchBoard: false,
      };
    }
    return {
      status: err.status,
      code: err.code,
      message: serverMsg || fallbackMessage,
      isConflict: false,
      isForbidden: false,
      isNetworkError: false,
      shouldRefetchBoard: err.status >= 400 && err.status < 500,
    };
  }

  const plainMsg = err instanceof Error ? safeStr(err.message) : '';
  return {
    status: null,
    code: null,
    message: plainMsg || fallbackMessage,
    isConflict: false,
    isForbidden: false,
    isNetworkError: false,
    shouldRefetchBoard: false,
  };
}

export type TodayCatalogResource = 'templates' | 'students' | 'classrooms' | 'instructors';

export type TodayCatalogErrors = Partial<Record<TodayCatalogResource, string>>;

const CATALOG_RESOURCE_LABELS: Record<TodayCatalogResource, string> = {
  templates: 'فهرست الگوهای حضور',
  students: 'فهرست دانش‌آموزان',
  classrooms: 'فهرست کلاس‌ها',
  instructors: 'فهرست مدرسین',
};

/**
 * Formats a catalog fetch failure (including HTTP 403 on a single resource) into a
 * localized error string suitable for inline section alerts and modals.
 */
export function resolveCatalogResourceError(
  resource: TodayCatalogResource,
  err: unknown
): string {
  const label = CATALOG_RESOURCE_LABELS[resource];
  const resolved = resolveMutationError(err, `خطا در بارگذاری ${label}`);
  if (resolved.isForbidden) {
    return `عدم دسترسی به ${label}${resolved.message ? `: ${resolved.message}` : ''}`;
  }
  return resolved.message;
}

/**
 * Joins all active per-resource catalog errors into a single banner summary, or null when clean.
 */
export function summarizeCatalogErrors(errors: TodayCatalogErrors): string | null {
  const messages = (Object.keys(CATALOG_RESOURCE_LABELS) as TodayCatalogResource[])
    .map((key) => errors[key])
    .filter((msg): msg is string => Boolean(msg));
  return messages.length > 0 ? messages.join(' • ') : null;
}

export const DEFAULT_TEACHER_PANEL_URL = 'https://teacher.famoacademy.ir';

function parseSafeHttpUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Builds the full teacher check-in URL encoded inside the rotating QR code, e.g.
 * `https://teacher.famoacademy.ir/checkin?session=2&token=...`.
 * Validates that the base URL uses http(s) and falls back to the production teacher domain.
 */
export function buildTeacherCheckinUrl(
  teacherBaseUrl: string | undefined | null,
  dailySessionId: number,
  token: string
): string {
  const base =
    parseSafeHttpUrl(teacherBaseUrl || '') ??
    new URL(DEFAULT_TEACHER_PANEL_URL);
  const cleanPath = base.pathname.replace(/\/+$/, '');
  const checkinPath = cleanPath.toLowerCase().endsWith('/checkin')
    ? cleanPath
    : `${cleanPath}/checkin`;
  const target = new URL(`${base.origin}${checkinPath}`);
  target.searchParams.set('session', String(dailySessionId));
  target.searchParams.set('token', token);
  return target.toString();
}

export function normalizeCheckinQrResponse(
  raw: unknown,
  sessionId: number,
  teacherBaseUrl: string = DEFAULT_TEACHER_PANEL_URL
): CheckinQrData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  let token = safeStr(obj.token ?? obj.qr_token ?? '');
  let dailySessionId = Number(obj.daily_session_id ?? obj.session_id ?? sessionId) || sessionId;

  const explicitUrl = safeStr(obj.checkin_url ?? obj.qr_url ?? obj.url ?? '');
  const rawPayload = safeStr(obj.qr_payload ?? obj.qr_data ?? obj.payload ?? '');

  // If the API packed raw JSON like {"daily_session_id":2,"token":"..."} into qr_payload,
  // extract its fields so we can emit a real scannable check-in URL instead of raw JSON.
  if (rawPayload && rawPayload.startsWith('{') && (!token || dailySessionId <= 0)) {
    try {
      const parsedJson = JSON.parse(rawPayload) as Record<string, unknown>;
      if (parsedJson && typeof parsedJson === 'object') {
        const jsonId = Number(parsedJson.daily_session_id ?? parsedJson.session_id ?? parsedJson.session);
        if (Number.isFinite(jsonId) && jsonId > 0) {
          dailySessionId = jsonId;
        }
        const jsonToken = safeStr(parsedJson.token ?? parsedJson.qr_token ?? '');
        if (jsonToken) {
          token = jsonToken;
        }
      }
    } catch {
      // ignore malformed JSON payload
    }
  }

  // Prefer an already-valid http(s) URL from the server; otherwise construct the URL from config.
  const validServerUrl =
    parseSafeHttpUrl(explicitUrl)?.toString() ??
    parseSafeHttpUrl(rawPayload)?.toString() ??
    '';

  const qrPayload =
    validServerUrl ||
    (token && dailySessionId > 0
      ? buildTeacherCheckinUrl(teacherBaseUrl, dailySessionId, token)
      : '');
  if (!qrPayload) return null;

  const rawPeriod = Number(obj.period_seconds ?? 0);
  const periodSeconds =
    Number.isFinite(rawPeriod) && rawPeriod > 0
      ? Math.round(rawPeriod)
      : DEFAULT_QR_PERIOD_SECONDS;

  let expiresIn = Number(
    obj.expires_in ?? obj.remaining_seconds ?? obj.ttl ?? obj.seconds_remaining ?? 0
  );
  const expiresAt = safeStr(obj.expires_at ?? '') || null;
  const serverTime = safeStr(obj.server_time ?? '') || null;

  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    if (expiresAt) {
      const endMs = Date.parse(expiresAt);
      const baseMs = serverTime ? Date.parse(serverTime) : Date.now();
      if (Number.isFinite(endMs) && Number.isFinite(baseMs)) {
        expiresIn = Math.max(1, Math.min(periodSeconds, Math.ceil((endMs - baseMs) / 1000)));
      }
    }
  }
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    expiresIn = periodSeconds;
  }

  return {
    daily_session_id: dailySessionId,
    token,
    qr_payload: qrPayload,
    expires_in: Math.min(periodSeconds, Math.max(1, Math.round(expiresIn))),
    period_seconds: periodSeconds,
    expires_at: expiresAt,
    server_time: serverTime,
  };
}

export function normalizeTemplateOptions(raw: unknown): SessionTemplateOption[] {
  return extractArray(raw, ['items', 'templates', 'session_templates'])
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: Number(item.id) || 0,
      name: safeStr(item.name || '') || `الگو #${item.id}`,
      weekday: Number(item.weekday ?? 4),
      is_active: item.is_active === undefined ? true : toBool(item.is_active),
      student_count: Array.isArray(item.student_ids)
        ? item.student_ids.length
        : Array.isArray(item.students)
          ? item.students.length
          : item.student_count !== undefined
            ? Number(item.student_count)
            : undefined,
      classroom_count: Array.isArray(item.classrooms)
        ? item.classrooms.length
        : item.classroom_count !== undefined
          ? Number(item.classroom_count)
          : undefined,
    }))
    .filter((t) => t.id > 0);
}

export function normalizeCatalogStudents(raw: unknown): CatalogStudent[] {
  return extractArray(raw, ['items', 'students'])
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: Number(item.id) || 0,
      name: safeStr(item.name ?? item.full_name ?? ''),
      phone: safeStr(item.phone ?? ''),
      national_id: safeStr(item.national_id ?? ''),
      grade:
        item.grade !== undefined && item.grade !== null && String(item.grade) !== ''
          ? Number(item.grade)
          : null,
      field: safeStr(item.field || 'عمومی') || 'عمومی',
      is_active:
        item.status !== undefined
          ? Number(item.status) !== 0
          : item.is_active !== undefined
            ? toBool(item.is_active)
            : true,
    }))
    .filter((s) => s.id > 0 && s.name.length > 0 && s.is_active);
}

export function normalizeCatalogClassrooms(raw: unknown): CatalogClassroom[] {
  return extractArray(raw, ['items', 'classrooms'])
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: Number(item.id) || 0,
      name: safeStr(item.name ?? item.class_name ?? item.classroom_name ?? ''),
      field: safeStr(item.field ?? '') || null,
      instructor_id:
        item.instructor_id !== undefined && item.instructor_id !== null
          ? Number(item.instructor_id) || null
          : null,
      teacher_name: safeStr(item.teacher_name ?? item.instructor_name ?? '') || null,
      sort_order: Number(item.sort_order ?? idx + 1) || 0,
      is_active: item.is_active === undefined ? true : toBool(item.is_active),
    }))
    .filter((c) => c.id > 0 && c.name.length > 0 && c.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
}

export function normalizeCatalogInstructors(raw: unknown): CatalogInstructor[] {
  return extractArray(raw, ['items', 'instructors'])
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: Number(item.id) || 0,
      name: safeStr(item.name ?? item.full_name ?? ''),
      title: safeStr(item.title ?? '') || null,
      phone: safeStr(item.phone ?? '') || null,
    }))
    .filter((i) => i.id > 0 && i.name.length > 0);
}

export function formatTimePersian(isoOrTime: string | null | undefined): string {
  if (!isoOrTime) return '—';
  const str = safeStr(isoOrTime);
  if (!str) return '—';
  const formatted = formatTehranTime(str, { persianDigits: true, fallback: '' });
  return formatted || toPersianDigits(str);
}

export function formatDateJalaliPersian(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const str = safeStr(isoDate);
  if (!str) return '—';
  const ymd = toTehranGregorianIsoDate(str);
  if (ymd) {
    return toPersianDigits(formatGregorianToJalali(ymd));
  }
  return toPersianDigits(str);
}

/**
 * Returns JS weekday (0=Sun..6=Sat) for an arbitrary `YYYY-MM-DD` date in `Asia/Tehran`.
 */
export function getWeekdayFromIsoDate(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const ymd = toTehranGregorianIsoDate(isoDate);
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const parsed = new Date(`${ymd}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  return getTehranDateTimeParts(parsed).weekday;
}

export function formatSessionDateWithWeekday(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const jalali = formatDateJalaliPersian(isoDate);
  const weekday = getWeekdayFromIsoDate(isoDate);
  if (weekday === null) return jalali;
  return `${getWeekdayLabelFa(weekday)} ${jalali}`;
}

function toNonNegativeInt(val: unknown): number {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

/**
 * Normalizes rows returned by `GET /api/v1/daily-sessions`.
 */
export function normalizeSessionHistoryResponse(raw: unknown): DailySessionHistoryItem[] {
  return extractArray(raw, ['items', 'sessions', 'daily_sessions'])
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const base = normalizeSessionInfo(item);
      if (!base) return null;
      return {
        ...base,
        student_count: toNonNegativeInt(item.student_count),
        present_count: toNonNegativeInt(item.present_count),
        absent_count: toNonNegativeInt(item.absent_count),
        exam_entered_count: toNonNegativeInt(item.exam_entered_count),
        classroom_count: toNonNegativeInt(item.classroom_count),
        referral_count: toNonNegativeInt(item.referral_count),
        completed_referral_count: toNonNegativeInt(item.completed_referral_count),
        no_show_count: toNonNegativeInt(item.no_show_count),
        teacher_checkin_count: toNonNegativeInt(item.teacher_checkin_count),
      };
    })
    .filter((item): item is DailySessionHistoryItem => item !== null);
}
