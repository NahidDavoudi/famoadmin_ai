import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyClassroomTeacherMigration,
  normalizeOfficialInstructorsList,
  normalizePersianTeacherName,
  planClassroomTeacherMigration,
  resolveEffectiveSessionTeacher,
  revertClassroomTeacherMigration,
  suggestStandardLessonsFromName,
  validateClassroomForm,
  validateSessionTeacherOverride,
  type LegacyClassroomMigrationRecord,
  type OfficialInstructorOption,
} from './classroom-teacher';

const SAMPLE_INSTRUCTORS: OfficialInstructorOption[] = [
  { id: 10, name: 'علی رضایی', title: 'مدرس ریاضی', phone: '09121111111', is_active: true },
  { id: 11, name: 'مریم کاظمی', title: 'مدرس زیست', phone: '09122222222', is_active: true },
  { id: 12, name: 'سعید محمدی', title: 'مدرس فیزیک', phone: '09123333333', is_active: true },
  { id: 13, name: 'دکتر سعید محمدی', title: 'مدرس شیمی', phone: '09124444444', is_active: true },
];

describe('classroom-teacher: classroom form validation', () => {
  it('accepts classroom with official teacher', () => {
    const errors = validateClassroomForm({ name: 'ریاضی تجربی', instructor_id: 10 });
    assert.deepEqual(errors, {});
  });

  it('accepts classroom without default teacher (nullable)', () => {
    const errors = validateClassroomForm({ name: 'رفع اشکال عمومی', instructor_id: null });
    assert.deepEqual(errors, {});
  });

  it('rejects empty classroom name and invalid instructor_id', () => {
    const errors = validateClassroomForm({ name: '   ', instructor_id: -5 });
    assert.ok(errors.name);
    assert.ok(errors.instructor_id);
  });
});

describe('classroom-teacher: session teacher override validation (3 mutually exclusive states)', () => {
  it('allows default mode (empty override)', () => {
    const res = validateSessionTeacherOverride({});
    assert.equal(res.valid, true);
    assert.equal(res.mode, 'default');
    assert.deepEqual(res.payload, {
      override_instructor_id: null,
      guest_teacher_name: null,
      is_guest_teacher: false,
    });
  });

  it('allows official substitute mode', () => {
    const res = validateSessionTeacherOverride({
      override_instructor_id: 11,
      guest_teacher_name: null,
      is_guest_teacher: false,
    });
    assert.equal(res.valid, true);
    assert.equal(res.mode, 'official_substitute');
    assert.deepEqual(res.payload, {
      override_instructor_id: 11,
      guest_teacher_name: null,
      is_guest_teacher: false,
    });
  });

  it('allows guest teacher mode with explicit is_guest_teacher flag', () => {
    const res = validateSessionTeacherOverride({
      override_instructor_id: null,
      guest_teacher_name: 'استاد حمید مرادی',
      is_guest_teacher: true,
    });
    assert.equal(res.valid, true);
    assert.equal(res.mode, 'guest');
    assert.deepEqual(res.payload, {
      override_instructor_id: null,
      guest_teacher_name: 'استاد حمید مرادی',
      is_guest_teacher: true,
    });
  });

  it('REJECTS setting official substitute and guest teacher simultaneously', () => {
    const res = validateSessionTeacherOverride({
      override_instructor_id: 11,
      guest_teacher_name: 'استاد مهمان',
      is_guest_teacher: true,
    });
    assert.equal(res.valid, false);
    assert.equal(res.payload, null);
    assert.match(res.error ?? '', /همزمان/);
  });

  it('REJECTS official substitute combined with guest flag even if guest name is empty', () => {
    const res = validateSessionTeacherOverride({
      override_instructor_id: 11,
      is_guest_teacher: true,
    });
    assert.equal(res.valid, false);
    assert.equal(res.payload, null);
  });

  it('rejects guest mode when guest name is empty or too short', () => {
    const emptyRes = validateSessionTeacherOverride({
      is_guest_teacher: true,
      guest_teacher_name: '   ',
    });
    assert.equal(emptyRes.valid, false);

    const shortRes = validateSessionTeacherOverride({
      is_guest_teacher: true,
      guest_teacher_name: 'ا',
    });
    assert.equal(shortRes.valid, false);
  });
});

describe('classroom-teacher: effective teacher resolution', () => {
  const byId = new Map(SAMPLE_INSTRUCTORS.map((i) => [i.id, i]));

  it('resolves default official teacher when no override exists', () => {
    const eff = resolveEffectiveSessionTeacher({ instructor_id: 10 }, byId);
    assert.equal(eff.mode, 'default');
    assert.equal(eff.instructor_id, 10);
    assert.equal(eff.display_name, 'علی رضایی');
    assert.equal(eff.is_guest, false);
    assert.equal(eff.is_override, false);
  });

  it('resolves official substitute override ahead of default teacher', () => {
    const eff = resolveEffectiveSessionTeacher(
      { instructor_id: 10, override_instructor_id: 11 },
      byId
    );
    assert.equal(eff.mode, 'official_substitute');
    assert.equal(eff.instructor_id, 11);
    assert.equal(eff.display_name, 'مریم کاظمی');
    assert.equal(eff.is_guest, false);
    assert.equal(eff.is_override, true);
  });

  it('resolves guest teacher with null instructor_id and is_guest = true', () => {
    const eff = resolveEffectiveSessionTeacher(
      {
        instructor_id: 10,
        is_guest_teacher: true,
        guest_teacher_name: 'دکتر مهمان',
      },
      byId
    );
    assert.equal(eff.mode, 'guest');
    assert.equal(eff.instructor_id, null);
    assert.equal(eff.display_name, 'دکتر مهمان');
    assert.equal(eff.is_guest, true);
    assert.equal(eff.is_override, true);
  });

  it('flags legacy unlinked free-text teacher_name without losing it', () => {
    const eff = resolveEffectiveSessionTeacher(
      { instructor_id: null, teacher_name: 'استاد ناشناس' },
      byId
    );
    assert.equal(eff.instructor_id, null);
    assert.equal(eff.display_name, 'استاد ناشناس');
    assert.equal(eff.is_legacy_unlinked, true);
  });
});

