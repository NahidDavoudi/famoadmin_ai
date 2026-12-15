import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageParentContacts,
  canViewParentContacts,
} from '../permissions';
import {
  formatParentContactAuditFields,
  isValidIranMobile,
  maskPhoneNumber,
  normalizeIranMobile,
  pickPrimaryParentContact,
  resolveStudentParentSummary,
  validateParentContactEntry,
} from './parent-contacts';
import { validateParentContactForm } from './form-validation';
import type { ParentContactRecord } from '../types';

test('normalizeIranMobile handles Persian/Arabic digits, spaces, hyphens, and +98/0098 prefixes', () => {
  assert.equal(normalizeIranMobile('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '09123456789');
  assert.equal(normalizeIranMobile('٠٩١٢-٣٤٥-٦٧٨٩'), '09123456789');
  assert.equal(normalizeIranMobile('+98 912 345 6789'), '09123456789');
  assert.equal(normalizeIranMobile('00989123456789'), '09123456789');
  assert.equal(normalizeIranMobile('9123456789'), '09123456789');
  assert.equal(isValidIranMobile('+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹'), true);
  assert.equal(isValidIranMobile('02188776655'), false);
  assert.equal(isValidIranMobile('0912345'), false);
});

test('validateParentContactForm accepts normalized Persian numbers and rejects invalid ones', () => {
  assert.deepEqual(
    validateParentContactForm({ parent_name: 'حسین رضایی', phone: '۰۹۱۲ ۳۴۵ ۶۷۸۹' }),
    {}
  );
  const bad = validateParentContactForm({ parent_name: 'حسین رضایی', phone: '12345' });
  assert.ok(bad.phone);
});

test('validateParentContactEntry enforces required fields, lengths, duplicate prevention, and secondary phone rules', () => {
  const existing: ParentContactRecord[] = [
    {
      id: 10,
      student_id: 5,
      parent_name: 'علی احمدی',
      relationship: 'father',
      phone: '09121112233',
      is_primary: true,
    },
  ];

  // Valid second guardian (mother) with Persian digits & optional fields
  const validMother = validateParentContactEntry(
    {
      parent_name: 'مریم احمدی',
      relationship: 'mother',
      phone: '+۹۸ ۹۱۲ ۴۴۴ ۵۵۶۶',
      secondary_phone: '۰۹۳۵ ۷۷۷ ۸۸۹۹',
      notes: 'پاسخگویی بعدازظهرها',
      is_primary: false,
    },
    existing
  );
  assert.equal(validMother.hasErrors, false);
  assert.equal(validMother.payload.phone, '09124445566');
  assert.equal(validMother.payload.secondary_phone, '09357778899');
  assert.equal(validMother.payload.notes, 'پاسخگویی بعدازظهرها');
  assert.equal(validMother.payload.is_primary, false);

  // Duplicate phone on same student blocked on create
  const duplicateAdd = validateParentContactEntry(
    {
      parent_name: 'پدر تکراری',
      relationship: 'father',
      phone: '۰۹۱۲ ۱۱۱ ۲۲۳۳',
      is_primary: false,
    },
    existing
  );
  assert.equal(duplicateAdd.hasErrors, true);
  assert.ok(duplicateAdd.errors.phone?.includes('قبلاً'));

  // Same phone allowed when editing the same record id=10
  const editSameRecord = validateParentContactEntry(
    {
      parent_name: 'علی احمدی (ویرایش‌شده)',
      relationship: 'father',
      phone: '09121112233',
      is_primary: true,
    },
    existing,
    10
  );
  assert.equal(editSameRecord.hasErrors, false);

  // Invalid phone & identical secondary phone & overlong notes rejected
  const invalid = validateParentContactEntry(
    {
      parent_name: 'ا',
      relationship: 'father',
      phone: '09129998877',
      secondary_phone: '۰۹۱۲ ۹۹۹ ۸۸۷۷',
      notes: 'ت'.repeat(201),
      is_primary: true,
    },
    existing
  );
  assert.equal(invalid.hasErrors, true);
  assert.ok(invalid.errors.parent_name);
  assert.ok(invalid.errors.secondary_phone);
  assert.ok(invalid.errors.notes);
});

test('two guardians with one primary contact resolves primary consistently & handles student without contacts', () => {
  const twoContacts: ParentContactRecord[] = [
    {
      id: 1,
      student_id: 42,
      parent_name: 'پدر شاگرد',
      relationship: 'father',
      phone: '09120000001',
      is_primary: false,
    },
    {
      id: 2,
      student_id: 42,
      parent_name: 'مادر شاگرد',
      relationship: 'mother',
      phone: '09120000002',
      is_primary: true,
    },
  ];

  const primary = pickPrimaryParentContact(twoContacts);
  assert.equal(primary?.id, 2);
  assert.equal(primary?.parent_name, 'مادر شاگرد');

  const summaryWithTwo = resolveStudentParentSummary({}, twoContacts);
  assert.equal(summaryWithTwo.status, 'has_contacts');
  assert.equal(summaryWithTwo.count, 2);
  assert.equal(summaryWithTwo.primaryName, 'مادر شاگرد');

  const summaryEmpty = resolveStudentParentSummary({}, []);
  assert.equal(summaryEmpty.status, 'missing');
  assert.equal(summaryEmpty.count, 0);
  assert.equal(summaryEmpty.primaryName, null);
});

test('RBAC: parent contacts access restricted to ops roles and strictly denied to teacher/student/anonymous', () => {
  for (const allowed of ['admin', 'internal_manager', 'supporter'] as const) {
    assert.equal(canViewParentContacts(allowed), true);
    assert.equal(canManageParentContacts(allowed), true);
  }
  for (const denied of ['teacher', 'student', null, undefined, ''] as const) {
    assert.equal(canViewParentContacts(denied), false);
    assert.equal(canManageParentContacts(denied), false);
  }
});

test('privacy helpers mask phone numbers and never include raw phone values in audit field summaries', () => {
  assert.equal(maskPhoneNumber('۰۹۱۲ ۳۴۵ ۶۷۸۹'), '0912***6789');

  const auditFields = formatParentContactAuditFields({
    parent_name: 'حسین رضایی',
    phone: '09123456789',
    secondary_phone: '09351112233',
    is_primary: true,
  });
  assert.equal(auditFields.includes('09123456789'), false);
  assert.equal(auditFields.includes('09351112233'), false);
  assert.ok(auditFields.includes('شماره موبایل'));
  assert.ok(auditFields.includes('تماس اصلی'));
});
