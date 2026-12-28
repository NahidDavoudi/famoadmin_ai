import { safeTrim } from '@famo/feature-core';

/**
 * Official instructor record used for classroom default teacher & per-session substitute selection.
 */
export interface OfficialInstructorOption {
  id: number;
  name: string;
  title: string | null;
  phone: string | null;
  is_active: boolean;
}

/**
 * Three mutually exclusive teacher assignment modes on a daily-session classroom instance:
 * - `default`: uses the classroom's default official teacher (`instructor_id`)
 * - `official_substitute`: overrides with another official instructor (`override_instructor_id`)
 * - `guest`: overrides with a guest teacher (`is_guest_teacher: true`, `guest_teacher_name: string`)
 */
export type SessionTeacherOverrideMode = 'default' | 'official_substitute' | 'guest';

export interface SessionTeacherOverrideInput {
  override_instructor_id?: number | null;
  guest_teacher_name?: string | null;
  is_guest_teacher?: boolean | null;
}

export interface SessionTeacherOverridePayload {
  override_instructor_id: number | null;
  guest_teacher_name: string | null;
  is_guest_teacher: boolean;
}

export interface SessionTeacherValidationResult {
  valid: boolean;
  mode: SessionTeacherOverrideMode;
  error: string | null;
  payload: SessionTeacherOverridePayload | null;
}

export interface EffectiveSessionTeacher {
  mode: SessionTeacherOverrideMode;
  instructor_id: number | null;
  display_name: string | null;
  is_guest: boolean;
  is_override: boolean;
  /** True when the classroom has a legacy free-text `teacher_name` without an official `instructor_id`. */
  is_legacy_unlinked: boolean;
}

export interface ClassroomFormValues {
  name: string;
  field: string;
  instructor_id: number | null;
  is_active: boolean;
}

export interface ClassroomFormErrors {
  name?: string;
  instructor_id?: string;
}

function normalizeBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes' || s === 'active';
  }
  return Boolean(val);
}

