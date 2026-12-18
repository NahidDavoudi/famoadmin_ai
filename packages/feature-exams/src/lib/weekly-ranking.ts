import type { ExamDateSummary, ExamListItem, Student } from '@famo/feature-core';
import { normalizeExamSubject, safeNumber, safeTrim } from '@famo/feature-core';
import { formatGregorianToJalali, getJalaliMonths, toJalali, toPersianDigits } from '@famo/ui';

export interface IranianWeekRange {
  /** Saturday YYYY-MM-DD */
  weekStart: string;
  /** Friday YYYY-MM-DD */
  weekEnd: string;
}

export interface WeeklyExamOption extends IranianWeekRange {
  label: string;
  shortLabel: string;
  examDates: string[];
  totalStudentEntries: number;
}

export interface WeeklyRankedStudent {
  student_id: number;
  name: string;
  grade: number | null;
  field: string;
  avg_percentage: number;
  rank: number;
}

export interface WeeklyRankingGroup {
  key: string;
  grade: number | null;
  gradeLabel: string;
  field: string;
  title: string;
  isMiddleSchool?: boolean;
  students: WeeklyRankedStudent[];
}

export type StudentDirectoryEntry = Pick<Student, 'name' | 'grade' | 'field'>;

const GRADE_WORDS: Record<number, string> = {
  7: 'هفتم',
  8: 'هشتم',
  9: 'نهم',
  10: 'دهم',
  11: 'یازدهم',
  12: 'دوازدهم',
};

const FIELD_ORDER: readonly string[] = [
  'تجربی',
  'ریاضی',
  'انسانی',
  'زبان',
  'هنر',
  'عمومی',
  'راهنمایی',
];

const NON_BRANCH_FIELDS = new Set(['راهنمایی', 'عمومی', 'متوسطه اول']);

