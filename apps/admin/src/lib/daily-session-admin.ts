import type { CanonicalSessionTemplateClassroom } from '@famo/api-client';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import type { AcademicField, Instructor, Student, TutoringClassroom } from '../types';
import { safeTrim, isValidIranianPhone } from './exam-math';
import { normalizeBoolean } from './admissions-testimonials';

export const SESSION_TEMPLATE_EDIT_WARNING = 'ویرایش الگو فقط روی جلسه‌های بعدی اثر دارد';

export type SessionTemplateWeekday = 4 | 5;

export const SESSION_TEMPLATE_WEEKDAYS: ReadonlyArray<{
  weekday: SessionTemplateWeekday;
  label: string;
  defaultName: string;
}> = [
  { weekday: 4, label: 'پنجشنبه', defaultName: 'الگوی حضور پنجشنبه' },
  { weekday: 5, label: 'جمعه', defaultName: 'الگوی حضور جمعه' },
];

export const TEMPLATE_ACADEMIC_FIELDS: ReadonlyArray<AcademicField> = [
  'تجربی',
  'ریاضی',
  'انسانی',
  'راهنمایی',
  'زبان',
  'هنر',
  'عمومی',
];

export const TEMPLATE_GRADES: ReadonlyArray<number> = [7, 8, 9, 10, 11, 12];

export interface InternalManagerRecord {
  id: number;
  full_name: string;
  phone: string;
  username: string;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface SessionTemplateClassroomItem {
  field: string;
  classroom_id: number;
  classroom_name?: string;
  sort_order: number;
}

export interface SessionTemplateRecord {
  id: number;
  name: string;
  weekday: number;
  is_active: boolean;
  student_ids: number[];
  classrooms: SessionTemplateClassroomItem[];
  created_at: string | null;
  updated_at: string | null;
}

export type TeacherCheckinMethod = 'qr' | 'manual';

export interface TeacherCheckinRecord {
  id: number;
  instructor_id: number | null;
  instructor_name: string;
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

export function normalizeSessionTemplate(raw: Record<string, unknown>): SessionTemplateRecord {
  const rawStudents = Array.isArray(raw.student_ids)
    ? raw.student_ids
    : Array.isArray(raw.students)
      ? raw.students
      : [];

  const studentIdsSet = new Set<number>();
  for (const item of rawStudents) {
    if (typeof item === 'number' || typeof item === 'string') {
      const id = Number(item);
      if (Number.isInteger(id) && id > 0) studentIdsSet.add(id);
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const id = Number(rec.student_id ?? rec.id);
      if (Number.isInteger(id) && id > 0) studentIdsSet.add(id);
    }
  }

  const rawClassrooms = Array.isArray(raw.classrooms) ? raw.classrooms : [];
  const classrooms: SessionTemplateClassroomItem[] = rawClassrooms
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      field: safeTrim(item.field ?? 'عمومی') || 'عمومی',
      classroom_id: Number(item.classroom_id ?? item.id) || 0,
      classroom_name: safeTrim(item.classroom_name ?? item.name ?? '') || undefined,
      sort_order:
        item.sort_order !== undefined && item.sort_order !== null
          ? Number(item.sort_order)
          : idx + 1,
    }))
    .filter((item) => item.classroom_id > 0);

  return {
    id: Number(raw.id) || 0,
    name: safeTrim(raw.name ?? ''),
    weekday: Number(raw.weekday ?? 4),
    is_active: raw.is_active === undefined ? true : normalizeBoolean(raw.is_active),
    student_ids: Array.from(studentIdsSet),
    classrooms,
    created_at: raw.created_at ? String(raw.created_at) : null,
    updated_at: raw.updated_at ? String(raw.updated_at) : null,
  };
}

export function normalizeSessionTemplatesList(raw: unknown): SessionTemplateRecord[] {
  const list = extractArrayFromPayload(raw, ['items', 'templates', 'session_templates']);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(normalizeSessionTemplate)
    .filter((item) => item.id > 0);
}

export function normalizeTutoringClassroomsList(raw: unknown): TutoringClassroom[] {
  const list = extractArrayFromPayload(raw, ['items', 'classrooms']);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: Number(item.id) || 0,
      name: safeTrim(item.name ?? item.class_name ?? item.classroom_name ?? ''),
      sort_order: Number(item.sort_order ?? idx + 1) || 0,
      is_active: item.is_active === undefined ? true : normalizeBoolean(item.is_active),
    }))
    .filter((item) => item.id > 0 && item.name.length > 0)
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
}

