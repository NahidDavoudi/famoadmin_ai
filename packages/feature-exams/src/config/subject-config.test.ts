import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultSubjectDraftRows,
  buildEligibleTeacherFeedbacks,
  getDefaultSubjectsForStudent,
  isSubjectEligibleForTeacherComment,
  normalizeSubjectKey,
  resolveSubjectCommentEligibility,
} from './subject-config';

test('default subjects per field and grade match approved specification', () => {
  assert.deepEqual(getDefaultSubjectsForStudent('ریاضی', 10), ['ریاضی', 'هندسه', 'فیزیک', 'شیمی']);
  assert.deepEqual(getDefaultSubjectsForStudent('ریاضی و فیزیک', 'یازدهم'), [
    'حسابان',
    'هندسه',
    'آمار و احتمال',
    'فیزیک',
    'شیمی',
  ]);
  assert.deepEqual(getDefaultSubjectsForStudent('ریاضی', '۱۲'), [
    'حسابان',
    'هندسه',
    'گسسته',
    'فیزیک',
    'شیمی',
  ]);
  assert.deepEqual(getDefaultSubjectsForStudent('تجربی', 12), ['زیست', 'شیمی', 'فیزیک', 'ریاضی']);
  assert.deepEqual(getDefaultSubjectsForStudent('علوم تجربی', 10), [
    'زیست',
    'شیمی',
    'فیزیک',
    'ریاضی',
  ]);
  assert.deepEqual(getDefaultSubjectsForStudent('انسانی', 12), [
    'ریاضی و آمار',
    'علوم و فنون ادبی',
    'عربی',
    'جامعه‌شناسی',
    'تاریخ',
    'جغرافیا',
    'فلسفه',
  ]);
  assert.deepEqual(getDefaultSubjectsForStudent('راهنمایی', 9), [
    'ریاضی',
    'علوم',
    'فارسی',
    'عربی',
    'مطالعات',
    'زبان',
  ]);
  assert.deepEqual(getDefaultSubjectsForStudent('زبان', 12), []);
  assert.deepEqual(getDefaultSubjectsForStudent('هنر', 12), []);
  assert.deepEqual(getDefaultSubjectsForStudent('عمومی', 12), []);
  assert.deepEqual(getDefaultSubjectsForStudent('', 12), []);
});

test('all real famo-latest.sql subject names resolve explicitly without substring guessing', () => {
  const eligible = [
    'ریاضی',
    'ریاضی - دوازدهم',
    'ریاضی دهم',
    'ریاضی یازدهم',
    'ریاضی - نهم',
    'ریاضی - هشتم',
    'ریاضی - هفتم',
    'حسابان',
    'حسابان - یازدهم',
    'حسابان - دوازدهم',
    'هندسه',
    'هندسه - دهم',
    'هندسه - یازدهم',
    'هندسه - دوازدهم',
    'ریاضیات گسسته - دوازدهم',
    'آمار و احتمال - یازدهم',
    'ریاضی و آمار',
    'ریاضی و آمار دهم',
    'ریاضی و آمار - دوازدهم',
    'فیزیک',
    'فیزیک - دهم',
    'فیزیک - یازدهم',
    'فیزیک - دوازدهم',
    'شیمی',
    'شیمی دهم',
    'شیمی - دوازدهم',
    'زیست',
    'زیستشناسی',
    'زیست‌شناسی',
    'زیستشناسی - دهم',
    'زیستشناسی - یازدهم',
    'زیستشناسی - دوازدهم',
    'عربی',
    'عربی (چاپ جدید)',
    'عربی - نهم',
    'عربی - دوازدهم',
    'فارسی',
    'فارسی - هفتم',
    'فارسی - دوازدهم',
    'علوم و فنون',
    'علوم و فنون ادبی',
    'علوم و فنون ادبی - یازدهم',
    'نگارش',
    'زبان انگلیسی',
    'زبان انگلیسی - هفتم',
    'تیزهوشان',
    'هوش',
    'علوم',
    'علوم - نهم',
  ];
  for (const name of eligible) {
    const res = resolveSubjectCommentEligibility(name);
    assert.equal(res.matched, true, `Expected explicit match for: ${name}`);
    assert.equal(res.hasTeacherComment, true, `Expected eligible for: ${name}`);
  }

  const ineligible = [
    'جامعهشناسی',
    'جامعه‌شناسی',
    'جامعهشناسی - دوازدهم',
    'تاریخ',
    'تاریخ - دوازدهم',
    'تاریخ معاصر',
    'جغرافیا',
    'جغرافیا - دهم',
    'فلسفه',
    'فلسفه - دوازدهم',
    'منطق',
    'منطق - دهم',
    'روان‌شناسی',
    'روانشناسی - یازدهم',
    'اقتصاد',
    'مطالعات',
    'مطالعات اجتماعی',
    'مطالعات اجتماعی - نهم',
    'پیامهای آسمان',
    'پیام‌های آسمان',
    'دین و زندگی',
    'زمین شناسی',
    'زمین شناسی (چاپ جدید)',
    'سلامت و بهداشت',
    'هویت اجتماعی',
    'انسان و محیط زیست',
    'از من تا خدا',
    'از من تا خدا - نهم',
  ];
  for (const name of ineligible) {
    const res = resolveSubjectCommentEligibility(name);
    assert.equal(res.matched, true, `Expected explicit match for: ${name}`);
    assert.equal(res.hasTeacherComment, false, `Expected NOT eligible for: ${name}`);
  }
});

