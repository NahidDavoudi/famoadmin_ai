import type { UserRole } from './types';

export type PanelRole = UserRole;

function normalizeRole(role?: UserRole | string | null): string {
  return String(role ?? '').trim().toLowerCase();
}

export function isAdminRole(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === 'admin';
}

export function isInternalManagerRole(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === 'internal_manager';
}

export function isSupporterRole(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === 'supporter';
}

export function isTeacherRole(role?: UserRole | string | null): boolean {
  return normalizeRole(role) === 'teacher';
}

/* ── Tuition (شهریه) ─────────────────────────────────────────────────────── */

/** View tuition terms, record payment, statement, receipt, export. */
export function canAccessTuition(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/**
 * Admin-only tuition mutations & tabs:
 * - Reverse payment (ابطال پرداخت)
 * - Edit term amount / due date / note (ویرایش مبلغ و تاریخ ترم)
 * - Cancel term (لغو ترم)
 * - Bulk create tuition terms (ساخت دسته‌جمعی / تخصیص ترم جدید)
 * - Audit log tab (لاگ ممیزی)
 * - Edit subscription monthly_fee
 */
export function canManageTuitionAdmin(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

/**
 * Visibility of the "تخصیص ترم جدید" (bulk suggestions) tab.
 * Hidden completely for `internal_manager`; visible for `admin` (full action) and `supporter` (read-only in admin panel).
 */
export function canViewTuitionSuggestions(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'supporter';
}

export function canRecordTuitionPayment(role?: UserRole | string | null): boolean {
  return canAccessTuition(role);
}

export function canReverseTuitionPayment(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

export function canEditTuitionTerm(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

export function canCancelTuitionTerm(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

export function canBulkCreateTuitionTerms(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

export function canViewTuitionAuditLog(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

export function canExportTuition(role?: UserRole | string | null): boolean {
  return canAccessTuition(role);
}

/* ── Students & Courses (دانش‌آموزان و دوره‌ها) ──────────────────────────── */

/** Create, edit, and toggle active/inactive on students. */
export function canCreateOrEditStudent(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

export function canToggleStudentStatus(role?: UserRole | string | null): boolean {
  return canCreateOrEditStudent(role);
}

/** Delete student — admin ONLY (hidden for internal_manager). */
export function canDeleteStudent(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

/** Create student portal account & reset password — admin ONLY (hidden for internal_manager). */
export function canManageStudentAccount(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

/** View student courses/subscriptions (display-only for internal_manager). */
export function canViewStudentCourses(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/**
 * Create, edit, status-change, or delete student course subscriptions.
 * Hidden for `internal_manager` (courses are strictly display-only for internal_manager).
 */
export function canManageStudentCourses(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'supporter';
}

/** Assign/unassign student supporter — admin & supporter only (hidden for internal_manager). */
export function canManageStudentAssignment(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'supporter';
}

/* ── Exams & Exam Files (آزمون‌ها و فایل‌های آزمون) ──────────────────────── */

/** Enter new exam results and edit existing scores. */
export function canEditExamResults(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'teacher' || r === 'internal_manager';
}

/** Standardize legacy exam records — admin ONLY (hidden for internal_manager). */
export function canStandardizeExams(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

/** Upload exam files — allowed for admin, internal_manager, and supporter. */
export function canUploadExamFiles(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/** Delete exam files — admin ONLY (hidden for internal_manager). */
export function canDeleteExamFiles(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}
