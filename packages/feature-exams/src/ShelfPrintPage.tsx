import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import {
  useFeatureApi,
  type LernitoAccountOption,
  type LernitoGeneratedPdf,
  type LernitoLinkResponse,
  type LernitoLogoInfo,
  type LernitoPrintResultItem,
  type LernitoShelf,
  type LernitoShelfContent,
  type Student,
  type ToastType,
  type UnlinkedShelfPdfReport,
  type UserRole,
} from '@famo/feature-core';
import {
  ActionButton,
  Badge,
  DataTable,
  JalaliDatePicker,
  PageTabs,
  formatGregorianToJalali,
  formatTehranJalaliDateTime,
  getTodayGregorianIso,
  toPersianDigits,
  useHasOuterTabGroup,
  type Column,
  type PageTabItem,
} from '@famo/ui';
import { StudentMultiPicker } from './components/StudentMultiPicker';
import { formatShelfJalaliDateTime } from './lib/exam-curriculum';
import {
  broadcastShelvesUpdated,
  useLernitoShelfSync,
  useShelvesCacheVersion,
} from './lib/lernito-shelves-store';

export interface ShelfPrintPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
}

type ShelfPrintSubTab = 'queue' | 'history' | 'settings';
type ShelfListFilter = 'all' | 'unassigned' | 'changes';

interface QueueShelfConfig {
  studentIds: number[];
  nameMode: 'generic' | 'per_student';
  displayName: string;
}

const SUB_TABS: readonly PageTabItem<ShelfPrintSubTab>[] = [
  { id: 'queue', label: 'صف چاپ و تخصیص' },
  { id: 'history', label: 'فایل‌های اخیر' },
  { id: 'settings', label: 'لوگو و PDF قدیمی' },
];

const SHELVES_PER_PAGE = 25;

