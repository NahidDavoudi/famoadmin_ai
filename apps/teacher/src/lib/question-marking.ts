import { isApiError } from '@famo/api-client';

export type QuestionOutcome = 'correct' | 'wrong' | 'blank';

export type QuestionFilterMode =
  | 'wrong_blank'
  | 'wrong'
  | 'blank'
  | 'correct'
  | 'marked'
  | 'all';

export interface QuestionMarkTag {
  id: number;
  slug: string;
  label: string;
  sort_order?: number;
}

export interface QuestionMarkRecord {
  id: number;
  student_id: number;
  exam_session_id: number;
  lernito_question_id: string;
  sub_part_index: number | null;
  unit_key: string;
  standard_lesson: string | null;
  instructor_id: number;
  instructor_name: string | null;
  classroom_id: number | null;
  referral_id: number | null;
  tags: QuestionMarkTag[];
  tag_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface TeacherReviewQuestion {
  lernito_question_id: string;
  sub_part_index: number | null;
  unit_key: string;
  position: number;
  parent_position: number;
  outcome: QuestionOutcome;
  standard_lesson: string;
  raw_lesson: string;
  lesson_source: string;
  chapter: string | null;
  parent_question_html: string;
  question_html: string;
  choices: string[];
  student_choice: number | null;
  student_answer: string | null;
  correct_choice: number | null;
  correct_answer: string | null;
  answer_html?: string | null;
  content_available: boolean;
  is_marked: boolean;
  mark: QuestionMarkRecord | null;
}

export interface TeacherStudentExamSummary {
  exam_session_id: number;
  exam_date: string;
  shelf_name: string;
  status_kind: 'electronic_finalized' | 'sheet_not_finalized' | 'manual_exam';
  status_message: string | null;
  can_open: boolean;
}

export interface TeacherStudentExamsResponse {
  student: { id: number; name: string; grade: number | null; field: string | null };
  classroom: { classroom_id: number; name: string };
  classroom_lessons: string[];
  allowed_lessons: string[];
  instructor_absent: boolean;
  availability_status: string;
  availability_message: string | null;
  exams: TeacherStudentExamSummary[];
}

export interface TeacherExamQuestionsCounts {
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  marked: number;
}

export interface TeacherSubjectReportCardLesson {
  subject: string;
  standard_lesson: string;
  chapter: string | null;
  total_q: number;
  correct: number;
  wrong: number;
  skipped: number;
  percentage: number | null;
}

export interface TeacherReferralSummary {
  id: number;
  status: string;
  student_id: number;
  classroom_id: number;
  classroom_name: string;
  exam_session_id: number | null;
  teacher_comment: string | null;
  comment_updated_at: string | null;
  marked_count: number;
}

export interface TeacherExamQuestionsResponse {
  exam_session: { id: number; exam_date: string; shelf_name: string };
  student: { id: number; name: string; grade: number | null; field: string | null };
  classroom: { classroom_id: number; name: string };
  classroom_lessons: string[];
  allowed_lessons: string[];
  instructor_absent: boolean;
  availability_status: string;
  availability_message: string | null;
  counts: TeacherExamQuestionsCounts;
  unmapped_count: number;
  tags_catalog: QuestionMarkTag[];
  subject_report_card?: { lessons: TeacherSubjectReportCardLesson[] };
  referral?: TeacherReferralSummary | null;
  questions: TeacherReviewQuestion[];
}

export const DEFAULT_QUESTION_FILTER: QuestionFilterMode = 'wrong_blank';

export const QUESTION_FILTER_OPTIONS: ReadonlyArray<{
  id: QuestionFilterMode;
  label: string;
}> = [
  { id: 'wrong_blank', label: 'غلط و نزده' },
  { id: 'wrong', label: 'غلط' },
  { id: 'blank', label: 'نزده' },
  { id: 'correct', label: 'درست' },
  { id: 'marked', label: 'علامت‌خورده' },
  { id: 'all', label: 'همه' },
];

export function filterReviewQuestions(
  questions: readonly TeacherReviewQuestion[],
  mode: QuestionFilterMode
): TeacherReviewQuestion[] {
  switch (mode) {
    case 'wrong_blank':
      return questions.filter((q) => q.outcome === 'wrong' || q.outcome === 'blank');
    case 'wrong':
      return questions.filter((q) => q.outcome === 'wrong');
    case 'blank':
      return questions.filter((q) => q.outcome === 'blank');
    case 'correct':
      return questions.filter((q) => q.outcome === 'correct');
    case 'marked':
      return questions.filter((q) => q.is_marked);
    case 'all':
    default:
      return [...questions];
  }
}

export function computeQuestionCounts(
  questions: readonly TeacherReviewQuestion[]
): TeacherExamQuestionsCounts {
  const counts: TeacherExamQuestionsCounts = {
    total: 0,
    correct: 0,
    wrong: 0,
    blank: 0,
    marked: 0,
  };
  for (const q of questions) {
    counts.total += 1;
    counts[q.outcome] += 1;
    if (q.is_marked) counts.marked += 1;
  }
  return counts;
}

export function getFilterCount(
  counts: TeacherExamQuestionsCounts,
  mode: QuestionFilterMode
): number {
  switch (mode) {
    case 'wrong_blank':
      return counts.wrong + counts.blank;
    case 'wrong':
      return counts.wrong;
    case 'blank':
      return counts.blank;
    case 'correct':
      return counts.correct;
    case 'marked':
      return counts.marked;
    case 'all':
      return counts.total;
  }
}

export function getQuestionKey(q: Pick<TeacherReviewQuestion, 'lernito_question_id' | 'unit_key'>): string {
  return `${q.lernito_question_id}|${q.unit_key}`;
}

export function toggleTagSelection(currentTagIds: readonly number[], tagId: number): number[] {
  const exists = currentTagIds.includes(tagId);
  if (exists) {
    return currentTagIds.filter((id) => id !== tagId);
  }
  return [...currentTagIds, tagId];
}

export function resolveQuestionMarkingError(err: unknown): string {
  if (isApiError(err)) {
    if (err.status === 403) {
      return err.message?.trim() || 'شما مجاز به مشاهده یا علامت‌گذاری این سؤال نیستید.';
    }
    if (err.status === 409) {
      return err.message?.trim() || 'در وضعیت فعلی امکان انجام این عملیات وجود ندارد.';
    }
    if (err.status === 0 || err.code === 'NETWORK_ERROR') {
      return 'اتصال اینترنت برقرار نیست. لطفاً دوباره تلاش کنید.';
    }
    return err.message?.trim() || 'خطا در ارتباط با سرور.';
  }
  return err instanceof Error && err.message ? err.message : 'خطای غیرمنتظره رخ داد.';
}

const ALLOWED_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'sub', 'sup', 'span', 'div',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'img', 'a',
  'math', 'mrow', 'mi', 'mn', 'mo', 'msup', 'msub', 'msubsup', 'mfrac',
  'msqrt', 'mroot', 'mtext', 'mspace', 'munder', 'mover', 'munderover',
  'mstyle', 'menclose', 'mfenced', 'mpadded', 'mphantom', 'mtable', 'mtr', 'mtd',
]);

