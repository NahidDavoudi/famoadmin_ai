import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DoorOpen,
  FileCheck2,
  FileWarning,
  Loader2,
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
import { ActionButton, Badge, ConfirmModal, getFieldClass, Modal, toPersianDigits } from '@famo/ui';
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
      return <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'play':
      return <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'check':
      return <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'x':
      return <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'plus':
    default:
      return <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  }
}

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
  const [unreadyWarningTarget, setUnreadyWarningTarget] = useState<{
    student: SessionStudent;
    classroom: SessionClassroom;
  } | null>(null);
  const [removeStudentTarget, setRemoveStudentTarget] = useState<SessionStudent | null>(null);
  const [removeClassroomTarget, setRemoveClassroomTarget] = useState<SessionClassroom | null>(null);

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

  // Close open cell menu on Escape or outside click
  useEffect(() => {
    if (!openMenuCellKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuCellKey(null);
    };
    const onDocClick = () => setOpenMenuCellKey(null);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
    };
  }, [openMenuCellKey]);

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
      <div className="p-4 sm:p-5 border-b border-slate-200/80 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <DoorOpen className="w-5 h-5 text-primary" aria-hidden="true" />
              <span>جدول ارجاع رفع اشکال</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              تغییرات شاگردان و ستون کلاس‌ها فقط روی جلسه‌ی امروز اعمال می‌شود و الگوهای پایه بدون
              تغییر می‌مانند.
            </p>
          </div>

          {!isSessionClosed && showInlineManagementButtons && (
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAddStudent}
                icon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
                className="px-3 py-2 text-xs"
              >
                افزودن شاگرد به امروز
              </ActionButton>
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={onOpenAddClassroom}
                icon={<DoorOpen className="w-4 h-4" aria-hidden="true" />}
                className="px-3 py-2 text-xs"
              >
                افزودن ستون کلاس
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

        {/* Accessible Status Legend (Icon + Text + Color) */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1">
          <span className="text-slate-500 font-semibold ml-1">راهنمای وضعیت‌ها:</span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border bg-slate-100 text-slate-700 border-slate-300 font-semibold">
            <Clock className="w-3 h-3" aria-hidden="true" />
            <span>ارجاع‌شده</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border bg-blue-50 text-blue-800 border-blue-200 font-semibold">
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>در حال برگزاری (آزمون / رفع اشکال)</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold">
            <Check className="w-3 h-3" aria-hidden="true" />
            <span>تمام‌شده</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border bg-rose-50 text-rose-700 border-rose-200 font-semibold">
            <X className="w-3 h-3" aria-hidden="true" />
            <span>غایب</span>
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
                  className="sticky right-0 z-20 bg-slate-50 px-4 py-3.5 text-xs font-extrabold text-slate-700 min-w-[270px] border-l border-slate-200"
                >
                  دانش‌آموز و وضعیت
                </th>
                <th
                  scope="col"
                  className="px-3 py-3 text-center min-w-[168px] border-l-2 border-slate-200 bg-indigo-50/60"
                >
                  <div className="inline-flex items-center justify-center gap-1 text-xs font-extrabold text-primary">
                    <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>آزمون</span>
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-500">
                    کنترل ورود و خروج
                  </div>
                </th>
                {fieldClassrooms.map((col) => (
                  <th
                    key={`${col.field}-${col.classroom_id}`}
                    scope="col"
                    className="px-3 py-3 text-center min-w-[164px] border-l border-slate-200/70 last:border-l-0"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="flex-1 text-center min-w-0">
                        <div className="text-xs font-extrabold text-slate-800 truncate">
                          {col.name}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-center gap-1">
                          {col.teacher_name ? (
                            <span className="text-[11px] font-medium text-slate-600 truncate max-w-[115px]">
                              {col.teacher_name}
                            </span>
                          ) : (
                            <span className="text-[11px] font-normal text-slate-400">
                              بدون مدرس
                            </span>
                          )}
                          {col.is_guest_teacher && (
                            <Badge variant="warning" size="sm">
                              مهمان
                            </Badge>
                          )}
                          {col.teacher_mode === 'official_substitute' && (
                            <Badge variant="info" size="sm">
                              جایگزین
                            </Badge>
                          )}
                        </div>
                      </div>
                      {!isSessionClosed && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onEditClassroomTeacher && (
                            <button
                              type="button"
                              onClick={() => onEditClassroomTeacher(col)}
                              className="p-1 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 cursor-pointer shrink-0"
                              title={`تعیین یا تغییر مدرس جلسه برای ${col.name}`}
                              aria-label={`تغییر مدرس جلسه برای ${col.name}`}
                            >
                              <UserCog className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setRemoveClassroomTarget(col)}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                            title={`حذف ستون ${col.name} از جلسه‌ی امروز`}
                            aria-label={`حذف ستون ${col.name} از جلسه‌ی امروز`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fieldStudents.map((student) => {
                const isAbsent = student.attendance_status === 'absent';
                const attBusy = busyCellKey === `att-${student.student_id}`;
                const examCellKey = `exam-${student.student_id}`;
                const examCell = getExamCellView(student, { isSessionClosed });
                const isExamBusy = busyCellKey === examCellKey;
                const isExamMenuOpen = openMenuCellKey === examCellKey;

                return (
                  <tr
                    key={student.student_id}
                    data-student-absent={isAbsent ? 'true' : 'false'}
                    className={
                      isAbsent
                        ? 'bg-slate-100/90 text-slate-400'
                        : 'hover:bg-slate-50/50'
                    }
                  >
                    <th
                      scope="row"
                      className={`sticky right-0 z-10 px-4 py-3 text-right font-normal border-l border-slate-200 align-middle ${
                        isAbsent ? 'bg-slate-100' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-sm font-bold truncate ${
                                isAbsent
                                  ? 'text-slate-500 line-through decoration-slate-400/70'
                                  : 'text-slate-800'
                              }`}
                            >
                              {student.name}
                            </span>
                            {student.grade && (
                              <span
                                className={`text-[11px] font-medium ${
                                  isAbsent ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                (پایه {toPersianDigits(student.grade)})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {isAbsent ? (
                              <Badge variant="rose" size="sm">
                                <UserX className="w-3 h-3" aria-hidden="true" />
                                <span>
                                  غایب
                                  {student.absent_at
                                    ? ` • ${formatTimePersian(student.absent_at)}`
                                    : ''}
                                </span>
                              </Badge>
                            ) : student.report_card_ready ? (
                              <Badge variant="success" size="sm">
                                <FileCheck2 className="w-3 h-3" aria-hidden="true" />
                                <span>
                                  کارنامه آماده است
                                  {student.report_card_issued_at
                                    ? ` • ${formatTimePersian(student.report_card_issued_at)}`
                                    : ''}
                                </span>
                              </Badge>
                            ) : (
                              <Badge variant="warning" size="sm">
                                <FileWarning className="w-3 h-3" aria-hidden="true" />
                                <span>کارنامه آماده نیست</span>
                              </Badge>
                            )}
                          </div>
                        </div>

                        {!isSessionClosed && (
                          <div className="flex items-center gap-1 shrink-0">
                            {isAbsent ? (
                              <button
                                type="button"
                                disabled={mutating}
                                onClick={() => void onMarkPresent(student.student_id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                                title={`لغو غیبت و ثبت حضور ${student.name}`}
                                aria-label={`لغو غیبت ${student.name}`}
                              >
                                {attBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>لغو غیبت</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={mutating}
                                onClick={() => void onMarkAbsent(student.student_id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100 text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50"
                                title={`ثبت غیبت برای ${student.name}`}
                                aria-label={`ثبت غیبت ${student.name}`}
                              >
                                {attBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>ثبت غیبت</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={mutating}
                              onClick={() => setRemoveStudentTarget(student)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0 disabled:opacity-50"
                              title={`حذف ${student.name} از جلسه‌ی امروز`}
                              aria-label={`حذف ${student.name} از جلسه‌ی امروز`}
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </th>

                    {/* First Column: Exam Entry / Exit Control */}
                    <td
                      className={`px-2.5 py-2.5 text-center border-l-2 border-slate-200 align-middle relative ${
                        isAbsent ? 'bg-slate-100/70' : 'bg-indigo-50/20'
                      }`}
                    >
                      {examCell.status === 'not_started' ? (
                        <button
                          type="button"
                          disabled={!examCell.canStart || mutating}
                          onClick={() => void onExamStart(student.student_id)}
                          aria-label={`${student.name} — آزمون: ${examCell.ariaLabel}`}
                          className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${examCell.containerClass} ${
                            examCell.canStart ? 'cursor-pointer' : 'cursor-not-allowed'
                          } disabled:opacity-60`}
                        >
                          {isExamBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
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
                            className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${examCell.containerClass}`}
                          >
                            {isExamBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1">
                                  {renderCellIcon(examCell.iconName)}
                                  <span>{examCell.label}</span>
                                </span>
                                {examCell.timeLabel && (
                                  <span className="text-[10px] font-medium opacity-80 tabular-nums">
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
                          className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex flex-col items-center justify-center gap-0.5 ${examCell.containerClass}`}
                        >
                          <span className="inline-flex items-center gap-1">
                            {renderCellIcon(examCell.iconName)}
                            <span>{examCell.label}</span>
                          </span>
                          {examCell.timeLabel && (
                            <span className="text-[10px] font-medium opacity-80 tabular-nums">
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
                          className="px-2.5 py-2.5 text-center border-l border-slate-100 last:border-l-0 align-middle relative"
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
                              className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${cell.containerClass} ${
                                cell.canRefer ? 'cursor-pointer' : 'cursor-not-allowed'
                              } disabled:opacity-60`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <>
                                  {renderCellIcon(cell.iconName)}
                                  <span>{cell.label}</span>
                                  {(() => {
                                    const issue = computeClassroomIssueCount(student, col);
                                    if (!issue || (issue.wrong === 0 && issue.skipped === 0)) return null;
                                    return (
                                      <span
                                        className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold tabular-nums"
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
                                className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${cell.containerClass} cursor-pointer`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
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
                              className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 ${cell.containerClass} ${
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
