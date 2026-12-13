import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToGregorianIso,
  computeNextTuitionTermStartDate,
  computeTuitionRemaining,
  computeTuitionSettlement,
  computeTuitionTermEndDate,
  formatMoneyInputDisplay,
  formatToman,
  isTuitionTermOverdue,
  parseMoneyInput,
} from './money';

describe('money utilities (Toman integer arithmetic & formatting)', () => {
  it('formats Toman amounts with Persian digits and thousands separators', () => {
    assert.equal(formatToman(0), '۰ تومان');
    assert.equal(formatToman(1500000), '۱٬۵۰۰٬۰۰۰ تومان');
    assert.equal(formatToman(1500000, { showUnit: false }), '۱٬۵۰۰٬۰۰۰');
    assert.equal(formatToman(-250000), '−۲۵۰٬۰۰۰ تومان');
    assert.equal(formatToman(300000, { signed: true }), '+۳۰۰٬۰۰۰ تومان');
    assert.equal(formatToman(null), '۰ تومان');
    assert.equal(formatToman(undefined), '۰ تومان');
  });

  it('formats live input display cleanly without unit', () => {
    assert.equal(formatMoneyInputDisplay(null), '');
    assert.equal(formatMoneyInputDisplay(undefined), '');
    assert.equal(formatMoneyInputDisplay(0), '۰');
    assert.equal(formatMoneyInputDisplay(2450000), '۲٬۴۵۰٬۰۰۰');
  });

  it('parses Persian, Arabic-Indic, and English digit strings with separators', () => {
    assert.equal(parseMoneyInput('۱٬۵۰۰٬۰۰۰'), 1500000);
    assert.equal(parseMoneyInput('1,500,000'), 1500000);
    assert.equal(parseMoneyInput('١٬٢٥٠٬٠٠٠ تومان'), 1250000);
    assert.equal(parseMoneyInput('  2 500 000 '), 2500000);
    assert.equal(parseMoneyInput('۰'), 0);
    assert.equal(parseMoneyInput('0'), 0);
    assert.equal(parseMoneyInput(500000), 500000);
  });

  it('rejects empty, decimal, negative (by default), and non-numeric money inputs', () => {
    assert.equal(parseMoneyInput(''), null);
    assert.equal(parseMoneyInput('   '), null);
    assert.equal(parseMoneyInput(null), null);
    assert.equal(parseMoneyInput('12.5'), null);
    assert.equal(parseMoneyInput(12.5), null);
    assert.equal(parseMoneyInput('-50000'), null);
    assert.equal(parseMoneyInput(-50000), null);
    assert.equal(parseMoneyInput('abc'), null);
    assert.equal(parseMoneyInput('1200تومانabc'), null);
  });

  it('allows negative integers only when allowNegative is true', () => {
    assert.equal(parseMoneyInput('-50000', { allowNegative: true }), -50000);
    assert.equal(parseMoneyInput('−۵۰٬۰۰۰', { allowNegative: true }), -50000);
    assert.equal(parseMoneyInput(-50000, { allowNegative: true }), -50000);
  });

  it('computes remaining and settlement status per Tuition API v1 contract', () => {
    assert.equal(computeTuitionRemaining(2000000, 750000), 1250000);
    assert.equal(computeTuitionRemaining(2000000, 2000000), 0);

    assert.equal(computeTuitionSettlement(0, 0), 'exempt');
    assert.equal(computeTuitionSettlement(2000000, 0), 'unpaid');
    assert.equal(computeTuitionSettlement(2000000, 500000), 'partial');
    assert.equal(computeTuitionSettlement(2000000, 2000000), 'paid');
    assert.equal(computeTuitionSettlement(2000000, 2500000), 'paid');
  });

  it('detects overdue status strictly as due_date < today && remaining > 0', () => {
    assert.equal(isTuitionTermOverdue('2026-05-01', 100000, '2026-05-02'), true);
    assert.equal(isTuitionTermOverdue('2026-05-02', 100000, '2026-05-02'), false);
    assert.equal(isTuitionTermOverdue('2026-05-03', 100000, '2026-05-02'), false);
    assert.equal(isTuitionTermOverdue('2026-05-01', 0, '2026-05-02'), false);
    assert.equal(isTuitionTermOverdue(null, 100000, '2026-05-02'), false);
  });

  it('computes 28-day term dates (end = start + 27, next start = prev end + 1)', () => {
    assert.equal(addDaysToGregorianIso('2026-03-01', 27), '2026-03-28');
    assert.equal(computeTuitionTermEndDate('2026-03-01'), '2026-03-28');
    assert.equal(computeNextTuitionTermStartDate('2026-03-28'), '2026-03-29');

    // Cross-month & leap-year boundary check
    assert.equal(computeTuitionTermEndDate('2024-02-10'), '2024-03-08');
    assert.equal(computeNextTuitionTermStartDate('2024-03-08'), '2024-03-09');
  });
});
