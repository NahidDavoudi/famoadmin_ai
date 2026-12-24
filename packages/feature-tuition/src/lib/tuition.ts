import type {
  TuitionAuditLogItem,
  TuitionBulkCreateResult,
  TuitionBulkCreateTermItem,
  TuitionPayment,
  TuitionPaymentMethod,
  TuitionPaymentReceipt,
  TuitionSettlement,
  TuitionStudentStatement,
  TuitionSummary,
  TuitionTerm,
  TuitionTermDetails,
  TuitionTermStatus,
  TuitionTermSuggestion,
  UserRole,
} from '@famo/feature-core';
import { safeNumber, safeTrim } from '@famo/feature-core';
import { formatGregorianToJalali, getTodayGregorianIso, toPersianDigits } from '@famo/ui';
import {
  computeTuitionRemaining,
  computeTuitionSettlement,
  computeTuitionTermEndDate,
  formatToman,
  isTuitionTermOverdue,
} from '@famo/feature-core';

export const TUITION_SETTLEMENT_LABELS: Record<TuitionSettlement, string> = {
  paid: 'تسویه‌شده',
  partial: 'پرداخت ناقص',
  unpaid: 'پرداخت‌نشده',
  exempt: 'معاف',
};

export const TUITION_TERM_STATUS_LABELS: Record<TuitionTermStatus, string> = {
  open: 'باز',
  closed: 'بسته',
  cancelled: 'لغوشده',
};

export const TUITION_PAYMENT_METHOD_LABELS: Record<TuitionPaymentMethod, string> = {
  cash: 'نقدی',
  card_transfer: 'کارت‌به‌کارت',
  gateway: 'درگاه پرداخت',
};

export const TUITION_ENTITY_TYPE_LABELS: Record<string, string> = {
  term: 'ترم شهریه',
  tuition_term: 'ترم شهریه',
  payment: 'پرداخت',
  tuition_payment: 'پرداخت',
  subscription: 'اشتراک',
};

export const TUITION_ACTION_LABELS: Record<string, string> = {
  create: 'ایجاد',
  created: 'ایجاد',
  bulk_create: 'ایجاد گروهی ترم',
  update: 'ویرایش',
  updated: 'ویرایش',
  cancel: 'لغو ترم',
  cancelled: 'لغو ترم',
  payment: 'ثبت پرداخت',
  record_payment: 'ثبت پرداخت',
  reverse: 'ابطال پرداخت',
  reversed: 'ابطال پرداخت',
};

export const TUITION_AUDIT_FIELD_LABELS: Record<string, string> = {
  amount: 'مبلغ',
  paid_total: 'پرداخت‌شده',
  remaining: 'مانده',
  start_date: 'تاریخ شروع',
  end_date: 'تاریخ پایان',
  due_date: 'تاریخ سررسید',
  status: 'وضعیت',
  settlement: 'تسویه',
  monthly_fee: 'شهریه پیش‌فرض ماهانه',
  adjustment_reason: 'علت تغییر',
  method: 'روش پرداخت',
  paid_on: 'تاریخ پرداخت',
  reference: 'شماره پیگیری',
  note: 'یادداشت',
  is_reversed: 'باطل‌شده',
  term_number: 'شماره ترم',
};

