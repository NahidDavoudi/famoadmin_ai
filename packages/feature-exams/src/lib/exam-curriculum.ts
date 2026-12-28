import type {
  CurriculumNode,
  ExamEntrySubmitSubject,
  ExamSession,
  ExamSessionTopic,
  ExamSessionTopicMergedSource,
  ExamSessionTopicUpdateItem,
  LernitoShelf,
  SubjectResult,
} from '@famo/feature-core';
import {
  calculateSubjectMetrics,
  normalizeDigitsToEnglish,
  parseStrictInteger,
  safeNumber,
  safeTrim,
  type SubjectDraft,
} from '@famo/feature-core';
import { formatTehranJalaliDateTime, toPersianDigits } from '@famo/ui';

/**
 * Extracts an array from heterogeneous API response envelopes
 * (e.g. `data: [...]` or `data: { items: [...], shelves: [...], topics: [...] }`).
 */
export function extractListFromEnvelope<T = Record<string, unknown>>(
  rawData: unknown,
  candidateKeys: string[]
): T[] {
  if (Array.isArray(rawData)) {
    return rawData as T[];
  }
  if (rawData && typeof rawData === 'object') {
    const obj = rawData as Record<string, unknown>;
    for (const key of candidateKeys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as T[];
      }
    }
  }
  return [];
}

/**
 * Safely parses `topic_ids` whether returned as `number[]`, `string[]`, JSON string, or comma-separated string.
 */
export function parseTopicIds(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    const out: number[] = [];
    const seen = new Set<number>();
    for (const item of raw) {
      const id =
        typeof item === 'object' && item !== null
          ? parseStrictInteger((item as Record<string, unknown>).id ?? (item as Record<string, unknown>).topic_id)
          : parseStrictInteger(item);
      if (id !== null && id >= 1 && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        return parseTopicIds(JSON.parse(trimmed));
      } catch {
        return [];
      }
    }
    return parseTopicIds(trimmed.split(','));
  }
  return [];
}

/**
 * Normalizes a Lernito shelf object from GET /api/v1/admin/lernito/shelves or GET /api/v1/students/{id}/shelves.
 */
export function normalizeLernitoShelf(raw: Record<string, unknown> | null | undefined): LernitoShelf {
  const r = raw || {};
  const nestedShelf =
    r.shelf && typeof r.shelf === 'object' ? (r.shelf as Record<string, unknown>) : null;
  const src = nestedShelf ? { ...nestedShelf, ...r } : r;

  const id = safeNumber(src.shelf_id ?? src.id);
  const originalTitle =
    safeTrim(src.original_name ?? src.name ?? src.title ?? src.shelf_title ?? src.label) ||
    (id > 0 ? `شلف #${id}` : 'شلف بدون عنوان');
  const displayName = safeTrim(src.display_name) || null;
  const title = displayName || safeTrim(src.name ?? src.title ?? src.shelf_title ?? src.label) || originalTitle;
  const questionCount = safeNumber(
    src.record_count ?? src.question_count ?? src.questions_count ?? src.total_questions ?? src.count,
    0
  );
  const rawEffective = src.effective_question_count;
  const effectiveQuestionCount =
    rawEffective === null || rawEffective === undefined || rawEffective === ''
      ? null
      : Number.isFinite(Number(rawEffective))
        ? Math.max(0, Math.floor(Number(rawEffective)))
        : null;
  const rawActive = src.is_active ?? src.active;
  const isActive =
    rawActive === undefined || rawActive === null
      ? true
      : rawActive === true || rawActive === 1 || rawActive === '1' || rawActive === 'true';

  const rawAssigned = src.is_assigned ?? src.assigned ?? src.assigned_to_student;
  const isAssigned =
    rawAssigned === true ||
    rawAssigned === 1 ||
    rawAssigned === '1' ||
    rawAssigned === 'true' ||
    Boolean(src.assigned_at);

  const assignedStudentsRaw = Array.isArray(src.assigned_students)
    ? (src.assigned_students as Array<Record<string, unknown>>)
    : [];
  const assignedStudents = assignedStudentsRaw
    .map((s) => ({
      id: safeNumber(s.id),
      name: safeTrim(s.name),
      grade: s.grade !== null && s.grade !== undefined && s.grade !== '' ? safeNumber(s.grade) : null,
      field: safeTrim(s.field) || null,
    }))
    .filter((s) => s.id > 0 && s.name !== '');

  const hasRemoteChanges =
    src.has_remote_changes === true || src.has_remote_changes === 1 || src.has_remote_changes === '1';
  const hasQuestionPdf =
    src.has_question_pdf === true || src.has_question_pdf === 1 || src.has_question_pdf === '1';

  const lernitoCreatedAt = safeTrim(src.lernito_created_at ?? src.created_at) || null;
  const lernitoModifiedAt = safeTrim(src.lernito_modified_at) || null;
  const lastSyncedAt = safeTrim(src.last_synced_at ?? src.synced_at) || null;

  return {
    id,
    account: safeTrim(src.account ?? src.lernito_account) || null,
    lernito_id: safeTrim(src.lernito_id ?? src.external_id) || null,
    title,
    original_title: originalTitle,
    display_name: displayName,
    color: safeTrim(src.color) || null,
    question_count: Math.max(0, questionCount),
    effective_question_count: effectiveQuestionCount,
    is_active: isActive,
    is_assigned: isAssigned,
    assigned_students: assignedStudents,
    has_remote_changes: hasRemoteChanges,
    has_question_pdf: hasQuestionPdf,
    missing_since: safeTrim(src.missing_since) || null,
    notes: safeTrim(src.notes) || null,
    lernito_created_at: lernitoCreatedAt,
    lernito_modified_at: lernitoModifiedAt,
    last_synced_at: lastSyncedAt,
    updated_at:
      safeTrim(src.lernito_modified_at ?? src.last_synced_at ?? src.updated_at ?? src.synced_at ?? src.created_at) ||
      null,
  };
}

