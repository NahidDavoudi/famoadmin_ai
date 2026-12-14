import { normalizeDigitsToEnglish } from '@famo/feature-core';
import { toPersianDigits } from '@famo/ui';
import type { CurriculumNode } from '@famo/feature-core';

/**
 * Configurable fallback character budget when DOM / Canvas pixel measurement
 * is unavailable (e.g. Node unit tests or non-browser environments).
 */
export const DEFAULT_PRINT_TOPIC_MAX_CHARS = 34;

/**
 * Default A4 portrait print-cell pixel width budgets (at 96dpi, 8mm page margins).
 * Used as fallback when the print-only sheet is hidden (`display: none`) on screen
 * before `window.print()` fires, alongside real Canvas `measureText` pixel measurement.
 */
export const PRINT_MAIN_TABLE_TOPIC_MAX_WIDTH_PX = 210;
export const PRINT_TEACHER_CELL_TOPIC_MAX_WIDTH_PX = 124;

/**
 * Threshold above which a subject spanning many chapters prefers chapter-range
 * summarization (`فصل ۱-۸` / `ف۱-۸`) when full/short forms do not fit or for comprehensive exams.
 */
export const MANY_CHAPTERS_RANGE_THRESHOLD = 3;

/** Right-to-Left Mark to keep RTL punctuation/separators ordered safely across HTML/PDF viewers. */
export const RLM = '\u200F';

export type SummaryLevel =
  | 'empty'
  | 'readable'
  | 'short'
  | 'chapter_range'
  | 'comprehensive'
  | 'truncated'
  | 'fallback';

export interface StructuredTopicEntry {
  chapterNumber?: number | null;
  sectionNumber?: number | null;
  /** Optional explicit total number of lessons/sections in this chapter from DB metadata. */
  totalSectionsInChapter?: number | null;
  /** Optional curriculum path nodes from root -> leaf (e.g. GET /curriculum/nodes/{id}/path). */
  pathNodes?: CurriculumNode[] | null;
  /** Optional raw label for this single topic item (used only if numeric fields are missing). */
  rawLabel?: string | null;
}

export interface ReportTopicSummaryInput {
  /** Preferred: structured topic entries (from DB IDs / curriculum node paths). */
  structuredTopics?: StructuredTopicEntry[] | null;
  /** Fallback: raw chapter/topic text when structured IDs/paths are unavailable. */
  chapterText?: string | null;
  /**
   * Optional map of `chapterNumber -> total number of lessons/sections` in the database.
   * Full-chapter collapse (`فصل ۲`) runs ONLY when this count is explicitly present and > 0.
   */
  chapterSectionTotals?: Record<number, number> | Map<number, number> | null;
  /** Optional explicit flag marking the exam as comprehensive (آزمون جامع). */
  isComprehensive?: boolean;
}

export interface ReportTopicSummaryOptions {
  /** Real pixel-width measurement function (e.g. Canvas 2D `measureText(text).width`). */
  measureTextWidth?: (text: string) => number;
  /** Maximum available pixel width inside the print table cell. */
  maxWidthPx?: number;
  /** Configurable character-length fallback when `measureTextWidth` is not provided. */
  maxChars?: number;
  /**
   * Default style preference when measuring without pixel width or when forcing a specific mode.
   * Default `'auto'` tries readable (`فصل x، درس y`) -> short (`فx، دy`) -> chapter_range -> truncated.
   */
  mode?: 'auto' | 'readable' | 'short' | 'chapter_range';
  /** Include RLM markers around separators so RTL PDF/HTML renderers never reorder items. */
  includeBidiMarks?: boolean;
}

export interface ChapterGroup {
  chapter: number;
  sections: number[];
  /** True only when DB metadata confirms every lesson/section of this chapter is included. */
  isFullChapter: boolean;
}

export interface ReportTopicSummaryResult {
  /** Final chosen display string (Persian digits, ready for RTL print cell). Never contains topic titles. */
  text: string;
  /** Which compaction level was selected. */
  level: SummaryLevel;
  /** Normalized, sorted, deduplicated chapter groups extracted from the input. */
  chapters: ChapterGroup[];
  /** Standalone lesson/section numbers when no chapter number was specified (e.g. `درس ۱-۲`). */
  standaloneLessons: number[];
  /** All generated candidate levels for inspection/debugging/testing. */
  candidates: {
    readable: string;
    short: string;
    chapterRange: string;
    comprehensive: string;
  };
  /** True if full-chapter collapse could not run because total section counts were missing. */
  missingChapterSectionTotals: boolean;
  /** Extraction source used (`structured`, `regex`, `mixed`, or `none`). */
  source: 'structured' | 'regex' | 'mixed' | 'none';
}

