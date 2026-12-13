import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuditDiffEntries,
  canAccessTuition,
  canManageTuitionAdmin,
  formatSuggestionDebtWarning,
  generateClientUuid,
  normalizeTuitionStatement,
  normalizeTuitionSuggestion,
  normalizeTuitionSummary,
  normalizeTuitionTerm,
  suggestionToDraftRow,
  summarizeTuitionTerms,
  translateTuitionError,
  validateSuggestionDraftRows,
  validateTuitionPaymentForm,
  validateTuitionTermEditForm,
} from './tuition';
import type { TuitionTerm, TuitionTermSuggestion } from '../types';

describe('tuition role guards & error translation', () => {
  it('enforces role visibility (unknown/null and non-staff have no access)', () => {
    assert.equal(canAccessTuition(null), false);
    assert.equal(canAccessTuition(undefined), false);
    assert.equal(canAccessTuition(''), false);
    assert.equal(canAccessTuition('student'), false);
    assert.equal(canAccessTuition('teacher'), false);
    assert.equal(canAccessTuition('supporter'), true);
    assert.equal(canAccessTuition('admin'), true);

    assert.equal(canManageTuitionAdmin(null), false);
    assert.equal(canManageTuitionAdmin('supporter'), false);
    assert.equal(canManageTuitionAdmin('admin'), true);
  });

  it('translates all Tuition API v1 error codes into Persian user messages', () => {
    const codes = [
      'OVERPAYMENT',
      'AMOUNT_BELOW_PAID',
      'TERM_CANCELLED',
      'ALREADY_REVERSED',
      'ALREADY_EXISTS',
      'FORBIDDEN',
      'NOT_FOUND',
      'VALIDATION_ERROR',
    ];
    for (const code of codes) {
      const msg = translateTuitionError({ code, message: 'raw server msg' });
      assert.ok(msg.length > 5 && msg !== 'raw server msg', `Expected Persian translation for ${code}`);
    }
    assert.equal(translateTuitionError({ message: 'خطای سفارشی' }), 'خطای سفارشی');
    assert.equal(translateTuitionError(null, 'پیش‌فرض'), 'پیش‌فرض');
  });

  it('generates valid RFC4122-style UUID strings for payment idempotency', () => {
    const a = generateClientUuid();
    const b = generateClientUuid();
    assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.notEqual(a, b);
  });
});

describe('tuition form validators', () => {
  it('validates record payment form including overpayment and cancelled term guards', () => {
    const ok = validateTuitionPaymentForm({
      amount: 1000000,
      paid_on: '2026-05-10',
      method: 'card_transfer',
      remaining: 1500000,
      termStatus: 'open',
    });
    assert.deepEqual(ok, {});

    const overpay = validateTuitionPaymentForm({
      amount: 2000000,
      paid_on: '2026-05-10',
      method: 'cash',
      remaining: 1500000,
      termStatus: 'open',
    });
    assert.ok(overpay.amount);

    const cancelled = validateTuitionPaymentForm({
      amount: 0,
      paid_on: '',
      method: 'cash',
      remaining: 1500000,
      termStatus: 'cancelled',
    });
    assert.ok(cancelled.form);
    assert.ok(cancelled.amount);
    assert.ok(cancelled.paid_on);
  });

  it('validates term edit form: reason required when amount changes, amount >= paid_total', () => {
    const unchangedNoReason = validateTuitionTermEditForm({
      originalAmount: 2000000,
      paidTotal: 500000,
      amount: 2000000,
      start_date: '2026-05-01',
      due_date: '2026-05-05',
      reason: '',
    });
    assert.deepEqual(unchangedNoReason, {});

    const changedWithoutReason = validateTuitionTermEditForm({
      originalAmount: 2000000,
      paidTotal: 500000,
      amount: 1800000,
      start_date: '2026-05-01',
      due_date: '2026-05-05',
      reason: '   ',
    });
    assert.ok(changedWithoutReason.reason);

    const belowPaid = validateTuitionTermEditForm({
      originalAmount: 2000000,
      paidTotal: 1000000,
      amount: 800000,
      start_date: '2026-05-01',
      due_date: '2026-05-05',
      reason: 'تخفیف',
    });
    assert.ok(belowPaid.amount);
  });

  it('validates bulk term suggestion draft rows and requires reason only when amount differs', () => {
    const suggestion: TuitionTermSuggestion = {
      subscription_id: 42,
      student: { id: 7, name: 'علی رضایی', phone: '09121112233' },
      course: { id: 3, name: 'ریاضی جامع' },
      previous_term: {
        id: 10,
        term_number: 1,
        end_date: '2026-04-28',
        amount: 2000000,
        remaining: 500000,
      },
      student_total_remaining: 1500000,
      suggested: {
        term_number: 2,
        start_date: '2026-04-29',
        end_date: '2026-05-26',
        due_date: '2026-04-29',
        amount: 2000000,
      },
    };

    const draftDefault = suggestionToDraftRow(suggestion);
    const resDefault = validateSuggestionDraftRows([draftDefault]);
    assert.equal(resDefault.isValid, true);
    assert.equal(resDefault.items.length, 1);
    assert.equal(resDefault.items[0].reason, undefined);

    const draftEditedNoReason = { ...draftDefault, amount: 1500000, reason: '' };
    const resInvalid = validateSuggestionDraftRows([draftEditedNoReason]);
    assert.equal(resInvalid.isValid, false);
    assert.ok(resInvalid.errorsBySubId[42]?.reason);

    const draftEditedWithReason = { ...draftDefault, amount: 1500000, reason: 'تخفیف رتبه برتر' };
    const resValid = validateSuggestionDraftRows([draftEditedWithReason]);
    assert.equal(resValid.isValid, true);
    assert.equal(resValid.items[0].reason, 'تخفیف رتبه برتر');
  });
});