const TUITION_ERROR_MESSAGES: Record<string, string> = {
  OVERPAYMENT: 'مبلغ پرداختی از مانده‌ی این ترم بیشتر است.',
  AMOUNT_BELOW_PAID: 'مبلغ جدید ترم نمی‌تواند از جمع پرداخت‌های ثبت‌شده کمتر باشد.',
  TERM_CANCELLED: 'این ترم لغو شده است و امکان ثبت پرداخت روی آن وجود ندارد.',
  ALREADY_REVERSED: 'این پرداخت قبلاً باطل شده است.',
  ALREADY_EXISTS: 'این ترم قبلاً برای این اشتراک ثبت شده است.',
  FORBIDDEN: 'شما مجوز انجام این عملیات مالی را ندارید.',
  FEE_CHANGE_FORBIDDEN: 'فقط مدیر سیستم مجاز به تعیین یا تغییر شهریه ماهانه است.',
  SUBSCRIPTION_HAS_TERMS:
    'این اشتراک دارای ترم شهریه است و امکان ویرایش دستی وضعیت آن وجود ندارد.',
  HAS_TERMS: 'این اشتراک دارای ترم شهریه است و امکان ویرایش دستی وضعیت آن وجود ندارد.',
  STATUS_LOCKED: 'به دلیل وجود ترم شهریه، وضعیت این اشتراک به‌صورت دستی قابل تغییر نیست.',
  CONFLICT: 'به دلیل وجود ترم‌های ثبت‌شده یا تداخل داده، امکان انجام این تغییر وجود ندارد.',
  NOT_FOUND: 'مورد شهریه انتخاب‌شده یافت نشد.',
  VALIDATION_ERROR: 'اطلاعات واردشده معتبر نیست. لطفاً فیلدها را بررسی کنید.',
};

/**
 * Role guards per Tuition API contract:
 * - Admin + Internal Manager + Supporter: view terms, record payment, statement, receipt, export
 * - Admin + Supporter: view bulk suggestions tab (hidden for internal_manager)
 * - Admin only: bulk create terms, edit term amount/date, reverse payment, cancel term, audit log
 */
export {
  canAccessTuition,
  canManageTuitionAdmin,
  canViewTuitionSuggestions,
  canRecordTuitionPayment,
  canReverseTuitionPayment,
  canEditTuitionTerm,
  canCancelTuitionTerm,
  canBulkCreateTuitionTerms,
  canViewTuitionAuditLog,
  canExportTuition,
} from '@famo/feature-core';

export function translateTuitionError(
  err: unknown,
  fallback = 'خطا در انجام عملیات شهریه'
): string {
  const errorObj = err as { code?: string | null; status?: number; message?: string } | null;
  const code = safeTrim(errorObj?.code).toUpperCase();
  if (code && TUITION_ERROR_MESSAGES[code]) {
    return TUITION_ERROR_MESSAGES[code];
  }
  if (errorObj?.status === 403) {
    return TUITION_ERROR_MESSAGES.FORBIDDEN;
  }
  if (errorObj?.status === 409) {
    return TUITION_ERROR_MESSAGES.SUBSCRIPTION_HAS_TERMS;
  }
  const msg = safeTrim(errorObj?.message);
  return msg || fallback;
}

