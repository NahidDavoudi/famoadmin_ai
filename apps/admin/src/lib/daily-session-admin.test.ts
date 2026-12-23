import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ONE_TIME_PASSWORD_WARNING,
  createOneTimePasswordController,
  extractOneTimePasswordResponse,
  validateResetPasswordInput,
} from './one-time-password';
import { describeApiMutation, parseActivityDetails } from './activity-log';
import {
  SESSION_TEMPLATE_EDIT_WARNING,
  bulkAddStudentsByFilter,
  instructorHasAccount,
  normalizeInternalManagersList,
  normalizeTeacherCheckinsList,
  reorderFieldClassrooms,
  serializeTemplateClassroomsPayload,
  validateInternalManagerForm,
  formatCheckinDateTimeJalali,
} from './daily-session-admin';
import { validateInstructorForm } from './form-validation';
import type { Instructor, Student } from '../types';

describe('One-time password lifecycle & secret hygiene', () => {
  it('holds one-time password only transiently in memory, clears on close, and never writes to Web Storage', () => {
    const writes: Array<{ storage: string; key: string; value: string }> = [];
    const createMockStorage = (name: string) => ({
      setItem(key: string, value: string) {
        writes.push({ storage: name, key, value });
      },
      getItem() {
        return null;
      },
      removeItem() {},
      clear() {},
    });

    const g = globalThis as unknown as {
      localStorage?: unknown;
      sessionStorage?: unknown;
    };
    const prevLocal = g.localStorage;
    const prevSession = g.sessionStorage;
    g.localStorage = createMockStorage('localStorage');
    g.sessionStorage = createMockStorage('sessionStorage');

    try {
      const controller = createOneTimePasswordController();
      assert.equal(controller.getCurrent(), null);

      const opened = controller.open({
        password: 'Tmp!9xK2#OneTimeSecret',
        username: '09121234567',
        recipientName: 'دکتر رضایی',
        title: 'حساب کاربری مدرس ایجاد شد',
      });
      assert.equal(opened.password, 'Tmp!9xK2#OneTimeSecret');
      assert.equal(controller.getCurrent()?.password, 'Tmp!9xK2#OneTimeSecret');

      // Closing the modal MUST wipe the password from state immediately
      const closed = controller.close();
      assert.equal(closed, null);
      assert.equal(controller.getCurrent(), null);

      // Zero persistence to localStorage or sessionStorage
      assert.equal(writes.length, 0);
      assert.equal(ONE_TIME_PASSWORD_WARNING, 'این رمز فقط یک بار نمایش داده می‌شود');
    } finally {
      g.localStorage = prevLocal;
      g.sessionStorage = prevSession;
    }
  });

  it('extracts one-time password defensively from backend response variants', () => {
    assert.deepEqual(
      extractOneTimePasswordResponse({ password: 'Abc12345', username: '09120001122' }),
      { password: 'Abc12345', username: '09120001122' }
    );
    assert.deepEqual(
      extractOneTimePasswordResponse({ initial_password: 'Init#9876', phone: '09123334455' }),
      { password: 'Init#9876', username: '09123334455' }
    );
    assert.deepEqual(
      extractOneTimePasswordResponse({ account: { temporary_password: 'Temp$1234', username: 't1' } }),
      { password: 'Temp$1234', username: 't1' }
    );
    assert.deepEqual(
      extractOneTimePasswordResponse({
        id: 12,
        name: 'دانش‌آموز تستی',
        phone: '09120009988',
        temporary_password: 'StuTemp#98',
      }),
      { password: 'StuTemp#98', username: '09120009988' }
    );
    assert.deepEqual(extractOneTimePasswordResponse(null), { password: null, username: null });
  });

  it('validates random and custom password reset inputs (6..100 chars)', () => {
    assert.deepEqual(validateResetPasswordInput('random', ''), { valid: true, payload: {} });
    assert.equal(validateResetPasswordInput('custom', '').valid, false);
    assert.equal(validateResetPasswordInput('custom', '12345').valid, false);
    assert.equal(validateResetPasswordInput('custom', 'a'.repeat(101)).valid, false);
    assert.deepEqual(validateResetPasswordInput('custom', 'Secure123!'), {
      valid: true,
      payload: { password: 'Secure123!' },
    });
  });

  it('excludes instructor account and internal manager password routes from frontend activity log', () => {
    const secretBody = { password: 'SuperSecretPassword!99', full_name: 'مدیر تست' };

    assert.equal(describeApiMutation('POST', '/instructors/14/account', secretBody), null);
    assert.equal(describeApiMutation('POST', '/api/v1/instructors/14/account', secretBody), null);
    assert.equal(
      describeApiMutation('POST', '/instructors/14/account/reset-password', secretBody),
      null
    );
    assert.equal(
      describeApiMutation('POST', '/api/v1/instructors/14/account/reset-password', secretBody),
      null
    );
    assert.equal(describeApiMutation('POST', '/admin/internal-managers', secretBody), null);
    assert.equal(
      describeApiMutation('POST', '/admin/internal-managers/5/reset-password', secretBody),
      null
    );
    assert.equal(
      describeApiMutation('POST', '/api/v1/admin/internal-managers/5/reset-password', secretBody),
      null
    );
    assert.equal(
      describeApiMutation('POST', '/students/14/reset-password', secretBody),
      null
    );
    assert.equal(
      describeApiMutation('POST', '/api/v1/students/14/reset-password', secretBody),
      null
    );

    // Regular instructor create/update still logs normally
    const regularInstructor = describeApiMutation('POST', '/instructors', { name: 'استاد کریمی' });
    assert.ok(regularInstructor);
    assert.equal(regularInstructor.category, 'instructors');
  });

  it('redacts password fields in parseActivityDetails as defense-in-depth', () => {
    const parsed = parseActivityDetails({
      username: '09121112233',
      temporary_password: 'NeverLeakThisPassword!',
      initial_password: 'AnotherSecretValue!',
    });
    assert.equal(parsed.descriptionText.includes('NeverLeakThisPassword!'), false);
    assert.equal(parsed.descriptionText.includes('AnotherSecretValue!'), false);
    assert.equal(parsed.descriptionText.includes('***'), true);
  });
});

