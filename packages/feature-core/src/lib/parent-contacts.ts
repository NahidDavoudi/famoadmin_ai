import type {
  CreateParentContactRequest,
  ParentContactRecord,
  ParentRelationship,
  Student,
  UpdateParentContactRequest,
} from '../types';
import type { FieldErrors } from './form-validation';

export const PARENT_RELATIONSHIP_LABELS: Record<ParentRelationship, string> = {
  father: 'پدر',
  mother: 'مادر',
  guardian: 'قیم قانونی',
  other: 'سایر',
};

export const PARENT_RELATIONSHIP_OPTIONS: Array<{
  value: ParentRelationship;
  label: string;
}> = [
  { value: 'father', label: 'پدر' },
  { value: 'mother', label: 'مادر' },
  { value: 'guardian', label: 'قیم قانونی' },
  { value: 'other', label: 'سایر' },
];

export const PARENT_NAME_MIN_LENGTH = 2;
export const PARENT_NAME_MAX_LENGTH = 100;
export const PARENT_NOTES_MAX_LENGTH = 200;

const PERSIAN_TO_ASCII: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

/**
 * Normalizes an Iranian mobile number:
 * - Converts Persian/Arabic-Indic numerals to ASCII digits
 * - Strips spaces, hyphens, parentheses, and RTL/invisible characters
 * - Normalizes +98 / 0098 / 98 / bare 9xxxxxxxxx prefixes into 09xxxxxxxxx
 */
export function normalizeIranMobile(raw: unknown): string {
  const str = String(raw ?? '')
    .replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_ASCII[ch] ?? ch)
    .replace(/[\s\-()_\u200c\u200e\u200f\u202a-\u202e]/g, '');

  if (!str) return '';

  if (str.startsWith('+98')) {
    const rest = str.slice(3);
    return rest.startsWith('0') ? rest : `0${rest}`;
  }
  if (str.startsWith('0098')) {
    const rest = str.slice(4);
    return rest.startsWith('0') ? rest : `0${rest}`;
  }
  if (str.startsWith('98') && str.length === 12) {
    return `0${str.slice(2)}`;
  }
  if (str.startsWith('9') && str.length === 10) {
    return `0${str}`;
  }

  return str;
}

export function isValidIranMobile(rawOrNormalized: unknown): boolean {
  const normalized = normalizeIranMobile(rawOrNormalized);
  return /^09\d{9}$/.test(normalized);
}

/**
 * Masks a phone number for logs/reports without exposing full PII (e.g. 0912***6789).
 */
export function maskPhoneNumber(raw: unknown): string {
  const normalized = normalizeIranMobile(raw);
  if (normalized.length < 7) return '***';
  return `${normalized.slice(0, 4)}***${normalized.slice(-4)}`;
}

export type ParentContactFieldKey =
  | 'parent_name'
  | 'relationship'
  | 'phone'
  | 'secondary_phone'
  | 'notes';

export interface ParentContactEditorInput {
  parent_name: string;
  relationship: ParentRelationship;
  phone: string;
  secondary_phone?: string;
  notes?: string;
  is_primary: boolean;
}

export interface ValidatedParentContactResult {
  errors: FieldErrors<ParentContactFieldKey>;
  hasErrors: boolean;
  payload: CreateParentContactRequest & UpdateParentContactRequest;
}

const ALLOWED_RELATIONSHIPS = new Set<string>(['father', 'mother', 'guardian', 'other']);

/**
 * Validates guardian input, normalizes mobile numbers, enforces field lengths,
 * and prevents exact duplicate phone numbers for the same student.
 */
