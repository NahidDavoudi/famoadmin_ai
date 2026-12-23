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

function isAdminOrInternalManager(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager';
}

/* ── Tuition (شهریه) ─────────────────────────────────────────────────────── */

/** View tuition terms, record payment, statement, receipt, export. */
export function canAccessTuition(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/**
 * Elevated tuition mutations (allowed for `admin` and `internal_manager`):
 * - Reverse payment (ابطال پرداخت)
 * - Edit term amount / due date / note (ویرایش مبلغ و تاریخ ترم)
 * - Cancel term (لغو ترم)
 * - Bulk create tuition terms (ساخت دسته‌جمعی / تخصیص ترم جدید)
 * - Edit subscription monthly_fee
 *
 * NOTE: Audit log visibility is strictly `admin`-only via `canViewTuitionAuditLog`.
 */
export function canManageTuitionAdmin(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}

/**
 * Visibility of the "تخصیص ترم جدید" (bulk suggestions) tab.
 * Visible for `admin` & `internal_manager` (full action) and `supporter` (read-only in admin panel).
 */
export function canViewTuitionSuggestions(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager';
}

export function canRecordTuitionPayment(role?: UserRole | string | null): boolean {
  return canAccessTuition(role);
}

export function canReverseTuitionPayment(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}

export function canEditTuitionTerm(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}

export function canCancelTuitionTerm(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}

export function canBulkCreateTuitionTerms(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}

/** Tuition audit log tab & term audit history — strictly `admin` ONLY. */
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

/** Delete student — allowed for `admin` and `internal_manager`. */
export function canDeleteStudent(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}

/** Create student portal account & reset password — restricted strictly to `admin` (matches backend `$requireAdmin`). */
export function canManageStudentAccount(role?: UserRole | string | null): boolean {
  return isAdminRole(role);
}

/** View student courses/subscriptions. */
export function canViewStudentCourses(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/**
 * Create, edit, status-change, or delete student course subscriptions.
 * Allowed for `admin`, `internal_manager`, and `supporter`.
 */
export function canManageStudentCourses(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/** Assign/unassign student supporter — `admin` & `supporter` only (hidden for `internal_manager`). */
export function canManageStudentAssignment(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'supporter';
}

/**
 * View parent/guardian contact numbers — restricted strictly to ops roles
 * (`admin`, `internal_manager`, `supporter`). Never exposed to `teacher` or `student`.
 */
export function canViewParentContacts(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/**
 * Add, edit, or delete parent/guardian contacts — matches student management ops roles
 * (`admin`, `internal_manager`, `supporter`).
 */
export function canManageParentContacts(role?: UserRole | string | null): boolean {
  return canCreateOrEditStudent(role);
}

/* ── Exams & Exam Files (آزمون‌ها و فایل‌های آزمون) ──────────────────────── */

/** Enter new exam results and edit existing scores. */
export function canEditExamResults(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'teacher' || r === 'internal_manager' || r === 'supporter';
}

/** Standardize legacy exam records — allowed for `admin` and `internal_manager`. */
export function canStandardizeExams(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role) || isSupporterRole(role);
}

/**
 * Delete an entire exam (all subject rows for a student on a date) —
 * destructive, restricted to `admin` and `internal_manager`.
 */
export function canDeleteExamResults(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role) || isSupporterRole(role);
}

/** Upload exam files — allowed for `admin`, `internal_manager`, and `supporter`. */
export function canUploadExamFiles(role?: UserRole | string | null): boolean {
  const r = normalizeRole(role);
  return r === 'admin' || r === 'internal_manager' || r === 'supporter';
}

/** Delete exam files — allowed for `admin` and `internal_manager`. */
export function canDeleteExamFiles(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role) || isSupporterRole(role);
}

/* ── Session Templates (الگوهای حضور پنجشنبه و جمعه) ─────────────────────── */

/** Manage Thursday/Friday session templates — allowed for `admin` and `internal_manager`. */
export function canManageSessionTemplates(role?: UserRole | string | null): boolean {
  return isAdminOrInternalManager(role);
}