const ORDINAL_WORDS_PATTERN =
  'بیستم|نوزدهم|هجدهم|هفدهم|شانزدهم|پانزدهم|چهاردهم|سیزدهم|دوازدهم|یازدهم|دهم|نهم|هشتم|هفتم|ششم|پنجم|چهارم|سوم|دوم|اول|یکم';

const PERSIAN_ORDINALS: Array<[RegExp, number]> = [
  [/بیستم/g, 20],
  [/نوزدهم/g, 19],
  [/هجدهم/g, 18],
  [/هفدهم/g, 17],
  [/شانزدهم/g, 16],
  [/پانزدهم/g, 15],
  [/چهاردهم/g, 14],
  [/سیزدهم/g, 13],
  [/دوازدهم/g, 12],
  [/یازدهم/g, 11],
  [/دهم/g, 10],
  [/نهم/g, 9],
  [/هشتم/g, 8],
  [/هفتم/g, 7],
  [/ششم/g, 6],
  [/پنجم/g, 5],
  [/چهارم/g, 4],
  [/سوم/g, 3],
  [/دوم/g, 2],
  [/اول|یکم/g, 1],
];

const CHAPTER_NUM_KEYWORD_RX = new RegExp(
  `(?:فصل(?:های|‌های)?|پودمان(?:های|‌های)?|(?<![آ-یa-zA-Z])ف)\\s*[:.\\-]?\\s*(\\d{1,2}|${ORDINAL_WORDS_PATTERN})`
);

const LESSON_NUM_KEYWORD_RX = new RegExp(
  `(?:درس(?:های|‌های)?|گفتار(?:های|‌های)?|بخش(?:های|‌های)?|قسمت(?:های|‌های)?|(?<![آ-یa-zA-Z])[گد])\\s*[:.\\-]?\\s*(\\d{1,2}|${ORDINAL_WORDS_PATTERN})`
);

const NUM_OR_ORDINAL_LIST_PREFIX_RX = new RegExp(
  `^((?:\\d{1,2}|${ORDINAL_WORDS_PATTERN})(?:\\s*(?:-|–|—|تا|الی|و|،|,)\\s*(?:\\d{1,2}|${ORDINAL_WORDS_PATTERN}))*)`
);

const LESSON_MARKER_GLOBAL_RX = new RegExp(
  `(?:درس(?:های|‌های)?|گفتار(?:های|‌های)?|بخش(?:های|‌های)?|قسمت(?:های|‌های)?|(?<![آ-یa-zA-Z])[گد])(?=\\s*[:.\\-]?\\s*(?:\\d|${ORDINAL_WORDS_PATTERN}))`,
  'g'
);

const LESSON_KEYWORD_START_RX = new RegExp(
  `^(?:درس(?:های|‌های)?|گفتار(?:های|‌های)?|بخش(?:های|‌های)?|قسمت(?:های|‌های)?|[گد])\\s*[:.\\-]?\\s*`
);

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/\u200c/g, ' ')
    .replace(/\u200f|\u200e/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePositiveInt(val: unknown): number | null {
  if (typeof val === 'number' && Number.isInteger(val) && val > 0) return val;
  if (typeof val === 'string') {
    const norm = normalizeDigitsToEnglish(val).trim();
    if (/^\d+$/.test(norm)) {
      const n = Number(norm);
      if (Number.isInteger(n) && n > 0) return n;
    }
  }
  return null;
}

function parseOrdinalOrInt(token: string): number | null {
  const norm = normalizeDigitsToEnglish(cleanStr(token));
  const numMatch = norm.match(/\d+/);
  if (numMatch) {
    const n = Number(numMatch[0]);
    if (Number.isInteger(n) && n > 0 && n <= 99) return n;
  }
  for (const [rx, value] of PERSIAN_ORDINALS) {
    rx.lastIndex = 0;
    if (rx.test(norm)) return value;
  }
  return null;
}

function expandRange(start: number, end: number): number[] {
  if (start <= 0 || end <= 0) return [];
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  if (hi - lo > 40) return [lo, hi];
  const out: number[] = [];
  for (let i = lo; i <= hi; i++) out.push(i);
  return out;
}

/**
 * Formats sorted distinct integers into compact Persian ranges:
 * - `[1, 2, 3]` -> `"۱-۳"`
 * - `[1, 3]` -> `"۱، ۳"`
 * - `[1, 2, 3, 5, 6, 8]` -> `"۱-۳، ۵-۶، ۸"`
 */
export function formatCompactNumberRanges(nums: number[]): string {
  const sorted = Array.from(new Set(nums.filter((n) => Number.isInteger(n) && n > 0))).sort(
    (a, b) => a - b
  );
  if (sorted.length === 0) return '';

  const parts: string[] = [];
  let rangeStart = sorted[0];
  let rangeEnd = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === rangeEnd + 1) {
      rangeEnd = sorted[i];
    } else {
      parts.push(
        rangeStart === rangeEnd
          ? toPersianDigits(rangeStart)
          : `${toPersianDigits(rangeStart)}-${toPersianDigits(rangeEnd)}`
      );
      rangeStart = sorted[i];
      rangeEnd = sorted[i];
    }
  }
  parts.push(
    rangeStart === rangeEnd
      ? toPersianDigits(rangeStart)
      : `${toPersianDigits(rangeStart)}-${toPersianDigits(rangeEnd)}`
  );

  return parts.join('، ');
}

