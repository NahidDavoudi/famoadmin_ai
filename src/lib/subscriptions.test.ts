import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSubscriptionForm,
  parseCoursePriceToToman,
  isCustomMonthlyFee,
  subscriptionHasTerms,
  normalizeSubscription,
  translateSubscriptionError,
} from './subscriptions';
import { translateTuitionError, normalizeTuitionStatement } from './tuition';

test('validateSubscriptionForm: empty monthly_fee produces validation error and is not coerced to 0', () => {
  const errNull = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: null,
    is_exempt: false,
  });
  assert.ok(errNull.monthly_fee, 'null monthly_fee must error');

  const errUndef = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    is_exempt: false,
  });
  assert.ok(errUndef.monthly_fee, 'undefined monthly_fee must error');
});

test('validateSubscriptionForm: zero monthly_fee is rejected without exempt checkbox and accepted with exempt checkbox', () => {
  const errZeroWithoutExempt = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 0,
    is_exempt: false,
  });
  assert.ok(errZeroWithoutExempt.monthly_fee, '0 without is_exempt must error');

  const okZeroWithExempt = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 0,
    is_exempt: true,
  });
  assert.equal(Object.keys(okZeroWithExempt).length, 0, '0 with is_exempt=true must be valid');

  const okNullWithExempt = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: null,
    is_exempt: true,
  });
  assert.equal(Object.keys(okNullWithExempt).length, 0, 'exempt checkbox implies 0');
});

test('validateSubscriptionForm: positive integer monthly_fee is valid; negative or float is rejected', () => {
  const valid = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 4500000,
  });
  assert.equal(Object.keys(valid).length, 0);

  const negative = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: -100000,
  });
  assert.ok(negative.monthly_fee);

  const decimal = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 1500000.5,
  });
  assert.ok(decimal.monthly_fee);
});

test('validateSubscriptionForm: edit mode requires fee_change_reason when monthly_fee changes', () => {
  const missingReason = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 3800000,
    is_edit: true,
    original_monthly_fee: 4500000,
    fee_change_reason: '   ',
  });
  assert.ok(missingReason.fee_change_reason, 'empty reason on fee change must error');

  const withReason = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 3800000,
    is_edit: true,
    original_monthly_fee: 4500000,
    fee_change_reason: 'تخفیف خواهر و برادر',
  });
  assert.equal(Object.keys(withReason).length, 0);

  const unchangedFee = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 4500000,
    is_edit: true,
    original_monthly_fee: 4500000,
    fee_change_reason: '',
  });
  assert.equal(Object.keys(unchangedFee).length, 0, 'unchanged fee does not require reason');

  const changedToExemptWithoutReason = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: 0,
    is_exempt: true,
    is_edit: true,
    original_monthly_fee: 4500000,
    fee_change_reason: '',
  });
  assert.ok(
    changedToExemptWithoutReason.fee_change_reason,
    'changing to exempt (0) on edit requires fee_change_reason'
  );
});

test('validateSubscriptionForm: skips monthly_fee validation when can_edit_monthly_fee is false (supporter)', () => {
  const supporterRes = validateSubscriptionForm({
    student_id: 1,
    course_id: 2,
    monthly_fee: null,
    is_edit: true,
    original_monthly_fee: 4500000,
    fee_change_reason: '',
    can_edit_monthly_fee: false,
  });
  assert.equal(Object.keys(supporterRes).length, 0);
});

test('parseCoursePriceToToman & isCustomMonthlyFee clean Persian/English digits and detect custom amounts', () => {
  assert.equal(parseCoursePriceToToman('4,500,000 تومان'), 4500000);
  assert.equal(parseCoursePriceToToman('۴٬۵۰۰٬۰۰۰ تومان ماهانه'), 4500000);
  assert.equal(parseCoursePriceToToman(3200000), 3200000);
  assert.equal(parseCoursePriceToToman('0'), 0);
  assert.equal(parseCoursePriceToToman(''), null);
  assert.equal(parseCoursePriceToToman(null), null);

  assert.equal(isCustomMonthlyFee(4500000, '4,500,000 تومان'), false);
  assert.equal(isCustomMonthlyFee(3800000, '4,500,000 تومان'), true);
  assert.equal(isCustomMonthlyFee(0, '4,500,000 تومان'), true);
  assert.equal(isCustomMonthlyFee(null, '4,500,000 تومان'), false);
  assert.equal(isCustomMonthlyFee(3800000, null), false);
});

test('normalizeSubscription preserves monthly_fee null vs 0 and detects has_terms', () => {
  const subNull = normalizeSubscription({ id: 1, student_id: 10, course_id: 2, status: 'active' });
  assert.equal(subNull.monthly_fee, null);
  assert.equal(subscriptionHasTerms(subNull), false);

  const subZero = normalizeSubscription({
    id: 2,
    student_id: 10,
    course_id: 2,
    status: 'active',
    monthly_fee: 0,
    terms_count: 2,
  });
  assert.equal(subZero.monthly_fee, 0);
  assert.equal(subZero.has_terms, true);
  assert.equal(subscriptionHasTerms(subZero), true);

  const subCustom = normalizeSubscription({
    id: 3,
    student_id: 10,
    course_id: 2,
    status: 'active',
    monthly_fee: '3,900,000',
    has_terms: false,
  });
  assert.equal(subCustom.monthly_fee, 3900000);
  assert.equal(subscriptionHasTerms(subCustom), false);
});

test('error translators handle 403 fee change forbidden and 409 status locked on subscriptions with terms', () => {
  assert.match(translateSubscriptionError({ status: 403 }), /مدیر سیستم/);
  assert.match(translateSubscriptionError({ code: 'FEE_CHANGE_FORBIDDEN' }), /مدیر سیستم/);
  assert.match(translateSubscriptionError({ status: 409 }), /ترم شهریه/);
  assert.match(translateSubscriptionError({ code: 'SUBSCRIPTION_HAS_TERMS' }), /ترم شهریه/);

  assert.match(translateTuitionError({ status: 403 }), /مجوز|مدیر سیستم/);
  assert.match(translateTuitionError({ code: 'FEE_CHANGE_FORBIDDEN' }), /مدیر سیستم/);
  assert.match(translateTuitionError({ status: 409 }), /ترم شهریه|تداخل/);
  assert.match(translateTuitionError({ code: 'SUBSCRIPTION_HAS_TERMS' }), /ترم شهریه/);
});

test('normalizeTuitionStatement preserves subscription monthly_fee for display', () => {
  const st = normalizeTuitionStatement({
    student: { id: 5, name: 'سارا احمدی', phone: '09120000000' },
    totals: { amount: 4500000, paid_total: 4500000, remaining: 0 },
    subscriptions: [
      {
        subscription_id: 12,
        course: { id: 3, name: 'دوره جامع ریاضی' },
        monthly_fee: 3800000,
        terms: [],
      },
      {
        subscription_id: 13,
        course: { id: 4, name: 'مشاوره رایگان' },
        monthly_fee: 0,
        terms: [],
      },
    ],
  });
  assert.equal(st.subscriptions[0].monthly_fee, 3800000);
  assert.equal(st.subscriptions[1].monthly_fee, 0);
});