describe('Instructors & Internal Managers helpers', () => {
  it('validates optional Iranian mobile phone on instructor form', () => {
    assert.deepEqual(validateInstructorForm({ name: 'علی', title: 'مدرس ریاضی', phone: '' }), {});
    assert.deepEqual(
      validateInstructorForm({ name: 'علی', title: 'مدرس ریاضی', phone: '09121234567' }),
      {}
    );
    const invalid = validateInstructorForm({ name: 'علی', title: 'مدرس ریاضی', phone: '12345' });
    assert.ok(invalid.phone);
  });

  it('detects instructor account status across backend shapes', () => {
    const base: Instructor = { id: 1, name: 'استاد الف', display_order: 1 };
    assert.equal(instructorHasAccount(base), false);
    assert.equal(instructorHasAccount({ ...base, has_account: true }), true);
    assert.equal(instructorHasAccount({ ...base, user_id: 42 }), true);
    assert.equal(instructorHasAccount({ ...base, username: '09120001122' }), true);
  });

  it('validates and normalizes internal managers', () => {
    const errs = validateInternalManagerForm({ full_name: '', phone: '912' });
    assert.ok(errs.full_name);
    assert.ok(errs.phone);
    assert.deepEqual(
      validateInternalManagerForm({ full_name: 'سارا کریمی', phone: '09123456789' }),
      {}
    );

    const list = normalizeInternalManagersList({
      items: [
        { id: 3, full_name: 'سارا کریمی', phone: '09123456789', is_active: 1 },
        { id: 4, name: 'رضا حسینی', mobile: '09129876543', is_active: false },
      ],
    });
    assert.equal(list.length, 2);
    assert.equal(list[0].is_active, true);
    assert.equal(list[1].is_active, false);
    assert.equal(list[1].full_name, 'رضا حسینی');
  });
});