/**
 * Formats a Lernito SQL/ISO datetime string (e.g. "2026-11-27 15:37:59" UTC)
 * into a concise Persian Jalali date + Tehran time label (e.g. "۶ آذر ۱۴۰۵ · ۱۹:۰۷").
 */
export function formatShelfJalaliDateTime(dateStr?: string | null): string | null {
  const clean = safeTrim(dateStr);
  if (!clean) return null;
  const formatted = formatTehranJalaliDateTime(clean, {
    persianDigits: true,
    longDate: true,
    separator: ' · ',
    fallback: '',
  });
  return formatted || null;
}

/**
 * Normalizes a node from /api/v1/curriculum/autocomplete, /api/v1/curriculum/nodes, or /path.
 */
export function normalizeCurriculumNode(
  raw: Record<string, unknown> | null | undefined
): CurriculumNode {
  const r = raw || {};
  const id = safeNumber(r.id ?? r.node_id);
  const parentRaw = r.parent_id ?? r.parentId;
  const parentId =
    parentRaw !== undefined && parentRaw !== null && parentRaw !== '' && safeNumber(parentRaw) > 0
      ? safeNumber(parentRaw)
      : null;

  const title = safeTrim(r.title ?? r.name ?? r.label) || (id > 0 ? `مبحث #${id}` : '');
  const nodeType = safeTrim(r.node_type ?? r.type ?? r.level) || 'topic';

  let pathLabel = safeTrim(r.path_label ?? r.full_path ?? r.breadcrumb ?? r.path_text ?? r.display_path);
  if (!pathLabel && Array.isArray(r.path)) {
    pathLabel = (r.path as unknown[])
      .map((p) =>
        typeof p === 'string'
          ? safeTrim(p)
          : p && typeof p === 'object'
            ? safeTrim((p as Record<string, unknown>).title ?? (p as Record<string, unknown>).name)
            : ''
      )
      .filter(Boolean)
      .join('، ');
  }
  if (!pathLabel && typeof r.path === 'string') {
    pathLabel = safeTrim(r.path);
  }
  if (!pathLabel) {
    pathLabel = title;
  }

  const subjectIdRaw = r.subject_id ?? r.lesson_id;
  const subjectId =
    subjectIdRaw !== undefined && subjectIdRaw !== null && safeNumber(subjectIdRaw) > 0
      ? safeNumber(subjectIdRaw)
      : nodeType === 'lesson' && id > 0
        ? id
        : null;

  const gradeRaw = r.grade;
  const grade =
    gradeRaw !== undefined && gradeRaw !== null && safeNumber(gradeRaw) > 0
      ? safeNumber(gradeRaw)
      : null;

  const hasChildren =
    r.has_children === true ||
    r.has_children === 1 ||
    safeNumber(r.children_count, 0) > 0;

  return {
    id,
    parent_id: parentId,
    title,
    node_type: nodeType,
    path_label: pathLabel,
    subject_id: subjectId,
    grade,
    field: safeTrim(r.field) || null,
    has_children: hasChildren,
  };
}

/**
 * Formats a concise human-readable Persian topic label (stripping redundant lesson prefix if present).
 */
export function formatTopicChipLabel(node: Pick<CurriculumNode, 'title' | 'path_label'>, lessonTitle?: string): string {
  const path = safeTrim(node.path_label);
  const title = safeTrim(node.title);
  if (!path) return title;
  const cleanLesson = safeTrim(lessonTitle);
  if (cleanLesson && path !== cleanLesson) {
    const separators = [' - ', ' / ', ' > ', '، ', ' » ', ' ← '];
    for (const sep of separators) {
      if (path.startsWith(`${cleanLesson}${sep}`)) {
        const stripped = path.slice(cleanLesson.length + sep.length).trim();
        if (stripped) return stripped;
      }
    }
  }
  return path;
}

/**
 * Normalizes a single suggested topic row inside `exam_session_topics`.
 */
