import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DoorOpen,
  Loader2,
  MoreVertical,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import { ActionButton, ConfirmModal, getFieldClass, Modal, toPersianDigits } from '@famo/ui';
import {
  extractSessionFields,
  formatTimePersian,
  getExamCellView,
  getReferralCellView,
  resolveCellReferral,
  sortSessionStudents,
  type ExamCellView,
  type ReferralCellView,
  type SessionClassroom,
  type SessionReferral,
  type SessionStudent,
} from '../lib/daily-session';

export interface ReferralMatrixProps {
  students: readonly SessionStudent[];
  classrooms: readonly SessionClassroom[];
  referralsById: Record<number, SessionReferral>;
  isSessionClosed: boolean;
  busyCellKey: string | null;
  mutating: boolean;
  activeField: string;
  onActiveFieldChange: (field: string) => void;
  onRefer: (studentId: number, classroomId: number) => Promise<void>;
  onCancelReferral: (referralId: number, cellKey: string) => Promise<void>;
  onMarkAbsent: (studentId: number) => Promise<void>;
  onMarkPresent: (studentId: number) => Promise<void>;
  onExamStart: (studentId: number) => Promise<void>;
  onExamFinish: (studentId: number) => Promise<void>;
  onExamReset: (studentId: number, target: 'not_started' | 'in_progress') => Promise<void>;
  onRemoveStudent: (studentId: number) => Promise<void>;
  onRemoveClassroom: (classroomId: number, field: string) => Promise<void>;
  onEditClassroomTeacher?: (classroom: SessionClassroom) => void;
  onOpenAddStudent: () => void;
  onOpenAddClassroom: () => void;
  showInlineManagementButtons?: boolean;
}

function renderCellIcon(iconName: ReferralCellView['iconName'] | ExamCellView['iconName']) {
  switch (iconName) {
    case 'clock':
      return <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />;
    case 'play':
      return <Play className="w-3 h-3 shrink-0" aria-hidden="true" />;
    case 'check':
      return <Check className="w-3 h-3 shrink-0" aria-hidden="true" />;
    case 'x':
      return <X className="w-3 h-3 shrink-0" aria-hidden="true" />;
    case 'plus':
    default:
      return <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />;
  }
}

interface FloatingAnchorState {
  key: string;
  rect: DOMRect;
}

interface AnchoredFloatingPanelProps {
  anchorRect: DOMRect;
  width: number;
  align?: 'start' | 'end' | 'center';
  role?: 'menu' | 'dialog';
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Viewport-aware floating panel rendered into document.body so popovers & action menus
 * are never clipped by `overflow-x-auto` table wrappers or sticky columns.
 */
const AnchoredFloatingPanel: React.FC<AnchoredFloatingPanelProps> = ({
  anchorRect,
  width,
  align = 'end',
  role = 'menu',
  ariaLabel,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    top: anchorRect.bottom + 6,
    left: Math.max(8, Math.min(anchorRect.left, (typeof window !== 'undefined' ? window.innerWidth : 1024) - width - 8)),
    width,
    zIndex: 60,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelHeight = panelRef.current?.offsetHeight ?? 140;

    let left = anchorRect.left;
    if (align === 'end') {
      // In RTL, "end" aligns the panel's left edge with the trigger's left edge
      left = anchorRect.left;
    } else if (align === 'start') {
      // In RTL, "start" aligns the panel's right edge with the trigger's right edge
      left = anchorRect.right - width;
    } else {
      left = anchorRect.left + anchorRect.width / 2 - width / 2;
    }
    left = Math.max(8, Math.min(left, vw - width - 8));

    const spaceBelow = vh - anchorRect.bottom - 12;
    const openUp = spaceBelow < panelHeight && anchorRect.top > panelHeight + 12;
    const top = openUp
      ? Math.max(8, anchorRect.top - panelHeight - 6)
      : Math.min(vh - 8, anchorRect.bottom + 6);

    setStyle({
      position: 'fixed',
      top,
      left,
      width,
      zIndex: 60,
    });
  }, [anchorRect, align, width]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={panelRef}
      role={role}
      aria-label={ariaLabel}
      dir="rtl"
      style={style}
      onClick={(e) => e.stopPropagation()}
      className="bg-white rounded-xl border border-slate-200 shadow-xl ring-1 ring-slate-900/5"
    >
      {children}
    </div>,
    document.body
  );
};