test('unknown unmapped subjects default safely to no teacher comment', () => {
  const res = resolveSubjectCommentEligibility('درس آزمایشی ناشناخته');
  assert.equal(res.matched, false);
  assert.equal(res.hasTeacherComment, false);
  assert.equal(isSubjectEligibleForTeacherComment('درس آزمایشی ناشناخته'), false);
  assert.equal(normalizeSubjectKey('زیست‌شناسی - دوازدهم'), 'زیستشناسی');
});

test('buildEligibleTeacherFeedbacks merges multiple grades of same subject into one row', () => {
  const rows = buildEligibleTeacherFeedbacks([
    { subject: 'زیستشناسی - دهم', chapter: 'گوارش', total_q: 10, correct: 6, wrong: 3, skipped: 1, percentage: 50 },
    { subject: 'زیستشناسی - دوازدهم', chapter: 'ژنتیک', total_q: 20, correct: 15, wrong: 0, skipped: 5, percentage: 75 },
    { subject: 'تاریخ - دوازدهم', chapter: 'ایران', total_q: 10, correct: 8, wrong: 0, skipped: 2, percentage: 80 },
    { subject: 'از من تا خدا', chapter: 'فصل ۱', total_q: 5, correct: 5, wrong: 0, skipped: 0, percentage: 100 },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].subject, 'زیست');
  assert.equal(rows[0].chapter, 'گوارش | ژنتیک');
  // Combined Konkur formula rounded to 1 decimal by calculateSubjectMetrics: ((3*21 - 3) / (3*30)) * 100 = 66.7
  assert.equal(rows[0].percentage, 66.7);
});

test('buildEligibleTeacherFeedbacks returns empty array when no subject is eligible', () => {
  const rows = buildEligibleTeacherFeedbacks([
    { subject: 'تاریخ', chapter: '', total_q: 10, correct: 5, wrong: 2, skipped: 3, percentage: 43.3 },
    { subject: 'جامعه‌شناسی - دوازدهم', chapter: '', total_q: 10, correct: 7, wrong: 1, skipped: 2, percentage: 66.7 },
    { subject: 'از من تا خدا', chapter: '', total_q: 5, correct: 4, wrong: 0, skipped: 1, percentage: 80 },
  ]);
  assert.deepEqual(rows, []);
});

test('buildDefaultSubjectDraftRows creates manual draft rows', () => {
  const drafts = buildDefaultSubjectDraftRows('ریاضی', 11);
  assert.equal(drafts.length, 5);
  assert.deepEqual(
    drafts.map((d) => d.subject),
    ['حسابان', 'هندسه', 'آمار و احتمال', 'فیزیک', 'شیمی']
  );
  assert.ok(drafts.every((d) => d.origin === 'manual' && d.is_manual === true && d.total_q === ''));
});
