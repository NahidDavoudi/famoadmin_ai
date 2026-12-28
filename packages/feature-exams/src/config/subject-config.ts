import type {
  ExamDetailsResponse,
  RemedialFeedbackItem,
  SubjectDraft,
  TeacherFeedbackRow,
} from '@famo/feature-core';
import { calculateSubjectMetrics, safeNumber, safeTrim } from '@famo/feature-core';

export type CanonicalFieldKey =
  | 'ریاضی'
  | 'تجربی'
  | 'انسانی'
  | 'راهنمایی'
  | 'زبان'
  | 'هنر'
  | 'عمومی';

export type SubjectCommentCategory =
  | 'ریاضیات'
  | 'فیزیک'
  | 'شیمی'
  | 'زیست'
  | 'عربی'
  | 'ادبیات'
  | 'زبان'
  | 'هوش'
  | 'علوم'
  | 'سایر';

export interface SubjectMappingRule {
  canonicalSubject: string;
  category: SubjectCommentCategory;
  hasTeacherComment: boolean;
}

export interface SubjectEligibilityResolution {
  normalizedKey: string;
  canonicalSubject: string;
  category: SubjectCommentCategory;
  hasTeacherComment: boolean;
  matched: boolean;
}

/**
 * Single centralized configuration for default exam subjects per field (and grade for ریاضی).
 * Edit ONLY this file to change default subjects or teacher-comment eligibility.
 *
 * No admin UI page is intentionally provided for this configuration.
 */
export const DEFAULT_SUBJECTS_BY_FIELD = {
  ریاضی: {
    '10': ['ریاضی', 'هندسه', 'فیزیک', 'شیمی'],
    '11': ['حسابان', 'هندسه', 'آمار و احتمال', 'فیزیک', 'شیمی'],
    '12': ['حسابان', 'هندسه', 'گسسته', 'فیزیک', 'شیمی'],
    default: ['ریاضی', 'هندسه', 'فیزیک', 'شیمی'],
  },
  تجربی: ['زیست', 'شیمی', 'فیزیک', 'ریاضی'],
  انسانی: [
    'ریاضی و آمار',
    'علوم و فنون ادبی',
    'عربی',
    'جامعه‌شناسی',
    'تاریخ',
    'جغرافیا',
    'فلسفه',
  ],
  راهنمایی: ['ریاضی', 'علوم', 'فارسی', 'عربی', 'مطالعات', 'زبان'],
  زبان: [] as string[],
  هنر: [] as string[],
  عمومی: [] as string[],
} as const;

/**
 * Explicit canonical mapping table built from ALL distinct subject/lesson names in
 * `exam_results`, `curriculum_nodes`, `lernito_questions`, and `exam_session_topics`
 * (famo-latest.sql). Keys must already be normalized via `normalizeSubjectKey()`.
 *
 * Unmapped subjects strictly default to `hasTeacherComment: false`.
 */