function parsePositiveInt(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Normalizes any `/api/v1/instructors` response shape into a clean list of official instructors.
 */
export function normalizeOfficialInstructorsList(raw: unknown): OfficialInstructorOption[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.instructors)) list = obj.instructors;
    else if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.data)) list = obj.data;
  }

  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const id = parsePositiveInt(item.id ?? item.instructor_id) ?? 0;
      const name = safeTrim(item.name ?? item.full_name ?? '');
      const title = safeTrim(item.title ?? '') || null;
      const phone = safeTrim(item.phone ?? '') || null;
      const is_active =
        item.is_active === undefined ? true : normalizeBool(item.is_active);
      return { id, name, title, phone, is_active };
    })
    .filter((item) => item.id > 0 && item.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

/**
 * Validates the classroom create/edit form.
 * - `name` is required.
 * - `instructor_id` is nullable (no default teacher allowed). If provided, must be a positive integer.
 */
export function validateClassroomForm(values: {
  name: string;
  instructor_id?: number | null;
}): ClassroomFormErrors {
  const errors: ClassroomFormErrors = {};
  if (!safeTrim(values.name)) {
    errors.name = 'وارد کردن نام کلاس الزامی است';
  }
  if (
    values.instructor_id !== undefined &&
    values.instructor_id !== null &&
    parsePositiveInt(values.instructor_id) === null
  ) {
    errors.instructor_id = 'شناسه مدرس رسمی معتبر نیست';
  }
  return errors;
}

/**
 * Enforces strict mutual exclusivity on a daily-session classroom teacher override:
 * - State 1 (`default`): no `override_instructor_id`, `is_guest_teacher = false`, no `guest_teacher_name`
 * - State 2 (`official_substitute`): positive `override_instructor_id`, `is_guest_teacher = false`, no `guest_teacher_name`
 * - State 3 (`guest`): `is_guest_teacher = true`, non-empty `guest_teacher_name`, `override_instructor_id = null`
 *
 * Rejects any attempt to specify BOTH an official substitute AND a guest teacher simultaneously.
 */
export function validateSessionTeacherOverride(
  input: SessionTeacherOverrideInput
): SessionTeacherValidationResult {
  const hasRawOverrideId =
    input.override_instructor_id !== undefined &&
    input.override_instructor_id !== null &&
    String(input.override_instructor_id).trim() !== '';
  const overrideInstructorId = parsePositiveInt(input.override_instructor_id);
  const guestName = safeTrim(input.guest_teacher_name ?? '');
  const isGuestFlag = Boolean(input.is_guest_teacher);

  const wantsGuest = isGuestFlag || guestName.length > 0;

  if (hasRawOverrideId && wantsGuest) {
    return {
      valid: false,
      mode: 'default',
      error: 'امکان انتخاب همزمان مدرس جایگزین رسمی و مدرس مهمان برای یک جلسه وجود ندارد.',
      payload: null,
    };
  }

  if (hasRawOverrideId) {
    if (overrideInstructorId === null) {
      return {
        valid: false,
        mode: 'official_substitute',
        error: 'لطفاً یک مدرس رسمی معتبر برای جایگزینی انتخاب کنید.',
        payload: null,
      };
    }
    return {
      valid: true,
      mode: 'official_substitute',
      error: null,
      payload: {
        override_instructor_id: overrideInstructorId,
        guest_teacher_name: null,
        is_guest_teacher: false,
      },
    };
  }

  if (wantsGuest) {
    if (!guestName) {
      return {
        valid: false,
        mode: 'guest',
        error: 'وارد کردن نام مدرس مهمان الزامی است.',
        payload: null,
      };
    }
    if (guestName.length < 2) {
      return {
        valid: false,
        mode: 'guest',
        error: 'نام مدرس مهمان باید حداقل ۲ کاراکتر باشد.',
        payload: null,
      };
    }
    return {
      valid: true,
      mode: 'guest',
      error: null,
      payload: {
        override_instructor_id: null,
        guest_teacher_name: guestName,
        is_guest_teacher: true,
      },
    };
  }

  return {
    valid: true,
    mode: 'default',
    error: null,
    payload: {
      override_instructor_id: null,
      guest_teacher_name: null,
      is_guest_teacher: false,
    },
  };
}

/**
 * Resolves the effective teacher for a classroom or daily-session classroom instance.
 */
export function resolveEffectiveSessionTeacher(
  source: {
    instructor_id?: number | null;
    default_instructor_id?: number | null;
    teacher_name?: string | null;
    default_teacher_name?: string | null;
    override_instructor_id?: number | null;
    override_teacher_name?: string | null;
    guest_teacher_name?: string | null;
    is_guest_teacher?: boolean | null;
  },
  instructorsById?: ReadonlyMap<number, OfficialInstructorOption>
): EffectiveSessionTeacher {
  const isGuest = Boolean(source.is_guest_teacher) && Boolean(safeTrim(source.guest_teacher_name ?? ''));
  if (isGuest) {
    return {
      mode: 'guest',
      instructor_id: null,
      display_name: safeTrim(source.guest_teacher_name ?? ''),
      is_guest: true,
      is_override: true,
      is_legacy_unlinked: false,
    };
  }

  const overrideId = parsePositiveInt(source.override_instructor_id);
  if (overrideId !== null) {
    const official = instructorsById?.get(overrideId);
    const displayName =
      official?.name ||
      safeTrim(source.override_teacher_name ?? '') ||
      `مدرس #${overrideId}`;
    return {
      mode: 'official_substitute',
      instructor_id: overrideId,
      display_name: displayName,
      is_guest: false,
      is_override: true,
      is_legacy_unlinked: false,
    };
  }

  const defaultId = parsePositiveInt(source.default_instructor_id ?? source.instructor_id);
  if (defaultId !== null) {
    const official = instructorsById?.get(defaultId);
    const displayName =
      official?.name ||
      safeTrim(source.default_teacher_name ?? source.teacher_name ?? '') ||
      `مدرس #${defaultId}`;
    return {
      mode: 'default',
      instructor_id: defaultId,
      display_name: displayName,
      is_guest: false,
      is_override: false,
      is_legacy_unlinked: false,
    };
  }

  const legacyName = safeTrim(source.default_teacher_name ?? source.teacher_name ?? '');
  if (legacyName) {
    return {
      mode: 'default',
      instructor_id: null,
      display_name: legacyName,
      is_guest: false,
      is_override: false,
      is_legacy_unlinked: true,
    };
  }

  return {
    mode: 'default',
    instructor_id: null,
    display_name: null,
    is_guest: false,
    is_override: false,
    is_legacy_unlinked: false,
  };
}

// ============================================================================
// Reversible Legacy `teacher_name` -> `instructor_id` Migration Planner
// ============================================================================

const HONORIFIC_PREFIXES = [
  'سرکار خانم',
  'جناب آقای',
  'استاد',
  'دکتر',
  'مهندس',
  'آقای',
  'آقا',
  'خانم',
];

/**
 * Normalizes Persian/Arabic instructor names for deterministic, conservative matching:
 * - Unifies Arabic `ي/ى` -> `ی`, `ك` -> `ک`, `ة` -> `ه`, `أ/إ/آ` -> `ا`
 * - Removes Arabic diacritics & tatweel
 * - Normalizes ZWNJ and repeated whitespace
 * - Strips common leading honorifics (استاد، دکتر، مهندس، آقای، خانم)
 */
export function normalizePersianTeacherName(raw: string | null | undefined): string {
  let s = safeTrim(raw ?? '');
  if (!s) return '';

  s = s
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // Arabic diacritics & tatweel
    .replace(/[يیى]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u200c\u200d]/g, ' ') // ZWNJ / ZWJ -> space
    .replace(/\s+/g, ' ')
    .trim();

  // Strip one or more leading honorifics safely (e.g. "استاد دکتر علی رضایی")
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of HONORIFIC_PREFIXES) {
      const normalizedPrefix = prefix
        .replace(/[يیى]/g, 'ی')
        .replace(/[كک]/g, 'ک')
        .replace(/[أإآ]/g, 'ا');
      if (s.startsWith(`${normalizedPrefix} `)) {
        s = s.slice(normalizedPrefix.length + 1).trim();
        changed = true;
        break;
      }
    }
  }

  return s.toLowerCase();
}