/**
 * Formats sorted distinct integers as a comma-separated Persian list:
 * - `[1, 2, 3]` -> `"۱، ۲، ۳"`
 * - `[1]` -> `"۱"`
 */
export function formatReadableNumberList(nums: number[]): string {
  const sorted = Array.from(new Set(nums.filter((n) => Number.isInteger(n) && n > 0))).sort(
    (a, b) => a - b
  );
  return sorted.map((n) => toPersianDigits(n)).join('، ');
}

function extractNumberAfterKeyword(text: string, keywordRegex: RegExp): number | null {
  const norm = normalizeDigitsToEnglish(cleanStr(text));
  const match = norm.match(keywordRegex);
  if (!match || !match[1]) return null;
  return parseOrdinalOrInt(match[1]);
}

function extractNumbersListFromFragment(fragment: string): number[] {
  const norm = normalizeDigitsToEnglish(cleanStr(fragment));
  const out: number[] = [];

  // Replace Persian ordinals with digits so unified range parsing handles "اول تا سوم" too.
  let prepared = norm;
  for (const [rx, value] of PERSIAN_ORDINALS) {
    rx.lastIndex = 0;
    prepared = prepared.replace(rx, String(value));
  }

  // Parse explicit ranges like "1-3", "1 تا 3", "1 الی 3"
  const rangeRx = /(\d{1,2})\s*(?:-|–|—|تا|الی)\s*(\d{1,2})/g;
  let m: RegExpExecArray | null;
  const consumed = new Set<string>();
  while ((m = rangeRx.exec(prepared)) !== null) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    for (const v of expandRange(a, b)) out.push(v);
    consumed.add(m[0]);
  }

  // Remove already consumed range spans so we don't double-parse their endpoints
  let remainder = prepared;
  for (const span of consumed) {
    remainder = remainder.replace(span, ' ');
  }

  // Parse standalone numbers separated by commas, "و", spaces, etc.
  const singleRx = /\b(\d{1,2})\b/g;
  while ((m = singleRx.exec(remainder)) !== null) {
    const n = Number(m[1]);
    if (n > 0 && n <= 40) out.push(n);
  }

  return out;
}

function extractLessonNumbersFromTail(tail: string): number[] {
  const sections: number[] = [];
  if (!tail) return sections;

  const secMarkerRx = new RegExp(LESSON_MARKER_GLOBAL_RX.source, 'g');
  const secIndices: number[] = [];
  let sm: RegExpExecArray | null;
  while ((sm = secMarkerRx.exec(tail)) !== null) {
    secIndices.push(sm.index);
  }

  for (let j = 0; j < secIndices.length; j++) {
    const sStart = secIndices[j];
    const sEnd = j + 1 < secIndices.length ? secIndices[j + 1] : tail.length;
    const secChunk = tail.slice(sStart, sEnd).replace(LESSON_KEYWORD_START_RX, '').trim();

    const secNumPrefixMatch = secChunk.match(NUM_OR_ORDINAL_LIST_PREFIX_RX);
    if (secNumPrefixMatch) {
      for (const n of extractNumbersListFromFragment(secNumPrefixMatch[1])) {
        sections.push(n);
      }
    }
  }

  return sections;
}