export const SUBJECT_CATEGORY_MAP: Readonly<Record<string, SubjectMappingRule>> = Object.freeze({
  // --- ریاضیات (eligible) ---
  'ریاضی': { canonicalSubject: 'ریاضی', category: 'ریاضیات', hasTeacherComment: true },
  'ریاضیات': { canonicalSubject: 'ریاضی', category: 'ریاضیات', hasTeacherComment: true },
  'حسابان': { canonicalSubject: 'حسابان', category: 'ریاضیات', hasTeacherComment: true },
  'هندسه': { canonicalSubject: 'هندسه', category: 'ریاضیات', hasTeacherComment: true },
  'گسسته': { canonicalSubject: 'گسسته', category: 'ریاضیات', hasTeacherComment: true },
  'ریاضیاتگسسته': { canonicalSubject: 'گسسته', category: 'ریاضیات', hasTeacherComment: true },
  'آمارواحتمال': { canonicalSubject: 'آمار و احتمال', category: 'ریاضیات', hasTeacherComment: true },
  'ریاضیوآمار': { canonicalSubject: 'ریاضی و آمار', category: 'ریاضیات', hasTeacherComment: true },

  // --- فیزیک (eligible) ---
  'فیزیک': { canonicalSubject: 'فیزیک', category: 'فیزیک', hasTeacherComment: true },

  // --- شیمی (eligible) ---
  'شیمی': { canonicalSubject: 'شیمی', category: 'شیمی', hasTeacherComment: true },

  // --- زیست (eligible) ---
  'زیست': { canonicalSubject: 'زیست', category: 'زیست', hasTeacherComment: true },
  'زیستشناسی': { canonicalSubject: 'زیست', category: 'زیست', hasTeacherComment: true },

  // --- عربی (eligible) ---
  'عربی': { canonicalSubject: 'عربی', category: 'عربی', hasTeacherComment: true },

  // --- ادبیات / فارسی / علوم و فنون / نگارش (eligible per user decision) ---
  'ادبیات': { canonicalSubject: 'ادبیات', category: 'ادبیات', hasTeacherComment: true },
  'فارسی': { canonicalSubject: 'فارسی', category: 'ادبیات', hasTeacherComment: true },
  'علوموفنون': { canonicalSubject: 'علوم و فنون ادبی', category: 'ادبیات', hasTeacherComment: true },
  'علوموفنونادبی': { canonicalSubject: 'علوم و فنون ادبی', category: 'ادبیات', hasTeacherComment: true },
  'نگارش': { canonicalSubject: 'نگارش', category: 'ادبیات', hasTeacherComment: true },

  // --- زبان (eligible) ---
  'زبان': { canonicalSubject: 'زبان', category: 'زبان', hasTeacherComment: true },
  'زبانانگلیسی': { canonicalSubject: 'زبان انگلیسی', category: 'زبان', hasTeacherComment: true },
  'انگلیسی': { canonicalSubject: 'زبان انگلیسی', category: 'زبان', hasTeacherComment: true },

  // --- هوش / تیزهوشان (eligible per user decision) ---
  'هوش': { canonicalSubject: 'هوش', category: 'هوش', hasTeacherComment: true },
  'تیزهوشان': { canonicalSubject: 'تیزهوشان', category: 'هوش', hasTeacherComment: true },

  // --- علوم (eligible per user decision) ---
  'علوم': { canonicalSubject: 'علوم', category: 'علوم', hasTeacherComment: true },

  // --- سایر (NOT eligible for teacher comments; exam row & score remain on report card) ---
  'جامعهشناسی': { canonicalSubject: 'جامعه‌شناسی', category: 'سایر', hasTeacherComment: false },
  'تاریخ': { canonicalSubject: 'تاریخ', category: 'سایر', hasTeacherComment: false },
  'تاریخمناصر': { canonicalSubject: 'تاریخ معاصر', category: 'سایر', hasTeacherComment: false },
  'تاریخمعاصر': { canonicalSubject: 'تاریخ معاصر', category: 'سایر', hasTeacherComment: false },
  'جغرافیا': { canonicalSubject: 'جغرافیا', category: 'سایر', hasTeacherComment: false },
  'فلسفه': { canonicalSubject: 'فلسفه', category: 'سایر', hasTeacherComment: false },
  'منطق': { canonicalSubject: 'منطق', category: 'سایر', hasTeacherComment: false },
  'روانشناسی': { canonicalSubject: 'روان‌شناسی', category: 'سایر', hasTeacherComment: false },
  'اقتصاد': { canonicalSubject: 'اقتصاد', category: 'سایر', hasTeacherComment: false },
  'مطالعات': { canonicalSubject: 'مطالعات اجتماعی', category: 'سایر', hasTeacherComment: false },
  'مطالعاتاجتماعی': { canonicalSubject: 'مطالعات اجتماعی', category: 'سایر', hasTeacherComment: false },
  'پیامهایآسمان': { canonicalSubject: 'پیام‌های آسمان', category: 'سایر', hasTeacherComment: false },
  'دینوزندگی': { canonicalSubject: 'دین و زندگی', category: 'سایر', hasTeacherComment: false },
  'دینی': { canonicalSubject: 'دین و زندگی', category: 'سایر', hasTeacherComment: false },
  'زمینشناسی': { canonicalSubject: 'زمین‌شناسی', category: 'سایر', hasTeacherComment: false },
  'سلامتوبهداشت': { canonicalSubject: 'سلامت و بهداشت', category: 'سایر', hasTeacherComment: false },
  'هویتاجتماعی': { canonicalSubject: 'هویت اجتماعی', category: 'سایر', hasTeacherComment: false },
  'انسانومحیطزیست': { canonicalSubject: 'انسان و محیط زیست', category: 'سایر', hasTeacherComment: false },
  'ازمنتاخدا': { canonicalSubject: 'از من تا خدا', category: 'سایر', hasTeacherComment: false },
});

