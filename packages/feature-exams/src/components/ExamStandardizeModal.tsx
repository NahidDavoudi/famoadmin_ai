import { useFeatureApi } from '@famo/feature-core';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  FileJson,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  Wand2,
  AlertTriangle,
} from 'lucide-react';
import {
  findBestCurriculumMatch,
  flattenCurriculumJsonTree,
  formatTopicChipLabel,
} from '../lib/exam-curriculum';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import type { CurriculumNode, ExamListItem, ToastType } from '@famo/feature-core';
import { Modal, ActionButton } from '@famo/ui';
import { CurriculumSubjectPicker } from './CurriculumSubjectPicker';

interface ExamStandardizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStandardized: () => void | Promise<void>;
  showToast: (message: string, type?: ToastType) => void;
}

interface RowMappingState {
  selected: boolean;
  subject_id: number | null;
  subject: string;
  topic_ids: number[];
  topic_labels: string[];
  chapter: string;
  confidence: 'exact' | 'suggested' | 'manual' | 'none';
  status: 'idle' | 'saving' | 'saved' | 'error';
  errorMessage?: string;
}

export const ExamStandardizeModal: React.FC<ExamStandardizeModalProps> = ({
  isOpen,
  onClose,
  onStandardized,
  showToast,
}) => {
  const API = useFeatureApi();
  const [loadingRows, setLoadingRows] = useState(false);
  const [allRows, setAllRows] = useState<ExamListItem[]>([]);
  const [onlyUnmapped, setOnlyUnmapped] = useState(true);
  const [mappings, setMappings] = useState<Record<number, RowMappingState>>({});

  // Curriculum source (uploaded/pasted JSON tree OR backend autocomplete)
  const [uploadedNodes, setUploadedNodes] = useState<CurriculumNode[]>([]);
  const [treeSourceLabel, setTreeSourceLabel] = useState<string>('');
  const [jsonPasteOpen, setJsonPasteOpen] = useState(false);
  const [jsonPasteText, setJsonPasteText] = useState('');
  const [matchingBusy, setMatchingBusy] = useState(false);

  // Batch save progress
  const [applying, setApplying] = useState(false);
  const [applyProgress, setApplyProgress] = useState<{ done: number; total: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadLegacyRows = useCallback(async () => {
    setLoadingRows(true);
    try {
      const res = await API.getExamsList({
        page: 1,
        per_page: 200,
        sort: 'exam_date',
        order: 'desc',
      });
      const exams = res.data?.exams || [];
      setAllRows(exams);
      setMappings((prev) => {
        const next: Record<number, RowMappingState> = {};
        for (const row of exams) {
          next[row.id] = prev[row.id] || {
            selected: false,
            subject_id: row.subject_id ?? null,
            subject: row.subject || '',
            topic_ids: row.topic_ids || [],
            topic_labels: row.chapter ? [row.chapter] : [],
            chapter: row.chapter || '',
            confidence: row.subject_id ? 'exact' : 'none',
            status: 'idle',
          };
        }
        return next;
      });
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در بارگذاری ردیف‌های آزمون', 'error');
    } finally {
      setLoadingRows(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOpen) {
      loadLegacyRows();
    }
  }, [isOpen, loadLegacyRows]);

  const visibleRows = useMemo(() => {
    return onlyUnmapped ? allRows.filter((r) => !r.subject_id) : allRows;
  }, [allRows, onlyUnmapped]);

  const unmappedCount = useMemo(
    () => allRows.filter((r) => !r.subject_id).length,
    [allRows]
  );

  const runAutoMatchWithNodes = useCallback(
    (nodes: CurriculumNode[], rowsToMatch: ExamListItem[]) => {
      let matchedCount = 0;
      setMappings((prev) => {
        const next = { ...prev };
        for (const row of rowsToMatch) {
          const current = next[row.id];
          if (current?.status === 'saved') continue;
          const match = findBestCurriculumMatch(row.subject, row.chapter, nodes);
          if (match.subjectNode) {
            matchedCount += 1;
            const labels = match.topicNodes.map((t) =>
              formatTopicChipLabel(t, match.subjectNode!.title)
            );
            next[row.id] = {
              selected: true,
              subject_id: match.subjectNode.id,
              subject: match.subjectNode.title,
              topic_ids: match.topicNodes.map((t) => t.id),
              topic_labels: labels,
              chapter: labels.join(' | ') || row.chapter || '',
              confidence: match.confidence,
              status: 'idle',
            };
          }
        }
        return next;
      });
      return matchedCount;
    },
    []
  );

  const handleLoadJsonTree = (rawText: string, sourceName: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const flattened = flattenCurriculumJsonTree(parsed);
      if (flattened.length === 0) {
        showToast('هیچ نود معتبری در فایل JSON درخت مباحث یافت نشد', 'error');
        return;
      }
      setUploadedNodes(flattened);
      setTreeSourceLabel(`${sourceName} (${toPersianDigits(flattened.length)} نود)`);
      setJsonPasteOpen(false);
      const matched = runAutoMatchWithNodes(flattened, visibleRows);
      showToast(
        `درخت مباحث بارگذاری شد و ${toPersianDigits(matched)} ردیف به‌صورت خودکار تطبیق داده شد`,
        'success'
      );
    } catch {
      showToast('فرمت JSON نامعتبر است. لطفاً فایل یا متن JSON را بررسی کنید.', 'error');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      handleLoadJsonTree(text, file.name);
    } catch {
      showToast('خطا در خواندن فایل JSON', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleAutoMatchViaServer = async () => {
    if (matchingBusy || visibleRows.length === 0) return;
    if (uploadedNodes.length > 0) {
      const count = runAutoMatchWithNodes(uploadedNodes, visibleRows);
      showToast(`${toPersianDigits(count)} ردیف با درخت JSON تطبیق داده شد`, 'success');
      return;
    }

    setMatchingBusy(true);
    try {
      // Collect unique subject texts and fetch matching curriculum nodes from API
      const uniqueSubjects = Array.from(
        new Set(visibleRows.map((r) => r.subject.trim()).filter(Boolean))
      ).slice(0, 25);

      const discoveredNodesMap = new Map<number, CurriculumNode>();
      for (const subj of uniqueSubjects) {
        try {
          const lessonRes = await API.autocompleteCurriculum({
            q: subj,
            node_types: 'lesson',
            limit: 10,
          });
          for (const n of lessonRes.data?.nodes || []) {
            discoveredNodesMap.set(n.id, n);
            const topicsRes = await API.autocompleteCurriculum({
              subject_id: n.id,
              node_types: 'chapter,subtopic,detail',
              limit: 40,
            });
            for (const tn of topicsRes.data?.nodes || []) {
              discoveredNodesMap.set(tn.id, tn);
            }
          }
        } catch {
          // Continue matching other subjects
        }
      }

      const nodes = Array.from(discoveredNodesMap.values());
      if (nodes.length === 0) {
        showToast(
          'نود استانداردی از سرور یافت نشد؛ می‌توانید فایل JSON درخت مباحث را بارگذاری کنید',
          'info'
        );
        return;
      }

      const count = runAutoMatchWithNodes(nodes, visibleRows);
      showToast(
        `تطبیق خودکار با درخت سرور انجام شد: ${toPersianDigits(count)} ردیف پیشنهاد گرفت`,
        'success'
      );
    } finally {
      setMatchingBusy(false);
    }
  };

  const selectedIds = useMemo(() => {
    return visibleRows
      .filter((r) => {
        const m = mappings[r.id];
        return m && m.selected && m.subject_id && m.subject_id > 0 && m.status !== 'saved';
      })
      .map((r) => r.id);
  }, [visibleRows, mappings]);

  const handleApplyBatch = async () => {
    if (applying || selectedIds.length === 0) return;
    setApplying(true);
    setApplyProgress({ done: 0, total: selectedIds.length });

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < selectedIds.length; i++) {
      const id = selectedIds[i];
      const mapState = mappings[id];
      if (!mapState || !mapState.subject_id) continue;

      setMappings((prev) => ({
        ...prev,
        [id]: { ...prev[id], status: 'saving', errorMessage: undefined },
      }));

      try {
        await API.updateExamResult(id, {
          subject_id: mapState.subject_id,
          topic_ids: mapState.topic_ids,
          subject: mapState.subject,
          chapter: mapState.chapter || null,
        });
        successCount += 1;
        setMappings((prev) => ({
          ...prev,
          [id]: { ...prev[id], status: 'saved', selected: false },
        }));
        setAllRows((prev) =>
          prev.map((row) =>
            row.id === id
              ? {
                  ...row,
                  subject_id: mapState.subject_id,
                  topic_ids: mapState.topic_ids,
                  subject: mapState.subject,
                  chapter: mapState.chapter || null,
                }
              : row
          )
        );
      } catch (err) {
        failCount += 1;
        setMappings((prev) => ({
          ...prev,
          [id]: {
            ...prev[id],
            status: 'error',
            errorMessage: (err as Error)?.message || 'خطا در ذخیره ردیف',
          },
        }));
      }

      setApplyProgress({ done: i + 1, total: selectedIds.length });
    }

    setApplying(false);
    if (successCount > 0) {
      await onStandardized();
    }
    if (failCount === 0) {
      showToast(
        `${toPersianDigits(successCount)} ردیف آزمون با موفقیت به شناسه درس و مبحث استاندارد بازنویسی شد`,
        'success'
      );
    } else {
      showToast(
        `${toPersianDigits(successCount)} ردیف ذخیره شد و ${toPersianDigits(failCount)} ردیف با خطا مواجه شد`,
        'error'
      );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!applying) onClose();
      }}
      title="استانداردسازی داده‌های قبلی آزمون‌ها"
      subtitle="تبدیل نام‌های متنی قدیمی دروس و مباحث به شناسه‌های استاندارد درخت مباحث (subject_id / topic_ids)"
      icon={<Database className="w-5 h-5" />}
      size="xl"
      footer={
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {applyProgress && applying ? (
              <span className="font-bold text-[#445D84] tabular-nums">
                در حال بازنویسی: {toPersianDigits(applyProgress.done)} از{' '}
                {toPersianDigits(applyProgress.total)} ردیف...
              </span>
            ) : (
              <span className="tabular-nums">
                {toPersianDigits(selectedIds.length)} ردیف آماده بازنویسی انتخاب شده است
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 justify-end">
            <ActionButton
              type="button"
              variant="secondary"
              disabled={applying}
              onClick={onClose}
              className="px-4 py-2"
            >
              <span>بستن</span>
            </ActionButton>
            <ActionButton
              type="button"
              loading={applying}
              loadingText="در حال بازنویسی..."
              disabled={selectedIds.length === 0 || applying}
              onClick={handleApplyBatch}
              icon={<CheckCircle2 className="w-4 h-4" />}
              className="px-5 py-2 font-bold"
            >
              <span>
                بازنویسی {toPersianDigits(selectedIds.length)} ردیف انتخاب‌شده
              </span>
            </ActionButton>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Top Toolbar: Curriculum JSON Upload + Server Auto-Match + Filter */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <ActionButton
                type="button"
                variant="secondary"
                disabled={applying}
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="w-4 h-4" />}
                className="px-3 py-1.5 text-xs"
              >
                <span>بارگذاری فایل JSON درخت مباحث</span>
              </ActionButton>
              <ActionButton
                type="button"
                variant="secondary"
                disabled={applying}
                onClick={() => setJsonPasteOpen((prev) => !prev)}
                icon={<FileJson className="w-4 h-4" />}
                className="px-3 py-1.5 text-xs"
              >
                <span>چسباندن متن JSON</span>
              </ActionButton>
              <ActionButton
                type="button"
                disabled={applying || matchingBusy || visibleRows.length === 0}
                loading={matchingBusy}
                loadingText="در حال تطبیق..."
                onClick={handleAutoMatchViaServer}
                icon={<Wand2 className="w-4 h-4" />}
                className="px-3.5 py-1.5 text-xs"
              >
                <span>تطبیق خودکار ردیف‌ها</span>
              </ActionButton>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyUnmapped}
                  onChange={(e) => setOnlyUnmapped(e.target.checked)}
                  className="rounded border-slate-300 text-[#445D84] focus:ring-[#445D84]"
                />
                <span>
                  فقط ردیف‌های بدون شناسه ({toPersianDigits(unmappedCount)})
                </span>
              </label>
              <button
                type="button"
                disabled={loadingRows || applying}
                onClick={loadLegacyRows}
                aria-label="بروزرسانی لیست ردیف‌ها"
                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#445D84] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRows ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {treeSourceLabel && (
            <div className="flex items-center justify-between gap-2 text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3 py-1.5">
              <div className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>درخت مباحث بارگذاری‌شده: {treeSourceLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUploadedNodes([]);
                  setTreeSourceLabel('');
                }}
                className="text-[11px] underline hover:text-emerald-950 cursor-pointer"
              >
                استفاده از درخت سرور
              </button>
            </div>
          )}

          {jsonPasteOpen && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={4}
                dir="ltr"
                value={jsonPasteText}
                onChange={(e) => setJsonPasteText(e.target.value)}
                placeholder='[{"id": 10, "title": "زیست‌شناسی", "node_type": "lesson", "children": [{"id": 101, "title": "دهم، فصل ۱", "node_type": "chapter"}]}]'
                className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs font-mono focus:outline-none focus:border-[#445D84]"
              />
              <div className="flex items-center justify-end gap-2">
                <ActionButton
                  type="button"
                  variant="secondary"
                  onClick={() => setJsonPasteOpen(false)}
                  className="px-3 py-1.5 text-xs"
                >
                  <span>انصراف</span>
                </ActionButton>
                <ActionButton
                  type="button"
                  disabled={!jsonPasteText.trim()}
                  onClick={() => handleLoadJsonTree(jsonPasteText, 'JSON چسبانده‌شده')}
                  className="px-3.5 py-1.5 text-xs"
                >
                  <span>پردازش درخت و تطبیق</span>
                </ActionButton>
              </div>
            </div>
          )}
        </div>

        {/* Rows List */}
        {loadingRows ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#445D84]" />
            <span>در حال بارگذاری ردیف‌های آزمون...</span>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 space-y-2">
            <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              {onlyUnmapped
                ? 'همه ردیف‌های بارگذاری‌شده دارای شناسه استاندارد درس هستند!'
                : 'ردیف آزمونی برای نمایش وجود ندارد.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[430px] overflow-y-auto pl-1">
            {visibleRows.map((row) => {
              const map = mappings[row.id] || {
                selected: false,
                subject_id: row.subject_id ?? null,
                subject: row.subject,
                topic_ids: row.topic_ids || [],
                topic_labels: row.chapter ? [row.chapter] : [],
                chapter: row.chapter || '',
                confidence: 'none' as const,
                status: 'idle' as const,
              };

              return (
                <div
                  key={row.id}
                  className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                    map.status === 'saved'
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : map.status === 'error'
                        ? 'bg-red-50/40 border-red-200'
                        : map.selected
                          ? 'bg-[#445D84]/[0.03] border-[#445D84]/40'
                          : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        disabled={applying || map.status === 'saved' || !map.subject_id}
                        checked={map.selected}
                        onChange={(e) =>
                          setMappings((prev) => ({
                            ...prev,
                            [row.id]: { ...map, selected: e.target.checked },
                          }))
                        }
                        aria-label={`انتخاب ردیف ${row.id} برای بازنویسی`}
                        className="rounded border-slate-300 text-[#445D84] focus:ring-[#445D84]"
                      />
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {row.student_name || `دانش‌آموز #${toPersianDigits(row.student_id)}`}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        ({formatGregorianToJalali(row.exam_date)})
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        قدیمی: <strong className="text-slate-800">{row.subject}</strong>
                        {row.chapter ? ` — ${row.chapter}` : ''}
                      </span>
                    </label>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      {map.status === 'saving' && (
                        <span className="inline-flex items-center gap-1 text-[#445D84] font-semibold">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>در حال ذخیره...</span>
                        </span>
                      )}
                      {map.status === 'saved' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>استاندارد شد</span>
                        </span>
                      )}
                      {map.status === 'error' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 text-red-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{map.errorMessage || 'خطا'}</span>
                        </span>
                      )}
                      {map.status === 'idle' && map.confidence === 'exact' && map.subject_id && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          تطابق دقیق
                        </span>
                      )}
                      {map.status === 'idle' && map.confidence === 'suggested' && map.subject_id && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                          پیشنهاد خودکار
                        </span>
                      )}
                    </div>
                  </div>

                  <CurriculumSubjectPicker
                    compact
                    disabled={applying || map.status === 'saved'}
                    studentId={row.student_id}
                    localNodes={uploadedNodes.length > 0 ? uploadedNodes : undefined}
                    value={{
                      subject_id: map.subject_id,
                      subject: map.subject,
                      topic_ids: map.topic_ids,
                      topic_labels: map.topic_labels,
                      chapter: map.chapter,
                    }}
                    onChange={(nextVal) =>
                      setMappings((prev) => ({
                        ...prev,
                        [row.id]: {
                          ...map,
                          ...nextVal,
                          selected: Boolean(nextVal.subject_id),
                          confidence: 'manual',
                          status: 'idle',
                        },
                      }))
                    }
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
};