export interface LegacyClassroomMigrationRecord {
  id: number;
  name: string;
  instructor_id: number | null;
  teacher_name: string | null;
}

export interface ClassroomMigrationMatch {
  classroom_id: number;
  classroom_name: string;
  legacy_teacher_name: string;
  matched_instructor_id: number;
  matched_instructor_name: string;
  match_type: 'exact' | 'normalized';
}

export interface ClassroomMigrationAmbiguous {
  classroom_id: number;
  classroom_name: string;
  legacy_teacher_name: string;
  candidates: Array<{ instructor_id: number; instructor_name: string }>;
}

export interface ClassroomMigrationUnmatched {
  classroom_id: number;
  classroom_name: string;
  legacy_teacher_name: string;
}

export interface ClassroomMigrationRollbackEntry {
  classroom_id: number;
  previous_instructor_id: number | null;
  previous_teacher_name: string | null;
}

export interface ClassroomTeacherMigrationPlan {
  dry_run: true;
  matched: ClassroomMigrationMatch[];
  ambiguous: ClassroomMigrationAmbiguous[];
  unmatched: ClassroomMigrationUnmatched[];
  already_linked_ids: number[];
  empty_teacher_ids: number[];
  rollback: ClassroomMigrationRollbackEntry[];
  summary: {
    total_classrooms: number;
    already_linked: number;
    empty_teacher: number;
    matched_unambiguous: number;
    ambiguous_preserved: number;
    unmatched_preserved: number;
  };
}

