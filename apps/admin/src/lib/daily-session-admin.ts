import { splitTehranJalaliDateTime, toPersianDigits, toTehranGregorianIsoDate } from '@famo/ui';
import {
  SESSION_TEMPLATE_EDIT_WARNING,
  SESSION_TEMPLATE_WEEKDAYS,
  TEMPLATE_ACADEMIC_FIELDS,
  TEMPLATE_GRADES,
  bulkAddStudentsByFilter,
  normalizeSessionClassroomsList,
  normalizeSessionTemplate,
  normalizeSessionTemplatesList,
  normalizeTemplateStudentsList,
  reorderFieldClassrooms,
  serializeTemplateClassroomsPayload,
  type SessionTemplateClassroomItem,
  type SessionTemplateRecord,
  type SessionTemplateWeekday,
} from '@famo/feature-appointments';
import type { Instructor } from '../types';
import { safeTrim, isValidIranianPhone } from './exam-math';
import { normalizeBoolean } from './admissions-testimonials';

export {
  SESSION_TEMPLATE_EDIT_WARNING,
  SESSION_TEMPLATE_WEEKDAYS,
  TEMPLATE_ACADEMIC_FIELDS,
  TEMPLATE_GRADES,
  bulkAddStudentsByFilter,
  normalizeSessionClassroomsList as normalizeTutoringClassroomsList,
  normalizeSessionTemplate,
  normalizeSessionTemplatesList,
  normalizeTemplateStudentsList as normalizeStudentsList,
  reorderFieldClassrooms,
  serializeTemplateClassroomsPayload,
  type SessionTemplateClassroomItem,
  type SessionTemplateRecord,
  type SessionTemplateWeekday,
};