function parseIsoUtc(isoDate: string): Date | null {
  const clean = safeTrim(isoDate).split(' ')[0].split('T')[0];
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function formatUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Shifts a Gregorian ISO date (YYYY-MM-DD) by `deltaDays` using pure UTC arithmetic.
 */
export function shiftIsoDateByDays(isoDate: string, deltaDays: number): string {
  const dt = parseIsoUtc(isoDate);
  if (!dt) return isoDate;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatUtcIso(dt);
}

/**
 * Computes the Iranian week range (Saturday -> Friday) containing `isoDate`.
 */
export function getIranianWeekRange(isoDate: string): IranianWeekRange {
  const dt = parseIsoUtc(isoDate);
  if (!dt) {
    return { weekStart: isoDate, weekEnd: isoDate };
  }
  // JS getUTCDay(): Sun=0, Mon=1, Tue=2, Wed=3, Thu=4, Fri=5, Sat=6
  // Iranian week starts on Saturday (Sat -> 0, Sun -> 1, ..., Fri -> 6)
  const daysSinceSaturday = (dt.getUTCDay() + 1) % 7;
  const start = new Date(dt.getTime());
  start.setUTCDate(start.getUTCDate() - daysSinceSaturday);
  const end = new Date(start.getTime());
  end.setUTCDate(end.getUTCDate() + 6);
  return {
    weekStart: formatUtcIso(start),
    weekEnd: formatUtcIso(end),
  };
}

/**
 * Formats an Iranian week range into a concise Persian label:
 * - Same month/year: `۱۲ تا ۱۸ آذر ۱۴۰۵`
 * - Cross month: `۲۹ آبان تا ۵ آذر ۱۴۰۵`
 * - Cross year: `۲۸ اسفند ۱۴۰۴ تا ۴ فروردین ۱۴۰۵`
 */
export function formatIranianWeekLabel(weekStart: string, weekEnd: string): string {
  const startDt = parseIsoUtc(weekStart);
  const endDt = parseIsoUtc(weekEnd);
  if (!startDt || !endDt) {
    return `${formatGregorianToJalali(weekStart)} تا ${formatGregorianToJalali(weekEnd)}`;
  }

  const months = getJalaliMonths();
  const [sy, sm, sd] = toJalali(
    startDt.getUTCFullYear(),
    startDt.getUTCMonth() + 1,
    startDt.getUTCDate()
  );
  const [ey, em, ed] = toJalali(
    endDt.getUTCFullYear(),
    endDt.getUTCMonth() + 1,
    endDt.getUTCDate()
  );

  const sMonth = months[sm - 1] || String(sm);
  const eMonth = months[em - 1] || String(em);

  if (sy === ey && sm === em) {
    return `${toPersianDigits(sd)} تا ${toPersianDigits(ed)} ${eMonth} ${toPersianDigits(ey)}`;
  }
  if (sy === ey) {
    return `${toPersianDigits(sd)} ${sMonth} تا ${toPersianDigits(ed)} ${eMonth} ${toPersianDigits(ey)}`;
  }
  return `${toPersianDigits(sd)} ${sMonth} ${toPersianDigits(sy)} تا ${toPersianDigits(ed)} ${eMonth} ${toPersianDigits(ey)}`;
}

/**
 * Groups `ExamDateSummary[]` into unique Iranian Saturday-Friday weeks, newest first.
 */
export function groupExamDatesIntoWeeks(dates: ExamDateSummary[]): WeeklyExamOption[] {
  const byWeekStart = new Map<
    string,
    {
      weekStart: string;
      weekEnd: string;
      examDates: Set<string>;
      totalStudentEntries: number;
    }
  >();

  for (const item of dates || []) {
    const cleanDate = safeTrim(item?.exam_date).split(' ')[0].split('T')[0];
    if (!parseIsoUtc(cleanDate)) continue;
    const { weekStart, weekEnd } = getIranianWeekRange(cleanDate);
    let bucket = byWeekStart.get(weekStart);
    if (!bucket) {
      bucket = {
        weekStart,
        weekEnd,
        examDates: new Set<string>(),
        totalStudentEntries: 0,
      };
      byWeekStart.set(weekStart, bucket);
    }
    bucket.examDates.add(cleanDate);
    bucket.totalStudentEntries += safeNumber(item.student_count);
  }

  return Array.from(byWeekStart.values())
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .map((bucket) => {
      const sortedDates = Array.from(bucket.examDates).sort((a, b) => a.localeCompare(b));
      const shortLabel = formatIranianWeekLabel(bucket.weekStart, bucket.weekEnd);
      return {
        weekStart: bucket.weekStart,
        weekEnd: bucket.weekEnd,
        label: `هفته ${shortLabel}`,
        shortLabel,
        examDates: sortedDates,
        totalStudentEntries: bucket.totalStudentEntries,
      };
    });
}

export function isMiddleSchoolStudent(
  grade: number | null | undefined,
  field?: string | null
): boolean {
  const cleanField = safeTrim(field);
  if (cleanField === 'راهنمایی' || cleanField === 'متوسطه اول') {
    return true;
  }
  return grade !== null && grade !== undefined && Number.isFinite(grade) && grade >= 7 && grade <= 9;
}

export function formatGradePersianWord(grade: number | null | undefined): string {
  if (grade === null || grade === undefined || !Number.isFinite(grade) || grade <= 0) {
    return 'نامشخص';
  }
  return GRADE_WORDS[grade] || toPersianDigits(grade);
}

export function formatWeeklyRankingGroupTitle(grade: number | null, field: string): string {
  if (isMiddleSchoolStudent(grade, field)) {
    return 'راهنمایی';
  }
  const cleanField = safeTrim(field);
  const hasGrade = grade !== null && Number.isFinite(grade) && grade > 0;
  const gradePart = hasGrade ? `پایه ${formatGradePersianWord(grade)}` : '';

  if (gradePart && cleanField) {
    const fieldPart = NON_BRANCH_FIELDS.has(cleanField) ? cleanField : `رشته ${cleanField}`;
    return `${gradePart} — ${fieldPart}`;
  }
  if (gradePart) {
    return gradePart;
  }
  if (cleanField) {
    return NON_BRANCH_FIELDS.has(cleanField) ? cleanField : `رشته ${cleanField}`;
  }
  return 'پایه و رشته نامشخص';
}

function getFieldSortRank(field: string): number {
  const idx = FIELD_ORDER.indexOf(field);
  return idx >= 0 ? idx : FIELD_ORDER.length + 1;
}

/**
 * Formats a percentage cleanly with Persian digits (preserving negative sign on the left via LTR).
 */
export function formatRankingPercentage(value: number): string {
  const rounded = Math.round(safeNumber(value) * 10) / 10;
  const fixed = Math.abs(rounded).toFixed(1);
  const persianNum = toPersianDigits(fixed);
  return rounded < 0 ? `-${persianNum}%` : `${persianNum}%`;
}

/**
 * Aggregates all exam subject rows for a week into per-student overall averages
 * (using Konkur negative-marking formula), partitions strictly by (grade, field),
 * and ranks students within each group (standard competition ranking for ties).
 */
export function buildWeeklyRankingGroups(
  rows: ExamListItem[],
  studentDirectory?: Map<number, StudentDirectoryEntry>
): WeeklyRankingGroup[] {
  const byStudent = new Map<
    number,
    {
      student_id: number;
      name: string;
      grade: number | null;
      field: string;
      percentages: number[];
    }
  >();

  for (const row of rows || []) {
    const sid = safeNumber(row?.student_id);
    if (!sid) continue;

    const dirEntry = studentDirectory?.get(sid);
    const resolvedName =
      safeTrim(row.student_name) || safeTrim(dirEntry?.name) || `دانش‌آموز #${toPersianDigits(sid)}`;
    const rawGrade =
      row.grade !== undefined && row.grade !== null && safeNumber(row.grade) > 0
        ? safeNumber(row.grade)
        : dirEntry?.grade && safeNumber(dirEntry.grade) > 0
          ? safeNumber(dirEntry.grade)
          : null;
    const resolvedField = safeTrim(row.field) || safeTrim(dirEntry?.field);

    let bucket = byStudent.get(sid);
    if (!bucket) {
      bucket = {
        student_id: sid,
        name: resolvedName,
        grade: rawGrade,
        field: resolvedField,
        percentages: [],
      };
      byStudent.set(sid, bucket);
    } else {
      if (!bucket.grade && rawGrade) bucket.grade = rawGrade;
      if (!bucket.field && resolvedField) bucket.field = resolvedField;
      if (bucket.name.startsWith('دانش‌آموز #') && resolvedName) bucket.name = resolvedName;
    }

    const totalQ = safeNumber(row.total_q);
    const pct =
      totalQ > 0 ? normalizeExamSubject(row).percentage : safeNumber(row.percentage);
    bucket.percentages.push(pct);
  }

  // Partition students by (grade, field), with an exception combining all middle-school
  // students (grades 7-9 / راهنمایی) into one single "راهنمایی" category.
  const groupsMap = new Map<
    string,
    {
      grade: number | null;
      field: string;
      isMiddleSchool: boolean;
      students: Array<{
        student_id: number;
        name: string;
        grade: number | null;
        field: string;
        avg_percentage: number;
      }>;
    }
  >();

  for (const student of byStudent.values()) {
    if (student.percentages.length === 0) continue;
    const avg =
      Math.round(
        (student.percentages.reduce((sum, p) => sum + p, 0) / student.percentages.length) * 10
      ) / 10;

    const middleSchool = isMiddleSchoolStudent(student.grade, student.field);
    const groupKey = middleSchool
      ? 'middle_school::راهنمایی'
      : `${student.grade ?? 'unknown'}::${student.field || 'نامشخص'}`;
    let group = groupsMap.get(groupKey);
    if (!group) {
      group = {
        grade: middleSchool ? null : student.grade,
        field: middleSchool ? 'راهنمایی' : student.field,
        isMiddleSchool: middleSchool,
        students: [],
      };
      groupsMap.set(groupKey, group);
    }

    group.students.push({
      student_id: student.student_id,
      name: student.name,
      grade: student.grade,
      field: student.field,
      avg_percentage: avg,
    });
  }

  const groups: WeeklyRankingGroup[] = Array.from(groupsMap.entries()).map(([key, group]) => {
    // Sort highest avg_percentage first; Persian alphabetical tie-breaker
    group.students.sort((a, b) => {
      if (b.avg_percentage !== a.avg_percentage) {
        return b.avg_percentage - a.avg_percentage;
      }
      return a.name.localeCompare(b.name, 'fa');
    });

    // Standard competition ranking (1, 2, 2, 4) for ties
    const ranked: WeeklyRankedStudent[] = [];
    for (let i = 0; i < group.students.length; i++) {
      const current = group.students[i];
      const rank =
        i > 0 && current.avg_percentage === group.students[i - 1].avg_percentage
          ? ranked[i - 1].rank
          : i + 1;
      ranked.push({
        ...current,
        rank,
      });
    }

    return {
      key,
      grade: group.grade,
      gradeLabel: group.isMiddleSchool ? 'راهنمایی' : formatGradePersianWord(group.grade),
      field: group.field,
      title: group.isMiddleSchool
        ? 'راهنمایی'
        : formatWeeklyRankingGroupTitle(group.grade, group.field),
      isMiddleSchool: group.isMiddleSchool,
      students: ranked,
    };
  });

  // Sort groups: Grade descending (12 -> 11 -> 10 -> راهنمایی -> unknown), then canonical field order
  groups.sort((a, b) => {
    const gradeA = a.isMiddleSchool ? 9 : (a.grade ?? -1);
    const gradeB = b.isMiddleSchool ? 9 : (b.grade ?? -1);
    if (gradeB !== gradeA) return gradeB - gradeA;

    const rankA = a.field ? getFieldSortRank(a.field) : 999;
    const rankB = b.field ? getFieldSortRank(b.field) : 999;
    if (rankA !== rankB) return rankA - rankB;

    return a.field.localeCompare(b.field, 'fa');
  });

  return groups;
}

/**
 * Merges existing weekly ranking groups into one group and recalculates ranks.
 * The heading uses the most useful shared attribute: common field first, then
 * common grade, then the unified middle-school label. If there is no shared
 * attribute, it falls back to the generic "ترکیبی" heading.
 */
export function mergeWeeklyRankingGroups(
  groups: WeeklyRankingGroup[]
): WeeklyRankingGroup | null {
  if (groups.length === 0) return null;

  const fieldValues = groups.map((group) => safeTrim(group.field));
  const firstField = fieldValues[0];
  const hasCommonField =
    Boolean(firstField) &&
    firstField !== 'ترکیبی' &&
    firstField !== 'نامشخص' &&
    fieldValues.every((field) => field === firstField);
  const commonField = hasCommonField ? firstField : '';

  const firstGrade = groups[0].grade;
  const hasCommonGrade =
    firstGrade !== null &&
    Number.isFinite(firstGrade) &&
    firstGrade > 0 &&
    groups.every((group) => group.grade === firstGrade);
  const commonGrade = hasCommonGrade ? firstGrade : null;
  const allMiddleSchool = groups.every((group) => Boolean(group.isMiddleSchool));

  const title = commonField
    ? commonField
    : allMiddleSchool
      ? 'راهنمایی'
      : commonGrade !== null
        ? `پایه ${formatGradePersianWord(commonGrade)}`
        : 'ترکیبی';

  // A student should only appear once in a merged ranking, even if malformed
  // or overlapping source groups happen to contain the same student.
  const studentsById = new Map<number, WeeklyRankedStudent>();
  for (const group of groups) {
    for (const student of group.students) {
      if (!studentsById.has(student.student_id)) {
        studentsById.set(student.student_id, student);
      }
    }
  }

  const sortedStudents = Array.from(studentsById.values()).sort((a, b) => {
    if (b.avg_percentage !== a.avg_percentage) {
      return b.avg_percentage - a.avg_percentage;
    }
    return a.name.localeCompare(b.name, 'fa');
  });

  let currentRank = 0;
  let previousAverage: number | null = null;
  const rankedStudents = sortedStudents.map((student, index) => {
    if (index === 0 || student.avg_percentage !== previousAverage) {
      currentRank = index + 1;
    }
    previousAverage = student.avg_percentage;
    return { ...student, rank: currentRank };
  });

  const sourceKeys = groups.map((group) => group.key).sort();

  return {
    key: `merged_${sourceKeys.join('_')}`,
    grade: commonGrade,
    gradeLabel:
      commonGrade !== null
        ? formatGradePersianWord(commonGrade)
        : allMiddleSchool
          ? 'راهنمایی'
          : 'ترکیبی',
    field: commonField || (allMiddleSchool ? 'راهنمایی' : ''),
    title,
    isMiddleSchool: allMiddleSchool,
    students: rankedStudents,
  };
}