/**
 * Computes a dry-run, strictly unambiguous, reversible migration plan mapping legacy free-text
 * `tutoring_classrooms.teacher_name` values to official `instructors.id`.
 *
 * Rules:
 * 1. Already-linked classrooms (`instructor_id != null`) are untouched.
 * 2. Classrooms with empty `teacher_name` remain `instructor_id = null`.
 * 3. Only records matching EXACTLY ONE official instructor (first by exact trimmed name, then by
 *    normalized Persian name) are scheduled for migration.
 * 4. Ambiguous (>= 2 matches) and unmatched (0 matches) records are preserved untouched without
 *    data loss and listed explicitly in `ambiguous` / `unmatched`.
 */
export function planClassroomTeacherMigration(
  classrooms: readonly LegacyClassroomMigrationRecord[],
  instructors: readonly OfficialInstructorOption[]
): ClassroomTeacherMigrationPlan {
  const exactIndex = new Map<string, OfficialInstructorOption[]>();
  const normalizedIndex = new Map<string, OfficialInstructorOption[]>();

  for (const inst of instructors) {
    const exactKey = safeTrim(inst.name);
    if (exactKey) {
      const list = exactIndex.get(exactKey) ?? [];
      list.push(inst);
      exactIndex.set(exactKey, list);
    }

    const normKey = normalizePersianTeacherName(inst.name);
    if (normKey) {
      const list = normalizedIndex.get(normKey) ?? [];
      list.push(inst);
      normalizedIndex.set(normKey, list);
    }
  }

  const matched: ClassroomMigrationMatch[] = [];
  const ambiguous: ClassroomMigrationAmbiguous[] = [];
  const unmatched: ClassroomMigrationUnmatched[] = [];
  const alreadyLinkedIds: number[] = [];
  const emptyTeacherIds: number[] = [];
  const rollback: ClassroomMigrationRollbackEntry[] = [];

  for (const classroom of classrooms) {
    if (parsePositiveInt(classroom.instructor_id) !== null) {
      alreadyLinkedIds.push(classroom.id);
      continue;
    }

    const legacyName = safeTrim(classroom.teacher_name ?? '');
    if (!legacyName) {
      emptyTeacherIds.push(classroom.id);
      continue;
    }

    const exactCandidates = exactIndex.get(legacyName) ?? [];
    if (exactCandidates.length === 1) {
      matched.push({
        classroom_id: classroom.id,
        classroom_name: classroom.name,
        legacy_teacher_name: legacyName,
        matched_instructor_id: exactCandidates[0].id,
        matched_instructor_name: exactCandidates[0].name,
        match_type: 'exact',
      });
      rollback.push({
        classroom_id: classroom.id,
        previous_instructor_id: classroom.instructor_id,
        previous_teacher_name: classroom.teacher_name,
      });
      continue;
    }
    if (exactCandidates.length > 1) {
      ambiguous.push({
        classroom_id: classroom.id,
        classroom_name: classroom.name,
        legacy_teacher_name: legacyName,
        candidates: exactCandidates.map((c) => ({
          instructor_id: c.id,
          instructor_name: c.name,
        })),
      });
      continue;
    }

    const normKey = normalizePersianTeacherName(legacyName);
    const normCandidates = normKey ? normalizedIndex.get(normKey) ?? [] : [];
    if (normCandidates.length === 1) {
      matched.push({
        classroom_id: classroom.id,
        classroom_name: classroom.name,
        legacy_teacher_name: legacyName,
        matched_instructor_id: normCandidates[0].id,
        matched_instructor_name: normCandidates[0].name,
        match_type: 'normalized',
      });
      rollback.push({
        classroom_id: classroom.id,
        previous_instructor_id: classroom.instructor_id,
        previous_teacher_name: classroom.teacher_name,
      });
      continue;
    }

    if (normCandidates.length > 1) {
      ambiguous.push({
        classroom_id: classroom.id,
        classroom_name: classroom.name,
        legacy_teacher_name: legacyName,
        candidates: normCandidates.map((c) => ({
          instructor_id: c.id,
          instructor_name: c.name,
        })),
      });
      continue;
    }

    unmatched.push({
      classroom_id: classroom.id,
      classroom_name: classroom.name,
      legacy_teacher_name: legacyName,
    });
  }

  return {
    dry_run: true,
    matched,
    ambiguous,
    unmatched,
    already_linked_ids: alreadyLinkedIds,
    empty_teacher_ids: emptyTeacherIds,
    rollback,
    summary: {
      total_classrooms: classrooms.length,
      already_linked: alreadyLinkedIds.length,
      empty_teacher: emptyTeacherIds.length,
      matched_unambiguous: matched.length,
      ambiguous_preserved: ambiguous.length,
      unmatched_preserved: unmatched.length,
    },
  };
}