export function generateClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC4122 v4 fallback for environments without crypto.randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function asInt(val: unknown, fallback = 0): number {
  const n = safeNumber(val, fallback);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function normalizeSettlement(raw: unknown, amount: number, paidTotal: number): TuitionSettlement {
  const s = safeTrim(raw).toLowerCase();
  if (s === 'paid' || s === 'partial' || s === 'unpaid' || s === 'exempt') {
    return s;
  }
  return computeTuitionSettlement(amount, paidTotal);
}

function normalizeTermStatus(raw: unknown): TuitionTermStatus {
  const s = safeTrim(raw).toLowerCase();
  if (s === 'open' || s === 'closed' || s === 'cancelled') {
    return s;
  }
  return 'open';
}

function normalizePaymentMethod(raw: unknown): TuitionPaymentMethod {
  const s = safeTrim(raw).toLowerCase();
  if (s === 'cash' || s === 'card_transfer' || s === 'gateway') {
    return s;
  }
  return 'card_transfer';
}

export function normalizeTuitionTerm(raw: Record<string, unknown> | null | undefined): TuitionTerm {
  const r = raw || {};
  const studentObj = (r.student && typeof r.student === 'object' ? r.student : {}) as Record<
    string,
    unknown
  >;
  const courseObj = (r.course && typeof r.course === 'object' ? r.course : {}) as Record<
    string,
    unknown
  >;

  const amount = asInt(r.amount);
  const paid_total = asInt(r.paid_total);
  const remaining =
    r.remaining !== undefined && r.remaining !== null
      ? asInt(r.remaining)
      : computeTuitionRemaining(amount, paid_total);
  const start_date = safeTrim(r.start_date).split('T')[0];
  const end_date =
    safeTrim(r.end_date).split('T')[0] ||
    (start_date ? computeTuitionTermEndDate(start_date) : '');
  const due_date = safeTrim(r.due_date).split('T')[0] || start_date;
  const status = normalizeTermStatus(r.status);
  const is_overdue =
    typeof r.is_overdue === 'boolean'
      ? r.is_overdue
      : status !== 'cancelled' && isTuitionTermOverdue(due_date, remaining, getTodayGregorianIso());

  return {
    id: asInt(r.id),
    subscription_id: asInt(r.subscription_id),
    term_number: Math.max(1, asInt(r.term_number, 1)),
    student: {
      id: asInt(studentObj.id ?? r.student_id),
      name: safeTrim(studentObj.name ?? r.student_name) || '-',
      phone: safeTrim(studentObj.phone ?? r.student_phone) || null,
    },
    course: {
      id: asInt(courseObj.id ?? r.course_id),
      name: safeTrim(courseObj.name ?? r.course_name) || '-',
    },
    start_date,
    end_date,
    due_date,
    amount,
    paid_total,
    remaining,
    settlement: normalizeSettlement(r.settlement, amount, paid_total),
    is_overdue,
    adjustment_reason: safeTrim(r.adjustment_reason) || null,
    status,
    created_at: safeTrim(r.created_at) || null,
  };
}

export function normalizeTuitionPayment(
  raw: Record<string, unknown> | null | undefined
): TuitionPayment {
  const r = raw || {};
  const recorder = (
    r.recorded_by && typeof r.recorded_by === 'object' ? r.recorded_by : {}
  ) as Record<string, unknown>;
  const kind = safeTrim(r.kind).toLowerCase() === 'reversal' ? 'reversal' : 'payment';

  return {
    id: asInt(r.id),
    term_id: asInt(r.term_id),
    kind,
    amount: asInt(r.amount),
    reverses_payment_id:
      r.reverses_payment_id !== null && r.reverses_payment_id !== undefined
        ? asInt(r.reverses_payment_id)
        : null,
    paid_on: safeTrim(r.paid_on).split('T')[0],
    method: normalizePaymentMethod(r.method),
    reference: safeTrim(r.reference) || null,
    note: safeTrim(r.note) || null,
    recorded_by: {
      id: asInt(recorder.id),
      name: safeTrim(recorder.name) || 'کاربر سیستم',
    },
    is_reversed: Boolean(r.is_reversed),
    created_at: safeTrim(r.created_at) || null,
  };
}

export function normalizeTuitionTermDetails(
  raw: Record<string, unknown> | null | undefined
): TuitionTermDetails {
  const r = raw || {};
  const baseObj =
    r.term && typeof r.term === 'object' ? (r.term as Record<string, unknown>) : r;
  const term = normalizeTuitionTerm(baseObj);
  const rawPayments = Array.isArray(r.payments)
    ? r.payments
    : Array.isArray(baseObj.payments)
      ? baseObj.payments
      : [];
  return {
    ...term,
    payments: rawPayments.map((p) => normalizeTuitionPayment(p as Record<string, unknown>)),
  };
}

export function normalizeTuitionSuggestion(
  raw: Record<string, unknown> | null | undefined
): TuitionTermSuggestion {
  const r = raw || {};
  const studentObj = (r.student && typeof r.student === 'object' ? r.student : {}) as Record<
    string,
    unknown
  >;
  const courseObj = (r.course && typeof r.course === 'object' ? r.course : {}) as Record<
    string,
    unknown
  >;
  const prevObj =
    r.previous_term && typeof r.previous_term === 'object'
      ? (r.previous_term as Record<string, unknown>)
      : null;
  const sugObj = (r.suggested && typeof r.suggested === 'object' ? r.suggested : {}) as Record<
    string,
    unknown
  >;

  const startDate = safeTrim(sugObj.start_date).split('T')[0] || getTodayGregorianIso();
  const endDate =
    safeTrim(sugObj.end_date).split('T')[0] || computeTuitionTermEndDate(startDate);
  const dueDate = safeTrim(sugObj.due_date).split('T')[0] || startDate;

  const previousTerm = prevObj
    ? {
        id: asInt(prevObj.id),
        term_number: Math.max(1, asInt(prevObj.term_number, 1)),
        end_date: safeTrim(prevObj.end_date).split('T')[0],
        amount: asInt(prevObj.amount),
        remaining: asInt(prevObj.remaining),
      }
    : null;

  const student_total_remaining =
    r.student_total_remaining !== undefined && r.student_total_remaining !== null
      ? Math.max(0, asInt(r.student_total_remaining))
      : Math.max(0, previousTerm ? previousTerm.remaining : 0);

  return {
    subscription_id: asInt(r.subscription_id),
    student: {
      id: asInt(studentObj.id),
      name: safeTrim(studentObj.name) || '-',
      phone: safeTrim(studentObj.phone) || null,
    },
    course: {
      id: asInt(courseObj.id),
      name: safeTrim(courseObj.name) || '-',
    },
    previous_term: previousTerm,
    student_total_remaining,
    suggested: {
      term_number: Math.max(1, asInt(sugObj.term_number, 1)),
      start_date: startDate,
      end_date: endDate,
      due_date: dueDate,
      amount: asInt(sugObj.amount),
    },
  };
}

export function normalizeTuitionBulkResult(
  raw: Record<string, unknown> | null | undefined
): TuitionBulkCreateResult {
  const r = raw || {};
  const createdRaw = Array.isArray(r.created) ? r.created : [];
  const skippedRaw = Array.isArray(r.skipped) ? r.skipped : [];
  return {
    created: createdRaw.map((t) => normalizeTuitionTerm(t as Record<string, unknown>)),
    skipped: skippedRaw.map((s) => {
      const item = (s || {}) as Record<string, unknown>;
      return {
        subscription_id: asInt(item.subscription_id),
        term_number: asInt(item.term_number),
        reason: safeTrim(item.reason) || 'ALREADY_EXISTS',
      };
    }),
  };
}

export function normalizeTuitionStatement(
  raw: Record<string, unknown> | null | undefined
): TuitionStudentStatement {
  const r = raw || {};
  const studentObj = (r.student && typeof r.student === 'object' ? r.student : {}) as Record<
    string,
    unknown
  >;
  const totalsObj = (r.totals && typeof r.totals === 'object' ? r.totals : {}) as Record<
    string,
    unknown
  >;
  const subsRaw = Array.isArray(r.subscriptions) ? r.subscriptions : [];

  const subscriptions = subsRaw.map((sub) => {
    const s = (sub || {}) as Record<string, unknown>;
    const courseObj = (s.course && typeof s.course === 'object' ? s.course : {}) as Record<
      string,
      unknown
    >;
    const termsRaw = Array.isArray(s.terms) ? s.terms : [];
    const monthlyFee =
      s.monthly_fee !== undefined && s.monthly_fee !== null && safeTrim(s.monthly_fee) !== ''
        ? Math.max(0, asInt(s.monthly_fee))
        : null;
    return {
      subscription_id: asInt(s.subscription_id),
      course: {
        id: asInt(courseObj.id),
        name: safeTrim(courseObj.name) || '-',
      },
      monthly_fee: monthlyFee,
      terms: termsRaw.map((t) => normalizeTuitionTerm(t as Record<string, unknown>)),
    };
  });

  const computedAmount = subscriptions.reduce(
    (sum, sub) =>
      sum + sub.terms.filter((t) => t.status !== 'cancelled').reduce((s, t) => s + t.amount, 0),
    0
  );
  const computedPaid = subscriptions.reduce(
    (sum, sub) =>
      sum + sub.terms.filter((t) => t.status !== 'cancelled').reduce((s, t) => s + t.paid_total, 0),
    0
  );

  const amount =
    totalsObj.amount !== undefined && totalsObj.amount !== null
      ? asInt(totalsObj.amount)
      : computedAmount;
  const paid_total =
    totalsObj.paid_total !== undefined && totalsObj.paid_total !== null
      ? asInt(totalsObj.paid_total)
      : computedPaid;
  const remaining =
    totalsObj.remaining !== undefined && totalsObj.remaining !== null
      ? asInt(totalsObj.remaining)
      : computeTuitionRemaining(amount, paid_total);

  return {
    student: {
      id: asInt(studentObj.id),
      name: safeTrim(studentObj.name) || '-',
      phone: safeTrim(studentObj.phone) || null,
    },
    totals: { amount, paid_total, remaining },
    subscriptions,
  };
}

export function normalizeTuitionAuditLogItem(
  raw: Record<string, unknown> | null | undefined
): TuitionAuditLogItem {
  const r = raw || {};
  const actorObj = (r.actor && typeof r.actor === 'object' ? r.actor : {}) as Record<
    string,
    unknown
  >;
  return {
    id: asInt(r.id),
    actor: {
      id: asInt(actorObj.id),
      name: safeTrim(actorObj.name) || 'کاربر سیستم',
      role: safeTrim(actorObj.role) || null,
    },
    entity_type: safeTrim(r.entity_type),
    entity_id: asInt(r.entity_id),
    action: safeTrim(r.action),
    before:
      r.before && typeof r.before === 'object' && !Array.isArray(r.before)
        ? (r.before as Record<string, unknown>)
        : null,
    after:
      r.after && typeof r.after === 'object' && !Array.isArray(r.after)
        ? (r.after as Record<string, unknown>)
        : null,
    reason: safeTrim(r.reason) || null,
    created_at: safeTrim(r.created_at) || null,
  };
}

export function normalizeTuitionReceipt(
  raw: Record<string, unknown> | null | undefined,
  fallbackTerm?: TuitionTerm | null,
  fallbackPayment?: TuitionPayment | null
): TuitionPaymentReceipt {
  const r = raw || {};
  const payment =
    r.payment && typeof r.payment === 'object'
      ? normalizeTuitionPayment(r.payment as Record<string, unknown>)
      : fallbackPayment || normalizeTuitionPayment(r);
  const term =
    r.term && typeof r.term === 'object'
      ? normalizeTuitionTerm(r.term as Record<string, unknown>)
      : fallbackTerm || normalizeTuitionTerm(r);
  const studentObj = (r.student && typeof r.student === 'object' ? r.student : null) as Record<
    string,
    unknown
  > | null;
  const courseObj = (r.course && typeof r.course === 'object' ? r.course : null) as Record<
    string,
    unknown
  > | null;

  return {
    receipt_number:
      safeTrim(r.receipt_number) || (payment.id ? `FMO-${payment.id}` : null),
    payment,
    term,
    student: studentObj
      ? {
          id: asInt(studentObj.id),
          name: safeTrim(studentObj.name) || term.student.name,
          phone: safeTrim(studentObj.phone) || term.student.phone || null,
        }
      : term.student,
    course: courseObj
      ? {
          id: asInt(courseObj.id),
          name: safeTrim(courseObj.name) || term.course.name,
        }
      : term.course,
    issued_at: safeTrim(r.issued_at || payment.created_at) || null,
  };
}

export const EMPTY_TUITION_SUMMARY: TuitionSummary = {
  amount_total: 0,
  paid_total: 0,
  remaining_total: 0,
  overdue_count: 0,
  terms_count: 0,
};

export function normalizeTuitionSummary(
  raw: Record<string, unknown> | null | undefined
): TuitionSummary {
  const r = raw || {};
  const amount_total = asInt(r.amount_total);
  const paid_total = asInt(r.paid_total);
  const remaining_total =
    r.remaining_total !== undefined && r.remaining_total !== null
      ? asInt(r.remaining_total)
      : computeTuitionRemaining(amount_total, paid_total);
  const overdue_count = Math.max(0, asInt(r.overdue_count));
  const terms_count = Math.max(0, asInt(r.terms_count));

  return {
    amount_total,
    paid_total,
    remaining_total,
    overdue_count,
    terms_count,
  };
}

export interface TuitionTermsSummary {
  totalAmount: number;
  totalPaid: number;
  totalRemaining: number;
  overdueCount: number;
}

export function summarizeTuitionTerms(terms: TuitionTerm[]): TuitionTermsSummary {
  let totalAmount = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let overdueCount = 0;

  for (const t of terms || []) {
    if (t.status === 'cancelled') continue;
    totalAmount += asInt(t.amount);
    totalPaid += asInt(t.paid_total);
    totalRemaining += asInt(t.remaining);
    if (t.is_overdue) overdueCount += 1;
  }

  return { totalAmount, totalPaid, totalRemaining, overdueCount };
}

export interface PaymentFormValidationInput {
  amount: number | null;
  paid_on: string;
  method: TuitionPaymentMethod;
  remaining: number;
  termStatus: TuitionTermStatus;
}

export function validateTuitionPaymentForm(
  input: PaymentFormValidationInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.termStatus === 'cancelled') {
    errors.form = TUITION_ERROR_MESSAGES.TERM_CANCELLED;
  }

  if (input.amount === null || !Number.isInteger(input.amount) || input.amount <= 0) {
    errors.amount = 'مبلغ پرداخت باید یک عدد صحیح بزرگ‌تر از صفر باشد';
  } else if (input.amount > input.remaining) {
    errors.amount = `مبلغ پرداخت نمی‌تواند از مانده ترم (${formatToman(input.remaining)}) بیشتر باشد`;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(safeTrim(input.paid_on))) {
    errors.paid_on = 'انتخاب تاریخ پرداخت الزامی است';
  }

  if (!['cash', 'card_transfer', 'gateway'].includes(input.method)) {
    errors.method = 'روش پرداخت معتبر نیست';
  }

  return errors;
}