/**
 * Extracts structured `(chapterNumber, sectionNumber)` pairs from a CurriculumNode breadcrumb path.
 */
export function extractChapterSectionFromPathNodes(
  nodes: CurriculumNode[]
): { chapterNumber: number | null; sectionNumber: number | null; totalSectionsInChapter: number | null } {
  let chapterNumber: number | null = null;
  let sectionNumber: number | null = null;
  let totalSectionsInChapter: number | null = null;

  for (const node of nodes) {
    const raw = node as unknown as Record<string, unknown>;
    const type = cleanStr(node.node_type).toLowerCase();
    const title = cleanStr(node.title);

    if (type === 'chapter') {
      chapterNumber =
        parsePositiveInt(raw.chapter_number ?? raw.number ?? raw.order_num) ??
        extractNumberAfterKeyword(title, CHAPTER_NUM_KEYWORD_RX) ??
        parseOrdinalOrInt(title);

      // Some courses (e.g. Arabic/Literature/Religion) place "درس ۱" directly at chapter level
      if (chapterNumber === null && sectionNumber === null) {
        const directLesson = extractNumberAfterKeyword(title, LESSON_NUM_KEYWORD_RX);
        if (directLesson !== null) {
          sectionNumber = directLesson;
        }
      }

      const maybeTotal = parsePositiveInt(
        raw.total_sections ?? raw.sections_count ?? raw.subtopics_count
      );
      if (maybeTotal !== null) {
        totalSectionsInChapter = maybeTotal;
      }
    } else if (type === 'subtopic' || type === 'section' || type === 'topic' || type === 'detail') {
      const candidateSection =
        parsePositiveInt(raw.section_number ?? raw.goftar_number ?? raw.lesson_number ?? raw.number) ??
        extractNumberAfterKeyword(title, LESSON_NUM_KEYWORD_RX);
      if (candidateSection !== null && (sectionNumber === null || type !== 'detail')) {
        sectionNumber = candidateSection;
      } else if (chapterNumber === null) {
        const fallbackChapter = extractNumberAfterKeyword(title, CHAPTER_NUM_KEYWORD_RX);
        if (fallbackChapter !== null) chapterNumber = fallbackChapter;
      }
    }
  }

  // Fallback: inspect leaf node's path_label if neither title nor structured fields yielded numbers
  if (chapterNumber === null && sectionNumber === null && nodes.length > 0) {
    const leaf = nodes[nodes.length - 1];
    const pathLabel = cleanStr(leaf.path_label);
    if (pathLabel) {
      chapterNumber = extractNumberAfterKeyword(pathLabel, CHAPTER_NUM_KEYWORD_RX);
      sectionNumber = extractNumberAfterKeyword(pathLabel, LESSON_NUM_KEYWORD_RX);
    }
  }

  return { chapterNumber, sectionNumber, totalSectionsInChapter };
}

/**
 * Regex parser for raw Persian/English topic strings when structured IDs
 * or curriculum paths are not available.
 * Recognizes both `فصل X، درس/گفتار/بخش Y` and standalone `درس Y` (without chapter).
 */
