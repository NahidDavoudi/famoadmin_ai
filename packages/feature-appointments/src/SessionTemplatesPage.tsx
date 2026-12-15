import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AccessDeniedCard, ActionButton, Badge, toPersianDigits } from '@famo/ui';
import {
  canManageSessionTemplates,
  useFeatureApi,
  type Student,
  type ToastType,
  type UserRole,
} from '@famo/feature-core';
import {
  SESSION_TEMPLATE_EDIT_WARNING,
  SESSION_TEMPLATE_WEEKDAYS,
  TEMPLATE_ACADEMIC_FIELDS,
  TEMPLATE_GRADES,
  bulkAddStudentsByFilter,
  normalizeSessionClassroomsList,
  normalizeSessionTemplate,
  normalizeSessionTemplatesList,
  normalizeTemplateStudentsList,
  reorderFieldClassrooms,
  serializeTemplateClassroomsPayload,
  type SessionClassroomOption,
  type SessionTemplateClassroomItem,
  type SessionTemplateRecord,
  type SessionTemplateWeekday,
} from './lib/session-templates';

export interface SessionTemplatesPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
  authLoaded?: boolean;
}

interface TemplateDraft {
  id: number | null;
  name: string;
  weekday: SessionTemplateWeekday;
  is_active: boolean;
  student_ids: number[];
  classrooms: SessionTemplateClassroomItem[];
}

function buildEmptyDraft(weekday: SessionTemplateWeekday): TemplateDraft {
  const meta = SESSION_TEMPLATE_WEEKDAYS.find((w) => w.weekday === weekday)!;
  return {
    id: null,
    name: meta.defaultName,
    weekday,
    is_active: true,
    student_ids: [],
    classrooms: [],
  };
}

function isForbiddenError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { status?: number; isForbidden?: boolean; code?: string };
  return rec.isForbidden === true || rec.status === 403 || rec.code === 'FORBIDDEN';
}