function stripHtmlPreview(html: string): string {
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const textarea = document.createElement('textarea');
  textarea.innerHTML = html;
  return (textarea.value || html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${toPersianDigits(String(bytes))} بایت`;
  if (bytes < 1024 * 1024) return `${toPersianDigits(String(Math.round(bytes / 1024)))} KB`;
  return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} MB`;
}

function gregorianIsoToJalaliLabel(iso: string): string {
  const formatted = formatGregorianToJalali(iso);
  return formatted && formatted !== '-' ? toPersianDigits(formatted) : iso;
}

function kindMeta(kind: 'question' | 'answersheet' | 'zip'): {
  label: string;
  variant: 'primary' | 'warning' | 'neutral';
} {
  if (kind === 'answersheet') return { label: 'پاسخنامه', variant: 'warning' };
  if (kind === 'zip') return { label: 'فایل ZIP', variant: 'neutral' };
  return { label: 'صورت‌سوال', variant: 'primary' };
}

export const ShelfPrintPage: React.FC<ShelfPrintPageProps> = ({ showToast }) => {
  const API = useFeatureApi();
  const hasOuterGroupHeader = useHasOuterTabGroup();
  const cacheVersion = useShelvesCacheVersion();

  const [activeSubTab, setActiveSubTab] = useState<ShelfPrintSubTab>('queue');

  // Accounts & central sync
  const [accounts, setAccounts] = useState<LernitoAccountOption[]>([]);
  const [activeAccount, setActiveAccount] = useState<string>('');
  const shelfSync = useLernitoShelfSync(showToast, activeAccount || null);

  // Students roster (from shared cached endpoint)
  const [students, setStudents] = useState<Student[]>([]);

  // Shelves list (DB-only)
  const [shelves, setShelves] = useState<LernitoShelf[]>([]);
  const [shelvesLoading, setShelvesLoading] = useState(true);
  const [shelfQuery, setShelfQuery] = useState('');
  const [listFilter, setListFilter] = useState<ShelfListFilter>('all');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  // Selection & per-shelf queue configs
  const [selectedShelvesMap, setSelectedShelvesMap] = useState<Record<number, LernitoShelf>>({});
  const [queueConfigs, setQueueConfigs] = useState<Record<number, QueueShelfConfig>>({});
  const [editingNameShelfId, setEditingNameShelfId] = useState<number | null>(null);
  const [savingNameShelfId, setSavingNameShelfId] = useState<number | null>(null);
  const [assigningShelfId, setAssigningShelfId] = useState<number | null>(null);

  // Shared print options
  const [examDateIso, setExamDateIso] = useState<string>(() => getTodayGregorianIso());
  const [durationInput, setDurationInput] = useState<string>('');
  const [includeQuestion, setIncludeQuestion] = useState(true);
  const [includeAnswerSheet, setIncludeAnswerSheet] = useState(true);
  const [wantZip, setWantZip] = useState(false);
  const [assignToStudents, setAssignToStudents] = useState(true);
  const [publishToStudents, setPublishToStudents] = useState(true);
  const [forceRebuild, setForceRebuild] = useState(false);

  // Lazy per-shelf preview
  const [expandedPreviewId, setExpandedPreviewId] = useState<number | null>(null);
  const [previewCache, setPreviewCache] = useState<Record<number, LernitoShelfContent>>({});
  const [previewLoadingId, setPreviewLoadingId] = useState<number | null>(null);
  const [refreshingContentId, setRefreshingContentId] = useState<number | null>(null);

  // Generation & results
  const [validationErrors, setValidationErrors] = useState<Array<{ shelfId: number; message: string }>>([]);
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generatingStepText, setGeneratingStepText] = useState('');
  const [lastResults, setLastResults] = useState<LernitoPrintResultItem[]>([]);
  const [lastZip, setLastZip] = useState<{ artifact_id: string; file_name: string; download_url: string } | null>(null);
  const [generatingLinks, setGeneratingLinks] = useState(false);
  const [lastLinks, setLastLinks] = useState<LernitoLinkResponse['results']>([]);

  // Recent PDFs history
  const [historyPdfs, setHistoryPdfs] = useState<LernitoGeneratedPdf[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyKindFilter, setHistoryKindFilter] = useState<'all' | 'question' | 'answersheet' | 'zip'>('all');

  // Logo & unlinked legacy PDFs
  const [logoInfo, setLogoInfo] = useState<LernitoLogoInfo | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [unlinkedReport, setUnlinkedReport] = useState<UnlinkedShelfPdfReport | null>(null);
  const [unlinkedLoading, setUnlinkedLoading] = useState(false);
  const [attachTargetShelfId, setAttachTargetShelfId] = useState<Record<string, string>>({});
  const [attachingFile, setAttachingFile] = useState<string | null>(null);

  // Load initial accounts, sync status, and student roster
  useEffect(() => {
    let active = true;
    void (async () => {
      if (API.getLernitoAccounts) {
        try {
          const res = await API.getLernitoAccounts();
          if (active && res.data?.accounts?.length) {
            setAccounts(res.data.accounts);
            if (res.data.accounts.length > 1) {
              setActiveAccount('');
            } else {
              setActiveAccount(res.data.default_account || res.data.accounts[0].id);
            }
          }
        } catch {
          // ignore if endpoint unavailable
        }
      }
      if (active) {
        void shelfSync.refreshStatus();
      }
    })();

    void API.getStudentsList()
      .then((res) => {
        if (active) setStudents(res.data || []);
      })
      .catch(() => {
        // non-blocking
      });

    return () => {
      active = false;
    };
  }, [API]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load shelf list from MySQL only (reacts to search, filter, account, pagination, AND cross-tab sync version)
  const loadShelves = useCallback(
    async (signal?: AbortSignal) => {
      setShelvesLoading(true);
      try {
        const res = await API.getLernitoShelves(
          {
            account: activeAccount || undefined,
            q: shelfQuery.trim() || undefined,
            active_only: true,
            unassigned_only: listFilter === 'unassigned' ? true : undefined,
            has_changes: listFilter === 'changes' ? true : undefined,
            page,
            per_page: SHELVES_PER_PAGE,
          },
          signal
        );
        if (signal?.aborted) return;
        const rows = res.data?.shelves || [];
        setShelves(rows);
        const p = res.pagination;
        setHasMore(Boolean(p?.has_more ?? p?.has_next ?? rows.length >= SHELVES_PER_PAGE));
        setTotalPages(typeof p?.total_pages === 'number' ? p.total_pages : null);
        setTotalCount(typeof p?.total === 'number' ? p.total : null);

        // Keep already-selected shelf metadata fresh
        setSelectedShelvesMap((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const row of rows) {
            if (next[row.id]) {
              next[row.id] = row;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      } catch (err) {
        if (!signal?.aborted) {
          showToast((err as Error)?.message || 'خطا در بارگذاری فهرست شلف‌ها', 'error');
        }
      } finally {
        if (!signal?.aborted) setShelvesLoading(false);
      }
    },
    [API, activeAccount, shelfQuery, listFilter, page, showToast]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadShelves(controller.signal);
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [loadShelves, cacheVersion]);

  const loadHistory = useCallback(async () => {
    if (!API.listLernitoGeneratedPdfs) return;
    setHistoryLoading(true);
    try {
      const res = await API.listLernitoGeneratedPdfs({
        kind: historyKindFilter === 'all' ? undefined : historyKindFilter,
        limit: 60,
      });
      setHistoryPdfs(res.data?.pdfs || []);
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در دریافت تاریخچه فایل‌ها', 'error');
    } finally {
      setHistoryLoading(false);
    }
  }, [API, historyKindFilter, showToast]);

  const loadSettingsData = useCallback(async () => {
    if (API.getLernitoLogo) {
      try {
        const res = await API.getLernitoLogo();
        setLogoInfo(res.data);
      } catch {
        // ignore
      }
    }
    if (API.getUnlinkedLernitoArtifacts) {
      setUnlinkedLoading(true);
      try {
        const res = await API.getUnlinkedLernitoArtifacts();
        setUnlinkedReport(res.data);
      } catch {
        setUnlinkedReport(null);
      } finally {
        setUnlinkedLoading(false);
      }
    }
  }, [API]);

  useEffect(() => {
    if (activeSubTab === 'history') {
      void loadHistory();
    } else if (activeSubTab === 'settings') {
      void loadSettingsData();
    }
  }, [activeSubTab, loadHistory, loadSettingsData]);

  const selectedShelves = useMemo(
    () => Object.values(selectedShelvesMap),
    [selectedShelvesMap]
  );

  const toggleSelectShelf = useCallback((shelf: LernitoShelf) => {
    setSelectedShelvesMap((prev) => {
      const next = { ...prev };
      if (next[shelf.id]) {
        delete next[shelf.id];
      } else {
        next[shelf.id] = shelf;
      }
      return next;
    });
    setQueueConfigs((prev) => {
      if (prev[shelf.id]) return prev;
      const preAssigned = (shelf.assigned_students || []).map((s) => s.id);
      return {
        ...prev,
        [shelf.id]: {
          studentIds: preAssigned,
          nameMode: 'per_student',
          displayName: shelf.display_name || '',
        },
      };
    });
    setValidationErrors([]);
  }, []);

  const selectAllVisible = useCallback(() => {
    setSelectedShelvesMap((prev) => {
      const next = { ...prev };
      for (const s of shelves) next[s.id] = s;
      return next;
    });
    setQueueConfigs((prev) => {
      const next = { ...prev };
      for (const s of shelves) {
        if (!next[s.id]) {
          const preAssigned = (s.assigned_students || []).map((st) => st.id);
          next[s.id] = {
            studentIds: preAssigned,
            nameMode: 'per_student',
            displayName: s.display_name || '',
          };
        }
      }
      return next;
    });
  }, [shelves]);

  const clearSelection = useCallback(() => {
    setSelectedShelvesMap({});
    setValidationErrors([]);
    setExpandedPreviewId(null);
  }, []);

  const updateShelfConfig = useCallback((shelfId: number, patch: Partial<QueueShelfConfig>) => {
    setQueueConfigs((prev) => ({
      ...prev,
      [shelfId]: {
        studentIds: prev[shelfId]?.studentIds ?? [],
        nameMode: prev[shelfId]?.nameMode ?? 'per_student',
        displayName: prev[shelfId]?.displayName ?? '',
        ...patch,
      },
    }));
    setValidationErrors((prev) => prev.filter((e) => e.shelfId !== shelfId));
  }, []);

  const handleSaveDisplayName = useCallback(
    async (shelf: LernitoShelf) => {
      if (!API.updateLernitoShelfDisplayName) return;
      const draft = (queueConfigs[shelf.id]?.displayName ?? '').trim();
      setSavingNameShelfId(shelf.id);
      try {
        const res = await API.updateLernitoShelfDisplayName(shelf.id, draft || null);
        const nextDisplay = res.data?.display_name ?? null;
        const nextTitle = res.data?.name || nextDisplay || shelf.original_title || shelf.title;
        setSelectedShelvesMap((prev) =>
          prev[shelf.id] ? { ...prev, [shelf.id]: { ...prev[shelf.id], title: nextTitle, display_name: nextDisplay } } : prev
        );
        setEditingNameShelfId(null);
        broadcastShelvesUpdated();
        showToast('عنوان نمایشی شلف ذخیره شد', 'success');
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در ذخیره عنوان نمایشی', 'error');
      } finally {
        setSavingNameShelfId(null);
      }
    },
    [API, queueConfigs, showToast]
  );

  const handleAssignStudentsOnly = useCallback(
    async (shelf: LernitoShelf) => {
      if (!API.assignLernitoShelfStudents) return;
      const cfg = queueConfigs[shelf.id];
      const studentIds = cfg?.studentIds ?? [];
      if (studentIds.length === 0) {
        showToast('ابتدا حداقل یک دانش‌آموز برای این شلف انتخاب کنید', 'warning');
        return;
      }
      setAssigningShelfId(shelf.id);
      try {
        const res = await API.assignLernitoShelfStudents(shelf.id, {
          student_ids: studentIds,
          display_name: cfg?.displayName?.trim() || null,
          exam_date: examDateIso ? gregorianIsoToJalaliLabel(examDateIso) : null,
        });
        const updated = res.data;
        if (updated) {
          setSelectedShelvesMap((prev) => ({
            ...prev,
            [shelf.id]: {
              ...(prev[shelf.id] ?? shelf),
              title: updated.name || shelf.title,
              original_title: updated.original_name || shelf.original_title,
              display_name: updated.display_name,
              is_assigned: true,
              assigned_students: updated.assigned_students,
            },
          }));
          updateShelfConfig(shelf.id, {
            displayName: updated.display_name || '',
            studentIds: updated.assigned_students.map((st) => st.id),
          });
        }
        broadcastShelvesUpdated();
        showToast(
          updated?.name ? `شلف به نام «${updated.name}» متصل شد` : 'شلف با موفقیت به دانش‌آموز متصل شد',
          'success'
        );
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در اتصال شلف به دانش‌آموز', 'error');
      } finally {
        setAssigningShelfId(null);
      }
    },
    [API, examDateIso, queueConfigs, showToast, updateShelfConfig]
  );

  const togglePreview = useCallback(
    async (shelfId: number) => {
      if (expandedPreviewId === shelfId) {
        setExpandedPreviewId(null);
        return;
      }
      setExpandedPreviewId(shelfId);
      if (previewCache[shelfId] || !API.getLernitoShelfContent) return;
      setPreviewLoadingId(shelfId);
      try {
        const res = await API.getLernitoShelfContent(shelfId);
        setPreviewCache((prev) => ({ ...prev, [shelfId]: res.data }));
        if ((res.data?.fetched_this_call?.questions ?? 0) > 0) {
          broadcastShelvesUpdated();
        }
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در آماده‌سازی سوالات شلف', 'error');
        setExpandedPreviewId(null);
      } finally {
        setPreviewLoadingId(null);
      }
    },
    [API, expandedPreviewId, previewCache, showToast]
  );

  const handleRefreshShelfContent = useCallback(
    async (shelfId: number) => {
      if (!API.refreshLernitoShelfContent) return;
      setRefreshingContentId(shelfId);
      try {
        const res = await API.refreshLernitoShelfContent(shelfId);
        setPreviewCache((prev) => ({ ...prev, [shelfId]: res.data }));
        setExpandedPreviewId(shelfId);
        broadcastShelvesUpdated();
        showToast('محتوای شلف از لرنیتو به‌روزرسانی شد', 'success');
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در به‌روزرسانی محتوای شلف', 'error');
      } finally {
        setRefreshingContentId(null);
      }
    },
    [API, showToast]
  );

  const handleGeneratePdfs = useCallback(async () => {
    if (!API.generateLernitoShelfPdfs || generating) return;

    const types: Array<'question' | 'answersheet'> = [];
    if (includeQuestion) types.push('question');
    if (includeAnswerSheet) types.push('answersheet');
    if (types.length === 0) {
      showToast('حداقل یکی از خروجی‌های «صورت‌سوال» یا «پاسخنامه» را انتخاب کنید', 'warning');
      return;
    }

    const errors: Array<{ shelfId: number; message: string }> = [];
    if (selectedShelves.length === 0) {
      showToast('ابتدا حداقل یک شلف را از لیست انتخاب کنید', 'warning');
      return;
    }

    for (const s of selectedShelves) {
      const cfg = queueConfigs[s.id];
      if (assignToStudents && (!cfg || cfg.studentIds.length === 0)) {
        errors.push({
          shelfId: s.id,
          message: `برای شلف «${s.title}» هنوز شاگردی انتخاب نشده است (یا تیک اتصال خودکار را بردارید).`,
        });
      }
    }

    if (errors.length > 0) {
      setValidationErrors(errors);
      window.setTimeout(() => errorSummaryRef.current?.focus(), 20);
      return;
    }

    setValidationErrors([]);
    setGenerating(true);
    setGeneratingStepText(`آماده‌سازی و ساخت ${toPersianDigits(String(selectedShelves.length))} شلف...`);
    setLastResults([]);
    setLastZip(null);

    try {
      const res = await API.generateLernitoShelfPdfs({
        items: selectedShelves.map((s) => {
          const cfg = queueConfigs[s.id];
          return {
            shelf_id: s.id,
            student_ids: cfg?.studentIds ?? [],
            name_mode: cfg?.nameMode ?? 'per_student',
            display_name: cfg?.displayName?.trim() || null,
          };
        }),
        types,
        duration: durationInput.trim() || undefined,
        exam_date: examDateIso ? gregorianIsoToJalaliLabel(examDateIso) : undefined,
        assign_to_students: assignToStudents,
        publish_to_students: publishToStudents,
        zip: wantZip,
        force: forceRebuild,
      });

      const items = res.data?.results || [];
      setLastResults(items);
      setLastZip(res.data?.zip ?? null);
      broadcastShelvesUpdated();
      const cacheHits = items.filter((r) => r.ok && r.from_cache).length;
      const okCount = res.data?.success_count ?? 0;
      if (okCount > 0) {
        const cacheNote = cacheHits > 0 ? ` (${toPersianDigits(String(cacheHits))} مورد آماده از حافظه)` : '';
        showToast(`${toPersianDigits(String(okCount))} فایل با موفقیت آماده شد${cacheNote}`, 'success');
      } else {
        showToast('هیچ فایلی ساخته نشد', 'error');
      }
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در ساخت فایل PDF', 'error');
    } finally {
      setGenerating(false);
      setGeneratingStepText('');
    }
  }, [
    API,
    assignToStudents,
    durationInput,
    examDateIso,
    forceRebuild,
    generating,
    includeAnswerSheet,
    includeQuestion,
    publishToStudents,
    queueConfigs,
    selectedShelves,
    showToast,
    wantZip,
  ]);

  const handleGenerateLinks = useCallback(async () => {
    if (!API.generateLernitoShelfLinks || generatingLinks || selectedShelves.length === 0) return;
    const types: Array<'question' | 'answersheet'> = [];
    if (includeQuestion) types.push('question');
    if (includeAnswerSheet) types.push('answersheet');
    if (types.length === 0) {
      showToast('حداقل یک نوع خروجی انتخاب کنید', 'warning');
      return;
    }

    setGeneratingLinks(true);
    setLastLinks([]);
    try {
      const res = await API.generateLernitoShelfLinks({
        shelf_ids: selectedShelves.map((s) => s.id),
        types,
        duration: durationInput.trim() || undefined,
        exam_date: examDateIso ? gregorianIsoToJalaliLabel(examDateIso) : undefined,
      });
      setLastLinks(res.data?.results || []);
      showToast(`${toPersianDigits(String(res.data?.success_count ?? 0))} لینک از لرنیتو دریافت شد`, 'success');
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در دریافت لینک لرنیتو', 'error');
    } finally {
      setGeneratingLinks(false);
    }
  }, [API, durationInput, examDateIso, generatingLinks, includeAnswerSheet, includeQuestion, selectedShelves, showToast]);

  const handleLogoUpload = useCallback(
    async (file: File) => {
      if (!API.saveLernitoLogo) return;
      if (file.size > 2 * 1024 * 1024) {
        showToast('حجم لوگو نباید بیشتر از ۲ مگابایت باشد', 'error');
        return;
      }
      setLogoBusy(true);
      try {
        const dataUri = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود'));
          reader.readAsDataURL(file);
        });
        const res = await API.saveLernitoLogo(dataUri);
        setLogoInfo(res.data);
        showToast('لوگوی سربرگ PDF ذخیره شد', 'success');
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در ذخیره لوگو', 'error');
      } finally {
        setLogoBusy(false);
      }
    },
    [API, showToast]
  );

  const handleDeleteLogo = useCallback(async () => {
    if (!API.deleteLernitoLogo) return;
    setLogoBusy(true);
    try {
      const res = await API.deleteLernitoLogo();
      setLogoInfo(res.data);
      showToast('لوگو حذف شد', 'info');
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در حذف لوگو', 'error');
    } finally {
      setLogoBusy(false);
    }
  }, [API, showToast]);

  const handleAttachLegacy = useCallback(
    async (fileName: string) => {
      if (!API.attachLegacyLernitoArtifact) return;
      const shelfId = Number(attachTargetShelfId[fileName] || 0);
      if (!shelfId) {
        showToast('ابتدا شلف مقصد را انتخاب کنید', 'warning');
        return;
      }
      setAttachingFile(fileName);
      try {
        await API.attachLegacyLernitoArtifact({ shelf_id: shelfId, file_name: fileName });
        showToast('فایل PDF به شلف متصل و منتشر شد', 'success');
        broadcastShelvesUpdated();
        await loadSettingsData();
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در اتصال فایل به شلف', 'error');
      } finally {
        setAttachingFile(null);
      }
    },
    [API, attachTargetShelfId, loadSettingsData, showToast]
  );

  const totalSelectedStudents = useMemo(() => {
    const ids = new Set<number>();
    for (const s of selectedShelves) {
      for (const id of queueConfigs[s.id]?.studentIds ?? []) ids.add(id);
    }
    return ids.size;
  }, [selectedShelves, queueConfigs]);

  const resolveDownloadUrl = useCallback(
    (artifactId: string, fallbackUrl?: string, forceDownload = false) => {
      const base = API.getLernitoPdfDownloadUrl
        ? API.getLernitoPdfDownloadUrl(artifactId)
        : fallbackUrl || '#';
      if (!forceDownload || base === '#') return base;
      return `${base}${base.includes('?') ? '&' : '?'}download=1`;
    },
    [API]
  );

  const resultsByShelfId = useMemo(() => {
    const map: Record<number, LernitoPrintResultItem[]> = {};
    for (const item of lastResults) {
      if (!map[item.shelf_id]) map[item.shelf_id] = [];
      map[item.shelf_id].push(item);
    }
    return map;
  }, [lastResults]);

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className={`flex flex-wrap items-center justify-between gap-3 ${hasOuterGroupHeader ? '' : 'bg-white border border-slate-200 rounded-2xl p-4'}`}>
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {!hasOuterGroupHeader && (
            <h1 className="text-lg font-bold text-primary flex items-center gap-2">
              <Printer className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>اتوماسیون لرنیتو</span>
            </h1>
          )}
          {accounts.length > 1 && (
            <div
              role="group"
              aria-label="فیلتر حساب لرنیتو"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveAccount('');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeAccount === '' ? 'bg-white text-primary shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                همه
              </button>
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    setActiveAccount(acc.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeAccount === acc.id ? 'bg-white text-primary shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {shelfSync.isRunning && (
            <Badge variant="primary" size="sm">
              در حال دریافت لیست شلف‌ها...
            </Badge>
          )}
          <ActionButton
            variant="primary"
            size="sm"
            icon={<RefreshCw className={`w-4 h-4 ${shelfSync.isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />}
            loading={shelfSync.triggering}
            disabled={shelfSync.isBusy}
            loadingText="در حال ارسال..."
            onClick={() => void shelfSync.triggerSync(activeAccount || undefined)}
          >
            دریافت از سرور
          </ActionButton>
        </div>
      </div>

      <PageTabs<ShelfPrintSubTab>
        tabs={SUB_TABS}
        active={activeSubTab}
        onChange={setActiveSubTab}
        ariaLabel="زیرتب‌های شلف‌ها و چاپ"
      >
        {/* ─────────────── TAB 1: SPLIT-PANE PRINT & ASSIGN QUEUE ─────────────── */}
        {activeSubTab === 'queue' && (
          <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-4 items-start">
            {/* RIGHT PANE: Sticky Shelf List */}
            <aside
              aria-label="فهرست شلف‌ها"
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs lg:sticky lg:top-4 flex flex-col max-h-[78vh] overflow-hidden"
            >
              <div className="p-3 border-b border-slate-100 space-y-2.5 shrink-0">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={shelfQuery}
                    onChange={(e) => {
                      setShelfQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="جستجو در نام شلف یا شناسه..."
                    aria-label="جستجو در شلف‌ها"
                    className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-primary"
                  />
                </div>

                {/* Filter pills */}
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="فیلتر شلف‌ها">
                  {(
                    [
                      ['all', 'همه'],
                      ['unassigned', 'بدون شاگرد'],
                      ['changes', 'نسخه جدید'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setListFilter(key);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        listFilter === key
                          ? 'bg-primary text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllVisible}
                      className="px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap text-[11px]"
                    >
                      انتخاب همه
                    </button>
                    <button
                      type="button"
                      disabled={selectedShelves.length === 0}
                      onClick={clearSelection}
                      className="px-2 py-1 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer whitespace-nowrap text-[11px]"
                    >
                      پاک کردن
                    </button>
                  </div>
                  <span role="status" aria-atomic="true" className="text-[11px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                    {toPersianDigits(String(selectedShelves.length))} انتخاب
                  </span>
                </div>
              </div>

              {/* Scrollable list */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 min-h-[220px]">
                {shelvesLoading && shelves.length === 0 ? (
                  <div className="space-y-2 p-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                    ))}
                  </div>
                ) : shelves.length === 0 ? (
                  <div className="py-10 px-3 text-center text-xs text-slate-400">
                    شلفی با این فیلتر پیدا نشد.
                  </div>
                ) : (
                  shelves.map((shelf) => {
                    const isSelected = Boolean(selectedShelvesMap[shelf.id]);
                    const assignedCount = shelf.assigned_students?.length ?? 0;
                    const qCount = shelf.effective_question_count ?? shelf.question_count;
                    return (
                      <button
                        key={shelf.id}
                        type="button"
                        onClick={() => toggleSelectShelf(shelf)}
                        aria-pressed={isSelected}
                        className={`w-full text-right rounded-xl border p-2.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
                          isSelected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                            : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded shrink-0 border flex items-center justify-center ${
                            isSelected
                              ? 'border-primary bg-primary text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                          aria-hidden="true"
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-semibold text-slate-800 line-clamp-2 break-words">
                            {shelf.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="text-slate-500 tabular-nums whitespace-nowrap">
                              {toPersianDigits(String(qCount))} سوال
                            </span>
                            {assignedCount > 0 ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 text-emerald-700 px-1.5 py-0.5 whitespace-nowrap">
                                <Users className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                {toPersianDigits(String(assignedCount))}
                              </span>
                            ) : (
                              <span className="rounded bg-slate-100 text-slate-500 px-1.5 py-0.5 whitespace-nowrap">
                                منتسب‌نشده
                              </span>
                            )}
                            {shelf.has_question_pdf && (
                              <span className="rounded bg-sky-50 text-sky-700 px-1.5 py-0.5 whitespace-nowrap">
                                PDF
                              </span>
                            )}
                            {shelf.has_remote_changes && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 text-amber-800 px-1.5 py-0.5 whitespace-nowrap">
                                <TriangleAlert className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                جدید
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Pagination */}
              <div className="px-3 py-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 shrink-0 bg-slate-50/60">
                <button
                  type="button"
                  disabled={page <= 1 || shelvesLoading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  قبلی
                </button>
                <span className="tabular-nums whitespace-nowrap">
                  صفحه {toPersianDigits(String(page))}
                  {totalPages ? ` از ${toPersianDigits(String(totalPages))}` : ''}
                  {totalCount !== null ? ` (${toPersianDigits(String(totalCount))})` : ''}
                </span>
                <button
                  type="button"
                  disabled={!hasMore || shelvesLoading}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-white disabled:opacity-40 cursor-pointer"
                >
                  بعدی
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </aside>

            {/* MAIN PANE: Batch Settings + Queue Cards + Sticky Footer */}
            <div className="space-y-4 min-w-0">
              {/* Shared Print Settings Bar */}
              <section
                aria-label="تنظیمات مشترک چاپ و تخصیص"
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      تاریخ آزمون
                    </label>
                    <JalaliDatePicker value={examDateIso} onChange={setExamDateIso} />
                  </div>
                  <div>
                    <label
                      htmlFor="shelf-print-duration"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      زمان آزمون (اختیاری)
                    </label>
                    <input
                      id="shelf-print-duration"
                      type="text"
                      value={durationInput}
                      onChange={(e) => setDurationInput(e.target.value)}
                      placeholder="خودکار (تعداد سوال + ۲۰)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2 pb-1">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={includeQuestion}
                        onChange={(e) => setIncludeQuestion(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      صورت‌سوال
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={includeAnswerSheet}
                        onChange={(e) => setIncludeAnswerSheet(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      پاسخنامه
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={wantZip}
                        onChange={(e) => setWantZip(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      فایل ZIP
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={forceRebuild}
                        onChange={(e) => setForceRebuild(e.target.checked)}
                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      ساخت مجدد اجباری
                    </label>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <label className="inline-flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={assignToStudents}
                        onChange={(e) => setAssignToStudents(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      اتصال خودکار شلف به شاگرد (برای ثبت نتایج)
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={publishToStudents}
                        onChange={(e) => setPublishToStudents(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      انتشار خودکار صورت‌سوال در پنل شاگرد (از ۲۳:۰۰)
                    </label>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    پاسخنامه هرگز برای شاگرد منتشر نمی‌شود.
                  </span>
                </div>
              </section>

              {/* Validation Error Summary */}
              {validationErrors.length > 0 && (
                <div
                  ref={errorSummaryRef}
                  role="alert"
                  tabIndex={-1}
                  className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-1.5 focus:outline-none focus:ring-2 focus:ring-rose-400"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    لطفاً پیش از ساخت فایل موارد زیر را اصلاح کنید:
                  </div>
                  <ul className="list-disc list-inside space-y-1">
                    {validationErrors.map((err) => (
                      <li key={err.shelfId}>
                        <a href={`#queue-shelf-${err.shelfId}`} className="underline hover:text-rose-950">
                          {err.message}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Empty State vs Selected Shelf Cards */}
              {selectedShelves.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs py-14 px-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                    <Layers className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-800">هنوز شلفی انتخاب نشده است</h2>
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    شلف‌های مورد نظر را از فهرست سمت راست انتخاب کنید تا شاگرد هر آزمون را مشخص کنید،
                    نام تمیز فارسی بگذارید و هم‌زمان PDF بسازید، به شاگرد وصل کنید و در پنل کاربری‌اش منتشر کنید.
                  </p>
                  {shelves.length > 0 && (
                    <div className="pt-2">
                      <ActionButton
                        size="sm"
                        variant="outline"
                        onClick={() => toggleSelectShelf(shelves[0])}
                      >
                        انتخاب آخرین شلف
                      </ActionButton>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pb-2">
                  {selectedShelves.map((shelf) => {
                    const cfg = queueConfigs[shelf.id] ?? {
                      studentIds: [],
                      nameMode: 'generic' as const,
                      displayName: shelf.display_name || '',
                    };
                    const shelfError = validationErrors.find((e) => e.shelfId === shelf.id);
                    const previewData = previewCache[shelf.id];
                    const isPreviewOpen = expandedPreviewId === shelf.id;
                    const shelfResults = resultsByShelfId[shelf.id] || [];
                    const isEditingName = editingNameShelfId === shelf.id;

                    return (
                      <article
                        key={shelf.id}
                        id={`queue-shelf-${shelf.id}`}
                        className={`bg-white rounded-2xl border shadow-xs p-4 space-y-3 transition-colors ${
                          shelfError ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200/80'
                        }`}
                      >
                        {/* Card header */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            {isEditingName ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={cfg.displayName}
                                  onChange={(e) => updateShelfConfig(shelf.id, { displayName: e.target.value })}
                                  placeholder="نام تمیز فارسی برای چاپ و ثبت نتایج..."
                                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-primary focus:outline-none"
                                />
                                <ActionButton
                                  size="xs"
                                  loading={savingNameShelfId === shelf.id}
                                  onClick={() => void handleSaveDisplayName(shelf)}
                                >
                                  ذخیره نام
                                </ActionButton>
                                <ActionButton
                                  size="xs"
                                  variant="ghost"
                                  onClick={() => setEditingNameShelfId(null)}
                                >
                                  انصراف
                                </ActionButton>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-bold text-slate-800 break-words">
                                  {cfg.displayName.trim() || shelf.title}
                                </h3>
                                <button
                                  type="button"
                                  onClick={() => setEditingNameShelfId(shelf.id)}
                                  title="ویرایش عنوان نمایشی فارسی"
                                  aria-label={`ویرایش عنوان نمایشی ${shelf.title}`}
                                  className="p-1 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-100 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              {!(shelf.display_name && (shelf.assigned_students?.length ?? 0) > 0) && (
                                <span dir="auto" className="truncate max-w-xs">
                                  لرنیتو: {shelf.original_title || shelf.title} ·
                                </span>
                              )}
                              <span className="tabular-nums">
                                {toPersianDigits(String(shelf.effective_question_count ?? shelf.question_count))} سوال
                              </span>
                              {shelf.lernito_created_at && (
                                <span>· {formatShelfJalaliDateTime(shelf.lernito_created_at)}</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void togglePreview(shelf.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                            >
                              {previewLoadingId === shelf.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : isPreviewOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>پیش‌نمایش</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleSelectShelf(shelf)}
                              aria-label={`حذف ${shelf.title} از صف`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <X className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Remote changes warning */}
                        {shelf.has_remote_changes && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                            <span className="flex items-center gap-1.5">
                              <TriangleAlert className="w-4 h-4 shrink-0 text-amber-600" aria-hidden="true" />
                              نسخه جدید این شلف در لرنیتو ثبت شده است (سشن‌های قبلی دست‌نخورده مانده‌اند).
                            </span>
                            <ActionButton
                              size="xs"
                              variant="outline"
                              loading={refreshingContentId === shelf.id}
                              onClick={() => void handleRefreshShelfContent(shelf.id)}
                            >
                              دریافت نسخه جدید
                            </ActionButton>
                          </div>
                        )}

                        {/* Student picker + name mode */}
                        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_auto] gap-3 items-start pt-1">
                          <div>
                            <label
                              htmlFor={`student-picker-${shelf.id}`}
                              className="block text-[11px] font-medium text-slate-600 mb-1"
                            >
                              دانش‌آموز(ان) این آزمون
                            </label>
                            <StudentMultiPicker
                              inputId={`student-picker-${shelf.id}`}
                              students={students}
                              selectedIds={cfg.studentIds}
                              shelfHintText={shelf.original_title || shelf.title}
                                onChange={(nextIds) =>
                                  updateShelfConfig(shelf.id, {
                                    studentIds: nextIds,
                                    nameMode: nextIds.length > 0 ? 'per_student' : cfg.nameMode,
                                  })
                                }
                            />
                            {shelfError && (
                              <p className="text-[11px] text-rose-600 mt-1">{shelfError.message}</p>
                            )}
                          </div>

                          {cfg.studentIds.length > 0 && (
                            <div className="xl:pt-5 flex flex-wrap items-center gap-2">
                              {API.assignLernitoShelfStudents && (
                                <ActionButton
                                  size="xs"
                                  variant="secondary"
                                  icon={<Users className="w-3.5 h-3.5" aria-hidden="true" />}
                                  loading={assigningShelfId === shelf.id}
                                  disabled={generating}
                                  loadingText="در حال اتصال..."
                                  onClick={() => void handleAssignStudentsOnly(shelf)}
                                >
                                  اتصال به شاگرد
                                </ActionButton>
                              )}
                              <div
                                role="radiogroup"
                                aria-label="حالت چاپ نام روی PDF"
                                className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px]"
                              >
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={cfg.nameMode === 'generic'}
                                  onClick={() => updateShelfConfig(shelf.id, { nameMode: 'generic' })}
                                  className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
                                    cfg.nameMode === 'generic'
                                      ? 'bg-white text-primary shadow-xs'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  یک فایل عمومی
                                </button>
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={cfg.nameMode === 'per_student'}
                                  onClick={() => updateShelfConfig(shelf.id, { nameMode: 'per_student' })}
                                  className={`px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer ${
                                    cfg.nameMode === 'per_student'
                                      ? 'bg-white text-primary shadow-xs'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  با نام هر شاگرد
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {cfg.studentIds.length > 0 && cfg.nameMode === 'per_student' && (
                          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 text-[11px] text-slate-600 flex items-center gap-1.5 flex-wrap">
                            <FileText className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                            <span className="font-medium text-slate-700">نام فایل خروجی:</span>
                            <span className="font-mono text-[10.5px] text-slate-700" dir="auto">
                              {(students.find((st) => st.id === cfg.studentIds[0])?.name || 'نام شاگرد').trim()} -{' '}
                              {(examDateIso ? gregorianIsoToJalaliLabel(examDateIso) : '').replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0)).replace(/\//g, '-')}
                              .pdf
                            </span>
                            {cfg.studentIds.length > 1 && (
                              <span className="text-[10px] text-slate-500">
                                (+{toPersianDigits(String(cfg.studentIds.length - 1))} شاگرد دیگر)
                              </span>
                            )}
                          </div>
                        )}

                        {/* Inline generated results for this shelf */}
                        {shelfResults.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                            {shelfResults.map((resItem, idx) =>
                              resItem.ok && resItem.artifact_id ? (
                                <a
                                  key={`${resItem.artifact_id}-${idx}`}
                                  href={resolveDownloadUrl(resItem.artifact_id, resItem.download_url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="باز کردن PDF در تب جدید"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate max-w-[240px]">
                                      {resItem.download_file_name || resItem.file_name || `${resItem.type === 'answersheet' ? 'پاسخنامه' : 'صورت‌سوال'}${resItem.student_name ? ` · ${resItem.student_name}` : ''}`}
                                    </span>
                                  {resItem.from_cache && (
                                    <span className="text-[10px] text-emerald-700/80">(کش)</span>
                                  )}
                                  {resItem.published_to_students && (
                                    <span className="rounded bg-emerald-600 text-white px-1.5 py-0.5 text-[10px]">
                                      منتشرشد
                                    </span>
                                  )}
                                </a>
                              ) : (
                                <span
                                  key={`err-${idx}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] text-rose-700"
                                >
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  {resItem.error || 'خطا در ساخت فایل'}
                                </span>
                              )
                            )}
                          </div>
                        )}

                        {/* Lazy question preview drawer */}
                        {isPreviewOpen && (
                          <div className="pt-2.5 border-t border-slate-100 space-y-2">
                            {previewLoadingId === shelf.id ? (
                              <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                در حال بررسی دیتابیس و آماده‌سازی سوالات...
                              </div>
                            ) : previewData ? (
                              <>
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <Badge variant="neutral" size="sm">
                                    سوال موثر: {toPersianDigits(String(previewData.effective_question_count ?? previewData.question_count ?? 0))}
                                  </Badge>
                                  <Badge variant="success" size="sm">
                                    کلید پاسخ: {toPersianDigits(String(previewData.answer_key_count ?? 0))}
                                  </Badge>
                                  <Badge variant={previewData.fetched_this_call?.answers ? 'primary' : 'neutral'} size="sm">
                                    {previewData.fetched_this_call?.answers
                                      ? `دریافت تازه از لرنیتو (${toPersianDigits(String(previewData.fetched_this_call.questions ?? 0))} سوال)`
                                      : 'خوانده‌شده از دیتابیس (بدون تماس با لرنیتو)'}
                                  </Badge>
                                </div>
                                <div dir="ltr" className="max-h-64 overflow-y-auto space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2">
                                  {(previewData.effective_units || []).slice(0, 40).map((unit) => {
                                    const text = stripHtmlPreview(unit.question_html || unit.parent_question_html || '');
                                    return (
                                      <div
                                        key={`${unit.parent_position}-${unit.sub_part_index ?? 's'}`}
                                        className="flex items-start gap-2 rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5 text-xs"
                                      >
                                        <span className="font-bold text-primary tabular-nums w-7 shrink-0">
                                          {toPersianDigits(String(unit.display_number))}
                                        </span>
                                        <span className="text-slate-700 min-w-0 flex-1 line-clamp-2">
                                          {text || '—'}
                                        </span>
                                        {typeof unit.answer_key === 'number' && (
                                          <span className="shrink-0 text-[10px] text-emerald-700 tabular-nums">
                                            کلید {toPersianDigits(String(unit.answer_key + 1))}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            ) : null}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Sticky Bottom Action Bar */}
              {selectedShelves.length > 0 && (
                <div className="sticky bottom-3 z-20 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur shadow-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div role="status" aria-live="polite" className="text-xs text-slate-600 flex items-center gap-2">
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" aria-hidden="true" />
                        <span className="font-medium text-slate-800">{generatingStepText}</span>
                      </>
                    ) : (
                      <span>
                        <strong className="text-slate-900 tabular-nums">{toPersianDigits(String(selectedShelves.length))}</strong> شلف ·{' '}
                        <strong className="text-slate-900 tabular-nums">{toPersianDigits(String(totalSelectedStudents))}</strong> شاگرد
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {lastZip && (
                      <a
                        href={resolveDownloadUrl(lastZip.artifact_id, lastZip.download_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <FileArchive className="w-4 h-4 shrink-0" aria-hidden="true" />
                        دانلود ZIP
                      </a>
                    )}
                    <ActionButton
                      variant="outline"
                      size="sm"
                      icon={<Link2 className="w-4 h-4" aria-hidden="true" />}
                      loading={generatingLinks}
                      disabled={generating}
                      onClick={() => void handleGenerateLinks()}
                    >
                      لینک لرنیتو
                    </ActionButton>
                    <ActionButton
                      variant="primary"
                      size="sm"
                      icon={<Printer className="w-4 h-4" aria-hidden="true" />}
                      loading={generating}
                      disabled={generatingLinks}
                      loadingText="در حال ساخت..."
                      onClick={() => void handleGeneratePdfs()}
                    >
                      ساخت PDF و تخصیص
                    </ActionButton>
                  </div>
                </div>
              )}

              {/* Lernito Native Link Results */}
              {lastLinks.length > 0 && (
                <section className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                  <h3 className="text-xs font-bold text-slate-800">لینک‌های مستقیم لرنیتو</h3>
                  <div className="space-y-1.5">
                    {lastLinks.map((item, idx) => (
                      <div
                        key={`${item.shelf_id}-${item.type}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-slate-700">
                          {item.shelf_title || `#${item.shelf_id}`} · {item.type === 'answersheet' ? 'پاسخنامه' : 'صورت‌سوال'}
                        </span>
                        {item.ok && item.link ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(item.link || '');
                                showToast('لینک کپی شد', 'success');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              کپی
                            </button>
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20"
                            >
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              باز کردن
                            </a>
                          </div>
                        ) : (
                          <span className="text-rose-600">{item.error || 'خطا'}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {/* ─────────────── TAB 2: PERSISTENT RECENT FILES HISTORY ─────────────── */}
        {activeSubTab === 'history' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="فیلتر نوع فایل">
                {(
                  [
                    ['all', 'همه'],
                    ['question', 'صورت‌سوال'],
                    ['answersheet', 'پاسخنامه'],
                    ['zip', 'ZIP'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setHistoryKindFilter(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      historyKindFilter === k
                        ? 'bg-primary text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <ActionButton
                size="xs"
                variant="outline"
                icon={<RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? 'animate-spin' : ''}`} aria-hidden="true" />}
                onClick={() => void loadHistory()}
              >
                بروزرسانی
              </ActionButton>
            </div>

            {historyLoading && historyPdfs.length === 0 ? (
              <div className="p-4 space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : historyPdfs.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2 text-slate-400">
                <FileText className="w-8 h-8 mx-auto opacity-60" aria-hidden="true" />
                <p className="text-xs">هنوز فایلی در تاریخچه ثبت نشده است.</p>
              </div>
            ) : (
              <DataTable<LernitoGeneratedPdf>
                columns={
                  [
                    {
                      key: 'title',
                      header: 'فایل / شلف',
                      priority: 'primary',
                      isMobileTitle: true,
                      cellClassName: 'min-w-0 font-medium text-slate-800 whitespace-normal break-words',
                      cell: (row) => (
                        <div className="space-y-0.5">
                          <div>{row.display_title || row.shelf_display_name || row.shelf_name || row.file_name}</div>
                          {row.student_name && (
                            <div className="text-[11px] text-primary">نسخه شخصی: {row.student_name}</div>
                          )}
                        </div>
                      ),
                    },
                    {
                      key: 'kind',
                      header: 'نوع',
                      priority: 'secondary',
                      cell: (row) => {
                        const meta = kindMeta(row.kind);
                        return (
                          <Badge variant={meta.variant} size="sm">
                            {meta.label}
                          </Badge>
                        );
                      },
                    },
                    {
                      key: 'students',
                      header: 'شاگردان',
                      priority: 'secondary',
                      cell: (row) => {
                        const list = row.linked_students || [];
                        if (list.length === 0) return <span className="text-xs text-slate-400">—</span>;
                        return (
                          <div className="flex flex-wrap gap-1">
                            {list.slice(0, 3).map((st) => (
                              <span
                                key={st.id}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700 whitespace-nowrap"
                              >
                                {st.name}
                              </span>
                            ))}
                            {list.length > 3 && (
                              <span className="text-[10px] text-slate-500">
                                +{toPersianDigits(String(list.length - 3))}
                              </span>
                            )}
                          </div>
                        );
                      },
                    },
                    {
                      key: 'publish',
                      header: 'انتشار',
                      priority: 'desktop-only',
                      mobileVisible: false,
                      cell: (row) =>
                        row.published_to_students ? (
                          <Badge variant="success" size="sm">
                            پنل شاگرد · ۲۳:۰۰
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            داخلی
                          </Badge>
                        ),
                    },
                    {
                      key: 'size',
                      header: 'حجم',
                      priority: 'desktop-only',
                      mobileVisible: false,
                      cellClassName: 'tabular-nums text-xs text-slate-500 whitespace-nowrap',
                      cell: (row) => formatFileSize(row.size_bytes),
                    },
                    {
                      key: 'generated_at',
                      header: 'تاریخ ساخت',
                      priority: 'secondary',
                      cellClassName: 'tabular-nums text-xs text-slate-500 whitespace-nowrap',
                      cell: (row) =>
                        formatTehranJalaliDateTime(row.generated_at, {
                          persianDigits: true,
                          separator: ' · ',
                          fallback: '—',
                        }),
                    },
                  ] satisfies Column<LernitoGeneratedPdf>[]
                }
                data={historyPdfs}
                rowKey={(row) => row.artifact_id}
                ariaLabel="جدول تاریخچه فایل‌های چاپ‌شده"
                actionsHeader="فایل"
                actionsHeaderClassName="w-32 text-center"
                actionsCellClassName="w-32 text-center whitespace-nowrap"
                renderActions={(row) =>
                  row.kind === 'zip' ? (
                    <a
                      href={resolveDownloadUrl(row.artifact_id, row.download_url, true)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/5"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      دانلود
                    </a>
                  ) : (
                    <div className="inline-flex items-center gap-1">
                      <a
                        href={resolveDownloadUrl(row.artifact_id, row.download_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="باز کردن PDF در تب جدید"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        باز کردن
                      </a>
                      <a
                        href={resolveDownloadUrl(row.artifact_id, row.download_url, true)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="دانلود فایل PDF"
                        aria-label={`دانلود ${row.display_title || row.file_name}`}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-primary hover:bg-primary/5"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  )
                }
              />
            )}
          </div>
        )}

        {/* ─────────────── TAB 3: LOGO & LEGACY PDF BACKFILL ─────────────── */}
        {activeSubTab === 'settings' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Logo Card */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-800">لوگوی سربرگ PDF</h2>
              <div className="flex flex-wrap items-center gap-4">
                <div className="w-28 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden">
                  {logoInfo?.hasLogo && logoInfo.dataUri ? (
                    <img
                      src={logoInfo.dataUri}
                      alt="لوگوی سربرگ آزمون"
                      className="max-w-full max-h-full object-contain p-1.5"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-400">بدون لوگو</span>
                  )}
                </div>
                <div className="space-y-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleLogoUpload(file);
                    }}
                  />
                  <div className="flex flex-wrap gap-2">
                    <ActionButton
                      size="sm"
                      variant="outline"
                      icon={<ImagePlus className="w-4 h-4" aria-hidden="true" />}
                      loading={logoBusy}
                      onClick={() => logoInputRef.current?.click()}
                    >
                      {logoInfo?.hasLogo ? 'تغییر لوگو' : 'آپلود لوگو'}
                    </ActionButton>
                    {logoInfo?.hasLogo && (
                      <ActionButton
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 className="w-4 h-4 text-rose-600" aria-hidden="true" />}
                        disabled={logoBusy}
                        onClick={() => void handleDeleteLogo()}
                      >
                        حذف
                      </ActionButton>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    فرمت‌های مجاز: PNG, JPG, WebP, SVG (حداکثر ۲ مگابایت)
                  </p>
                </div>
              </div>
            </section>

            {/* Unlinked legacy PDFs backfill */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-800">اتصال PDFهای قدیمی به شلف</h2>
                <ActionButton size="xs" variant="ghost" onClick={() => void loadSettingsData()}>
                  بررسی مجدد
                </ActionButton>
              </div>
              {unlinkedLoading ? (
                <div className="py-6 text-center text-xs text-slate-400">در حال بررسی...</div>
              ) : !unlinkedReport || unlinkedReport.files.length === 0 ? (
                <div className="py-6 text-center text-xs text-emerald-700 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  همه PDFهای موجود روی سرور متصل هستند.
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {unlinkedReport.files.map((file) => (
                    <div
                      key={file.fileName}
                      className="rounded-xl border border-slate-200 p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800 truncate" dir="auto">
                          {file.fileName}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                          {formatFileSize(file.sizeBytes)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`انتخاب شلف برای ${file.fileName}`}
                          value={attachTargetShelfId[file.fileName] || ''}
                          onChange={(e) =>
                            setAttachTargetShelfId((prev) => ({
                              ...prev,
                              [file.fileName]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[180px] rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="">انتخاب شلف مقصد...</option>
                          {shelves.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                        <ActionButton
                          size="xs"
                          loading={attachingFile === file.fileName}
                          onClick={() => void handleAttachLegacy(file.fileName)}
                        >
                          اتصال و انتشار
                        </ActionButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </PageTabs>
    </div>
  );
};