const PERSIAN_GRADE_SUFFIX_REGEX =
  /(?:\s*[-–—/|·]\s*|\s+)(?:پایه\s+)?(?:هفتم|هشتم|نهم|دهم|یازدهم|دوازدهم|7|8|9|10|11|12|۷|۸|۹|۱۰|۱۱|۱۲)$/u;

function normalizePersianChars(raw: string): string {
  return String(raw ?? '')
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/إ|أ|آ/g, (ch) => (ch === 'آ' ? 'آ' : 'ا'))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u200C\u200D\u200E\u200F\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a subject string for exact lookup in `SUBJECT_CATEGORY_MAP`:
 * - Unifies Persian/Arabic letters and digits
 * - Strips parenthetical edition notes such as `(چاپ جدید)`
 * - Strips trailing grade suffixes such as `- دوازدهم`, `دهم`, `- نهم`
 * - Removes spaces/ZWNJ so `زیست‌شناسی`, `زیست شناسی`, and `زیستشناسی` map to the same key
 */
export function normalizeSubjectKey(raw: string | null | undefined): string {
  let cleaned = normalizePersianChars(raw ?? '');
  if (!cleaned) return '';

  // Remove parenthetical edition tags like "(چاپ جدید)"
  cleaned = cleaned.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

  // Strip trailing grade suffixes (e.g. "شیمی - دوازدهم", "ریاضی دهم", "ریاضی و آمار دهم")
  while (PERSIAN_GRADE_SUFFIX_REGEX.test(cleaned)) {
    const stripped = cleaned.replace(PERSIAN_GRADE_SUFFIX_REGEX, '').trim();
    if (!stripped || stripped === cleaned) break;
    cleaned = stripped;
  }

  return cleaned.replace(/\s+/g, '');
}

export function normalizeFieldKey(rawField: string | null | undefined): CanonicalFieldKey | null {
  const cleaned = normalizePersianChars(rawField ?? '').replace(/\s+/g, '');
  if (!cleaned) return null;

  if (cleaned === 'ریاضی' || cleaned === 'ریاضیوفیزیک') return 'ریاضی';
  if (cleaned === 'تجربی' || cleaned === 'علومتحربی' || cleaned === 'علوم‌تجربی' || cleaned === 'علومتجربی') {
    return 'تجربی';
  }
  if (cleaned === 'انسانی' || cleaned === 'علوماِنسانی' || cleaned === 'علومانسانى' || cleaned === 'علومانسانی') {
    return 'انسانی';
  }
  if (
    cleaned === 'راهنمایی' ||
    cleaned === 'متوسطه1' ||
    cleaned === 'متوسطهاول' ||
    cleaned === 'دوره1' ||
    cleaned === 'دورهاول'
  ) {
    return 'راهنمایی';
  }
  if (cleaned === 'زبان' || cleaned === 'زبانخارجی') return 'زبان';
  if (cleaned === 'هنر') return 'هنر';
  if (cleaned === 'عمومی') return 'عمومی';

  return null;
}

export function normalizeGradeNumber(rawGrade: string | number | null | undefined): string | null {
  if (rawGrade === null || rawGrade === undefined) return null;
  const cleaned = normalizePersianChars(String(rawGrade));
  if (!cleaned) return null;

  const wordMap: Record<string, string> = {
    هفتم: '7',
    هشتم: '8',
    نهم: '9',
    دهم: '10',
    یازدهم: '11',
    دوازدهم: '12',
  };
  if (wordMap[cleaned]) return wordMap[cleaned];

  const match = cleaned.match(/\b(7|8|9|10|11|12)\b/);
  return match ? match[1] : null;
}

