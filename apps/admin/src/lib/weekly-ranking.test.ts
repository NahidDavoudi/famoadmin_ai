import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyRankingGroups,
  formatIranianWeekLabel,
  formatRankingPercentage,
  formatWeeklyRankingGroupTitle,
  getIranianWeekRange,
  groupExamDatesIntoWeeks,
  shiftIsoDateByDays,
  type StudentDirectoryEntry,
} from './weekly-ranking';
import type { ExamDateSummary, ExamListItem } from '../types';

test('getIranianWeekRange snaps any day to Saturday..Friday and shiftIsoDateByDays shifts cleanly', () => {
  // 2026-12-04 is Friday -> week should be Saturday 2026-11-28 .. Friday 2026-12-04
  assert.deepEqual(getIranianWeekRange('2026-12-04'), {
    weekStart: '2026-11-28',
    weekEnd: '2026-12-04',
  });
  // Saturday itself stays Saturday..Friday
  assert.deepEqual(getIranianWeekRange('2026-11-28'), {
    weekStart: '2026-11-28',
    weekEnd: '2026-12-04',
  });
  // Tuesday 2026-12-01 -> Saturday 2026-11-28 .. Friday 2026-12-04
  assert.deepEqual(getIranianWeekRange('2026-12-01'), {
    weekStart: '2026-11-28',
    weekEnd: '2026-12-04',
  });
  assert.equal(shiftIsoDateByDays('2026-11-28', -7), '2026-11-21');
  assert.equal(shiftIsoDateByDays('2026-11-28', 7), '2026-12-05');
});

test('formatIranianWeekLabel formats same-month and cross-month Jalali weeks cleanly', () => {
  // 2026-11-28 = 1405/09/07, 2026-12-04 = 1405/09/13 (both Azar 1405)
  assert.equal(formatIranianWeekLabel('2026-11-28', '2026-12-04'), '۷ تا ۱۳ آذر ۱۴۰۵');
  // 2026-11-21 = 1405/08/30, 2026-11-27 = 1405/09/06 (Aban -> Azar 1405)
  assert.equal(formatIranianWeekLabel('2026-11-21', '2026-11-27'), '۳۰ آبان تا ۶ آذر ۱۴۰۵');
});

test('groupExamDatesIntoWeeks merges multiple dates in the same Saturday-Friday week newest first', () => {
  const dates: ExamDateSummary[] = [
    { exam_date: '2026-11-29', student_count: 10, subject_count: 40, avg_percentage: 62 },
    { exam_date: '2026-12-03', student_count: 15, subject_count: 60, avg_percentage: 68 },
    { exam_date: '2026-11-24', student_count: 20, subject_count: 80, avg_percentage: 58 },
  ];

  const weeks = groupExamDatesIntoWeeks(dates);
  assert.equal(weeks.length, 2);
  assert.equal(weeks[0].weekStart, '2026-11-28');
  assert.equal(weeks[0].weekEnd, '2026-12-04');
  assert.deepEqual(weeks[0].examDates, ['2026-11-29', '2026-12-03']);
  assert.equal(weeks[0].totalStudentEntries, 25);

  assert.equal(weeks[1].weekStart, '2026-11-21');
  assert.equal(weeks[1].weekEnd, '2026-11-27');
});