export function validateParentContactEntry(
  input: ParentContactEditorInput,
  existingContacts: readonly ParentContactRecord[] = [],
  editingContactId: number | null = null
): ValidatedParentContactResult {
  const errors: FieldErrors<ParentContactFieldKey> = {};

  const parentName = String(input.parent_name ?? '').trim();
  const relationship = input.relationship;
  const normalizedPhone = normalizeIranMobile(input.phone);
  const rawSecondary = String(input.secondary_phone ?? '').trim();
  const normalizedSecondary = rawSecondary ? normalizeIranMobile(rawSecondary) : '';
  const notes = String(input.notes ?? '').trim();

  if (!parentName) {
    errors.parent_name = 'نام و نام خانوادگی ولی الزامی است';
  } else if (parentName.length < PARENT_NAME_MIN_LENGTH) {
    errors.parent_name = 'نام ولی باید حداقل ۲ کاراکتر باشد';
  } else if (parentName.length > PARENT_NAME_MAX_LENGTH) {
    errors.parent_name = `نام ولی نباید بیشتر از ${PARENT_NAME_MAX_LENGTH} کاراکتر باشد`;
  }

  if (!ALLOWED_RELATIONSHIPS.has(relationship)) {
    errors.relationship = 'نسبت انتخاب‌شده معتبر نیست';
  }

  if (!normalizedPhone) {
    errors.phone = 'شماره موبایل ولی الزامی است';
  } else if (!/^09\d{9}$/.test(normalizedPhone)) {
    errors.phone = 'شماره موبایل معتبر نیست (فرمت صحیح: 09xxxxxxxxx)';
  } else {
    const duplicate = existingContacts.some((c) => {
      if (editingContactId !== null && c.id === editingContactId) return false;
      return normalizeIranMobile(c.phone) === normalizedPhone;
    });
    if (duplicate) {
      errors.phone = 'این شماره موبایل قبلاً برای همین دانش‌آموز ثبت شده است';
    }
  }

  if (rawSecondary) {
    if (!/^09\d{9}$/.test(normalizedSecondary)) {
      errors.secondary_phone = 'شماره دوم معتبر نیست (فرمت صحیح: 09xxxxxxxxx)';
    } else if (normalizedSecondary === normalizedPhone) {
      errors.secondary_phone = 'شماره دوم نمی‌تواند با شماره اصلی یکسان باشد';
    }
  }

  if (notes.length > PARENT_NOTES_MAX_LENGTH) {
    errors.notes = `توضیح نباید بیشتر از ${PARENT_NOTES_MAX_LENGTH} کاراکتر باشد`;
  }

  const payload: CreateParentContactRequest & UpdateParentContactRequest = {
    parent_name: parentName,
    relationship,
    phone: normalizedPhone,
    is_primary: Boolean(input.is_primary),
  };

  if (normalizedSecondary) {
    payload.secondary_phone = normalizedSecondary;
  } else if (editingContactId !== null) {
    payload.secondary_phone = null;
  }

  if (notes) {
    payload.notes = notes;
  } else if (editingContactId !== null) {
    payload.notes = null;
  }

  return {
    errors,
    hasErrors: Object.keys(errors).length > 0,
    payload,
  };
}

/**
 * Single-source-of-truth primary contact resolver matching backend ordering
 * (`is_primary DESC, id ASC`).
 */
export function pickPrimaryParentContact(
  contacts: readonly ParentContactRecord[]
): ParentContactRecord | null {
  if (!contacts || contacts.length === 0) return null;
  const primary = contacts.find((c) => Boolean(c.is_primary));
  return primary ?? contacts[0];
}

export interface StudentParentSummary {
  status: 'has_contacts' | 'missing' | 'unknown';
  count: number;
  primaryName: string | null;
  primaryPhone: string | null;
}

/**
 * Resolves a student's parent-contact coverage summary from either loaded contacts
 * or inline fields returned by GET /api/v1/students (when available).
 */
export function resolveStudentParentSummary(
  student: Pick<
    Student,
    'parent_contacts_count' | 'has_parent_contact' | 'primary_parent_name' | 'primary_parent_phone'
  >,
  loadedContacts?: readonly ParentContactRecord[] | null
): StudentParentSummary {
  if (Array.isArray(loadedContacts)) {
    const primary = pickPrimaryParentContact(loadedContacts);
    return {
      status: loadedContacts.length > 0 ? 'has_contacts' : 'missing',
      count: loadedContacts.length,
      primaryName: primary?.parent_name ?? null,
      primaryPhone: primary?.phone ?? null,
    };
  }

  if (typeof student.parent_contacts_count === 'number') {
    return {
      status: student.parent_contacts_count > 0 ? 'has_contacts' : 'missing',
      count: student.parent_contacts_count,
      primaryName: student.primary_parent_name ?? null,
      primaryPhone: student.primary_parent_phone ?? null,
    };
  }

  if (student.has_parent_contact !== undefined && student.has_parent_contact !== null) {
    const has = Boolean(Number(student.has_parent_contact));
    return {
      status: has ? 'has_contacts' : 'missing',
      count: has ? 1 : 0,
      primaryName: student.primary_parent_name ?? null,
      primaryPhone: student.primary_parent_phone ?? null,
    };
  }

  return {
    status: 'unknown',
    count: 0,
    primaryName: null,
    primaryPhone: null,
  };
}

const AUDIT_FIELD_LABELS: Record<string, string> = {
  parent_name: 'نام ولی',
  relationship: 'نسبت',
  phone: 'شماره موبایل',
  secondary_phone: 'شماره دوم',
  notes: 'توضیح',
  is_primary: 'تماس اصلی',
};

/**
 * Privacy-safe audit log summary: lists ONLY which fields were submitted/changed
 * without ever writing raw phone numbers into logs.
 */
export function formatParentContactAuditFields(body: Record<string, unknown>): string {
  const fields: string[] = [];
  for (const [key, label] of Object.entries(AUDIT_FIELD_LABELS)) {
    if (body[key] !== undefined && body[key] !== '') {
      fields.push(label);
    }
  }
  return fields.length > 0 ? fields.join('، ') : 'اطلاعات تماس ولی';
}
