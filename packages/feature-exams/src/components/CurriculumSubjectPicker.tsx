import { useFeatureApi } from '@famo/feature-core';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, Loader2, Search, Tag, X } from 'lucide-react';
import {
  formatTopicChipLabel,
  normalizePersianText,
} from '../lib/exam-curriculum';
import { toPersianDigits } from '@famo/ui';
import type { CurriculumNode } from '@famo/feature-core';
import { FieldError, getFieldClass } from '@famo/ui';

export interface CurriculumSelectionValue {
  subject_id: number | null;
  subject: string;
  topic_ids: number[];
  topic_labels: string[];
  chapter: string;
}

export interface CurriculumSubjectPickerProps {
  value: CurriculumSelectionValue;
  onChange: (next: CurriculumSelectionValue) => void;
  studentId?: number | null;
  disabled?: boolean;
  subjectError?: string;
  chapterError?: string;
  subjectInputId?: string;
  chapterInputId?: string;
  compact?: boolean;
  /** Optional local curriculum nodes (e.g. from an uploaded JSON tree) used before/with API autocomplete */
  localNodes?: CurriculumNode[];
  /** Called when user focuses or finishes selecting so parent can highlight manual edit */
  onUserEdit?: () => void;
}

export const CurriculumSubjectPicker: React.FC<CurriculumSubjectPickerProps> = ({
  value,
  onChange,
  studentId,
  disabled = false,
  subjectError,
  chapterError,
  subjectInputId,
  chapterInputId,
  compact = false,
  localNodes,
  onUserEdit,
}) => {
  const API = useFeatureApi();
  const [lessonOpen, setLessonOpen] = useState(false);
  const [lessonOptions, setLessonOptions] = useState<CurriculumNode[]>([]);
  const [lessonLoading, setLessonLoading] = useState(false);

  const [topicOpen, setTopicOpen] = useState(false);
  const [topicQuery, setTopicQuery] = useState('');
  const [topicOptions, setTopicOptions] = useState<CurriculumNode[]>([]);
  const [topicLoading, setTopicLoading] = useState(false);

  const [manualChapterMode, setManualChapterMode] = useState(false);

  const lessonBoxRef = useRef<HTMLDivElement | null>(null);
  const topicBoxRef = useRef<HTMLDivElement | null>(null);

  const selectedTopicIds = value.topic_ids || [];
  const selectedTopicLabels = useMemo(() => {
    if (value.topic_labels && value.topic_labels.length > 0) {
      return value.topic_labels;
    }
    if (value.chapter && value.chapter.trim()) {
      return value.chapter
        .split(/\s*[|؛;]\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [];
  }, [value.topic_labels, value.chapter]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (lessonBoxRef.current && !lessonBoxRef.current.contains(e.target as Node)) {
        setLessonOpen(false);
      }
      if (topicBoxRef.current && !topicBoxRef.current.contains(e.target as Node)) {
        setTopicOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch lesson suggestions when lesson dropdown opens or text changes
  useEffect(() => {
    if (!lessonOpen || disabled) return;

    const q = value.subject.trim();
    if (localNodes && localNodes.length > 0) {
      const qNorm = normalizePersianText(q);
      const lessons = localNodes.filter(
        (n) => n.node_type === 'lesson' || n.node_type === 'subject'
      );
      const filtered = qNorm
        ? lessons.filter(
            (n) =>
              normalizePersianText(n.title).includes(qNorm) ||
              normalizePersianText(n.path_label).includes(qNorm)
          )
        : lessons;
      setLessonOptions(filtered.slice(0, 25));
      setLessonLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLessonLoading(true);
      try {
        const res = await API.autocompleteCurriculum(
          {
            q: q || undefined,
            student_id: studentId || undefined,
            node_types: 'lesson',
            limit: 25,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setLessonOptions(res.data?.nodes || []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLessonOptions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLessonLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [lessonOpen, value.subject, studentId, disabled, localNodes]);

  // Fetch topic suggestions scoped to selected subject_id when topic dropdown opens or topicQuery changes
  useEffect(() => {
    if (!topicOpen || disabled) return;

    const q = topicQuery.trim();
    if (localNodes && localNodes.length > 0) {
      const qNorm = normalizePersianText(q);
      const scoped = localNodes.filter(
        (n) =>
          n.node_type !== 'lesson' &&
          n.node_type !== 'grade' &&
          n.node_type !== 'field' &&
          (!value.subject_id || n.subject_id === value.subject_id || n.parent_id === value.subject_id)
      );
      const filtered = qNorm
        ? scoped.filter(
            (n) =>
              normalizePersianText(n.title).includes(qNorm) ||
              normalizePersianText(n.path_label).includes(qNorm)
          )
        : scoped;
      setTopicOptions(filtered.slice(0, 30));
      setTopicLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setTopicLoading(true);
      try {
        const res = await API.autocompleteCurriculum(
          {
            q: q || undefined,
            student_id: studentId || undefined,
            subject_id: value.subject_id || undefined,
            node_types: 'chapter,subtopic,detail',
            limit: 30,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setTopicOptions(res.data?.nodes || []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setTopicOptions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setTopicLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [topicOpen, topicQuery, value.subject_id, studentId, disabled, localNodes]);

  const handleSelectLesson = (node: CurriculumNode) => {
    const changedLesson = value.subject_id !== node.id;
    onUserEdit?.();
    onChange({
      subject_id: node.id,
      subject: node.title,
      topic_ids: changedLesson ? [] : selectedTopicIds,
      topic_labels: changedLesson ? [] : selectedTopicLabels,
      chapter: changedLesson ? '' : value.chapter,
    });
    setLessonOpen(false);
    setTopicQuery('');
  };

  const handleLessonTextChange = (text: string) => {
    onUserEdit?.();
    onChange({
      ...value,
      subject: text,
      subject_id: null,
    });
    setLessonOpen(true);
  };

  const handleToggleTopic = (node: CurriculumNode) => {
    onUserEdit?.();
    const exists = selectedTopicIds.includes(node.id);
    const chipLabel = formatTopicChipLabel(node, value.subject);

    if (exists) {
      const idx = selectedTopicIds.indexOf(node.id);
      const nextIds = selectedTopicIds.filter((id) => id !== node.id);
      const nextLabels = selectedTopicLabels.filter((_, i) => i !== idx);
      onChange({
        ...value,
        topic_ids: nextIds,
        topic_labels: nextLabels,
        chapter: nextLabels.join(' | '),
      });
    } else {
      const nextIds = [...selectedTopicIds, node.id];
      const nextLabels = [...selectedTopicLabels, chipLabel];
      // If lesson wasn't picked yet and topic knows its subject_id, auto-bind it cleanly
      const inferredSubjectId =
        !value.subject_id && node.subject_id && node.subject_id > 0
          ? node.subject_id
          : value.subject_id;
      onChange({
        ...value,
        subject_id: inferredSubjectId,
        topic_ids: nextIds,
        topic_labels: nextLabels,
        chapter: nextLabels.join(' | '),
      });
    }
    setTopicQuery('');
  };

  const handleRemoveTopicAt = (index: number) => {
    onUserEdit?.();
    const nextIds = selectedTopicIds.filter((_, i) => i !== index);
    const nextLabels = selectedTopicLabels.filter((_, i) => i !== index);
    onChange({
      ...value,
      topic_ids: nextIds,
      topic_labels: nextLabels,
      chapter: nextLabels.join(' | '),
    });
  };

  const handleClearTopics = () => {
    onUserEdit?.();
    onChange({
      ...value,
      topic_ids: [],
      topic_labels: [],
      chapter: '',
    });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {/* Lesson Picker (subject_id + fallback text) */}
      <div
        ref={lessonBoxRef}
        className="relative"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.stopPropagation();
            if (e.key === 'Escape') setLessonOpen(false);
          }
        }}
      >
        <div className="flex items-center justify-between mb-1 gap-1.5">
          <label
            htmlFor={subjectInputId}
            className="text-xs font-semibold text-slate-700 flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#445D84]" aria-hidden="true" />
            <span>
              درس <span className="text-red-500">*</span>
            </span>
          </label>
          {value.subject_id ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
              <Check className="w-3 h-3" aria-hidden="true" />
              <span>استاندارد #{toPersianDigits(value.subject_id)}</span>
            </span>
          ) : value.subject.trim() ? (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
              متنی (دستی)
            </span>
          ) : null}
        </div>

        <div className="relative">
          <input
            id={subjectInputId}
            type="text"
            autoComplete="off"
            disabled={disabled}
            aria-label="جستجو یا انتخاب درس"
            aria-invalid={Boolean(subjectError)}
            placeholder="جستجو و انتخاب درس از درخت مباحث..."
            value={value.subject}
            onFocus={() => setLessonOpen(true)}
            onChange={(e) => handleLessonTextChange(e.target.value)}
            className={getFieldClass(
              Boolean(subjectError),
              compact ? 'py-1.5 pl-8 pr-3 text-xs' : 'py-2 pl-8 pr-3 text-sm'
            )}
          />
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="باز کردن لیست دروس استاندارد"
            onClick={() => setLessonOpen((prev) => !prev)}
            className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
          >
            {lessonLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#445D84]" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>

        <FieldError message={subjectError} />

        {lessonOpen && !disabled && (
          <div className="absolute z-40 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
            {lessonLoading ? (
              <div className="px-3 py-3 text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#445D84]" />
                <span>در حال جستجو در درخت دروس...</span>
              </div>
            ) : lessonOptions.length > 0 ? (
              <ul role="listbox" aria-label="پیشنهادهای درس استاندارد" className="divide-y divide-slate-100">
                {lessonOptions.map((node) => {
                  const isSelected = value.subject_id === node.id;
                  return (
                    <li key={node.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectLesson(node)}
                        className={`w-full text-start px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected ? 'bg-[#445D84]/5 text-[#344868] font-bold' : 'text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{node.title}</div>
                          {node.path_label && node.path_label !== node.title && (
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {node.path_label}
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                          #{toPersianDigits(node.id)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-3 py-2.5 text-xs text-slate-500">
                مورد استانداردی یافت نشد. می‌توانید همین عنوان را به‌صورت دستی نگه دارید.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-Topic Picker (topic_ids[] + non-strict manual fallback) */}
      <div
        ref={topicBoxRef}
        className="relative"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.stopPropagation();
            if (e.key === 'Escape') setTopicOpen(false);
          }
        }}
      >
        <div className="flex items-center justify-between mb-1 gap-1.5">
          <label
            htmlFor={chapterInputId}
            className="text-xs font-semibold text-slate-600 flex items-center gap-1"
          >
            <Tag className="w-3.5 h-3.5 text-[#445D84]" aria-hidden="true" />
            <span>مباحث (فصل / گفتار)</span>
          </label>
          <div className="flex items-center gap-2">
            {selectedTopicIds.length > 0 && (
              <span className="text-[10px] font-bold text-[#445D84] tabular-nums">
                {toPersianDigits(selectedTopicIds.length)} مبحث
              </span>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setManualChapterMode((prev) => !prev);
                setTopicOpen(false);
              }}
              className="text-[10px] font-semibold text-slate-500 hover:text-[#445D84] underline cursor-pointer"
            >
              {manualChapterMode ? 'انتخاب از درخت' : 'ویرایش متنی'}
            </button>
          </div>
        </div>

        {manualChapterMode ? (
          <input
            id={chapterInputId}
            type="text"
            disabled={disabled}
            aria-label="متن دستی مبحث"
            aria-invalid={Boolean(chapterError)}
            placeholder="مثلاً: دهم، فصل ۱، گفتار ۱"
            value={value.chapter}
            onChange={(e) => {
              onUserEdit?.();
              onChange({
                ...value,
                chapter: e.target.value,
                topic_ids: [],
                topic_labels: e.target.value.trim() ? [e.target.value.trim()] : [],
              });
            }}
            className={getFieldClass(
              Boolean(chapterError),
              compact ? 'py-1.5 text-xs' : 'py-2 text-sm'
            )}
          />
        ) : (
          <div
            className={`w-full border-2 rounded-xl bg-white transition-colors px-2.5 py-1.5 ${
              chapterError
                ? 'border-red-400 bg-red-50/20'
                : topicOpen
                  ? 'border-[#445D84]'
                  : 'border-slate-200'
            }`}
          >
            {/* Selected Topic Chips */}
            {selectedTopicIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 mb-1">
                {selectedTopicIds.map((tid, idx) => {
                  const label = selectedTopicLabels[idx] || `مبحث #${toPersianDigits(tid)}`;
                  return (
                    <span
                      key={`${tid}-${idx}`}
                      className="inline-flex items-center gap-1 max-w-full bg-[#445D84]/10 text-[#344868] border border-[#445D84]/25 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                    >
                      <span className="truncate max-w-[200px]" title={label}>
                        {label}
                      </span>
                      {!disabled && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTopicAt(idx)}
                          aria-label={`حذف مبحث ${label}`}
                          className="text-[#445D84] hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
                {!disabled && selectedTopicIds.length > 1 && (
                  <button
                    type="button"
                    onClick={handleClearTopics}
                    className="text-[10px] text-slate-400 hover:text-red-600 px-1 cursor-pointer"
                  >
                    پاک کردن همه
                  </button>
                )}
              </div>
            ) : value.chapter.trim() ? (
              <div className="flex items-center justify-between gap-1.5 mb-1 px-1.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                <span className="truncate" title={value.chapter}>
                  متنی: {value.chapter}
                </span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={handleClearTopics}
                    aria-label="پاک کردن متن مبحث"
                    className="text-amber-700 hover:text-red-600 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ) : null}

            {/* Search input inside topic selector */}
            <div className="relative flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <input
                id={chapterInputId}
                type="text"
                autoComplete="off"
                disabled={disabled}
                aria-label="جستجو و افزودن مبحث"
                placeholder={
                  value.subject_id
                    ? 'جستجو و افزودن فصل یا گفتار...'
                    : 'جستجوی مبحث (ابتدا درس را انتخاب کنید)...'
                }
                value={topicQuery}
                onFocus={() => setTopicOpen(true)}
                onChange={(e) => {
                  setTopicQuery(e.target.value);
                  setTopicOpen(true);
                }}
                className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none py-0.5"
              />
              {topicLoading && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#445D84] shrink-0" />
              )}
            </div>
          </div>
        )}

        <FieldError message={chapterError} />

        {topicOpen && !manualChapterMode && !disabled && (
          <div className="absolute z-40 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
            {topicLoading ? (
              <div className="px-3 py-3 text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#445D84]" />
                <span>در حال دریافت مباحث...</span>
              </div>
            ) : topicOptions.length > 0 ? (
              <ul role="listbox" aria-label="پیشنهادهای مبحث استاندارد" className="divide-y divide-slate-100">
                {topicOptions.map((node) => {
                  const isSelected = selectedTopicIds.includes(node.id);
                  const displayPath = formatTopicChipLabel(node, value.subject);
                  return (
                    <li key={node.id}>
                      <button
                        type="button"
                        onClick={() => handleToggleTopic(node)}
                        className={`w-full text-start px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected ? 'bg-emerald-50/70 text-emerald-900 font-semibold' : 'text-slate-800'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{displayPath}</div>
                          {node.node_type && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {node.node_type === 'chapter'
                                ? 'فصل'
                                : node.node_type === 'subtopic'
                                  ? 'گفتار / زیرمبحث'
                                  : node.node_type === 'detail'
                                    ? 'جزئیات مبحث'
                                    : node.node_type}
                            </div>
                          )}
                        </div>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-3 py-2.5 text-xs text-slate-500 space-y-1">
                <p>مبحثی با این عبارت پیدا نشد.</p>
                <button
                  type="button"
                  onClick={() => {
                    setManualChapterMode(true);
                    setTopicOpen(false);
                  }}
                  className="text-[#445D84] font-bold hover:underline cursor-pointer"
                >
                  تغییر به حالت تایپ دستی مبحث
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