export function parseChapterSectionsFromText(
  rawText: string
): {
  pairs: Array<{ chapter: number; sections: number[] }>;
  standaloneLessons: number[];
  isComprehensive: boolean;
} {
  const cleaned = cleanStr(rawText);
  if (!cleaned || cleaned === '-' || cleaned === '—') {
    return { pairs: [], standaloneLessons: [], isComprehensive: false };
  }

  const isComprehensive = /(?:آزمون\s*جامع|\bجامع\b|کل\s*کتاب|همه\s*فصل)/.test(cleaned);
  const norm = normalizeDigitsToEnglish(cleaned);

  // Split by explicit chapter markers so "فصل ۲، درس ۱ و ۲ | فصل ۳، درس ۱" stay scoped to their own chapter.
  const chapterMarkerRx = new RegExp(
    `(?:^|[\\s|؛;،,\\-\\/(])(?:فصل(?:های|‌های)?|پودمان(?:های|‌های)?|(?<![آ-یa-zA-Z])ف)(?=\\s*[:.\\-]?\\s*(?:\\d|${ORDINAL_WORDS_PATTERN}))`,
    'g'
  );

  const markerIndices: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = chapterMarkerRx.exec(norm)) !== null) {
    const startsWithDelim = /^[\s|؛;،,\-/(]/.test(match[0]);
    markerIndices.push(match.index + (startsWithDelim ? 1 : 0));
  }

  // No chapter markers found -> check for standalone lesson/section markers (e.g. "درس ۱: هدایت الهی | درس ۲")
  if (markerIndices.length === 0) {
    const standaloneLessons = extractLessonNumbersFromTail(norm);
    return { pairs: [], standaloneLessons, isComprehensive };
  }

  // Capture any standalone lessons that appeared before the first chapter marker
  const prefixText = norm.slice(0, markerIndices[0]).trim();
  const standaloneLessons = prefixText ? extractLessonNumbersFromTail(prefixText) : [];

  const pairs: Array<{ chapter: number; sections: number[] }> = [];
  const sectionStartRx = new RegExp(
    `(?:درس(?:های|‌های)?|گفتار(?:های|‌های)?|بخش(?:های|‌های)?|قسمت(?:های|‌های)?|(?<![آ-یa-zA-Z])[گد](?=\\s*[:.\\-]?\\s*(?:\\d|${ORDINAL_WORDS_PATTERN})))`
  );

  for (let i = 0; i < markerIndices.length; i++) {
    const start = markerIndices[i];
    const end = i + 1 < markerIndices.length ? markerIndices[i + 1] : norm.length;
    const chunk = norm.slice(start, end).trim();

    const sectionStartMatch = chunk.match(sectionStartRx);
    const chapterHead = sectionStartMatch
      ? chunk.slice(0, sectionStartMatch.index).trim()
      : chunk;
    const sectionTail = sectionStartMatch ? chunk.slice(sectionStartMatch.index!).trim() : '';

    const chapterHeadWithoutKeyword = chapterHead
      .replace(/^(?:فصل(?:های|‌های)?|پودمان(?:های|‌های)?|ف)\s*[:.-]?\s*/, '')
      .trim();

    const chapterNumPrefixMatch = chapterHeadWithoutKeyword.match(NUM_OR_ORDINAL_LIST_PREFIX_RX);
    const chapters = chapterNumPrefixMatch
      ? extractNumbersListFromFragment(chapterNumPrefixMatch[1])
      : [];

    if (chapters.length === 0) continue;

    const sections = extractLessonNumbersFromTail(sectionTail);

    for (const ch of chapters) {
      pairs.push({ chapter: ch, sections });
    }
  }

  return { pairs, standaloneLessons, isComprehensive };
}

function getTotalSectionsForChapter(
  chapter: number,
  explicitMap: Map<number, number>,
  totalsInput?: Record<number, number> | Map<number, number> | null
): number | null {
  const fromEntries = explicitMap.get(chapter);
  if (fromEntries && fromEntries > 0) return fromEntries;
  if (!totalsInput) return null;
  if (totalsInput instanceof Map) {
    const v = totalsInput.get(chapter);
    return v && v > 0 ? v : null;
  }
  const v = totalsInput[chapter];
  return v && v > 0 ? v : null;
}

function addBidiMarks(text: string, enable: boolean): string {
  if (!enable || !text) return text;
  return `${RLM}${text.replace(/ \| /g, ` ${RLM}| ${RLM}`)}`;
}

/**
 * Formats a chapter group in standard "فصل x، درس y" form (using compact ranges for consecutive lessons).
 * Examples:
 * - ch=2, sections=[1]       -> "فصل ۲، درس ۱"
 * - ch=2, sections=[1, 2, 3] -> "فصل ۲، درس ۱-۳"
 * - ch=2, sections=[1, 3]    -> "فصل ۲، درس ۱، ۳"
 * - ch=2, sections=[]        -> "فصل ۲"
 */
function formatReadableItem(group: ChapterGroup): string {
  const ch = toPersianDigits(group.chapter);
  if (group.isFullChapter || group.sections.length === 0) {
    return `فصل ${ch}`;
  }
  return `فصل ${ch}، درس ${formatCompactNumberRanges(group.sections)}`;
}

/**
 * Ultra-compact form when multiple chapters overflow a narrow print cell:
 * - ch=2, sections=[1, 2, 3] -> "ف۲، د۱-۳"
 * - ch=2, sections=[]        -> "ف۲"
 */