describe('classroom-teacher: reversible legacy migration (dry-run & rollback)', () => {
  it('normalizes Arabic/Persian glyphs and strips leading honorifics', () => {
    assert.equal(normalizePersianTeacherName('استاد علي رضايي'), 'علی رضایی');
    assert.equal(normalizePersianTeacherName('  دکتر   مريم   كاظمي  '), 'مریم کاظمی');
  });

  it('matches only unambiguous teachers, preserves ambiguous & unmatched, and supports full rollback', () => {
    const legacyRows: LegacyClassroomMigrationRecord[] = [
      { id: 1, name: 'ریاضی ۱', instructor_id: null, teacher_name: 'علی رضایی' }, // exact match -> 10
      { id: 2, name: 'زیست ۲', instructor_id: null, teacher_name: 'خانم مريم كاظمي' }, // normalized match -> 11
      { id: 3, name: 'فیزیک ۱', instructor_id: null, teacher_name: 'استاد سعید محمدی' }, // ambiguous (12 & 13) -> preserved
      { id: 4, name: 'ادبیات', instructor_id: null, teacher_name: 'استاد خارج از لیست' }, // unmatched -> preserved
      { id: 5, name: 'عربی', instructor_id: 10, teacher_name: 'علی رضایی' }, // already linked
      { id: 6, name: 'مشاوره', instructor_id: null, teacher_name: null }, // empty
    ];

    const plan = planClassroomTeacherMigration(legacyRows, SAMPLE_INSTRUCTORS);
    assert.equal(plan.dry_run, true);
    assert.deepEqual(plan.summary, {
      total_classrooms: 6,
      already_linked: 1,
      empty_teacher: 1,
      matched_unambiguous: 2,
      ambiguous_preserved: 1,
      unmatched_preserved: 1,
    });

    assert.equal(plan.matched[0].classroom_id, 1);
    assert.equal(plan.matched[0].matched_instructor_id, 10);
    assert.equal(plan.matched[0].match_type, 'exact');

    assert.equal(plan.matched[1].classroom_id, 2);
    assert.equal(plan.matched[1].matched_instructor_id, 11);
    assert.equal(plan.matched[1].match_type, 'normalized');

    assert.equal(plan.ambiguous[0].classroom_id, 3);
    assert.equal(plan.ambiguous[0].candidates.length, 2);

    assert.equal(plan.unmatched[0].classroom_id, 4);
    assert.equal(plan.unmatched[0].legacy_teacher_name, 'استاد خارج از لیست');

    // Apply & verify zero data loss + exact reversibility
    const applied = applyClassroomTeacherMigration(legacyRows, plan);
    assert.equal(applied.find((r) => r.id === 1)?.instructor_id, 10);
    assert.equal(applied.find((r) => r.id === 2)?.instructor_id, 11);
    assert.equal(applied.find((r) => r.id === 3)?.instructor_id, null);
    assert.equal(applied.find((r) => r.id === 3)?.teacher_name, 'استاد سعید محمدی');
    assert.equal(applied.find((r) => r.id === 4)?.instructor_id, null);
    assert.equal(applied.find((r) => r.id === 4)?.teacher_name, 'استاد خارج از لیست');

    const reverted = revertClassroomTeacherMigration(applied, plan.rollback);
    assert.deepEqual(reverted, legacyRows);
  });

  it('normalizes instructors list from wrapped API responses', () => {
    const normalized = normalizeOfficialInstructorsList({
      instructors: [{ id: '7', name: 'زهرا نوری', title: 'مدرس عربی', is_active: 1 }],
    });
    assert.equal(normalized.length, 1);
    assert.equal(normalized[0].id, 7);
    assert.equal(normalized[0].is_active, true);
  });
});

describe('classroom-teacher: standard lesson suggestions', () => {
  const CATALOG = ['ریاضی', 'ریاضی و آمار', 'زیست‌شناسی', 'فیزیک', 'شیمی', 'علوم', 'ادبیات فارسی', 'فارسی'];

  it('matches exact and normalized Persian names including ZWNJ/space variants', () => {
    assert.deepEqual(suggestStandardLessonsFromName('فیزیک', CATALOG), ['فیزیک']);
    assert.deepEqual(suggestStandardLessonsFromName('زیست شناسی دهم', CATALOG), ['زیست‌شناسی']);
  });

  it('prefers longer specific match over shorter overlapping lesson', () => {
    assert.deepEqual(suggestStandardLessonsFromName('ریاضی و آمار انسانی', CATALOG), ['ریاضی و آمار']);
    assert.deepEqual(suggestStandardLessonsFromName('ادبیات فارسی', CATALOG), ['ادبیات فارسی']);
  });

  it('returns empty array when name has no match', () => {
    assert.deepEqual(suggestStandardLessonsFromName('رفع اشکال عمومی', CATALOG), []);
    assert.deepEqual(suggestStandardLessonsFromName('', CATALOG), []);
  });
});