describe('tuition normalizers, KPI summary, and audit diff formatting', () => {
  it('normalizes term & statement payloads and ignores cancelled terms in KPI summary', () => {
    const activeTerm: TuitionTerm = normalizeTuitionTerm({
      id: 1,
      subscription_id: 11,
      term_number: 1,
      student: { id: 5, name: 'سارا محمدی', phone: '09120001122' },
      course: { id: 2, name: 'زیست دوازدهم' },
      start_date: '2026-04-01',
      end_date: '2026-04-28',
      due_date: '2026-04-05',
      amount: 2500000,
      paid_total: 1000000,
      remaining: 1500000,
      settlement: 'partial',
      is_overdue: true,
      status: 'open',
    });

    const cancelledTerm: TuitionTerm = normalizeTuitionTerm({
      id: 2,
      subscription_id: 11,
      term_number: 2,
      student: { id: 5, name: 'سارا محمدی', phone: '09120001122' },
      course: { id: 2, name: 'زیست دوازدهم' },
      start_date: '2026-04-29',
      end_date: '2026-05-26',
      due_date: '2026-04-29',
      amount: 2500000,
      paid_total: 0,
      remaining: 2500000,
      settlement: 'unpaid',
      is_overdue: true,
      status: 'cancelled',
    });

    const summary = summarizeTuitionTerms([activeTerm, cancelledTerm]);
    assert.deepEqual(summary, {
      totalAmount: 2500000,
      totalPaid: 1000000,
      totalRemaining: 1500000,
      overdueCount: 1,
    });

    const statement = normalizeTuitionStatement({
      student: { id: 5, name: 'سارا محمدی', phone: '09120001122' },
      subscriptions: [
        {
          subscription_id: 11,
          course: { id: 2, name: 'زیست دوازدهم' },
          terms: [activeTerm, cancelledTerm],
        },
      ],
    });
    assert.deepEqual(statement.totals, {
      amount: 2500000,
      paid_total: 1000000,
      remaining: 1500000,
    });
  });

  it('builds Persian human-readable audit log diff entries', () => {
    const diffs = buildAuditDiffEntries(
      { amount: 2000000, status: 'open', due_date: '2026-05-01' },
      { amount: 1800000, status: 'open', due_date: '2026-05-10' }
    );
    const amountDiff = diffs.find((d) => d.key === 'amount');
    const statusDiff = diffs.find((d) => d.key === 'status');
    const dueDiff = diffs.find((d) => d.key === 'due_date');

    assert.equal(amountDiff?.changed, true);
    assert.equal(amountDiff?.label, 'مبلغ');
    assert.equal(amountDiff?.beforeText, '۲٬۰۰۰٬۰۰۰ تومان');
    assert.equal(amountDiff?.afterText, '۱٬۸۰۰٬۰۰۰ تومان');

    assert.equal(statusDiff?.changed, false);
    assert.equal(statusDiff?.beforeText, 'باز');

    assert.equal(dueDiff?.changed, true);
    assert.ok(dueDiff?.afterText.includes('/'));
  });

  it('normalizes term-suggestions using nested suggested, previous_term, and student_total_remaining', () => {
    const normalized = normalizeTuitionSuggestion({
      subscription_id: 99,
      student: { id: 12, name: 'مریم کاظمی', phone: '09123334455' },
      course: { id: 4, name: 'فیزیک دوازدهم' },
      previous_term: {
        id: 50,
        term_number: 2,
        end_date: '2026-05-10',
        amount: 2200000,
        remaining: 700000,
      },
      student_total_remaining: 1900000,
      suggested: {
        term_number: 3,
        start_date: '2026-05-11',
        end_date: '2026-06-07',
        due_date: '2026-05-11',
        amount: 2200000,
      },
    });

    assert.equal(normalized.subscription_id, 99);
    assert.equal(normalized.previous_term?.term_number, 2);
    assert.equal(normalized.previous_term?.remaining, 700000);
    assert.equal(normalized.student_total_remaining, 1900000);
    assert.deepEqual(normalized.suggested, {
      term_number: 3,
      start_date: '2026-05-11',
      end_date: '2026-06-07',
      due_date: '2026-05-11',
      amount: 2200000,
    });

    // Falls back to previous_term.remaining only if student_total_remaining is omitted
    const legacyFallback = normalizeTuitionSuggestion({
      subscription_id: 101,
      student: { id: 14, name: 'نگار کریمی' },
      course: { id: 6, name: 'عربی' },
      previous_term: {
        id: 51,
        term_number: 1,
        end_date: '2026-05-10',
        amount: 1500000,
        remaining: 400000,
      },
      suggested: {
        term_number: 2,
        start_date: '2026-05-11',
        end_date: '2026-06-07',
        due_date: '2026-05-11',
        amount: 1500000,
      },
    });
    assert.equal(legacyFallback.student_total_remaining, 400000);

    // Explicit 0 is respected even if previous_term exists
    const firstTerm = normalizeTuitionSuggestion({
      subscription_id: 100,
      student: { id: 13, name: 'حسین احمدی' },
      course: { id: 5, name: 'شیمی' },
      previous_term: null,
      student_total_remaining: 0,
      suggested: {
        term_number: 1,
        start_date: '2026-05-01',
        end_date: '2026-05-28',
        due_date: '2026-05-01',
        amount: 1800000,
      },
    });
    assert.equal(firstTerm.previous_term, null);
    assert.equal(firstTerm.student_total_remaining, 0);
    assert.equal(firstTerm.suggested.amount, 1800000);

    // Formats debt warning strictly from student_total_remaining (even when prev term remaining is 0)
    assert.equal(formatSuggestionDebtWarning(0, 0), null);
    assert.equal(
      formatSuggestionDebtWarning(1900000, 700000),
      'بدهی کل: ۱٬۹۰۰٬۰۰۰ تومان (ترم قبل: ۷۰۰٬۰۰۰)'
    );
    assert.equal(
      formatSuggestionDebtWarning(1200000, 0),
      'بدهی کل: ۱٬۲۰۰٬۰۰۰ تومان (ترم قبل: ۰)'
    );
  });

  it('normalizes GET /tuition/summary response fields accurately', () => {
    const full = normalizeTuitionSummary({
      amount_total: 45000000,
      paid_total: 30000000,
      remaining_total: 15000000,
      overdue_count: 4,
      terms_count: 18,
    });
    assert.deepEqual(full, {
      amount_total: 45000000,
      paid_total: 30000000,
      remaining_total: 15000000,
      overdue_count: 4,
      terms_count: 18,
    });

    const derived = normalizeTuitionSummary({
      amount_total: 10000000,
      paid_total: 2500000,
      overdue_count: -1,
      terms_count: 5,
    });
    assert.deepEqual(derived, {
      amount_total: 10000000,
      paid_total: 2500000,
      remaining_total: 7500000,
      overdue_count: 0,
      terms_count: 5,
    });

    assert.deepEqual(normalizeTuitionSummary(null), {
      amount_total: 0,
      paid_total: 0,
      remaining_total: 0,
      overdue_count: 0,
      terms_count: 0,
    });
  });
});