export interface TermEditValidationInput {
  originalAmount: number;
  paidTotal: number;
  amount: number | null;
  start_date: string;
  due_date: string;
  reason: string;
}

export function validateTuitionTermEditForm(
  input: TermEditValidationInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (input.amount === null || !Number.isInteger(input.amount) || input.amount < 0) {
    errors.amount = 'مبلغ ترم باید عدد صحیح نامنفی (تومان) باشد';
  } else if (input.amount < input.paidTotal) {
    errors.amount = `مبلغ جدید نمی‌تواند از جمع پرداخت‌های انجام‌شده (${formatToman(input.paidTotal)}) کمتر باشد`;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(safeTrim(input.start_date))) {
    errors.start_date = 'تاریخ شروع معتبر نیست';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(safeTrim(input.due_date))) {
    errors.due_date = 'تاریخ سررسید معتبر نیست';
  }

  const amountChanged = input.amount !== null && input.amount !== input.originalAmount;
  if (amountChanged && !safeTrim(input.reason)) {
    errors.reason = 'ذکر علت تغییر مبلغ ترم الزامی است';
  }

  return errors;
}

export interface SuggestionDraftRow {
  subscription_id: number;
  student: TuitionTermSuggestion['student'];
  course: TuitionTermSuggestion['course'];
  previous_term: TuitionTermSuggestion['previous_term'];
  student_total_remaining: number;
  term_number: number;
  defaultAmount: number;
  amount: number | null;
  start_date: string;
  due_date: string;
  reason: string;
}

