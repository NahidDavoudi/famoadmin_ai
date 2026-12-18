import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeWeeklyRankingGroups,
  type WeeklyRankedStudent,
  type WeeklyRankingGroup,
} from './weekly-ranking';

function makeStudent(
  student_id: number,
  name: string,
  avg_percentage: number
): WeeklyRankedStudent {
  return {
    student_id,
    name,
    grade: null,
    field: '',
    avg_percentage,
    rank: 1,
  };
}

function makeGroup(
  key: string,
  grade: number | null,
  field: string,
  students: WeeklyRankedStudent[]
): WeeklyRankingGroup {
  return {
    key,
    grade,
    gradeLabel: grade === null ? 'نامشخص' : String(grade),
    field,
    title: `${grade ?? 'نامشخص'} ${field}`,
    students,
  };
}

test('mergeWeeklyRankingGroups uses the common field as its title and recalculates tied ranks', () => {
  const merged = mergeWeeklyRankingGroups([
    makeGroup('12::انسانی', 12, 'انسانی', [
      makeStudent(1, 'سارا احمدی', 80),
      makeStudent(3, 'نگار رضایی', 70),
    ]),
    makeGroup('11::انسانی', 11, 'انسانی', [
      makeStudent(2, 'زهرا کریمی', 90),
      makeStudent(1, 'سارا احمدی', 80), // Duplicate student should only appear once.
      makeStudent(4, 'مریم حسینی', 80),
    ]),
  ]);

  assert.ok(merged);
  assert.equal(merged.title, 'انسانی');
  assert.equal(merged.grade, null);
  assert.equal(merged.field, 'انسانی');
  assert.equal(merged.students.length, 4);
  assert.deepEqual(
    merged.students.map((student) => student.rank),
    [1, 2, 2, 4]
  );
});

test('mergeWeeklyRankingGroups falls back to the shared grade or a generic title', () => {
  const sameGrade = mergeWeeklyRankingGroups([
    makeGroup('12::ریاضی', 12, 'ریاضی', [makeStudent(1, 'علی رضایی', 70)]),
    makeGroup('12::تجربی', 12, 'تجربی', [makeStudent(2, 'مینا احمدی', 80)]),
  ]);
  assert.equal(sameGrade?.title, 'پایه دوازدهم');

  const noSharedAttribute = mergeWeeklyRankingGroups([
    makeGroup('12::ریاضی', 12, 'ریاضی', [makeStudent(1, 'علی رضایی', 70)]),
    makeGroup('11::انسانی', 11, 'انسانی', [makeStudent(2, 'مینا احمدی', 80)]),
  ]);
  assert.equal(noSharedAttribute?.title, 'ترکیبی');
  assert.equal(mergeWeeklyRankingGroups([]), null);
});