function formatShortItem(group: ChapterGroup): string {
  const ch = toPersianDigits(group.chapter);
  if (group.isFullChapter || group.sections.length === 0) {
    return `ف${ch}`;
  }
  return `ف${ch}، د${formatCompactNumberRanges(group.sections)}`;
}

function formatChapterRangeOnly(groups: ChapterGroup[], compact = false): string {
  if (groups.length === 0) return '';
  const nums = groups.map((g) => g.chapter);
  const rangeStr = formatCompactNumberRanges(nums);
  return compact ? `ف${rangeStr}` : `فصل ${rangeStr}`;
}

/**
 * Truncates on a complete item boundary with `…` (never mid-word or mid-number).
 */
function truncateByCompleteItems(
  items: string[],
  fits: (candidate: string) => boolean,
  separator = ' | '
): string {
  if (items.length === 0) return '';

  for (let count = items.length - 1; count >= 1; count--) {
    const candidate = `${items.slice(0, count).join(separator)}${separator}…`;
    if (fits(candidate)) return candidate;
    const tightCandidate = `${items.slice(0, count).join(separator)} …`;
    if (fits(tightCandidate)) return tightCandidate;
  }

  return `${items[0]} …`;
}

/**
 * Summarizes a subject's topics for the printable report card table as strictly
 * `فصل x، درس y` (never outputting descriptive topic names):
 * 1. Group by chapter (chapter number written once)
 * 2. Sort chapters & lessons numerically
 * 3. Collapse consecutive lessons (`1,2,3` -> `۱-۳`), comma-separate non-consecutive (`۱، ۳`)
 * 4. Collapse to `فصل ۲` ONLY when DB total-section count for that chapter is explicitly provided
 * 5. NEVER output descriptive topic titles — if no chapter/lesson numbers exist, return `""` (or `"جامع"`)
 * 6. Escalate cleanly when exceeding cell width:
 *    readable (`فصل x، درس y`) -> short (`فx، دy`) -> chapter_range (`فصل ۱-۸` / `ف۱-۸`) -> item-boundary truncation
 */