export function suggestionToDraftRow(s: TuitionTermSuggestion): SuggestionDraftRow {
  return {
    subscription_id: s.subscription_id,
    student: s.student,
    course: s.course,
    previous_term: s.previous_term,
    student_total_remaining: Math.max(0, asInt(s.student_total_remaining)),
    term_number: s.suggested.term_number,
    defaultAmount: s.suggested.amount,
    amount: s.suggested.amount,
    start_date: s.suggested.start_date,
    due_date: s.suggested.due_date,
    reason: '',
  };
}

/**
 * Formats the debt warning for a term suggestion row based on student_total_remaining.
 * Returns null when student_total_remaining <= 0.
 * Format: «بدهی کل: X تومان (ترم قبل: Y)»
 */
export function formatSuggestionDebtWarning(
  studentTotalRemaining: number,
  prevTermRemaining?: number | null
): string | null {
  const total = Math.max(0, asInt(studentTotalRemaining));
  if (total <= 0) return null;
  const prev = Math.max(0, asInt(prevTermRemaining));
  return `بدهی کل: ${formatToman(total)} (ترم قبل: ${formatToman(prev, { showUnit: false })})`;
}

export function validateSuggestionDraftRows(rows: SuggestionDraftRow[]): {
  errorsBySubId: Record<number, { amount?: string; start_date?: string; reason?: string }>;
  items: TuitionBulkCreateTermItem[];
  isValid: boolean;
} {
  const errorsBySubId: Record<number, { amount?: string; start_date?: string; reason?: string }> =
    {};
  const items: TuitionBulkCreateTermItem[] = [];

  for (const row of rows) {
    const rowErr: { amount?: string; start_date?: string; reason?: string } = {};

    if (row.amount === null || !Number.isInteger(row.amount) || row.amount < 0) {
      rowErr.amount = 'مبلغ معتبر وارد کنید';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(safeTrim(row.start_date))) {
      rowErr.start_date = 'تاریخ شروع معتبر نیست';
    }
    const diffFromDefault = row.amount !== null && row.amount !== row.defaultAmount;
    if (diffFromDefault && !safeTrim(row.reason)) {
      rowErr.reason = 'علت تفاوت مبلغ با پیش‌فرض الزامی است';
    }

    if (Object.keys(rowErr).length > 0) {
      errorsBySubId[row.subscription_id] = rowErr;
    } else {
      const payloadItem: TuitionBulkCreateTermItem = {
        subscription_id: row.subscription_id,
        term_number: row.term_number,
        start_date: row.start_date,
        amount: row.amount as number,
      };
      if (row.due_date && /^\d{4}-\d{2}-\d{2}$/.test(row.due_date)) {
        payloadItem.due_date = row.due_date;
      }
      if (safeTrim(row.reason)) {
        payloadItem.reason = safeTrim(row.reason);
      }
      items.push(payloadItem);
    }
  }

  return {
    errorsBySubId,
    items,
    isValid: Object.keys(errorsBySubId).length === 0 && items.length > 0,
  };
}