export function normalizeExamSessionTopic(
  raw: Record<string, unknown> | null | undefined,
  index = 0
): ExamSessionTopic {
  const r = raw || {};
  const idRaw = r.id ?? r.exam_session_topic_id;
  const id = idRaw !== undefined && idRaw !== null && safeNumber(idRaw) > 0 ? safeNumber(idRaw) : null;

  const subjectIdRaw = r.subject_id ?? r.lesson_id;
  const subjectId =
    subjectIdRaw !== undefined && subjectIdRaw !== null && safeNumber(subjectIdRaw) > 0
      ? safeNumber(subjectIdRaw)
      : null;

  const lesson = safeTrim(
    r.lesson ?? r.subject ?? r.subject_title ?? r.subject_name ?? r.lesson_title
  );
  const topicIds = parseTopicIds(r.topic_ids ?? r.topics);
  const topicText = safeTrim(r.topic ?? r.chapter ?? r.topic_label ?? r.topics_text) || null;

  let topicLabels: string[] = [];
  if (Array.isArray(r.topic_labels)) {
    topicLabels = (r.topic_labels as unknown[]).map((x) => safeTrim(x)).filter(Boolean);
  } else if (Array.isArray(r.topic_titles)) {
    topicLabels = (r.topic_titles as unknown[]).map((x) => safeTrim(x)).filter(Boolean);
  } else if (Array.isArray(r.topics)) {
    topicLabels = (r.topics as unknown[])
      .map((t) => {
        if (typeof t === 'string') return safeTrim(t);
        if (t && typeof t === 'object') {
          const obj = t as Record<string, unknown>;
          return safeTrim(obj.path_label ?? obj.full_path ?? obj.title ?? obj.name);
        }
        return '';
      })
      .filter(Boolean);
  } else if (topicText) {
    // Split multi-topic display text cleanly if there are multiple topic_ids
    if (topicIds.length > 1) {
      topicLabels = topicText
        .split(/\s*[|؛;]\s*|\s+\+\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (topicLabels.length === 0) {
      topicLabels = [topicText];
    }
  }

  const autoCount = Math.max(0, safeNumber(r.auto_count ?? r.suggested_count ?? r.question_count, 0));
  const finalCount = Math.max(
    0,
    safeNumber(r.final_count ?? r.total_q ?? r.question_count ?? r.auto_count, autoCount)
  );
  const isManual =
    r.is_manual === true || r.is_manual === 1 || r.is_manual === '1' || r.is_manual === 'true';

  const mergedSources = parseMergedSources(r.merged_sources ?? r.merged_sources_json);

  return {
    id,
    subject_id: subjectId,
    lesson,
    topic_ids: topicIds,
    topic: topicText,
    topic_labels: topicLabels,
    auto_count: autoCount,
    final_count: finalCount,
    is_manual: isManual,
    sort_order: safeNumber(r.sort_order ?? r.display_order, index),
    merged_sources: mergedSources,
  };
}

/**
 * Safely parses `merged_sources` (array or JSON string) from backend `exam_session_topics`.
 */
export function parseMergedSources(raw: unknown): ExamSessionTopicMergedSource[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  } else {
    return [];
  }

  const out: ExamSessionTopicMergedSource[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const lesson = safeTrim(obj.lesson ?? obj.subject ?? obj.title ?? obj.name);
    const count = Math.max(0, safeNumber(obj.count ?? obj.question_count, 0));
    if (!lesson || count <= 0) continue;
    const sidRaw = obj.subject_id ?? obj.lesson_id;
    const subjectId =
      sidRaw !== undefined && sidRaw !== null && safeNumber(sidRaw) > 0
        ? safeNumber(sidRaw)
        : null;
    out.push({ subject_id: subjectId, lesson, count });
  }
  return out;
}

/**
 * Formats a concise Persian explanation for merged cross-field sources, e.g.
 * "شامل ۳ سوال حسابان و ۲ سوال هندسه".
 */
export function formatMergedSourcesSummary(
  sources?: ExamSessionTopicMergedSource[] | null
): string {
  if (!Array.isArray(sources) || sources.length === 0) return '';
  const valid = sources.filter((s) => safeTrim(s.lesson) && s.count > 0);
  if (valid.length === 0) return '';
  const parts = valid.map(
    (s) => `${toPersianDigits(s.count)} سوال ${safeTrim(s.lesson)}`
  );
  if (parts.length === 1) {
    return `شامل ${parts[0]}`;
  }
  if (parts.length === 2) {
    return `شامل ${parts[0]} و ${parts[1]}`;
  }
  return `شامل ${parts.slice(0, -1).join('، ')} و ${parts[parts.length - 1]}`;
}

/**
 * Normalizes an ExamSession response from POST/GET /api/v1/exam-sessions or /recalculate.
 */
export function normalizeExamSession(
  raw: Record<string, unknown> | null | undefined
): ExamSession {
  const outer = raw || {};
  const sessionObj =
    outer.session && typeof outer.session === 'object'
      ? (outer.session as Record<string, unknown>)
      : outer.exam_session && typeof outer.exam_session === 'object'
        ? (outer.exam_session as Record<string, unknown>)
        : outer;

  const rawTopics = extractListFromEnvelope<Record<string, unknown>>(
    outer.topics ?? outer.exam_session_topics ?? sessionObj.topics ?? sessionObj.exam_session_topics,
    ['topics', 'items', 'exam_session_topics']
  );

  const rawResults = extractListFromEnvelope<Record<string, unknown>>(
    outer.results ?? sessionObj.results ?? outer.exams,
    ['results', 'exams', 'items']
  );

  const shelfObj =
    (sessionObj.shelf && typeof sessionObj.shelf === 'object'
      ? (sessionObj.shelf as Record<string, unknown>)
      : outer.shelf && typeof outer.shelf === 'object'
        ? (outer.shelf as Record<string, unknown>)
        : null) || null;

  const id = safeNumber(sessionObj.id ?? sessionObj.exam_session_id ?? outer.exam_session_id);
  const shelfId = safeNumber(sessionObj.shelf_id ?? shelfObj?.id);

  const topics = rawTopics.map((t, idx) => normalizeExamSessionTopic(t, idx));
  const computedQuestionCount = topics.reduce((sum, t) => sum + (t.final_count || t.auto_count || 0), 0);

  return {
    id,
    student_id: safeNumber(sessionObj.student_id ?? outer.student_id),
    shelf_id: shelfId,
    shelf_title:
      safeTrim(sessionObj.shelf_title ?? shelfObj?.title ?? shelfObj?.name ?? outer.shelf_title) ||
      (shelfId > 0 ? `شلف #${shelfId}` : undefined),
    shelf_account: safeTrim(sessionObj.shelf_account ?? shelfObj?.account) || null,
    exam_date: safeTrim(sessionObj.exam_date ?? outer.exam_date),
    question_count: safeNumber(
      sessionObj.question_count ?? shelfObj?.question_count ?? outer.question_count,
      computedQuestionCount
    ),
    status: safeTrim(sessionObj.status) || null,
    created_at: safeTrim(sessionObj.created_at) || null,
    updated_at: safeTrim(sessionObj.updated_at) || null,
    topics,
    results: rawResults.length > 0 ? (rawResults as unknown as SubjectResult[]) : undefined,
  };
}

/**
 * Converts `ExamSessionTopic[]` (and optional existing saved `SubjectResult[]`)
 * into editable `SubjectDraft[]` rows for ExamEntryPage.
 */
export function sessionTopicsToSubjectDrafts(
  topics: ExamSessionTopic[],
  existingResults?: SubjectResult[]
): SubjectDraft[] {
  const resultsByTopicId = new Map<number, SubjectResult>();
  const resultsBySubjectId = new Map<number, SubjectResult>();
  const resultsBySubjectName = new Map<string, SubjectResult>();

  for (const res of existingResults || []) {
    if (res.exam_session_topic_id) {
      resultsByTopicId.set(res.exam_session_topic_id, res);
    }
    if (res.subject_id && !resultsBySubjectId.has(res.subject_id)) {
      resultsBySubjectId.set(res.subject_id, res);
    }
    const cleanName = normalizePersianText(res.subject);
    if (cleanName && !resultsBySubjectName.has(cleanName)) {
      resultsBySubjectName.set(cleanName, res);
    }
  }

  return (topics || []).map((t, idx) => {
    const matchedResult =
      (t.id ? resultsByTopicId.get(t.id) : undefined) ||
      (t.subject_id ? resultsBySubjectId.get(t.subject_id) : undefined) ||
      resultsBySubjectName.get(normalizePersianText(t.lesson));

    const chapterDisplay =
      safeTrim(t.topic) || (t.topic_labels.length > 0 ? t.topic_labels.join(' | ') : '');
    const countVal = t.final_count > 0 ? t.final_count : t.auto_count;

    return {
      id: `session-topic-${t.id ?? idx}-${Date.now()}-${idx}`,
      subject_id: t.subject_id,
      topic_ids: [...t.topic_ids],
      topic_labels:
        t.topic_labels.length > 0
          ? [...t.topic_labels]
          : chapterDisplay
            ? [chapterDisplay]
            : [],
      exam_session_topic_id: t.id,
      subject: t.lesson,
      chapter: chapterDisplay,
      total_q: countVal > 0 ? String(countVal) : '',
      correct:
        matchedResult && matchedResult.correct !== undefined ? String(matchedResult.correct) : '',
      wrong: matchedResult && matchedResult.wrong !== undefined ? String(matchedResult.wrong) : '',
      auto_count: t.auto_count,
      is_manual: t.is_manual,
      origin: t.is_manual && t.auto_count === 0 ? 'manual' : 'shelf',
      merged_sources: Array.isArray(t.merged_sources) ? [...t.merged_sources] : [],
    };
  });
}

/**
 * Merges recalculated auto topics from `POST /api/v1/exam-sessions/{id}/recalculate`
 * with the current form rows, preserving any manually-edited or manually-added rows
 * and keeping already-typed `correct`/`wrong` scores on matching rows.
 */
export function mergeRecalculatedSessionTopics(
  currentRows: SubjectDraft[],
  recalculatedTopics: ExamSessionTopic[]
): SubjectDraft[] {
  const existingByTopicId = new Map<number, SubjectDraft>();
  const existingBySubjectKey = new Map<string, SubjectDraft>();

  for (const row of currentRows) {
    if (row.exam_session_topic_id) {
      existingByTopicId.set(row.exam_session_topic_id, row);
    }
    const key = row.subject_id ? `sid:${row.subject_id}` : `name:${normalizePersianText(row.subject)}`;
    if (key !== 'name:' && !existingBySubjectKey.has(key)) {
      existingBySubjectKey.set(key, row);
    }
  }

  const matchedCurrentIds = new Set<string>();
  const merged: SubjectDraft[] = [];

  for (let i = 0; i < recalculatedTopics.length; i++) {
    const topic = recalculatedTopics[i];
    const key = topic.subject_id
      ? `sid:${topic.subject_id}`
      : `name:${normalizePersianText(topic.lesson)}`;
    const existing =
      (topic.id ? existingByTopicId.get(topic.id) : undefined) || existingBySubjectKey.get(key);

    if (existing) {
      matchedCurrentIds.add(existing.id);
      if (existing.is_manual) {
        // Never overwrite admin's manual edits during recalculate,
        // but ALWAYS refresh `exam_session_topic_id` so we never send a deleted FK ID.
        merged.push({
          ...existing,
          exam_session_topic_id: topic.id ?? null,
        });
        continue;
      }
      const chapterDisplay =
        safeTrim(topic.topic) ||
        (topic.topic_labels.length > 0 ? topic.topic_labels.join(' | ') : '');
      const nextCount = topic.final_count > 0 ? topic.final_count : topic.auto_count;
      merged.push({
        ...existing,
        subject_id: topic.subject_id,
        topic_ids: [...topic.topic_ids],
        topic_labels:
          topic.topic_labels.length > 0
            ? [...topic.topic_labels]
            : chapterDisplay
              ? [chapterDisplay]
              : [],
        exam_session_topic_id: topic.id ?? null,
        subject: topic.lesson,
        chapter: chapterDisplay,
        total_q: nextCount > 0 ? String(nextCount) : existing.total_q,
        auto_count: topic.auto_count,
        is_manual: false,
        origin: 'shelf',
        merged_sources: Array.isArray(topic.merged_sources) ? [...topic.merged_sources] : [],
      });
    } else {
      const chapterDisplay =
        safeTrim(topic.topic) ||
        (topic.topic_labels.length > 0 ? topic.topic_labels.join(' | ') : '');
      const nextCount = topic.final_count > 0 ? topic.final_count : topic.auto_count;
      merged.push({
        id: `recalc-${topic.id ?? i}-${Date.now()}-${i}`,
        subject_id: topic.subject_id,
        topic_ids: [...topic.topic_ids],
        topic_labels:
          topic.topic_labels.length > 0
            ? [...topic.topic_labels]
            : chapterDisplay
              ? [chapterDisplay]
              : [],
        exam_session_topic_id: topic.id,
        subject: topic.lesson,
        chapter: chapterDisplay,
        total_q: nextCount > 0 ? String(nextCount) : '',
        correct: '',
        wrong: '',
        auto_count: topic.auto_count,
        is_manual: topic.is_manual,
        origin: topic.is_manual && topic.auto_count === 0 ? 'manual' : 'shelf',
        merged_sources: Array.isArray(topic.merged_sources) ? [...topic.merged_sources] : [],
      });
    }
  }

  // Keep any purely manual rows added by the admin that aren't in the recalculated shelf topics,
  // clearing any stale `exam_session_topic_id` that may have been replaced on the server.
  for (const row of currentRows) {
    if (matchedCurrentIds.has(row.id)) continue;
    if (row.is_manual || row.origin === 'manual') {
      const hasContent =
        Boolean(row.subject_id) ||
        safeTrim(row.subject) !== '' ||
        safeTrim(row.total_q) !== '' ||
        safeTrim(row.correct) !== '' ||
        safeTrim(row.wrong) !== '';
      if (hasContent) {
        merged.push({
          ...row,
          exam_session_topic_id: null,
        });
      }
    }
  }

  return merged;
}

/**
 * Manually merges multiple selected `SubjectDraft` rows into a chosen target row.
 * - Sums `total_q` (and `correct`/`wrong` when entered on absorbed rows).
 * - Keeps ONLY the target row's topics by default (`includeSecondaryTopics = false`)
 *   so borrowed subjects' chapters don't pollute the target subject's report card.
 * - Appends absorbed rows into `merged_sources` for full transparency.
 */
export function mergeSubjectDraftRows(
  rows: SubjectDraft[],
  selectedRowIds: string[],
  targetRowId: string,
  includeSecondaryTopics = false
): SubjectDraft[] {
  const selectedSet = new Set(selectedRowIds);
  if (selectedSet.size < 2 || !selectedSet.has(targetRowId)) {
    return rows;
  }

  const target = rows.find((r) => r.id === targetRowId);
  if (!target) return rows;

  const secondaryRows = rows.filter((r) => selectedSet.has(r.id) && r.id !== targetRowId);
  if (secondaryRows.length === 0) return rows;

  const sumField = (getter: (r: SubjectDraft) => string): string => {
    const involved = [target, ...secondaryRows];
    const hasAny = involved.some((r) => normalizeDigitsToEnglish(getter(r)) !== '');
    if (!hasAny) return '';
    const sum = involved.reduce((acc, r) => {
      const n = parseStrictInteger(getter(r));
      return acc + (n !== null && n >= 0 ? n : 0);
    }, 0);
    return String(sum);
  };

  const mergedTopicIds = [...(target.topic_ids || [])];
  const mergedTopicLabels = [...(target.topic_labels || [])];
  const mergedChapters: string[] = safeTrim(target.chapter) ? [safeTrim(target.chapter)] : [];

  if (includeSecondaryTopics) {
    const seenIds = new Set(mergedTopicIds);
    const seenLabels = new Set(mergedTopicLabels.map((l) => normalizePersianText(l)));
    for (const sec of secondaryRows) {
      for (const tid of sec.topic_ids || []) {
        if (!seenIds.has(tid)) {
          seenIds.add(tid);
          mergedTopicIds.push(tid);
        }
      }
      for (const lbl of sec.topic_labels || []) {
        const norm = normalizePersianText(lbl);
        if (norm && !seenLabels.has(norm)) {
          seenLabels.add(norm);
          mergedTopicLabels.push(lbl);
        }
      }
      const ch = safeTrim(sec.chapter);
      if (ch && !mergedChapters.some((c) => normalizePersianText(c) === normalizePersianText(ch))) {
        mergedChapters.push(ch);
      }
    }
  }

  const sourceMap = new Map<string, ExamSessionTopicMergedSource>();
  const addSource = (src: ExamSessionTopicMergedSource) => {
    const label = safeTrim(src.lesson);
    if (!label || src.count <= 0) return;
    const key = src.subject_id ? `sid:${src.subject_id}` : `name:${normalizePersianText(label)}`;
    const prev = sourceMap.get(key);
    if (prev) {
      prev.count += src.count;
    } else {
      sourceMap.set(key, { subject_id: src.subject_id ?? null, lesson: label, count: src.count });
    }
  };

  for (const s of target.merged_sources || []) addSource(s);
  for (const sec of secondaryRows) {
    const secCount =
      parseStrictInteger(sec.total_q) ?? (sec.auto_count && sec.auto_count > 0 ? sec.auto_count : 0);
    const secExistingSources = sec.merged_sources || [];
    const secBorrowedSum = secExistingSources.reduce((acc, s) => acc + s.count, 0);
    const ownCount = Math.max(0, secCount - secBorrowedSum);
    if (ownCount > 0 && safeTrim(sec.subject)) {
      addSource({ subject_id: sec.subject_id ?? null, lesson: safeTrim(sec.subject), count: ownCount });
    } else if (secCount > 0 && secExistingSources.length === 0 && safeTrim(sec.subject)) {
      addSource({ subject_id: sec.subject_id ?? null, lesson: safeTrim(sec.subject), count: secCount });
    }
    for (const s of secExistingSources) addSource(s);
  }

  const updatedTarget: SubjectDraft = {
    ...target,
    total_q: sumField((r) => r.total_q),
    correct: sumField((r) => r.correct),
    wrong: sumField((r) => r.wrong),
    topic_ids: mergedTopicIds,
    topic_labels: mergedTopicLabels,
    chapter: includeSecondaryTopics ? mergedChapters.join(' | ') : target.chapter,
    merged_sources: Array.from(sourceMap.values()),
    is_manual: true,
  };

  return rows
    .filter((r) => !selectedSet.has(r.id) || r.id === targetRowId)
    .map((r) => (r.id === targetRowId ? updatedTarget : r));
}

/**
 * Remaps `exam_session_topic_id` on form rows after `PUT /api/v1/exam-sessions/{id}/topics`
 * replaces topic rows in the database. Any row that cannot be matched to a freshly returned
 * topic ID gets `exam_session_topic_id: null` so `POST /api/v1/exams` never sends a deleted
 * foreign-key ID (which causes MySQL 1452 -> HTTP 409 CONFLICT).
 */
export function syncRowsWithSavedSessionTopics(
  rows: SubjectDraft[],
  savedTopics: ExamSessionTopic[]
): SubjectDraft[] {
  const usedSavedIndices = new Set<number>();

  const findMatchingSavedTopic = (row: SubjectDraft, activeIndex: number): ExamSessionTopic | null => {
    const candidateAtPos = savedTopics[activeIndex];
    if (candidateAtPos && !usedSavedIndices.has(activeIndex) && candidateAtPos.id) {
      const sameSubjectId =
        row.subject_id && candidateAtPos.subject_id && row.subject_id === candidateAtPos.subject_id;
      const sameLesson =
        normalizePersianText(row.subject) !== '' &&
        normalizePersianText(row.subject) === normalizePersianText(candidateAtPos.lesson);
      if (sameSubjectId || sameLesson) {
        usedSavedIndices.add(activeIndex);
        return candidateAtPos;
      }
    }

    for (let i = 0; i < savedTopics.length; i++) {
      if (usedSavedIndices.has(i)) continue;
      const t = savedTopics[i];
      if (!t.id) continue;
      const sameSubjectId = row.subject_id && t.subject_id && row.subject_id === t.subject_id;
      const sameLesson =
        normalizePersianText(row.subject) !== '' &&
        normalizePersianText(row.subject) === normalizePersianText(t.lesson);
      if (sameSubjectId || sameLesson) {
        usedSavedIndices.add(i);
        return t;
      }
    }
    return null;
  };

  let activeIdx = 0;
  return rows.map((row) => {
    const hasSubject = Boolean(row.subject_id) || safeTrim(row.subject) !== '';
    const totalNorm = normalizeDigitsToEnglish(row.total_q);
    if (!hasSubject && !totalNorm) {
      return { ...row, exam_session_topic_id: null };
    }
    const matched = findMatchingSavedTopic(row, activeIdx);
    activeIdx += 1;
    return {
      ...row,
      exam_session_topic_id: matched?.id ?? null,
    };
  });
}

/**
 * Builds the `PUT /api/v1/exam-sessions/{id}/topics` payload from current SubjectDraft rows.
 */
export function buildSessionTopicsUpdatePayload(
  rows: SubjectDraft[]
): { topics: ExamSessionTopicUpdateItem[] } {
  const topics: ExamSessionTopicUpdateItem[] = [];

  for (const row of rows) {
    const hasSubject = Boolean(row.subject_id) || safeTrim(row.subject) !== '';
    const finalCount = parseStrictInteger(row.total_q) ?? 0;
    if (!hasSubject && finalCount <= 0) continue;

    // Keep absorbed lesson buckets so merged rows are not flattened on reload.
    const mergedSources = (Array.isArray(row.merged_sources) ? row.merged_sources : []).filter(
      (src) => safeTrim(src.lesson) !== '' && src.count > 0
    );

    const item: ExamSessionTopicUpdateItem = {
      subject_id: row.subject_id && row.subject_id > 0 ? row.subject_id : null,
      lesson: safeTrim(row.subject) || undefined,
      topic_ids: Array.isArray(row.topic_ids) ? row.topic_ids.filter((id) => id > 0) : [],
      topic: safeTrim(row.chapter) || null,
      auto_count:
        row.auto_count !== undefined && row.auto_count !== null ? Math.max(0, row.auto_count) : 0,
      final_count: Math.max(0, finalCount),
      is_manual: Boolean(row.is_manual || row.origin === 'manual'),
      ...(mergedSources.length > 0 ? { merged_sources: mergedSources } : {}),
    };
    topics.push(item);
  }

  return { topics };
}

/**
 * Builds the `POST /api/v1/exams` payload with Phase 2 structured fields
 * (`exam_session_id`, `subject_id`, `topic_ids`, `exam_session_topic_id`).
 */
export function buildExamSubmitPayload(input: {
  studentId: number;
  examDate: string;
  examSessionId?: number | null;
  rows: SubjectDraft[];
}): {
  payload: {
    student_id: number;
    exam_date: string;
    exam_session_id?: number | null;
    subjects: ExamEntrySubmitSubject[];
  };
  invalidRowSubject?: string;
} {
  const subjects: ExamEntrySubmitSubject[] = [];

  for (const row of input.rows) {
    const cleanSubject = safeTrim(row.subject);
    const hasSubject = Boolean(row.subject_id) || cleanSubject !== '';
    const totalNorm = normalizeDigitsToEnglish(row.total_q);
    if (!hasSubject && !totalNorm) continue;

    const totalNum = parseStrictInteger(row.total_q) ?? 0;
    const correctNum = parseStrictInteger(row.correct) ?? 0;
    const wrongNum = parseStrictInteger(row.wrong) ?? 0;

    const metrics = calculateSubjectMetrics(totalNum, correctNum, wrongNum);
    if (!metrics.isValid || metrics.skipped === null || metrics.percentage === null) {
      return {
        payload: {
          student_id: input.studentId,
          exam_date: input.examDate,
          ...(input.examSessionId ? { exam_session_id: input.examSessionId } : {}),
          subjects: [],
        },
        invalidRowSubject: cleanSubject || 'درس بدون عنوان',
      };
    }

    const cleanTopicIds = Array.isArray(row.topic_ids)
      ? Array.from(new Set(row.topic_ids.filter((id) => Number.isInteger(id) && id > 0)))
      : [];

    const item: ExamEntrySubmitSubject = {
      subject_id: row.subject_id && row.subject_id > 0 ? row.subject_id : null,
      topic_ids: cleanTopicIds,
      exam_session_topic_id:
        input.examSessionId &&
        input.examSessionId > 0 &&
        row.exam_session_topic_id &&
        row.exam_session_topic_id > 0
          ? row.exam_session_topic_id
          : null,
      ...(cleanSubject ? { subject: cleanSubject } : {}),
      chapter: safeTrim(row.chapter) || null,
      total_q: totalNum,
      correct: correctNum,
      wrong: wrongNum,
      skipped: metrics.skipped,
      percentage: metrics.percentage,
    };
    subjects.push(item);
  }

  return {
    payload: {
      student_id: input.studentId,
      exam_date: input.examDate,
      ...(input.examSessionId && input.examSessionId > 0
        ? { exam_session_id: input.examSessionId }
        : {}),
      subjects,
    },
  };
}

// ============================================================================
// Persian Text Normalization, Hierarchical JSON Tree Flattener & Fuzzy Matcher
// ============================================================================

/**
 * Normalizes Persian text for reliable comparison across typos, Arabic vs Persian chars,
 * ZWNJ/half-space variations, punctuation, and Persian/Arabic digits.
 */
export function normalizePersianText(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return normalizeDigitsToEnglish(String(raw))
    .replace(/[\u064A\u0649]/g, 'ی') // Arabic yeh -> Persian yeh
    .replace(/\u0643/g, 'ک') // Arabic kaf -> Persian kaf
    .replace(/[\u0622\u0623\u0625]/g, 'ا') // Alef variations -> plain alef
    .replace(/\u0629/g, 'ه') // Teh marbuta -> heh
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // Arabic diacritics & tatweel
    .replace(/\u200C/g, ' ') // ZWNJ -> space
    .replace(/[()\[\]«»"'،,؛;:\-_/\\|.+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function inferDepthNodeType(depth: number, explicitType?: string): string {
  const clean = safeTrim(explicitType).toLowerCase();
  if (clean) return clean;
  if (depth === 0) return 'lesson';
  if (depth === 1) return 'chapter';
  if (depth === 2) return 'subtopic';
  return 'detail';
}

/**
 * Flattens an arbitrary hierarchical curriculum JSON tree (uploaded or pasted by the admin)
 * into a flat array of `CurriculumNode`s with `parent_id`, `subject_id`, and `path_label`.
 * Supports common nested shapes (`children`, `topics`, `chapters`, `subtopics`, `items`, `nodes`, `lessons`, `books`).
 */
export function flattenCurriculumJsonTree(jsonInput: unknown): CurriculumNode[] {
  const result: CurriculumNode[] = [];
  const seenIds = new Set<number>();

  let rootList: unknown[] = [];
  if (Array.isArray(jsonInput)) {
    rootList = jsonInput;
  } else if (jsonInput && typeof jsonInput === 'object') {
    const obj = jsonInput as Record<string, unknown>;
    const candidate =
      obj.nodes ??
      obj.data ??
      obj.tree ??
      obj.curriculum ??
      obj.lessons ??
      obj.subjects ??
      obj.topics ??
      obj.children ??
      obj.items;
    if (Array.isArray(candidate)) {
      rootList = candidate;
    } else if (obj.id !== undefined || obj.title !== undefined || obj.name !== undefined) {
      rootList = [obj];
    }
  }

  const walk = (
    item: unknown,
    parentId: number | null,
    ancestorPath: string[],
    activeLessonId: number | null,
    depth: number
  ) => {
    if (!item || typeof item !== 'object') return;
    const r = item as Record<string, unknown>;
    const id = parseStrictInteger(r.id ?? r.node_id ?? r.topic_id ?? r.subject_id);
    const title = safeTrim(r.title ?? r.name ?? r.label);
    const rawType = safeTrim(r.node_type ?? r.type ?? r.level).toLowerCase();
    const childArrays = [
      r.children,
      r.lessons,
      r.books,
      r.chapters,
      r.subtopics,
      r.topics,
      r.details,
      r.items,
      r.nodes,
    ].filter((arr): arr is unknown[] => Array.isArray(arr) && arr.length > 0);
    const children = childArrays.flat();

    const nodeType = inferDepthNodeType(depth, rawType);
    const nextPath = title ? [...ancestorPath, title] : ancestorPath;
    const isLessonNode = nodeType === 'lesson' || nodeType === 'subject';
    const nextLessonId = isLessonNode && id && id > 0 ? id : activeLessonId;

    if (id !== null && id > 0 && title && !seenIds.has(id)) {
      seenIds.add(id);
      result.push({
        id,
        parent_id: parentId,
        title,
        node_type: isLessonNode ? 'lesson' : nodeType,
        path_label: safeTrim(r.path_label ?? r.full_path) || nextPath.join('، '),
        subject_id:
          parseStrictInteger(r.subject_id ?? r.lesson_id) ??
          (isLessonNode ? id : nextLessonId),
        grade: parseStrictInteger(r.grade),
        field: safeTrim(r.field) || null,
        has_children: children.length > 0,
      });
    }

    for (const child of children) {
      walk(child, id ?? parentId, nextPath, nextLessonId, depth + 1);
    }
  };

  for (const root of rootList) {
    walk(root, null, [], null, 0);
  }

  return result;
}

export interface LegacyCurriculumMatch {
  subjectNode: CurriculumNode | null;
  topicNodes: CurriculumNode[];
  confidence: 'exact' | 'suggested' | 'none';
}

function tokenOverlapScore(aNorm: string, bNorm: string): number {
  if (!aNorm || !bNorm) return 0;
  if (aNorm === bNorm) return 1;
  if (bNorm.includes(aNorm) || aNorm.includes(bNorm)) {
    const minLen = Math.min(aNorm.length, bNorm.length);
    const maxLen = Math.max(aNorm.length, bNorm.length);
    return 0.72 + 0.25 * (minLen / Math.max(1, maxLen));
  }
  const aTokens = aNorm.split(' ').filter((t) => t.length >= 2 || /^\d+$/.test(t));
  const bTokens = new Set(bNorm.split(' ').filter((t) => t.length >= 2 || /^\d+$/.test(t)));
  if (aTokens.length === 0 || bTokens.size === 0) return 0;
  let hits = 0;
  for (const tok of aTokens) {
    if (bTokens.has(tok)) hits += 1;
  }
  return hits / Math.max(aTokens.length, bTokens.size);
}

/**
 * Matches a legacy free-text exam row (`subject`, `chapter`) against a list of `CurriculumNode`s
 * (either from the backend or from an uploaded curriculum JSON tree).
 */
export function findBestCurriculumMatch(
  rawSubject: string,
  rawChapter: string | null | undefined,
  nodes: CurriculumNode[]
): LegacyCurriculumMatch {
  const subjNorm = normalizePersianText(rawSubject);
  const chapNorm = normalizePersianText(rawChapter);
  if (!subjNorm || nodes.length === 0) {
    return { subjectNode: null, topicNodes: [], confidence: 'none' };
  }

  const lessonNodes = nodes.filter((n) => n.node_type === 'lesson' || n.node_type === 'subject');
  const candidateLessons = lessonNodes.length > 0 ? lessonNodes : nodes;

  let bestLesson: CurriculumNode | null = null;
  let bestLessonScore = 0;

  for (const node of candidateLessons) {
    const score = Math.max(
      tokenOverlapScore(subjNorm, normalizePersianText(node.title)),
      tokenOverlapScore(subjNorm, normalizePersianText(node.path_label)) * 0.9
    );
    if (score > bestLessonScore) {
      bestLessonScore = score;
      bestLesson = node;
    }
  }

  if (!bestLesson || bestLessonScore < 0.45) {
    return { subjectNode: null, topicNodes: [], confidence: 'none' };
  }

  const topicNodes: CurriculumNode[] = [];
  let bestTopicScore = 0;

  if (chapNorm) {
    const scopedTopics = nodes.filter(
      (n) =>
        n.id !== bestLesson!.id &&
        n.node_type !== 'lesson' &&
        n.node_type !== 'grade' &&
        n.node_type !== 'field' &&
        (n.subject_id === bestLesson!.id || n.parent_id === bestLesson!.id)
    );

    // Support multiple chapters separated by `|` / `و` / `،` if each segment matches a distinct topic
    const segments = safeTrim(rawChapter)
      .split(/\s*[|؛;]\s*|\s+\+\s+/)
      .map((s) => normalizePersianText(s))
      .filter(Boolean);

    const searchSegments = segments.length > 0 ? segments : [chapNorm];
    const pickedIds = new Set<number>();

    for (const seg of searchSegments) {
      let bestTopic: CurriculumNode | null = null;
      let segBestScore = 0;

      for (const tNode of scopedTopics) {
        const score = Math.max(
          tokenOverlapScore(seg, normalizePersianText(tNode.title)),
          tokenOverlapScore(seg, normalizePersianText(tNode.path_label))
        );
        if (score > segBestScore) {
          segBestScore = score;
          bestTopic = tNode;
        }
      }

      if (bestTopic && segBestScore >= 0.45 && !pickedIds.has(bestTopic.id)) {
        pickedIds.add(bestTopic.id);
        topicNodes.push(bestTopic);
        bestTopicScore = Math.max(bestTopicScore, segBestScore);
      }
    }
  }

  const confidence: 'exact' | 'suggested' =
    bestLessonScore >= 0.95 && (!chapNorm || bestTopicScore >= 0.85) ? 'exact' : 'suggested';

  return {
    subjectNode: bestLesson,
    topicNodes,
    confidence,
  };
}