export function summarizeReportCardTopics(
  input: ReportTopicSummaryInput,
  options: ReportTopicSummaryOptions = {}
): ReportTopicSummaryResult {
  const {
    measureTextWidth,
    maxWidthPx = PRINT_MAIN_TABLE_TOPIC_MAX_WIDTH_PX,
    maxChars = DEFAULT_PRINT_TOPIC_MAX_CHARS,
    mode = 'auto',
    includeBidiMarks = false,
  } = options;

  const fits = (candidate: string): boolean => {
    if (!candidate) return true;
    const plain = candidate.replace(/\u200f|\u200e/g, '');
    if (measureTextWidth) {
      return measureTextWidth(plain) <= maxWidthPx;
    }
    return plain.length <= maxChars;
  };

  const chapterMap = new Map<number, Set<number>>();
  const standaloneLessonSet = new Set<number>();
  const explicitChapterTotals = new Map<number, number>();
  let usedStructured = false;
  let usedRegex = false;
  let isComprehensive = Boolean(input.isComprehensive);

  const registerChapter = (chapterNum: number, sectionNum?: number | null) => {
    if (!Number.isInteger(chapterNum) || chapterNum <= 0) return;
    if (!chapterMap.has(chapterNum)) {
      chapterMap.set(chapterNum, new Set<number>());
    }
    if (sectionNum && Number.isInteger(sectionNum) && sectionNum > 0) {
      chapterMap.get(chapterNum)!.add(sectionNum);
    }
  };

  const registerStandaloneLesson = (lessonNum: number) => {
    if (Number.isInteger(lessonNum) && lessonNum > 0) {
      standaloneLessonSet.add(lessonNum);
    }
  };

  // 1. Prefer structured topic entries (from DB IDs / curriculum node paths)
  if (Array.isArray(input.structuredTopics) && input.structuredTopics.length > 0) {
    for (const entry of input.structuredTopics) {
      if (!entry) continue;

      let ch = parsePositiveInt(entry.chapterNumber);
      let sec = parsePositiveInt(entry.sectionNumber);
      let totalSec = parsePositiveInt(entry.totalSectionsInChapter);

      if ((ch === null || sec === null) && Array.isArray(entry.pathNodes) && entry.pathNodes.length > 0) {
        const fromPath = extractChapterSectionFromPathNodes(entry.pathNodes);
        if (ch === null) ch = fromPath.chapterNumber;
        if (sec === null) sec = fromPath.sectionNumber;
        if (totalSec === null) totalSec = fromPath.totalSectionsInChapter;
      }

      if (ch !== null) {
        usedStructured = true;
        registerChapter(ch, sec);
        if (totalSec !== null) {
          explicitChapterTotals.set(ch, totalSec);
        }
        continue;
      }

      if (sec !== null) {
        usedStructured = true;
        registerStandaloneLesson(sec);
        continue;
      }

      if (entry.rawLabel) {
        const parsed = parseChapterSectionsFromText(entry.rawLabel);
        if (parsed.isComprehensive) isComprehensive = true;
        if (parsed.pairs.length > 0 || parsed.standaloneLessons.length > 0) {
          usedRegex = true;
          for (const p of parsed.pairs) {
            registerChapter(p.chapter);
            for (const s of p.sections) registerChapter(p.chapter, s);
          }
          for (const l of parsed.standaloneLessons) {
            registerStandaloneLesson(l);
          }
        }
      }
    }
  }

  // 2. If no structured chapters/lessons were found, parse `chapterText`
  if (chapterMap.size === 0 && standaloneLessonSet.size === 0 && input.chapterText) {
    const parsed = parseChapterSectionsFromText(input.chapterText);
    if (parsed.isComprehensive) isComprehensive = true;
    if (parsed.pairs.length > 0 || parsed.standaloneLessons.length > 0) {
      usedRegex = true;
      for (const p of parsed.pairs) {
        registerChapter(p.chapter);
        for (const s of p.sections) registerChapter(p.chapter, s);
      }
      for (const l of parsed.standaloneLessons) {
        registerStandaloneLesson(l);
      }
    }
  }

  // Also check comprehensive keyword in chapterText even when structured topics exist
  if (!isComprehensive && input.chapterText) {
    const cleaned = cleanStr(input.chapterText);
    if (/(?:آزمون\s*جامع|\bجامع\b|کل\s*کتاب|همه\s*فصل)/.test(cleaned)) {
      isComprehensive = true;
    }
  }

  const source: ReportTopicSummaryResult['source'] =
    usedStructured && usedRegex
      ? 'mixed'
      : usedStructured
        ? 'structured'
        : usedRegex
          ? 'regex'
          : 'none';

  const standaloneLessons = Array.from(standaloneLessonSet).sort((a, b) => a - b);

  // 3. Handle empty / non-numbered inputs strictly without leaking raw topic names
  if (chapterMap.size === 0 && standaloneLessons.length === 0) {
    if (isComprehensive) {
      return {
        text: addBidiMarks('جامع', includeBidiMarks),
        level: 'comprehensive',
        chapters: [],
        standaloneLessons: [],
        candidates: {
          readable: 'جامع',
          short: 'جامع',
          chapterRange: 'جامع',
          comprehensive: 'جامع',
        },
        missingChapterSectionTotals: false,
        source,
      };
    }

    return {
      text: '',
      level: 'empty',
      chapters: [],
      standaloneLessons: [],
      candidates: { readable: '', short: '', chapterRange: '', comprehensive: '' },
      missingChapterSectionTotals: false,
      source: 'none',
    };
  }

  // 4. Sort chapters numerically & deduplicate/sort lessons
  let missingChapterSectionTotals = false;
  const chapters: ChapterGroup[] = Array.from(chapterMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([chapter, secSet]) => {
      const sections = Array.from(secSet).sort((a, b) => a - b);
      const totalForChapter = getTotalSectionsForChapter(
        chapter,
        explicitChapterTotals,
        input.chapterSectionTotals
      );

      let isFullChapter = false;
      if (sections.length > 0) {
        if (totalForChapter !== null && totalForChapter > 0) {
          const allPresent =
            sections.length >= totalForChapter &&
            Array.from({ length: totalForChapter }, (_, idx) => idx + 1).every((n) =>
              secSet.has(n)
            );
          isFullChapter = allPresent;
        } else {
          missingChapterSectionTotals = true;
        }
      }

      return { chapter, sections, isFullChapter };
    });

  // 5. Build all candidate levels
  const readableItems = chapters.map(formatReadableItem);
  const shortItems = chapters.map(formatShortItem);
  if (standaloneLessons.length > 0) {
    const lessonRange = formatCompactNumberRanges(standaloneLessons);
    readableItems.push(`درس ${lessonRange}`);
    shortItems.push(`د${lessonRange}`);
  }

  const readable = readableItems.join(' | ');
  const short = shortItems.join(' | ');
  const chapterRangeLong =
    chapters.length > 0
      ? formatChapterRangeOnly(chapters, false)
      : `درس ${formatCompactNumberRanges(standaloneLessons)}`;
  const chapterRangeCompact =
    chapters.length > 0
      ? formatChapterRangeOnly(chapters, true)
      : `د${formatCompactNumberRanges(standaloneLessons)}`;
  const chapterRange = fits(chapterRangeLong) ? chapterRangeLong : chapterRangeCompact;
  const comprehensive = 'جامع';

  const candidates = { readable, short, chapterRange: chapterRangeLong, comprehensive };

  if (mode === 'readable') {
    return {
      text: addBidiMarks(readable, includeBidiMarks),
      level: 'readable',
      chapters,
      standaloneLessons,
      candidates,
      missingChapterSectionTotals,
      source,
    };
  }
  if (mode === 'short') {
    return {
      text: addBidiMarks(short, includeBidiMarks),
      level: 'short',
      chapters,
      standaloneLessons,
      candidates,
      missingChapterSectionTotals,
      source,
    };
  }
  if (mode === 'chapter_range') {
    return {
      text: addBidiMarks(chapterRangeLong, includeBidiMarks),
      level: 'chapter_range',
      chapters,
      standaloneLessons,
      candidates,
      missingChapterSectionTotals,
      source,
    };
  }

  // 6. Auto level selection:
  //    readable (`فصل x، درس y`) -> short (`فx، دy`) -> chapter_range (`فصل ۱-۸` / `ف۱-۸`) -> comprehensive -> item-boundary truncation
  const hasManyChapters = chapters.length > MANY_CHAPTERS_RANGE_THRESHOLD;

  if (!hasManyChapters) {
    if (fits(readable)) {
      return {
        text: addBidiMarks(readable, includeBidiMarks),
        level: 'readable',
        chapters,
        standaloneLessons,
        candidates,
        missingChapterSectionTotals,
        source,
      };
    }
    if (fits(short)) {
      return {
        text: addBidiMarks(short, includeBidiMarks),
        level: 'short',
        chapters,
        standaloneLessons,
        candidates,
        missingChapterSectionTotals,
        source,
      };
    }
  } else {
    if (!isComprehensive && chapters.length <= 8) {
      if (fits(readable)) {
        return {
          text: addBidiMarks(readable, includeBidiMarks),
          level: 'readable',
          chapters,
          standaloneLessons,
          candidates,
          missingChapterSectionTotals,
          source,
        };
      }
      if (fits(short)) {
        return {
          text: addBidiMarks(short, includeBidiMarks),
          level: 'short',
          chapters,
          standaloneLessons,
          candidates,
          missingChapterSectionTotals,
          source,
        };
      }
    }

    if (chapterRange && fits(chapterRange)) {
      return {
        text: addBidiMarks(chapterRange, includeBidiMarks),
        level: 'chapter_range',
        chapters,
        standaloneLessons,
        candidates,
        missingChapterSectionTotals,
        source,
      };
    }

    if (isComprehensive && fits(comprehensive)) {
      return {
        text: addBidiMarks(comprehensive, includeBidiMarks),
        level: 'comprehensive',
        chapters,
        standaloneLessons,
        candidates,
        missingChapterSectionTotals,
        source,
      };
    }
  }

  if (chapterRange && fits(chapterRange)) {
    return {
      text: addBidiMarks(chapterRange, includeBidiMarks),
      level: 'chapter_range',
      chapters,
      standaloneLessons,
      candidates,
      missingChapterSectionTotals,
      source,
    };
  }

  // Last resort: truncate on a complete item boundary with `…` (never mid-word or mid-number)
  const chapterOnlyItems = chapters.map((g) => `فصل ${toPersianDigits(g.chapter)}`);
  const truncatedShort = truncateByCompleteItems(shortItems, fits);
  const chosenTruncated = fits(truncatedShort)
    ? truncatedShort
    : truncateByCompleteItems(chapterOnlyItems.length > 0 ? chapterOnlyItems : shortItems, fits, '، ');

  return {
    text: addBidiMarks(chosenTruncated, includeBidiMarks),
    level: 'truncated',
    chapters,
    standaloneLessons,
    candidates,
    missingChapterSectionTotals,
    source,
  };
}