export interface InternalManagerRecord {
  id: number;
  user_id: number;
  full_name: string;
  phone: string;
  username: string;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export type TeacherCheckinMethod = 'qr' | 'manual';

export interface TeacherCheckinRecord {
  id: number;
  instructor_id: number | null;
  instructor_name: string;
  is_guest: boolean;
  classroom_name: string | null;
  daily_session_id: number | null;
  session_date: string | null;
  method: TeacherCheckinMethod;
  checked_in_at: string | null;
  recorded_by_id: number | null;
  recorded_by_name: string | null;
  reason: string | null;
}

export function instructorHasAccount(instructor: Instructor): boolean {
  if (typeof instructor.has_account === 'boolean') return instructor.has_account;
  if (typeof instructor.has_account === 'number') return instructor.has_account === 1;
  if (instructor.user_id !== null && instructor.user_id !== undefined && Number(instructor.user_id) > 0) {
    return true;
  }
  if (instructor.account_username && safeTrim(instructor.account_username) !== '') {
    return true;
  }
  if (instructor.username && safeTrim(instructor.username) !== '') {
    return true;
  }
  return false;
}

export function getInstructorPhone(instructor: Instructor): string {
  return safeTrim(instructor.phone ?? '');
}

export function normalizeInternalManager(raw: Record<string, unknown>): InternalManagerRecord {
  const activeRaw =
    raw.is_active !== undefined
      ? raw.is_active
      : raw.status !== undefined
        ? raw.status
        : true;
  const phone = safeTrim(raw.phone ?? raw.mobile ?? '');
  const username = safeTrim(raw.username ?? phone);
  const fullName = safeTrim(raw.full_name ?? raw.name ?? username);

  return {
    id: Number(raw.id) || 0,
    user_id: Number(raw.user_id ?? raw.id) || 0,
    full_name: fullName,
    phone,
    username,
    is_active: normalizeBoolean(activeRaw),
    created_at: raw.created_at ? String(raw.created_at) : null,
    updated_at: raw.updated_at ? String(raw.updated_at) : null,
  };
}

export function normalizeInternalManagersList(raw: unknown): InternalManagerRecord[] {
  const list = extractArrayFromPayload(raw, ['items', 'managers', 'internal_managers', 'users']);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(normalizeInternalManager)
    .filter((item) => item.id > 0);
}

export function validateInternalManagerForm(input: {
  full_name: string;
  phone: string;
}): Partial<Record<'full_name' | 'phone', string>> {
  const errors: Partial<Record<'full_name' | 'phone', string>> = {};
  const fullName = safeTrim(input.full_name);
  if (!fullName) {
    errors.full_name = 'نام و نام خانوادگی مدیر داخلی الزامی است';
  } else if (fullName.length < 2) {
    errors.full_name = 'نام و نام خانوادگی باید حداقل ۲ کاراکتر باشد';
  }

  const phone = safeTrim(input.phone);
  if (!phone) {
    errors.phone = 'شماره موبایل الزامی است';
  } else if (!isValidIranianPhone(phone)) {
    errors.phone = 'شماره موبایل معتبر نیست (مثال: 09123456789)';
  }

  return errors;
}

export function normalizeTeacherCheckin(raw: Record<string, unknown>): TeacherCheckinRecord {
  const methodRaw = safeTrim(raw.method ?? raw.checkin_method ?? 'qr').toLowerCase();
  const method: TeacherCheckinMethod = methodRaw === 'manual' ? 'manual' : 'qr';

  const instructorObj =
    raw.instructor && typeof raw.instructor === 'object'
      ? (raw.instructor as Record<string, unknown>)
      : null;
  const recordedByObj =
    raw.recorded_by_user && typeof raw.recorded_by_user === 'object'
      ? (raw.recorded_by_user as Record<string, unknown>)
      : raw.recorded_by && typeof raw.recorded_by === 'object'
        ? (raw.recorded_by as Record<string, unknown>)
        : raw.actor && typeof raw.actor === 'object'
          ? (raw.actor as Record<string, unknown>)
          : null;

  const instructorId =
    raw.instructor_id !== undefined && raw.instructor_id !== null
      ? Number(raw.instructor_id)
      : instructorObj?.id
        ? Number(instructorObj.id)
        : null;

  const guestName = safeTrim(raw.guest_teacher_name ?? raw.guest_name ?? '');
  const isGuest =
    normalizeBoolean(raw.is_guest ?? raw.is_guest_teacher ?? false) ||
    (instructorId === null && guestName.length > 0);

  const instructorName =
    (isGuest && guestName) ||
    safeTrim(
      raw.instructor_name ??
        raw.teacher_name ??
        instructorObj?.name ??
        instructorObj?.full_name ??
        ''
    ) ||
    (instructorId ? `استاد #${toPersianDigits(instructorId)}` : 'نامشخص');

  const recordedById =
    typeof raw.recorded_by === 'number' || typeof raw.recorded_by === 'string'
      ? Number(raw.recorded_by) || null
      : raw.recorded_by_id !== undefined && raw.recorded_by_id !== null
        ? Number(raw.recorded_by_id) || null
        : recordedByObj?.id
          ? Number(recordedByObj.id) || null
          : null;

  const recordedByName =
    safeTrim(
      raw.recorded_by_name ??
        raw.recorded_by_full_name ??
        recordedByObj?.full_name ??
        recordedByObj?.name ??
        recordedByObj?.username ??
        ''
    ) || null;

  const checkedInAt = safeTrim(raw.checked_in_at ?? raw.created_at ?? '') || null;
  // Derive the session date from the check-in TIMESTAMP in Asia/Tehran
  // (raw .slice(0,10) on a UTC timestamp showed yesterday between 00:00–03:30 Tehran).
  const sessionDate =
    safeTrim(raw.session_date ?? '') ||
    (checkedInAt ? toTehranGregorianIsoDate(checkedInAt) || null : null);

  return {
    id: Number(raw.id) || 0,
    instructor_id: Number.isFinite(instructorId as number) ? instructorId : null,
    instructor_name: instructorName,
    is_guest: isGuest,
    classroom_name: safeTrim(raw.classroom_name ?? '') || null,
    daily_session_id:
      raw.daily_session_id !== undefined && raw.daily_session_id !== null
        ? Number(raw.daily_session_id) || null
        : null,
    session_date: sessionDate,
    method,
    checked_in_at: checkedInAt,
    recorded_by_id: recordedById,
    recorded_by_name: recordedByName,
    reason: safeTrim(raw.reason ?? raw.note ?? '') || null,
  };
}

export function normalizeTeacherCheckinsList(raw: unknown): TeacherCheckinRecord[] {
  const list = extractArrayFromPayload(raw, ['items', 'checkins', 'records']);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(normalizeTeacherCheckin)
    .filter((item) => item.id > 0);
}

export function formatCheckinDateTimeJalali(rawIso: string | null | undefined): {
  dateLabel: string;
  timeLabel: string;
} {
  if (!rawIso) return { dateLabel: '—', timeLabel: '—' };
  const str = String(rawIso).trim();
  if (!str) return { dateLabel: '—', timeLabel: '—' };
  const result = splitTehranJalaliDateTime(str, { persianDigits: true, fallback: '—' });
  return {
    dateLabel: result.dateLabel !== '—' ? result.dateLabel : toPersianDigits(str),
    timeLabel: result.timeLabel,
  };
}

function extractArrayFromPayload(raw: unknown, keys: readonly string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as unknown[];
      }
    }
    if (obj.data && Array.isArray(obj.data)) {
      return obj.data as unknown[];
    }
  }
  return [];
}