/**
 * Returns the configured default subject list for a student's field and grade.
 */
export function getDefaultSubjectsForStudent(
  field: string | null | undefined,
  grade?: string | number | null
): string[] {
  const fieldKey = normalizeFieldKey(field);
  if (!fieldKey) return [];

  if (fieldKey === 'ریاضی') {
    const gradeNum = normalizeGradeNumber(grade);
    const byGrade = DEFAULT_SUBJECTS_BY_FIELD.ریاضی;
    if (gradeNum === '10') return [...byGrade['10']];
    if (gradeNum === '11') return [...byGrade['11']];
    if (gradeNum === '12') return [...byGrade['12']];
    return [...byGrade.default];
  }

  return [...DEFAULT_SUBJECTS_BY_FIELD[fieldKey]];
}

/**
 * Resolves teacher-comment eligibility strictly via `SUBJECT_CATEGORY_MAP`.
 * Unknown/unmapped subjects default safely to `hasTeacherComment: false`.
 */
export function resolveSubjectCommentEligibility(
  rawSubject: string | null | undefined
): SubjectEligibilityResolution {
  const normalizedKey = normalizeSubjectKey(rawSubject);
  const displayFallback = safeTrim(rawSubject);
  if (!normalizedKey) {
    return {
      normalizedKey: '',
      canonicalSubject: displayFallback,
      category: 'سایر',
      hasTeacherComment: false,
      matched: false,
    };
  }

  const rule = SUBJECT_CATEGORY_MAP[normalizedKey];
  if (rule) {
    return {
      normalizedKey,
      canonicalSubject: rule.canonicalSubject,
      category: rule.category,
      hasTeacherComment: rule.hasTeacherComment,
      matched: true,
    };
  }

  return {
    normalizedKey,
    canonicalSubject: displayFallback,
    category: 'سایر',
    hasTeacherComment: false,
    matched: false,
  };
}

export function isSubjectEligibleForTeacherComment(rawSubject: string | null | undefined): boolean {
  return resolveSubjectCommentEligibility(rawSubject).hasTeacherComment;
}

/**
 * Builds teacher feedback rows for report card printing & editing:
 * - Includes ONLY subjects eligible for teacher comments (`hasTeacherComment === true`).
 * - Merges multiple grades of the same canonical subject into ONE row
 *   (e.g. `زیست‌شناسی - دهم` + `زیست‌شناسی - دوازدهم` -> single `زیست` row),
 *   recomputing weighted Konkur percentage from summed counts when available.
 * - Returns an empty array `[]` if NO subject is eligible (so the entire section is omitted).
 */
function formatMarkedQuestionsSummary(fb: RemedialFeedbackItem): string {
  if (!Array.isArray(fb.marked_questions) || fb.marked_questions.length === 0) return '';
  const parts = fb.marked_questions.map((mq) => {
    const pos = mq.position !== null && mq.position !== undefined ? `سوال ${mq.position}` : 'سوال';
    const tags = Array.isArray(mq.tags) && mq.tags.length > 0 ? ` (${mq.tags.join('، ')})` : '';
    return `${pos}${tags}`;
  });
  return `سوالات منتخب: ${parts.join('، ')}`;
}