export const SessionTemplatesPage: React.FC<SessionTemplatesPageProps> = ({
  showToast,
  userRole,
  authLoaded = true,
}) => {
  const API = useFeatureApi();
  const canManage = authLoaded && canManageSessionTemplates(userRole);

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);

  const [activeWeekday, setActiveWeekday] = useState<SessionTemplateWeekday>(4);
  const [templatesByWeekday, setTemplatesByWeekday] = useState<
    Record<SessionTemplateWeekday, SessionTemplateRecord | null>
  >({ 4: null, 5: null });
  const [drafts, setDrafts] = useState<Record<SessionTemplateWeekday, TemplateDraft>>({
    4: buildEmptyDraft(4),
    5: buildEmptyDraft(5),
  });
  const [dirtyMap, setDirtyMap] = useState<Record<SessionTemplateWeekday, boolean>>({
    4: false,
    5: false,
  });

  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [allClassrooms, setAllClassrooms] = useState<SessionClassroomOption[]>([]);

  // Student picker & bulk-add filters
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedListFilter, setSelectedListFilter] = useState('');
  const [bulkGrade, setBulkGrade] = useState<string>('');
  const [bulkField, setBulkField] = useState<string>('');

  // Classroom column adder state
  const [newColField, setNewColField] = useState<string>('تجربی');
  const [newColClassroomId, setNewColClassroomId] = useState<string>('');

  const loadAll = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setForbidden(false);
    try {
      const [templatesRes, studentsRes, classroomsRes] = await Promise.all([
        API.getSessionTemplates(),
        API.getStudentsList(),
        API.getSessionClassrooms(),
      ]);

      const rawTemplates = normalizeSessionTemplatesList(templatesRes.data);
      const students = normalizeTemplateStudentsList(studentsRes.data);
      const classrooms = normalizeSessionClassroomsList(classroomsRes.data);

      setAllStudents(students);
      setAllClassrooms(classrooms);

      // Hydrate Thursday (4) and Friday (5) template details when present
      const resolvedMap: Record<SessionTemplateWeekday, SessionTemplateRecord | null> = {
        4: null,
        5: null,
      };

      for (const wd of [4, 5] as const) {
        const match = rawTemplates.find((t) => Number(t.weekday) === wd) || null;
        if (match) {
          try {
            const detailRes = await API.getSessionTemplate(match.id);
            if (detailRes.data && typeof detailRes.data === 'object') {
              resolvedMap[wd] = normalizeSessionTemplate(
                detailRes.data as Record<string, unknown>
              );
            } else {
              resolvedMap[wd] = match;
            }
          } catch {
            resolvedMap[wd] = match;
          }
        }
      }

      setTemplatesByWeekday(resolvedMap);
      setDrafts({
        4: resolvedMap[4]
          ? {
              id: resolvedMap[4].id,
              name: resolvedMap[4].name || SESSION_TEMPLATE_WEEKDAYS[0].defaultName,
              weekday: 4,
              is_active: resolvedMap[4].is_active,
              student_ids: resolvedMap[4].student_ids,
              classrooms: resolvedMap[4].classrooms,
            }
          : buildEmptyDraft(4),
        5: resolvedMap[5]
          ? {
              id: resolvedMap[5].id,
              name: resolvedMap[5].name || SESSION_TEMPLATE_WEEKDAYS[1].defaultName,
              weekday: 5,
              is_active: resolvedMap[5].is_active,
              student_ids: resolvedMap[5].student_ids,
              classrooms: resolvedMap[5].classrooms,
            }
          : buildEmptyDraft(5),
      });
      setDirtyMap({ 4: false, 5: false });
    } catch (err) {
      if (isForbiddenError(err)) {
        setForbidden(true);
        showToast('دسترسی ندارید', 'error');
      } else {
        showToast((err as Error).message || 'خطا در بارگذاری الگوهای حضور', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [API, canManage, showToast]);

  useEffect(() => {
    if (authLoaded && canManage) {
      loadAll();
    } else if (authLoaded && !canManage) {
      setLoading(false);
    }
  }, [authLoaded, canManage, loadAll]);

  const activeDraft = drafts[activeWeekday];
  const isDirty = dirtyMap[activeWeekday];

  const updateActiveDraft = (updater: (prev: TemplateDraft) => TemplateDraft) => {
    setDrafts((prev) => ({
      ...prev,
      [activeWeekday]: updater(prev[activeWeekday]),
    }));
    setDirtyMap((prev) => ({ ...prev, [activeWeekday]: true }));
  };

  const studentsById = useMemo(() => {
    const map = new Map<number, Student>();
    for (const s of allStudents) map.set(s.id, s);
    return map;
  }, [allStudents]);

  const classroomsById = useMemo(() => {
    const map = new Map<number, SessionClassroomOption>();
    for (const c of allClassrooms) map.set(c.id, c);
    return map;
  }, [allClassrooms]);

  const activeClassrooms = useMemo(
    () => allClassrooms.filter((c) => c.is_active),
    [allClassrooms]
  );

  const selectedIdSet = useMemo(
    () => new Set<number>(activeDraft.student_ids),
    [activeDraft.student_ids]
  );

  const searchCandidates = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return [];
    return allStudents
      .filter((s) => {
        if (selectedIdSet.has(s.id)) return false;
        const active =
          s.status !== undefined
            ? Number(s.status) !== 0
            : s.is_active !== undefined
              ? Number(s.is_active) !== 0
              : true;
        if (!active) return false;
        return (
          s.name.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          s.national_id.includes(q) ||
          String(s.field || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [allStudents, selectedIdSet, studentSearch]);

  const selectedStudentsList = useMemo(() => {
    const q = selectedListFilter.trim().toLowerCase();
    return activeDraft.student_ids
      .map(
        (id) =>
          studentsById.get(id) || {
            id,
            name: `دانش‌آموز #${toPersianDigits(id)}`,
            phone: '',
            national_id: '',
            grade: 0,
            field: 'عمومی' as const,
          }
      )
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          String(s.field || '').toLowerCase().includes(q) ||
          String(s.grade || '').includes(q)
        );
      });
  }, [activeDraft.student_ids, studentsById, selectedListFilter]);

  const classroomsGroupedByField = useMemo(() => {
    const groups = new Map<string, SessionTemplateClassroomItem[]>();
    for (const item of activeDraft.classrooms) {
      const key = item.field || 'عمومی';
      const arr = groups.get(key) ?? [];
      arr.push(item);
      groups.set(key, arr);
    }
    const ordered: Array<{ field: string; items: SessionTemplateClassroomItem[] }> = [];
    for (const field of TEMPLATE_ACADEMIC_FIELDS) {
      const list = groups.get(field);
      if (list && list.length > 0) {
        ordered.push({
          field,
          items: [...list].sort(
            (a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id
          ),
        });
        groups.delete(field);
      }
    }
    for (const [field, list] of groups.entries()) {
      ordered.push({
        field,
        items: [...list].sort(
          (a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id
        ),
      });
    }
    return ordered;
  }, [activeDraft.classrooms]);

  if (authLoaded && (!canManage || forbidden)) {
    return (
      <AccessDeniedCard description="این بخش فقط برای مدیر سیستم و مدیر داخلی قابل دسترسی است. در صورت نیاز با مدیریت سامانه تماس بگیرید." />
    );
  }

  const handleBulkAddStudents = () => {
    const { nextIds, addedCount } = bulkAddStudentsByFilter(
      activeDraft.student_ids,
      allStudents,
      {
        grade: bulkGrade ? Number(bulkGrade) : '',
        field: bulkField || '',
      }
    );
    if (addedCount === 0) {
      showToast('دانش‌آموز جدیدی با این فیلتر برای افزودن یافت نشد', 'info');
      return;
    }
    updateActiveDraft((prev) => ({
      ...prev,
      student_ids: nextIds,
    }));
    showToast(`${toPersianDigits(addedCount)} دانش‌آموز به الگو اضافه شد`, 'success');
  };

  const handleAddSingleStudent = (studentId: number) => {
    if (selectedIdSet.has(studentId)) return;
    updateActiveDraft((prev) => ({
      ...prev,
      student_ids: [...prev.student_ids, studentId],
    }));
  };

  const handleRemoveStudent = (studentId: number) => {
    updateActiveDraft((prev) => ({
      ...prev,
      student_ids: prev.student_ids.filter((id) => id !== studentId),
    }));
  };

  const handleAddClassroomColumn = () => {
    const classroomId = Number(newColClassroomId);
    if (!classroomId) {
      showToast('لطفاً ابتدا یک کلاس فعال انتخاب کنید', 'warning');
      return;
    }
    const alreadyExists = activeDraft.classrooms.some(
      (c) => c.field === newColField && c.classroom_id === classroomId
    );
    if (alreadyExists) {
      showToast('این کلاس قبلاً در این رشته اضافه شده است', 'warning');
      return;
    }

    const existingInField = activeDraft.classrooms.filter((c) => c.field === newColField);
    const classroomMeta = classroomsById.get(classroomId);

    updateActiveDraft((prev) => ({
      ...prev,
      classrooms: [
        ...prev.classrooms,
        {
          field: newColField,
          classroom_id: classroomId,
          classroom_name: classroomMeta?.name,
          sort_order: existingInField.length + 1,
        },
      ],
    }));
    setNewColClassroomId('');
  };

  const handleRemoveClassroomColumn = (field: string, classroomId: number) => {
    updateActiveDraft((prev) => {
      const filtered = prev.classrooms.filter(
        (c) => !(c.field === field && c.classroom_id === classroomId)
      );
      let counter = 1;
      const reindexed = filtered.map((c) =>
        c.field === field ? { ...c, sort_order: counter++ } : c
      );
      return { ...prev, classrooms: reindexed };
    });
  };

  const handleMoveClassroom = (
    field: string,
    classroomId: number,
    direction: 'up' | 'down'
  ) => {
    updateActiveDraft((prev) => ({
      ...prev,
      classrooms: reorderFieldClassrooms(prev.classrooms, field, classroomId, direction),
    }));
  };

  const handleSaveTemplate = async () => {
    if (saving) return;
    const trimmedName = activeDraft.name.trim();
    if (!trimmedName) {
      showToast('عنوان الگو نمی‌تواند خالی باشد', 'error');
      return;
    }

    setSaving(true);
    try {
      const classroomsPayload = serializeTemplateClassroomsPayload(activeDraft.classrooms);
      let savedData: unknown;

      if (activeDraft.id) {
        const res = await API.updateSessionTemplate(activeDraft.id, {
          name: trimmedName,
          weekday: activeDraft.weekday,
          is_active: activeDraft.is_active,
          student_ids: activeDraft.student_ids,
          classrooms: classroomsPayload,
        });
        savedData = res.data;
      } else {
        const res = await API.createSessionTemplate({
          name: trimmedName,
          weekday: activeDraft.weekday,
          is_active: activeDraft.is_active,
          student_ids: activeDraft.student_ids,
          classrooms: classroomsPayload,
        });
        savedData = res.data;
      }

      if (savedData && typeof savedData === 'object') {
        const normalized = normalizeSessionTemplate(savedData as Record<string, unknown>);
        if (normalized.id > 0) {
          setTemplatesByWeekday((prev) => ({
            ...prev,
            [activeWeekday]: normalized,
          }));
          setDrafts((prev) => ({
            ...prev,
            [activeWeekday]: {
              id: normalized.id,
              name: normalized.name || trimmedName,
              weekday: activeWeekday,
              is_active: normalized.is_active,
              student_ids:
                normalized.student_ids.length > 0 || activeDraft.student_ids.length === 0
                  ? normalized.student_ids
                  : activeDraft.student_ids,
              classrooms:
                normalized.classrooms.length > 0 || activeDraft.classrooms.length === 0
                  ? normalized.classrooms
                  : activeDraft.classrooms,
            },
          }));
        }
      }

      setDirtyMap((prev) => ({ ...prev, [activeWeekday]: false }));
      showToast('الگوی حضور با موفقیت ذخیره شد', 'success');
      if (!activeDraft.id) {
        await loadAll();
      }
    } catch (err) {
      if (isForbiddenError(err)) {
        setForbidden(true);
        showToast('دسترسی ندارید', 'error');
      } else {
        showToast((err as Error).message || 'خطا در ذخیره الگوی حضور', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="page-session-templates" className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#445D84] flex items-center gap-2">
            <CalendarDays className="w-6 h-6" aria-hidden="true" />
            <span>الگوهای حضور</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            تعریف فهرست دانش‌آموزان پیش‌فرض و ستون کلاس‌های رفع اشکال برای جلسه‌های پنجشنبه و جمعه
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <ActionButton
            type="button"
            variant="secondary"
            onClick={loadAll}
            disabled={loading || saving}
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />}
            className="px-3.5 py-2.5"
          >
            بروزرسانی
          </ActionButton>
          <ActionButton
            type="button"
            onClick={handleSaveTemplate}
            loading={saving}
            loadingText="در حال ذخیره..."
            disabled={loading}
            icon={<Save className="w-4 h-4" aria-hidden="true" />}
            className="flex-1 sm:flex-initial px-5 py-2.5"
          >
            {activeDraft.id ? 'ذخیره الگو' : 'ایجاد و ذخیره الگو'}
          </ActionButton>
        </div>
      </div>

      {/* Prominent Warning Banner */}
      <div
        role="note"
        className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 shadow-xs"
      >
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs sm:text-sm leading-relaxed">
          <div className="font-bold">{SESSION_TEMPLATE_EDIT_WARNING}</div>
          <p className="text-amber-800/90 mt-0.5">
            جلسه‌های روزانه‌ای که قبلاً باز شده‌اند از نسخه اسنپ‌شات زمان باز شدن خود استفاده می‌کنند و
            با تغییر این الگو دگرگون نمی‌شوند.
          </p>
        </div>
      </div>

      {/* Thursday / Friday Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs">
        {SESSION_TEMPLATE_WEEKDAYS.map((day) => {
          const isSelected = activeWeekday === day.weekday;
          const exists = Boolean(templatesByWeekday[day.weekday]);
          const dayDraft = drafts[day.weekday];
          return (
            <button
              key={day.weekday}
              type="button"
              onClick={() => setActiveWeekday(day.weekday)}
              className={`flex-1 min-w-[160px] flex items-center justify-between gap-2 px-4 py-3 rounded-xl font-bold text-sm transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#445D84] text-white shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4" aria-hidden="true" />
                <span>الگوی {day.label}</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <span
                  className={`px-2 py-0.5 rounded-lg tabular-nums ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {toPersianDigits(dayDraft.student_ids.length)} شاگرد
                </span>
                {!exists && (
                  <span
                    className={`px-2 py-0.5 rounded-lg ${
                      isSelected ? 'bg-amber-300/30 text-amber-100' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    جدید
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-24 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
            <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
          </div>
        </div>
      ) : (
        <>
          {/* Template Meta Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
            <div className="flex-1">
              <label
                htmlFor="template-name-input"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                نام الگو
              </label>
              <input
                id="template-name-input"
                type="text"
                value={activeDraft.name}
                onChange={(e) =>
                  updateActiveDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-[#445D84]"
              />
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeDraft.is_active}
                  onChange={(e) =>
                    updateActiveDraft((prev) => ({ ...prev, is_active: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#445D84]"
                />
                <span>الگو فعال باشد</span>
              </label>

              {isDirty && (
                <Badge variant="warning" size="sm">
                  تغییرات ذخیره نشده
                </Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Section 1: Students */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#445D84]" aria-hidden="true" />
                  <span>لیست دانش‌آموزان الگو</span>
                </h2>
                <Badge variant="info" size="sm">
                  {toPersianDigits(activeDraft.student_ids.length)} نفر
                </Badge>
              </div>

              {/* Bulk Add by Grade / Field */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="text-xs font-bold text-slate-700">
                  افزودن گروهی بر اساس پایه و رشته
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    aria-label="فیلتر پایه برای افزودن گروهی"
                    value={bulkGrade}
                    onChange={(e) => setBulkGrade(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#445D84]"
                  >
                    <option value="">همه پایه‌ها</option>
                    {TEMPLATE_GRADES.map((g) => (
                      <option key={g} value={String(g)}>
                        پایه {toPersianDigits(g)}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="فیلتر رشته برای افزودن گروهی"
                    value={bulkField}
                    onChange={(e) => setBulkField(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#445D84]"
                  >
                    <option value="">همه رشته‌ها</option>
                    {TEMPLATE_ACADEMIC_FIELDS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>

                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleBulkAddStudents}
                    icon={<UserPlus className="w-3.5 h-3.5" aria-hidden="true" />}
                    className="py-2 px-3 text-xs"
                  >
                    افزودن گروهی
                  </ActionButton>
                </div>
              </div>

              {/* Search & Add Individual Student */}
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    placeholder="جستجو و افزودن تکی دانش‌آموز (نام، موبایل یا کد ملی)..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    className="w-full pr-9 pl-3 py-2.5 border-2 border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#445D84]"
                  />
                </div>

                {studentSearch.trim() !== '' && (
                  <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-52 overflow-y-auto shadow-xs">
                    {searchCandidates.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400 text-center">
                        دانش‌آموز جدیدی مطابق جستجو یافت نشد
                      </div>
                    ) : (
                      searchCandidates.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 truncate">
                              {s.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              پایه {toPersianDigits(s.grade)} • {s.field}
                            </div>
                          </div>
                          <ActionButton
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => handleAddSingleStudent(s.id)}
                            icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                            className="px-2.5 py-1 text-xs shrink-0"
                          >
                            افزودن
                          </ActionButton>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Selected Students List */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    placeholder="فیلتر در بین انتخاب‌شده‌ها..."
                    value={selectedListFilter}
                    onChange={(e) => setSelectedListFilter(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#445D84]"
                  />
                  {activeDraft.student_ids.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveDraft((prev) => ({ ...prev, student_ids: [] }))
                      }
                      className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2 py-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                    >
                      حذف همه
                    </button>
                  )}
                </div>

                {selectedStudentsList.length === 0 ? (
                  <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                    هنوز دانش‌آموزی برای این الگو انتخاب نشده است
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200/80 rounded-xl">
                    {selectedStudentsList.map((student) => (
                      <div
                        key={student.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                            {student.name}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            {student.grade > 0 && (
                              <span>پایه {toPersianDigits(student.grade)}</span>
                            )}
                            {student.field && <span>• {student.field}</span>}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStudent(student.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                          aria-label={`حذف ${student.name} از الگو`}
                          title="حذف از الگو"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Section 2: Classroom Columns Grouped by Field */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <DoorOpen className="w-5 h-5 text-[#445D84]" aria-hidden="true" />
                  <span>ستون کلاس‌ها (به تفکیک رشته)</span>
                </h2>
                <Badge variant="info" size="sm">
                  {toPersianDigits(activeDraft.classrooms.length)} ستون
                </Badge>
              </div>

              {/* Add Classroom Column */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="text-xs font-bold text-slate-700">
                  افزودن ستون کلاس از کلاس‌های رفع اشکال فعال
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    aria-label="انتخاب رشته برای ستون کلاس"
                    value={newColField}
                    onChange={(e) => setNewColField(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#445D84]"
                  >
                    {TEMPLATE_ACADEMIC_FIELDS.map((f) => (
                      <option key={f} value={f}>
                        رشته {f}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="انتخاب کلاس رفع اشکال فعال"
                    value={newColClassroomId}
                    onChange={(e) => setNewColClassroomId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#445D84]"
                  >
                    <option value="">انتخاب کلاس...</option>
                    {activeClassrooms.map((cls) => (
                      <option key={cls.id} value={String(cls.id)}>
                        {cls.name}
                      </option>
                    ))}
                  </select>

                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAddClassroomColumn}
                    disabled={activeClassrooms.length === 0}
                    icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                    className="py-2 px-3 text-xs"
                  >
                    افزودن ستون
                  </ActionButton>
                </div>
                {activeClassrooms.length === 0 && (
                  <p className="text-[11px] text-amber-700">
                    هیچ کلاس رفع اشکال فعالی یافت نشد.
                  </p>
                )}
              </div>

              {/* Grouped Classroom Lists */}
              {classroomsGroupedByField.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                  هنوز ستون کلاسی برای این الگو تعریف نشده است
                </div>
              ) : (
                <div className="space-y-4">
                  {classroomsGroupedByField.map(({ field, items }) => (
                    <div
                      key={field}
                      className="rounded-xl border border-slate-200/80 overflow-hidden"
                    >
                      <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
                        <span className="text-xs font-bold text-[#445D84]">رشته {field}</span>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {toPersianDigits(items.length)} کلاس
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {items.map((item, idx) => {
                          const resolvedName =
                            classroomsById.get(item.classroom_id)?.name ||
                            item.classroom_name ||
                            `کلاس #${toPersianDigits(item.classroom_id)}`;
                          return (
                            <div
                              key={`${field}-${item.classroom_id}`}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                                  {toPersianDigits(idx + 1)}
                                </span>
                                <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                                  {resolvedName}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() =>
                                    handleMoveClassroom(field, item.classroom_id, 'up')
                                  }
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                  title="انتقال به بالا"
                                  aria-label={`انتقال کلاس ${resolvedName} به بالا`}
                                >
                                  <ChevronUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1}
                                  onClick={() =>
                                    handleMoveClassroom(field, item.classroom_id, 'down')
                                  }
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                  title="انتقال به پایین"
                                  aria-label={`انتقال کلاس ${resolvedName} به پایین`}
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveClassroomColumn(field, item.classroom_id)
                                  }
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                                  title="حذف ستون"
                                  aria-label={`حذف کلاس ${resolvedName}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