const FORBIDDEN_DROP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'applet', 'svg', 'noscript', 'template',
]);

const ALLOWED_ATTRS = new Set([
  'src', 'alt', 'title', 'href', 'colspan', 'rowspan', 'dir',
  'xmlns', 'display', 'mathvariant', 'displaystyle', 'linethickness', 'stretchy', 'fence',
]);

const SAFE_IMAGE_SRC_RE = /^(?:https?:\/\/|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i;
const SAFE_LINK_HREF_RE = /^https?:\/\//i;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Defense-in-depth browser-side allowlist sanitizer mirroring backend
 * QuestionHtmlSanitizer. Preserves formatting, tables, safe images, and MathML.
 */
export function sanitizeRichQuestionHtml(raw: string | null | undefined): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(raw);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${raw}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return escapeHtml(raw);

  const sanitizeNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (FORBIDDEN_DROP_CONTENT_TAGS.has(tag)) {
      return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = doc.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        const cleanChild = sanitizeNode(child);
        if (cleanChild) frag.appendChild(cleanChild);
      }
      return frag;
    }

    const cleanEl = doc.createElement(tag);
    for (const attr of Array.from(el.attributes)) {
      const attrName = attr.name.toLowerCase();
      if (!ALLOWED_ATTRS.has(attrName)) continue;

      const value = attr.value.trim();
      if (attrName === 'src') {
        if (tag !== 'img' || !SAFE_IMAGE_SRC_RE.test(value)) continue;
      }
      if (attrName === 'href') {
        if (tag !== 'a' || !SAFE_LINK_HREF_RE.test(value)) continue;
      }
      cleanEl.setAttribute(attrName, value);
    }

    if (tag === 'img') {
      cleanEl.setAttribute('loading', 'lazy');
      cleanEl.setAttribute('class', 'max-w-full h-auto rounded-lg my-1.5');
    } else if (tag === 'a') {
      cleanEl.setAttribute('target', '_blank');
      cleanEl.setAttribute('rel', 'noopener noreferrer');
    }

    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    }
    return cleanEl;
  };

  const out = doc.createElement('div');
  for (const child of Array.from(root.childNodes)) {
    const cleanChild = sanitizeNode(child);
    if (cleanChild) out.appendChild(cleanChild);
  }
  return out.innerHTML;
}

export function extractReviewRouteParams(pathname: string, search: string): {
  studentId: number;
  referralId: number | null;
  examSessionId: number | null;
} | null {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  if (!normalized.endsWith('/questions')) {
    return null;
  }
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const studentId = Number(params.get('student_id') ?? 0);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    return null;
  }
  const referralRaw = Number(params.get('referral_id') ?? 0);
  const examRaw = Number(params.get('exam_session_id') ?? 0);
  return {
    studentId,
    referralId: Number.isInteger(referralRaw) && referralRaw > 0 ? referralRaw : null,
    examSessionId: Number.isInteger(examRaw) && examRaw > 0 ? examRaw : null,
  };
}
