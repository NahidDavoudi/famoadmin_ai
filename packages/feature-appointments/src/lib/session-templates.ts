import { safeTrim, type AcademicField, type Student } from '@famo/feature-core';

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

export interface SessionTemplateClassroomItem {
  field: string;
  classroom_id: number;
  classroom_name?: string;
  sort_order: number;
}

export interface SessionTemplateClassroomPayload {
  field: string;
  classroom_id: number;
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

export interface SessionClassroomOption {
  id: number;
  name: string;
  field: string | null;
  instructor_id: number | null;
  teacher_name: string | null;
  sort_order: number;
  is_active: boolean;
  lessons: string[];
}

function normalizeFlag(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes' || s === 'active';
  }
  return Boolean(val);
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
    is_active: raw.is_active === undefined ? true : normalizeFlag(raw.is_active),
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

export function normalizeSessionClassroomsList(raw: unknown): SessionClassroomOption[] {
  const list = extractArrayFromPayload(raw, ['items', 'classrooms']);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const rawInstructorId = item.instructor_id ?? item.teacher_id;
      const parsedInstructorId =
        rawInstructorId !== undefined && rawInstructorId !== null && rawInstructorId !== ''
          ? Number(rawInstructorId)
          : null;
      const instructorId =
        parsedInstructorId !== null && Number.isInteger(parsedInstructorId) && parsedInstructorId > 0
          ? parsedInstructorId
          : null;
      const fieldStr = safeTrim(item.field ?? '');
      const teacherNameStr = safeTrim(
        item.teacher_name ?? item.instructor_name ?? ''
      );
      return {
        id: Number(item.id ?? item.classroom_id) || 0,
        name: safeTrim(item.name ?? item.class_name ?? item.classroom_name ?? ''),
        field: fieldStr || null,
        instructor_id: instructorId,
        teacher_name: teacherNameStr || null,
        sort_order: Number(item.sort_order ?? idx + 1) || 0,
        is_active: item.is_active === undefined ? true : normalizeFlag(item.is_active),
        lessons: Array.isArray(item.lessons)
          ? item.lessons
              .map((l) => safeTrim(l))
              .filter((l): l is string => l.length > 0)
          : [],
      };
    })
    .filter((item) => item.id > 0 && item.name.length > 0)
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
}

export function normalizeTemplateStudentsList(raw: unknown): Student[] {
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
): SessionTemplateClassroomPayload[] {
  const byField = new Map<string, SessionTemplateClassroomItem[]>();
  for (const item of classrooms) {
    const fieldKey = safeTrim(item.field) || 'عمومی';
    const list = byField.get(fieldKey) ?? [];
    list.push(item);
    byField.set(fieldKey, list);
  }

  const serialized: SessionTemplateClassroomPayload[] = [];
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