describe('Session Templates & Teacher Check-ins helpers', () => {
  it('exposes exact session template warning text', () => {
    assert.equal(SESSION_TEMPLATE_EDIT_WARNING, 'ویرایش الگو فقط روی جلسه‌های بعدی اثر دارد');
  });

  it('bulk-adds active students by grade and field without duplicates', () => {
    const students: Student[] = [
      { id: 1, name: 'الف', phone: '09120000001', national_id: '0011111111', grade: 12, field: 'تجربی', status: 1 },
      { id: 2, name: 'ب', phone: '09120000002', national_id: '0022222222', grade: 12, field: 'تجربی', status: 1 },
      { id: 3, name: 'ج', phone: '09120000003', national_id: '0033333333', grade: 12, field: 'تجربی', status: 0 },
      { id: 4, name: 'د', phone: '09120000004', national_id: '0044444444', grade: 11, field: 'ریاضی', status: 1 },
    ];

    const res = bulkAddStudentsByFilter([1], students, { grade: 12, field: 'تجربی' });
    assert.deepEqual(res.nextIds, [1, 2]);
    assert.equal(res.addedCount, 1);
  });

  it('reorders classroom columns within a single field and serializes clean sort_order', () => {
    const initial = [
      { field: 'تجربی', classroom_id: 10, sort_order: 1 },
      { field: 'تجربی', classroom_id: 20, sort_order: 2 },
      { field: 'ریاضی', classroom_id: 30, sort_order: 1 },
    ];
    const moved = reorderFieldClassrooms(initial, 'تجربی', 20, 'up');
    const serialized = serializeTemplateClassroomsPayload(moved);

    const tajrobi = serialized.filter((c) => c.field === 'تجربی');
    assert.deepEqual(
      tajrobi.map((c) => [c.classroom_id, c.sort_order]),
      [
        [20, 1],
        [10, 2],
      ]
    );
    const riazi = serialized.filter((c) => c.field === 'ریاضی');
    assert.deepEqual(riazi, [{ field: 'ریاضی', classroom_id: 30, sort_order: 1 }]);
  });

  it('normalizes teacher check-ins including manual recorded_by and Jalali date formatting', () => {
    const records = normalizeTeacherCheckinsList({
      checkins: [
        {
          id: 101,
          instructor_id: 7,
          instructor_name: 'دکتر احمدی',
          method: 'manual',
          checked_in_at: '2026-04-09T08:15:00Z',
          recorded_by_name: 'مدیر داخلی شیفت صبح',
          reason: 'گوشی مدرس خاموش بود',
        },
        {
          id: 102,
          instructor_id: 8,
          instructor_name: 'مهندس محمدی',
          method: 'qr',
          checked_in_at: '2026-04-09T08:20:00Z',
        },
      ],
    });
    assert.equal(records.length, 2);
    assert.equal(records[0].method, 'manual');
    assert.equal(records[0].recorded_by_name, 'مدیر داخلی شیفت صبح');
    assert.equal(records[0].reason, 'گوشی مدرس خاموش بود');
    assert.equal(records[1].method, 'qr');

    const formatted = formatCheckinDateTimeJalali('2026-04-09T08:15:00Z');
    assert.ok(formatted.dateLabel.includes('/'));
    assert.equal(formatted.timeLabel, '۱۱:۴۵');

    const naiveUtc = formatCheckinDateTimeJalali('2026-12-15 18:07:31');
    assert.equal(naiveUtc.dateLabel, '۱۴۰۵/۰۹/۲۴');
    assert.equal(naiveUtc.timeLabel, '۲۱:۳۷');
  });
});