test('buildWeeklyRankingGroups separates strictly by grade & field, computes Konkur average, and handles tied ranks', () => {
  const rows: ExamListItem[] = [
    // Student 1 (12 تجربی): Math 9/10 correct 0 wrong -> 90.0%, Bio 6/10 correct 3 wrong -> 50.0% => Avg = 70.0%
    {
      id: 1,
      student_id: 101,
      student_name: 'سارا احمدی',
      grade: 12,
      field: 'تجربی',
      exam_date: '2026-11-29',
      subject: 'ریاضی',
      total_q: 10,
      correct: 9,
      wrong: 0,
      skipped: 1,
      percentage: 90,
    },
    {
      id: 2,
      student_id: 101,
      student_name: 'سارا احمدی',
      grade: 12,
      field: 'تجربی',
      exam_date: '2026-11-29',
      subject: 'زیست',
      total_q: 10,
      correct: 6,
      wrong: 3,
      skipped: 1,
      percentage: 60, // raw backend percentage without negative marking -> must be overridden to 50.0%
    },
    // Student 2 (12 تجربی): Bio 9/10 correct 0 wrong -> 90.0% (Rank 1)
    {
      id: 3,
      student_id: 102,
      student_name: 'زهرا کریمی',
      grade: 12,
      field: 'تجربی',
      exam_date: '2026-12-01',
      subject: 'زیست',
      total_q: 10,
      correct: 9,
      wrong: 0,
      skipped: 1,
      percentage: 90,
    },
    // Student 3 (12 تجربی): Tied with Student 1 at 70.0% (both Rank 2!)
    {
      id: 4,
      student_id: 103,
      student_name: 'آرزو محمدی',
      grade: 12,
      field: 'تجربی',
      exam_date: '2026-12-01',
      subject: 'زیست',
      total_q: 10,
      correct: 7,
      wrong: 0,
      skipped: 3,
      percentage: 70,
    },
    // Student 4 (12 تجربی): Negative percentage: 0 correct, 3 wrong out of 10 -> -10.0% (Rank 4 after tie!)
    {
      id: 5,
      student_id: 104,
      student_name: 'مریم رضایی',
      grade: 12,
      field: 'تجربی',
      exam_date: '2026-12-02',
      subject: 'شیمی',
      total_q: 10,
      correct: 0,
      wrong: 3,
      skipped: 7,
      percentage: 0,
    },
    // Student 5 (12 ریاضی): Missing grade/field on row, resolved via studentDirectory
    {
      id: 6,
      student_id: 201,
      student_name: 'علی رضوی',
      grade: null,
      field: null,
      exam_date: '2026-12-02',
      subject: 'حسابان',
      total_q: 10,
      correct: 8,
      wrong: 0,
      skipped: 2,
      percentage: 80,
    },
    // Student 6 (9 راهنمایی), Student 7 (8 راهنمایی), Student 8 (7 عمومی/راهنمایی):
    // All middle-school grades must merge under ONE unified "راهنمایی" group!
    {
      id: 7,
      student_id: 301,
      student_name: 'پارسا نوری',
      grade: 9,
      field: 'راهنمایی',
      exam_date: '2026-12-03',
      subject: 'علوم',
      total_q: 20,
      correct: 15,
      wrong: 0,
      skipped: 5,
      percentage: 75,
    },
    {
      id: 8,
      student_id: 302,
      student_name: 'امیرحسین مرادی',
      grade: 8,
      field: 'راهنمایی',
      exam_date: '2026-12-03',
      subject: 'ریاضی',
      total_q: 10,
      correct: 9,
      wrong: 0,
      skipped: 1,
      percentage: 90,
    },
    {
      id: 9,
      student_id: 303,
      student_name: 'کیان حسینی',
      grade: 7,
      field: 'عمومی',
      exam_date: '2026-12-03',
      subject: 'علوم',
      total_q: 10,
      correct: 6,
      wrong: 0,
      skipped: 4,
      percentage: 60,
    },
  ];

  const directory = new Map<number, StudentDirectoryEntry>([
    [201, { name: 'علی رضوی', grade: 12, field: 'ریاضی' }],
  ]);

  const groups = buildWeeklyRankingGroups(rows, directory);

  // Groups ordered: 12 تجربی -> 12 ریاضی -> راهنمایی (single unified group for grades 7, 8, 9)
  assert.equal(groups.length, 3);
  assert.equal(groups[0].title, 'پایه دوازدهم — رشته تجربی');
  assert.equal(groups[1].title, 'پایه دوازدهم — رشته ریاضی');
  assert.equal(groups[2].title, 'راهنمایی');
  assert.equal(groups[2].isMiddleSchool, true);
  assert.deepEqual(
    groups[2].students.map((s) => ({ name: s.name, grade: s.grade, rank: s.rank, avg: s.avg_percentage })),
    [
      { name: 'امیرحسین مرادی', grade: 8, rank: 1, avg: 90 },
      { name: 'پارسا نوری', grade: 9, rank: 2, avg: 75 },
      { name: 'کیان حسینی', grade: 7, rank: 3, avg: 60 },
    ]
  );

  // Verify 12 تجربی ranking (1, 2, 2, 4) & Persian alphabetical tie-break ('آرزو' before 'سارا')
  const tajrobi = groups[0].students;
  assert.equal(tajrobi.length, 4);
  assert.deepEqual(
    tajrobi.map((s) => ({ name: s.name, rank: s.rank, avg: s.avg_percentage })),
    [
      { name: 'زهرا کریمی', rank: 1, avg: 90 },
      { name: 'آرزو محمدی', rank: 2, avg: 70 },
      { name: 'سارا احمدی', rank: 2, avg: 70 },
      { name: 'مریم رضایی', rank: 4, avg: -10 },
    ]
  );

  // Verify formatting helpers
  assert.equal(formatRankingPercentage(70), '۷۰.۰%');
  assert.equal(formatRankingPercentage(-10), '-۱۰.۰%');
  assert.equal(formatWeeklyRankingGroupTitle(11, 'انسانی'), 'پایه یازدهم — رشته انسانی');
  assert.equal(formatWeeklyRankingGroupTitle(8, 'راهنمایی'), 'راهنمایی');
  assert.equal(formatWeeklyRankingGroupTitle(7, 'عمومی'), 'راهنمایی');
});