export function buildEligibleTeacherFeedbacks(
  subjects: ExamDetailsResponse['subjects'] | null | undefined,
  remedialFeedbacks?: RemedialFeedbackItem[] | null
): TeacherFeedbackRow[] {
  const list = subjects || [];
  if (list.length === 0) return [];

  interface Bucket {
    canonicalSubject: string;
    chapters: string[];
    totalQ: number;
    correct: number;
    wrong: number;
    percentages: number[];
    hasCounts: boolean;
  }

  const buckets = new Map<string, Bucket>();

  for (const sub of list) {
    const resolved = resolveSubjectCommentEligibility(sub.subject);
    if (!resolved.hasTeacherComment) continue;

    const key = resolved.canonicalSubject;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        canonicalSubject: resolved.canonicalSubject,
        chapters: [],
        totalQ: 0,
        correct: 0,
        wrong: 0,
        percentages: [],
        hasCounts: false,
      };
      buckets.set(key, bucket);
    }

    const ch = safeTrim(sub.chapter);
    if (ch && !bucket.chapters.includes(ch)) {
      bucket.chapters.push(ch);
    }

    const t = safeNumber(sub.total_q, 0);
    const c = safeNumber(sub.correct, 0);
    const w = safeNumber(sub.wrong, 0);
    if (t > 0) {
      bucket.hasCounts = true;
      bucket.totalQ += t;
      bucket.correct += c;
      bucket.wrong += w;
    }

    const pct = safeNumber(sub.percentage, Number.NaN);
    if (Number.isFinite(pct)) {
      bucket.percentages.push(pct);
    }
  }

  const out: TeacherFeedbackRow[] = [];
  const usedFeedbackIds = new Set<number>();
  const feedbackList = Array.isArray(remedialFeedbacks) ? remedialFeedbacks : [];

  const matchFeedbacksForSubject = (canonicalSubject: string): RemedialFeedbackItem[] => {
    const normSub = canonicalSubject.trim().toLowerCase();
    return feedbackList.filter((fb) => {
      if (!Array.isArray(fb.lessons) || fb.lessons.length === 0) return false;
      return fb.lessons.some((lesson) => {
        const resolved = resolveSubjectCommentEligibility(lesson).canonicalSubject.trim().toLowerCase();
        const raw = lesson.trim().toLowerCase();
        return resolved === normSub || raw === normSub || normSub.includes(raw) || raw.includes(normSub);
      });
    });
  };

  let idx = 0;
  for (const bucket of buckets.values()) {
    let percentage: number | null = null;
    if (bucket.hasCounts && bucket.totalQ > 0) {
      percentage = calculateSubjectMetrics(bucket.totalQ, bucket.correct, bucket.wrong).percentage;
    } else if (bucket.percentages.length > 0) {
      percentage =
        Math.round(
          (bucket.percentages.reduce((sum, p) => sum + p, 0) / bucket.percentages.length) * 100
        ) / 100;
    }

    const matched = matchFeedbacksForSubject(bucket.canonicalSubject);
    for (const m of matched) usedFeedbackIds.add(m.referral_id);
    const instructorNames = Array.from(
      new Set(matched.map((m) => (m.instructor_name || '').trim()).filter(Boolean))
    );
    const comments = matched
      .map((m) => (m.teacher_comment || '').trim())
      .filter(Boolean);
    const markedLabels = matched
      .map((m) => formatMarkedQuestionsSummary(m))
      .filter(Boolean);

    out.push({
      id: `feedback-${idx}-${bucket.canonicalSubject}`,
      subject: bucket.canonicalSubject,
      chapter: bucket.chapters.join(' | '),
      percentage,
      instructorName: instructorNames.join(' / '),
      comment: comments.join('\n'),
      markedQuestionsLabel: markedLabels.join(' | ') || undefined,
    });
    idx++;
  }

  for (const fb of feedbackList) {
    if (usedFeedbackIds.has(fb.referral_id)) continue;
    const comment = (fb.teacher_comment || '').trim();
    const markedLabel = formatMarkedQuestionsSummary(fb);
    if (!comment && !markedLabel) continue;
    out.push({
      id: `feedback-ref-${fb.referral_id}`,
      subject: (fb.lessons && fb.lessons[0]) || fb.classroom_name || 'رفع اشکال',
      chapter: '',
      percentage: null,
      instructorName: (fb.instructor_name || '').trim(),
      comment,
      markedQuestionsLabel: markedLabel || undefined,
    });
  }

  return out;
}

/**
 * Builds pre-populated default `SubjectDraft[]` rows for a student based on their field & grade.
 */
export function buildDefaultSubjectDraftRows(
  field: string | null | undefined,
  grade?: string | number | null
): SubjectDraft[] {
  const names = getDefaultSubjectsForStudent(field, grade);
  const ts = Date.now();
  return names.map((subject, idx) => ({
    id: `default-${idx}-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    subject_id: null,
    topic_ids: [],
    topic_labels: [],
    exam_session_topic_id: null,
    auto_count: null,
    is_manual: true,
    origin: 'manual',
    subject,
    chapter: '',
    total_q: '',
    correct: '',
    wrong: '',
  }));
}