/**
 * Formats an audit log field value into human-readable Persian text.
 */
export function formatAuditFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر';

  if (['amount', 'paid_total', 'remaining', 'monthly_fee'].includes(key) && typeof value === 'number') {
    return formatToman(value);
  }
  if (
    ['start_date', 'end_date', 'due_date', 'paid_on'].includes(key) &&
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(value)
  ) {
    return toPersianDigits(formatGregorianToJalali(value));
  }
  if (key === 'status' && typeof value === 'string') {
    return TUITION_TERM_STATUS_LABELS[value as TuitionTermStatus] || value;
  }
  if (key === 'settlement' && typeof value === 'string') {
    return TUITION_SETTLEMENT_LABELS[value as TuitionSettlement] || value;
  }
  if (key === 'method' && typeof value === 'string') {
    return TUITION_PAYMENT_METHOD_LABELS[value as TuitionPaymentMethod] || value;
  }
  if (typeof value === 'number') {
    return toPersianDigits(value);
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

export interface AuditDiffEntry {
  key: string;
  label: string;
  beforeText: string;
  afterText: string;
  changed: boolean;
}

export function buildAuditDiffEntries(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null
): AuditDiffEntry[] {
  const keys = Array.from(
    new Set([...Object.keys(before || {}), ...Object.keys(after || {})])
  );
  return keys.map((key) => {
    const bVal = before ? before[key] : undefined;
    const aVal = after ? after[key] : undefined;
    const changed = JSON.stringify(bVal) !== JSON.stringify(aVal);
    return {
      key,
      label: TUITION_AUDIT_FIELD_LABELS[key] || key,
      beforeText: formatAuditFieldValue(key, bVal),
      afterText: formatAuditFieldValue(key, aVal),
      changed,
    };
  });
}