/**
 * Pure simulation applying a planned migration while preserving legacy `teacher_name` on
 * matched, ambiguous, and unmatched rows so no data is ever lost.
 */
export function applyClassroomTeacherMigration(
  classrooms: readonly LegacyClassroomMigrationRecord[],
  plan: ClassroomTeacherMigrationPlan
): LegacyClassroomMigrationRecord[] {
  const matchMap = new Map(plan.matched.map((m) => [m.classroom_id, m]));
  return classrooms.map((row) => {
    const m = matchMap.get(row.id);
    if (!m) return { ...row };
    return {
      ...row,
      instructor_id: m.matched_instructor_id,
      // Keep original legacy text intact for reversibility / auditability
      teacher_name: row.teacher_name,
    };
  });
}

/**
 * Reverts an applied migration using the recorded rollback entries, restoring exact prior state.
 */
export function revertClassroomTeacherMigration(
  classrooms: readonly LegacyClassroomMigrationRecord[],
  rollback: readonly ClassroomMigrationRollbackEntry[]
): LegacyClassroomMigrationRecord[] {
  const rollbackMap = new Map(rollback.map((r) => [r.classroom_id, r]));
  return classrooms.map((row) => {
    const prev = rollbackMap.get(row.id);
    if (!prev) return { ...row };
    return {
      ...row,
      instructor_id: prev.previous_instructor_id,
      teacher_name: prev.previous_teacher_name,
    };
  });
}

function normalizeLessonMatchKey(input: string): string {
  return safeTrim(input)
    .replace(/\u200c/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ـ/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Suggests canonical standard lessons matching a classroom name (e.g. «فیزیک دهم» -> ['فیزیک'],
 * «زیست شناسی» -> ['زیست‌شناسی'], «ریاضی و آمار» -> ['ریاضی و آمار'] without also emitting «ریاضی»).
 */
export function suggestStandardLessonsFromName(
  classroomName: string,
  standardLessons: readonly string[]
): string[] {
  const target = normalizeLessonMatchKey(classroomName);
  if (!target || standardLessons.length === 0) return [];

  const exact = standardLessons.find((lesson) => normalizeLessonMatchKey(lesson) === target);
  if (exact) return [exact];

  const candidates = standardLessons
    .map((lesson) => ({ lesson, key: normalizeLessonMatchKey(lesson) }))
    .filter((entry) => entry.key.length >= 3 && target.includes(entry.key))
    .sort((a, b) => b.key.length - a.key.length);

  const selected: Array<{ lesson: string; key: string }> = [];
  for (const candidate of candidates) {
    if (selected.some((picked) => picked.key.includes(candidate.key))) {
      continue;
    }
    selected.push(candidate);
  }

  return selected.map((entry) => entry.lesson);
}