export const ReferralMatrix: React.FC<ReferralMatrixProps> = ({
  students,
  classrooms,
  referralsById,
  isSessionClosed,
  busyCellKey,
  mutating,
  activeField,
  onActiveFieldChange,
  onRefer,
  onCancelReferral,
  onMarkAbsent,
  onMarkPresent,
  onExamStart,
  onExamFinish,
  onExamReset,
  onRemoveStudent,
  onRemoveClassroom,
  onEditClassroomTeacher,
  onOpenAddStudent,
  onOpenAddClassroom,
  showInlineManagementButtons = true,
}) => {
  const [studentFilter, setStudentFilter] = useState('');
  const [reportFilter, setReportFilter] = useState<'all' | 'ready' | 'pending' | 'unreferred'>('all');
  const [openMenuCellKey, setOpenMenuCellKey] = useState<string | null>(null);
  const [floatingState, setFloatingState] = useState<FloatingAnchorState | null>(null);
  const [unreadyWarningTarget, setUnreadyWarningTarget] = useState<{
    student: SessionStudent;
    classroom: SessionClassroom;
  } | null>(null);
  const [removeStudentTarget, setRemoveStudentTarget] = useState<SessionStudent | null>(null);
  const [removeClassroomTarget, setRemoveClassroomTarget] = useState<SessionClassroom | null>(null);

  const toggleFloating = useCallback((key: string, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    setOpenMenuCellKey(null);
    setFloatingState((prev) => (prev?.key === key ? null : { key, rect }));
  }, []);

  const closeFloating = useCallback(() => {
    setFloatingState(null);
  }, []);

  const fields = useMemo(
    () => extractSessionFields(students, classrooms),
    [students, classrooms]
  );

  // Keep activeField synced when fields load or change
  useEffect(() => {
    if (fields.length > 0 && !fields.includes(activeField)) {
      onActiveFieldChange(fields[0]);
    }
  }, [fields, activeField, onActiveFieldChange]);

  // Close open cell menu or floating popover on Escape, scroll, resize, or outside click
  useEffect(() => {
    if (!openMenuCellKey && !floatingState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuCellKey(null);
        setFloatingState(null);
      }
    };
    const onDocClick = () => {
      setOpenMenuCellKey(null);
      setFloatingState(null);
    };
    const onViewportChange = () => {
      setFloatingState(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [openMenuCellKey, floatingState]);

  const fieldStudents = useMemo(() => {
    const q = studentFilter.trim().toLowerCase();
    const list = sortSessionStudents(
      students
        .filter((s) => s.field === activeField)
        .filter((s) => {
          if (!q) return true;
          return s.name.toLowerCase().includes(q) || (s.phone && s.phone.includes(q));
        })
        .filter((s) => {
          if (reportFilter === 'ready') return s.report_card_ready;
          if (reportFilter === 'pending') return !s.report_card_ready && s.attendance_status !== 'absent';
          if (reportFilter === 'unreferred') {
            return !Object.values(referralsById).some(
              (r) => r.student_id === s.student_id && r.status !== 'cancelled'
            );
          }
          return true;
        })
    );
    return list;
  }, [students, activeField, studentFilter, reportFilter, referralsById]);

  const readyCount = useMemo(
    () => students.filter((s) => s.field === activeField && s.report_card_ready).length,
    [students, activeField]
  );

  const computeClassroomIssueCount = (
    student: SessionStudent,
    classroom: SessionClassroom
  ): { wrong: number; skipped: number } | null => {
    const alerts = student.subject_alerts || [];
    const lessons = classroom.lessons || [];
    if (alerts.length === 0 || lessons.length === 0) return null;
    const normLessons = lessons.map((l) => l.trim().toLowerCase()).filter(Boolean);
    let wrong = 0;
    let skipped = 0;
    let matched = false;
    for (const a of alerts) {
      const sub = a.subject.trim().toLowerCase();
      if (!sub) continue;
      if (normLessons.some((l) => sub === l || sub.includes(l) || l.includes(sub))) {
        wrong += a.wrong;
        skipped += a.skipped;
        matched = true;
      }
    }
    return matched ? { wrong, skipped } : null;
  };

  // Columns strictly keyed by (field, classroom_id) so a teacher with two classrooms
  // (e.g. Literature & Arabic) always gets two distinct columns.
  const fieldClassrooms = useMemo(() => {
    return classrooms
      .filter((c) => c.field === activeField)
      .sort((a, b) => a.sort_order - b.sort_order || a.classroom_id - b.classroom_id);
  }, [classrooms, activeField]);

  const handleEmptyCellClick = async (
    student: SessionStudent,
    classroom: SessionClassroom
  ) => {
    if (isSessionClosed || mutating) return;
    if (!student.report_card_ready) {
      setUnreadyWarningTarget({ student, classroom });
      return;
    }
    await onRefer(student.student_id, classroom.classroom_id);
  };

  const confirmUnreadyReferral = async () => {
    if (!unreadyWarningTarget) return;
    const { student, classroom } = unreadyWarningTarget;
    setUnreadyWarningTarget(null);
    await onRefer(student.student_id, classroom.classroom_id);
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Header + Session List Management Controls */}
      <div className="p-3 sm:p-4 border-b border-slate-200/80 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-800 flex items-center gap-2">
              <DoorOpen className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>جدول ارجاع رفع اشکال</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              تغییرات فقط روی جلسه‌ی امروز اعمال می‌شود. برای جزئیات کارنامه و زمان آزمون، روی نقطه رنگی کنار نام شاگرد کلیک کنید.
            </p>
          </div>

          {!isSessionClosed && showInlineManagementButtons && (
            <div className="flex flex-wrap items-center gap-1.5">
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAddStudent}
                icon={<UserPlus className="w-3.5 h-3.5" aria-hidden="true" />}
                className="px-2.5 py-1.5 text-xs"
              >
                افزودن شاگرد
              </ActionButton>
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAddClassroom}
                icon={<DoorOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                className="px-2.5 py-1.5 text-xs"
              >
                افزودن کلاس
              </ActionButton>
            </div>
          )}
        </div>

        {/* Field Tabs + Student Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="فیلتر رشته تحصیلی"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0"
          >
            {fields.length === 0 ? (
              <span className="text-xs text-slate-400">هنوز رشته‌ای در جلسه تعریف نشده است</span>
            ) : (
              fields.map((field) => {
                const count = students.filter((s) => s.field === field).length;
                const isSelected = field === activeField;
                return (
                  <button
                    key={field}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    onClick={() => onActiveFieldChange(field)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    <span>{field}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                      }`}
                    >
                      {toPersianDigits(count)}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="فیلتر وضعیت کارنامه"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px]"
            >
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'ready', label: `کارنامه صادرشده (${toPersianDigits(readyCount)})` },
                  { id: 'pending', label: 'در انتظار کارنامه' },
                  { id: 'unreferred', label: 'ارجاع‌نشده' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setReportFilter(chip.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    reportFilter === chip.id
                      ? 'bg-white text-primary shadow-xs'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-56 shrink-0">
              <Search
                className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                placeholder="جستجوی نام شاگرد..."
                value={studentFilter}
                onChange={(e) => setStudentFilter(e.target.value)}
                className={getFieldClass(false, 'pr-9 pl-3 py-2 text-xs')}
              />
            </div>
          </div>
        </div>

        {/* Accessible Status Legend (Dot + Pill indicators) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] pt-0.5 text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-100 shrink-0" aria-hidden="true" />
            <span>کارنامه آماده</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-100 shrink-0" aria-hidden="true" />
            <span>در انتظار کارنامه</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-rose-100 shrink-0" aria-hidden="true" />
            <span>غایب</span>
          </span>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">|</span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border bg-slate-100 text-slate-700 border-slate-300 font-semibold whitespace-nowrap">
            <Clock className="w-3 h-3" aria-hidden="true" />
            <span>ارجاع‌شده</span>
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border bg-blue-50 text-blue-800 border-blue-200 font-semibold whitespace-nowrap">
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>در حال برگزاری</span>
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold whitespace-nowrap">
            <Check className="w-3 h-3" aria-hidden="true" />
            <span>تمام‌شده</span>
          </span>
        </div>
      </div>

      {/* Matrix Table */}
      {fieldStudents.length === 0 ? (
        <div className="p-10 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <UserPlus className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-slate-600">
            {studentFilter
              ? 'شاگردی با این جستجو در این رشته یافت نشد'
              : `در رشته‌ی «${activeField || '—'}» شاگردی در جلسه‌ی امروز ثبت نشده است`}
          </p>
          {!isSessionClosed && !studentFilter && (
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenAddStudent}
              icon={<UserPlus className="w-4 h-4" />}
              className="mt-2 px-4 py-2"
            >
              افزودن شاگرد به جلسه‌ی امروز
            </ActionButton>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          {fieldClassrooms.length === 0 && (
            <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <span>برای رشته‌ی «{activeField}» هنوز ستون کلاس رفع اشکال اضافه نشده است (ستون آزمون فعال است).</span>
              {!isSessionClosed && (
                <ActionButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onOpenAddClassroom}
                  icon={<DoorOpen className="w-3.5 h-3.5" />}
                  className="px-3 py-1.5 text-xs"
                >
                  افزودن ستون کلاس
                </ActionButton>
              )}
            </div>
          )}
          <table className="w-full border-collapse text-right" aria-label={`جدول ارجاع رشته‌ی ${activeField}`}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th
                  scope="col"
                  className="sticky right-0 z-20 bg-slate-50 px-2.5 py-2.5 text-[11px] font-extrabold text-slate-700 min-w-[165px] max-w-[220px] border-l border-slate-200"
                >
                  دانش‌آموز
                </th>
                <th
                  scope="col"
                  className="px-1.5 py-2 text-center min-w-[96px] border-l-2 border-slate-200 bg-indigo-50/60"
                >
                  <div className="inline-flex items-center justify-center gap-1 text-[11px] font-extrabold text-primary whitespace-nowrap">
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>آزمون</span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-slate-500 whitespace-nowrap">
                    کنترل ورود و خروج
                  </div>
                </th>
                {fieldClassrooms.map((col) => {
                  const menuKey = `col-menu-${col.field}-${col.classroom_id}`;
                  const isColMenuOpen = floatingState?.key === menuKey;
                  const teacherSubtitle = col.teacher_name
                    ? `مدرس: ${col.teacher_name}${col.is_guest_teacher ? ' (مهمان)' : col.teacher_mode === 'official_substitute' ? ' (جایگزین)' : ''}`
                    : 'بدون مدرس';
                  return (
                    <th
                      key={`${col.field}-${col.classroom_id}`}
                      scope="col"
                      title={`${col.name} — ${teacherSubtitle}`}
                      className="px-1.5 py-2 text-center min-w-[90px] border-l border-slate-200/70 last:border-l-0"
                    >
                      <div className="flex items-center justify-center gap-0.5 min-w-0">
                        <div className="min-w-0 flex-1 text-center">
                          <div className="text-[11px] font-extrabold text-slate-800 truncate">
                            {col.name}
                          </div>
                          {(col.is_guest_teacher || col.teacher_mode === 'official_substitute') && (
                            <span
                              className={`mt-0.5 inline-block rounded px-1 py-0 text-[9px] font-bold leading-tight ${
                                col.is_guest_teacher
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-sky-100 text-sky-800'
                              }`}
                            >
                              {col.is_guest_teacher ? 'مهمان' : 'جایگزین'}
                            </span>
                          )}
                        </div>
                        {!isSessionClosed && (
                          <button
                            type="button"
                            aria-expanded={isColMenuOpen}
                            aria-haspopup="menu"
                            aria-label={`عملیات کلاس ${col.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFloating(menuKey, e.currentTarget);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fieldStudents.map((student) => {
                const isAbsent = student.attendance_status === 'absent';
                const attBusy = busyCellKey === `att-${student.student_id}`;
                const statusKey = `status-${student.student_id}`;
                const studentMenuKey = `student-menu-${student.student_id}`;
                const isStatusOpen = floatingState?.key === statusKey;
                const isStudentMenuOpen = floatingState?.key === studentMenuKey;
                const examCellKey = `exam-${student.student_id}`;
                const examCell = getExamCellView(student, { isSessionClosed });
                const isExamBusy = busyCellKey === examCellKey;
                const isExamMenuOpen = openMenuCellKey === examCellKey;
                const dotColorClass = isAbsent
                  ? 'bg-rose-500 ring-rose-100 hover:ring-rose-200'
                  : student.report_card_ready
                    ? 'bg-emerald-500 ring-emerald-100 hover:ring-emerald-200'
                    : 'bg-amber-500 ring-amber-100 hover:ring-amber-200';
                const dotLabel = isAbsent
                  ? `غایب — مشاهده جزئیات ${student.name}`
                  : student.report_card_ready
                    ? `کارنامه آماده است — مشاهده جزئیات ${student.name}`
                    : `کارنامه آماده نیست — مشاهده جزئیات ${student.name}`;

                return (
                  <tr
                    key={student.student_id}
                    data-student-absent={isAbsent ? 'true' : 'false'}
                    className={
                      isAbsent
                        ? 'bg-slate-100/90 text-slate-400'
                        : 'hover:bg-slate-50/60'
                    }
                  >
                    <th
                      scope="row"
                      className={`sticky right-0 z-10 px-2.5 py-1.5 text-right font-normal border-l border-slate-200 align-middle ${
                        isAbsent ? 'bg-slate-100' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            aria-label={dotLabel}
                            aria-expanded={isStatusOpen}
                            aria-haspopup="dialog"
                            title={dotLabel}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFloating(statusKey, e.currentTarget);
                            }}
                            className="p-1.5 -m-1 rounded-full shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            <span
                              className={`block w-2.5 h-2.5 rounded-full ring-2 transition-transform hover:scale-125 ${dotColorClass}`}
                              aria-hidden="true"
                            />
                          </button>
                          <div className="min-w-0 flex items-baseline gap-1">
                            <span
                              className={`text-xs font-bold truncate ${
                                isAbsent
                                  ? 'text-slate-500 line-through decoration-slate-400/70'
                                  : 'text-slate-800'
                              }`}
                            >
                              {student.name}
                            </span>
                            {student.grade && (
                              <span
                                className={`text-[10px] font-medium shrink-0 tabular-nums ${
                                  isAbsent ? 'text-slate-400' : 'text-slate-400'
                                }`}
                              >
                                {toPersianDigits(student.grade)}
                              </span>
                            )}
                          </div>
                        </div>

                        {!isSessionClosed && (
                          <button
                            type="button"
                            disabled={mutating}
                            aria-expanded={isStudentMenuOpen}
                            aria-haspopup="menu"
                            aria-label={`عملیات شاگرد ${student.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFloating(studentMenuKey, e.currentTarget);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                          >
                            {attBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
                            ) : (
                              <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    </th>

                    {/* First Column: Exam Entry / Exit Control */}
                    <td
                      className={`px-1.5 py-1.5 text-center border-l-2 border-slate-200 align-middle relative ${
                        isAbsent ? 'bg-slate-100/70' : 'bg-indigo-50/20'
                      }`}
                    >
                      {examCell.status === 'not_started' ? (
                        <button
                          type="button"
                          disabled={!examCell.canStart || mutating}
                          onClick={() => void onExamStart(student.student_id)}
                          aria-label={`${student.name} — آزمون: ${examCell.ariaLabel}`}
                          className={`w-full min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${examCell.containerClass} ${
                            examCell.canStart ? 'cursor-pointer' : 'cursor-not-allowed'
                          } disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50`}
                        >
                          {isExamBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <>
                              {renderCellIcon(examCell.iconName)}
                              <span>{examCell.label}</span>
                            </>
                          )}
                        </button>
                      ) : (examCell.status === 'in_progress' || examCell.status === 'completed') &&
                        examCell.interactive ? (
                        <div className="relative" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={mutating}
                            aria-expanded={isExamMenuOpen}
                            aria-haspopup="menu"
                            aria-label={`${student.name} — آزمون: ${examCell.ariaLabel}`}
                            onClick={() =>
                              setOpenMenuCellKey((prev) =>
                                prev === examCellKey ? null : examCellKey
                              )
                            }
                            className={`w-full min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-bold inline-flex flex-col items-center justify-center leading-tight transition-colors cursor-pointer ${examCell.containerClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50`}
                          >
                            {isExamBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                  {renderCellIcon(examCell.iconName)}
                                  <span>{examCell.label}</span>
                                </span>
                                {examCell.timeLabel && (
                                  <span className="text-[9px] font-medium opacity-80 tabular-nums whitespace-nowrap">
                                    {examCell.timeLabel}
                                  </span>
                                )}
                              </>
                            )}
                          </button>

                          {isExamMenuOpen && (
                            <div
                              role="menu"
                              className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-30 w-44 bg-white rounded-xl border border-slate-200 shadow-lg p-1.5 space-y-1"
                            >
                              {examCell.canFinish && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuCellKey(null);
                                    void onExamFinish(student.student_id);
                                  }}
                                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer transition-colors"
                                >
                                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                  <span>ثبت خروج (اتمام آزمون)</span>
                                </button>
                              )}
                              {examCell.canResetToInProgress && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuCellKey(null);
                                    void onExamReset(student.student_id, 'in_progress');
                                  }}
                                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer transition-colors"
                                >
                                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                                  <span>بازگشت به در حال آزمون</span>
                                </button>
                              )}
                              {examCell.canResetToNotStarted && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuCellKey(null);
                                    void onExamReset(student.student_id, 'not_started');
                                  }}
                                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                                >
                                  <XCircle className="w-4 h-4" aria-hidden="true" />
                                  <span>لغو ورود به آزمون</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          aria-label={`${student.name} — آزمون: ${examCell.ariaLabel}`}
                          className={`w-full min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-bold inline-flex flex-col items-center justify-center leading-tight ${examCell.containerClass}`}
                        >
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            {renderCellIcon(examCell.iconName)}
                            <span>{examCell.label}</span>
                          </span>
                          {examCell.timeLabel && (
                            <span className="text-[9px] font-medium opacity-80 tabular-nums whitespace-nowrap">
                              {examCell.timeLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {fieldClassrooms.map((col) => {
                      const cellKey = `${student.student_id}-${col.classroom_id}`;
                      const referral = resolveCellReferral(
                        referralsById,
                        student.student_id,
                        col.classroom_id
                      );
                      const cell = getReferralCellView(referral, {
                        isSessionClosed,
                        isStudentAbsent: isAbsent,
                      });
                      const isBusy = busyCellKey === cellKey;
                      const isMenuOpen = openMenuCellKey === cellKey;

                      return (
                        <td
                          key={cellKey}
                          className="px-1.5 py-1.5 text-center border-l border-slate-100 last:border-l-0 align-middle relative"
                        >
                          {cell.status === 'empty' ? (
                            <button
                              type="button"
                              disabled={!cell.canRefer || mutating}
                              onClick={() => void handleEmptyCellClick(student, col)}
                              aria-label={`${student.name} — ${col.name}: ${cell.ariaLabel}`}
                              title={
                                isAbsent
                                  ? 'شاگرد غایب است'
                                  : !student.report_card_ready && cell.canRefer
                                    ? 'کارنامه هنوز آماده نیست (کلیک برای ارجاع با هشدار)'
                                    : cell.ariaLabel
                              }
                              className={`w-full min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${cell.containerClass} ${
                                cell.canRefer ? 'cursor-pointer' : 'cursor-not-allowed'
                              } disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <>
                                  {renderCellIcon(cell.iconName)}
                                  <span>{cell.label}</span>
                                  {(() => {
                                    const issue = computeClassroomIssueCount(student, col);
                                    if (!issue || (issue.wrong === 0 && issue.skipped === 0)) return null;
                                    return (
                                      <span
                                        className="px-1 py-0 rounded bg-amber-100 text-amber-800 text-[9px] font-bold tabular-nums"
                                        title={`${toPersianDigits(issue.wrong)} غلط، ${toPersianDigits(issue.skipped)} نزده`}
                                      >
                                        {toPersianDigits(issue.wrong + issue.skipped)}
                                      </span>
                                    );
                                  })()}
                                </>
                              )}
                            </button>
                          ) : cell.status === 'referred' && cell.referral && cell.canCancel ? (
                            <div
                              className="relative"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={!cell.canCancel || mutating}
                                aria-expanded={isMenuOpen}
                                aria-haspopup="menu"
                                aria-label={`${student.name} — ${col.name}: ${cell.ariaLabel}`}
                                onClick={() =>
                                  setOpenMenuCellKey((prev) => (prev === cellKey ? null : cellKey))
                                }
                                className={`w-full min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${cell.containerClass} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <>
                                    {renderCellIcon(cell.iconName)}
                                    <span>{cell.label}</span>
                                  </>
                                )}
                              </button>

                              {isMenuOpen && (
                                <div
                                  role="menu"
                                  className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-30 w-36 bg-white rounded-xl border border-slate-200 shadow-lg p-1.5"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuCellKey(null);
                                      void onCancelReferral(cell.referral!.id, cellKey);
                                    }}
                                    className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                                  >
                                    <XCircle className="w-4 h-4" aria-hidden="true" />
                                    <span>لغو ارجاع</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div
                              aria-label={`${student.name} — ${col.name}: ${cell.ariaLabel}`}
                              className={`w-full min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap ${cell.containerClass} ${
                                isAbsent ? 'opacity-65' : ''
                              }`}
                            >
                              {renderCellIcon(cell.iconName)}
                              <span>{cell.label}</span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Floating Popovers & Kebab Action Menus (rendered in portal to avoid table clipping) */}
      {floatingState && (() => {
        if (floatingState.key.startsWith('status-')) {
          const id = Number(floatingState.key.slice('status-'.length));
          const student = fieldStudents.find((s) => s.student_id === id);
          if (!student) return null;
          const isAbsent = student.attendance_status === 'absent';
          return (
            <AnchoredFloatingPanel
              anchorRect={floatingState.rect}
              width={256}
              align="start"
              role="dialog"
              ariaLabel={`جزئیات وضعیت ${student.name}`}
            >
              <div className="p-3 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-800 truncate">{student.name}</div>
                    {student.grade && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        پایه {toPersianDigits(student.grade)} • {student.field}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={closeFloating}
                    aria-label="بستن جزئیات"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <dl className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">حضور امروز:</dt>
                    <dd className={`font-bold ${isAbsent ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {isAbsent
                        ? `غایب${student.absent_at ? ` (${formatTimePersian(student.absent_at)})` : ''}`
                        : 'حاضر'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">کارنامه:</dt>
                    <dd
                      className={`font-bold tabular-nums ${
                        student.report_card_ready ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {student.report_card_ready
                        ? `آماده${student.report_card_issued_at ? ` (${formatTimePersian(student.report_card_issued_at)})` : ''}`
                        : 'آماده نیست'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">شروع آزمون:</dt>
                    <dd className="font-bold text-slate-700 tabular-nums">
                      {student.exam_started_at ? formatTimePersian(student.exam_started_at) : 'ثبت نشده'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">پایان آزمون:</dt>
                    <dd className="font-bold text-slate-700 tabular-nums">
                      {student.exam_ended_at
                        ? formatTimePersian(student.exam_ended_at)
                        : student.exam_started_at
                          ? 'در حال آزمون'
                          : 'ثبت نشده'}
                    </dd>
                  </div>
                </dl>

                {student.exam_sessions_today && student.exam_sessions_today.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="text-[10px] font-bold text-slate-500">آزمون‌های ثبت‌شده امروز:</div>
                    {student.exam_sessions_today.map((es) => (
                      <div
                        key={es.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1 text-[10px]"
                      >
                        <span className="font-semibold text-slate-700 truncate">{es.shelf_name}</span>
                        <span
                          className={`shrink-0 font-bold ${
                            es.answer_sheet_status === 'applied'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {es.answer_sheet_status === 'applied' ? 'صادرشده' : 'در انتظار'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </AnchoredFloatingPanel>
          );
        }

        if (floatingState.key.startsWith('student-menu-')) {
          const id = Number(floatingState.key.slice('student-menu-'.length));
          const student = fieldStudents.find((s) => s.student_id === id);
          if (!student) return null;
          const isAbsent = student.attendance_status === 'absent';
          return (
            <AnchoredFloatingPanel
              anchorRect={floatingState.rect}
              width={176}
              align="end"
              role="menu"
              ariaLabel={`عملیات ${student.name}`}
            >
              <div className="p-1.5 space-y-0.5">
                {isAbsent ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeFloating();
                      void onMarkPresent(student.student_id);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer transition-colors"
                  >
                    <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>لغو غیبت</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeFloating();
                      void onMarkAbsent(student.student_id);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-amber-800 hover:bg-amber-50 cursor-pointer transition-colors"
                  >
                    <UserX className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>ثبت غیبت</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFloating();
                    setRemoveStudentTarget(student);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                >
                  <UserMinus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>حذف از جلسه‌ی امروز</span>
                </button>
              </div>
            </AnchoredFloatingPanel>
          );
        }

        if (floatingState.key.startsWith('col-menu-')) {
          const col = fieldClassrooms.find(
            (c) => `col-menu-${c.field}-${c.classroom_id}` === floatingState.key
          );
          if (!col) return null;
          return (
            <AnchoredFloatingPanel
              anchorRect={floatingState.rect}
              width={188}
              align="center"
              role="menu"
              ariaLabel={`عملیات کلاس ${col.name}`}
            >
              <div className="p-1.5 space-y-0.5">
                <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1">
                  <div className="text-[11px] font-extrabold text-slate-800 truncate">{col.name}</div>
                  <div className="text-[10px] text-slate-500 truncate mt-0.5">
                    {col.teacher_name ? `مدرس: ${col.teacher_name}` : 'بدون مدرس'}
                  </div>
                </div>
                {onEditClassroomTeacher && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeFloating();
                      onEditClassroomTeacher(col);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
                  >
                    <UserCog className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>تغییر مدرس جلسه</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeFloating();
                    setRemoveClassroomTarget(col);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>حذف ستون کلاس</span>
                </button>
              </div>
            </AnchoredFloatingPanel>
          );
        }

        return null;
      })()}

      {/* Non-blocking Warning Modal When Report Card Is Not Ready */}
      <Modal
        isOpen={Boolean(unreadyWarningTarget)}
        onClose={() => setUnreadyWarningTarget(null)}
        title="هشدار آماده نبودن کارنامه"
        subtitle={
          unreadyWarningTarget
            ? `${unreadyWarningTarget.student.name} ← ${unreadyWarningTarget.classroom.name}`
            : undefined
        }
        icon={<AlertTriangle className="w-5 h-5" />}
        size="sm"
        footer={
          <div className="flex items-center gap-2.5">
            <ActionButton
              type="button"
              variant="primary"
              onClick={() => void confirmUnreadyReferral()}
              className="flex-1 py-2.5 px-4"
            >
              ثبت ارجاع
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              onClick={() => setUnreadyWarningTarget(null)}
              className="py-2.5 px-4"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <div
          role="alert"
          className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm leading-relaxed"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <div className="font-bold">کارنامه هنوز آماده نیست</div>
            <p className="text-amber-800/90 mt-1">
              کارنامه‌ی <strong>{unreadyWarningTarget?.student.name}</strong> هنوز ثبت یا آماده
              نشده است. در صورت نیاز همچنان می‌توانید شاگرد را به کلاس{' '}
              <strong>{unreadyWarningTarget?.classroom.name}</strong> ارجاع دهید.
            </p>
          </div>
        </div>
      </Modal>

      {/* Confirm Soft-Remove Student */}
      <ConfirmModal
        isOpen={Boolean(removeStudentTarget)}
        title="حذف شاگرد از جلسه‌ی امروز"
        message={`آیا «${removeStudentTarget?.name || ''}» از فهرست جلسه‌ی امروز حذف شود؟ این تغییر فقط روی جلسه‌ی امروز است و الگوی پایه دست‌نخورده باقی می‌ماند.`}
        confirmText="حذف از جلسه‌ی امروز"
        variant="warning"
        onConfirm={() => {
          if (!removeStudentTarget) return;
          const id = removeStudentTarget.student_id;
          setRemoveStudentTarget(null);
          void onRemoveStudent(id);
        }}
        onCancel={() => setRemoveStudentTarget(null)}
      />

      {/* Confirm Remove Classroom Column */}
      <ConfirmModal
        isOpen={Boolean(removeClassroomTarget)}
        title="حذف ستون کلاس از جلسه‌ی امروز"
        message={`آیا ستون کلاس «${removeClassroomTarget?.name || ''}» از رشته‌ی «${removeClassroomTarget?.field || ''}» در جلسه‌ی امروز حذف شود؟ الگوی پایه بدون تغییر می‌ماند.`}
        confirmText="حذف ستون"
        variant="warning"
        onConfirm={() => {
          if (!removeClassroomTarget) return;
          const target = removeClassroomTarget;
          setRemoveClassroomTarget(null);
          void onRemoveClassroom(target.classroom_id, target.field);
        }}
        onCancel={() => setRemoveClassroomTarget(null)}
      />
    </section>
  );
};