export function normalizeStudentsList(raw: unknown): Student[] {
  const list = extractArrayFromPayload(raw, ['items', 'students']);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: Number(item.id) || 0,
      name: safeTrim(item.name ?? item.full_name ?? ''),
      phone: safeTrim(item.phone ?? ''),
      national_id: safeTrim(item.national_id ?? ''),
      grade: Number(item.grade) || 0,
      field: (safeTrim(item.field ?? '') || 'عمومی') as AcademicField,
      status: item.status !== undefined ? Number(item.status) : 1,
      is_active: item.is_active !== undefined ? Number(item.is_active) : 1,
    }))
    .filter((item) => item.id > 0 && item.name.length > 0);
}

/**
 * Bulk-adds matching students (filtered by optional grade and/or field) into `currentIds`
 * without duplicating already-selected students.
 */
export function bulkAddStudentsByFilter(
  currentIds: readonly number[],
  allStudents: readonly Student[],
  filters: { grade?: number | '' | null; field?: string | '' | null }
): { nextIds: number[]; addedCount: number } {
  const gradeFilter =
    filters.grade !== undefined && filters.grade !== null && filters.grade !== ''
      ? Number(filters.grade)
      : null;
  const fieldFilter = safeTrim(filters.field ?? '');

  const existing = new Set<number>(currentIds);
  let addedCount = 0;

  for (const student of allStudents) {
    const isActive =
      student.status !== undefined
        ? Number(student.status) !== 0
        : student.is_active !== undefined
          ? Number(student.is_active) !== 0
          : true;
    if (!isActive) continue;
    if (gradeFilter !== null && Number(student.grade) !== gradeFilter) continue;
    if (fieldFilter && safeTrim(student.field) !== fieldFilter) continue;
    if (!existing.has(student.id)) {
      existing.add(student.id);
      addedCount += 1;
    }
  }

  return {
    nextIds: Array.from(existing),
    addedCount,
  };
}

/**
 * Reorders a classroom column within its `field` group and normalizes `sort_order` (1..N)
 * for all items in that field.
 */
export function reorderFieldClassrooms(
  allClassrooms: readonly SessionTemplateClassroomItem[],
  field: string,
  classroomId: number,
  direction: 'up' | 'down'
): SessionTemplateClassroomItem[] {
  const normalizedField = safeTrim(field) || 'عمومی';
  const group = allClassrooms
    .filter((c) => (safeTrim(c.field) || 'عمومی') === normalizedField)
    .sort((a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id);

  const currentIndex = group.findIndex((c) => c.classroom_id === classroomId);
  if (currentIndex === -1) return [...allClassrooms];

  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= group.length) return [...allClassrooms];

  const reorderedGroup = [...group];
  const [moved] = reorderedGroup.splice(currentIndex, 1);
  reorderedGroup.splice(targetIndex, 0, moved);

  const normalizedGroup = reorderedGroup.map((item, idx) => ({
    ...item,
    field: normalizedField,
    sort_order: idx + 1,
  }));

  const others = allClassrooms.filter((c) => (safeTrim(c.field) || 'عمومی') !== normalizedField);
  return [...others, ...normalizedGroup];
}

export function serializeTemplateClassroomsPayload(
  classrooms: readonly SessionTemplateClassroomItem[]
): CanonicalSessionTemplateClassroom[] {
  // Normalize sort_order per field cleanly (1..N)
  const byField = new Map<string, SessionTemplateClassroomItem[]>();
  for (const item of classrooms) {
    const fieldKey = safeTrim(item.field) || 'عمومی';
    const list = byField.get(fieldKey) ?? [];
    list.push(item);
    byField.set(fieldKey, list);
  }

  const serialized: CanonicalSessionTemplateClassroom[] = [];
  for (const [fieldKey, items] of byField.entries()) {
    const sorted = [...items].sort(
      (a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id
    );
    sorted.forEach((item, idx) => {
      serialized.push({
        field: fieldKey,
        classroom_id: item.classroom_id,
        sort_order: idx + 1,
      });
    });
  }
  return serialized;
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

  const instructorName =
    safeTrim(
      raw.instructor_name ??
        raw.teacher_name ??
        instructorObj?.name ??
        instructorObj?.full_name ??
        ''
    ) || (instructorId ? `استاد #${toPersianDigits(instructorId)}` : 'نامشخص');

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
  const sessionDate =
    safeTrim(raw.session_date ?? '') ||
    (checkedInAt && /^\d{4}-\d{2}-\d{2}/.test(checkedInAt) ? checkedInAt.slice(0, 10) : null);

  return {
    id: Number(raw.id) || 0,
    instructor_id: Number.isFinite(instructorId as number) ? instructorId : null,
    instructor_name: instructorName,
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
  const datePart = str.slice(0, 10);
  const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(datePart)
    ? toPersianDigits(formatGregorianToJalali(datePart))
    : toPersianDigits(str);

  const timeMatch = str.match(/[T ](\d{2}:\d{2})/);
  const timeLabel = timeMatch ? toPersianDigits(timeMatch[1]) : '—';
  return { dateLabel, timeLabel };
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
