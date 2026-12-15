import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  DoorOpen,
  FileCheck2,
  FileWarning,
  Loader2,
  Play,
  Plus,
  Search,
  Trash2,
  UserCog,
  UserMinus,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { ActionButton, Badge, ConfirmModal, getFieldClass, Modal, toPersianDigits } from '@famo/ui';
import {
  extractSessionFields,
  getReferralCellView,
  resolveCellReferral,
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
  onRemoveStudent: (studentId: number) => Promise<void>;
  onRemoveClassroom: (classroomId: number, field: string) => Promise<void>;
  onEditClassroomTeacher?: (classroom: SessionClassroom) => void;
  onOpenAddStudent: () => void;
  onOpenAddClassroom: () => void;
  showInlineManagementButtons?: boolean;
}

function renderCellIcon(iconName: ReferralCellView['iconName']) {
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
  onRemoveStudent,
  onRemoveClassroom,
  onEditClassroomTeacher,
  onOpenAddStudent,
  onOpenAddClassroom,
  showInlineManagementButtons = true,
}) => {
  const [studentFilter, setStudentFilter] = useState('');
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
    return students
      .filter((s) => s.field === activeField)
      .filter((s) => {
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || (s.phone && s.phone.includes(q));
      });
  }, [students, activeField, studentFilter]);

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
              <DoorOpen className="w-5 h-5 text-[#445D84]" aria-hidden="true" />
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
                        ? 'bg-[#445D84] text-white shadow-xs'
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

          <div className="relative w-full md:w-64 shrink-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="جستجوی نام شاگرد در این رشته..."
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
              className={getFieldClass(false, 'pr-9 pl-3 py-2 text-xs')}
            />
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
            <span>در حال رفع اشکال</span>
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
      ) : fieldClassrooms.length === 0 ? (
        <div className="p-10 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <DoorOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-slate-600">
            برای رشته‌ی «{activeField}» هنوز ستون کلاسی اضافه نشده است
          </p>
          {!isSessionClosed && (
            <ActionButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onOpenAddClassroom}
              icon={<DoorOpen className="w-4 h-4" />}
              className="mt-2 px-4 py-2"
            >
              افزودن ستون کلاس
            </ActionButton>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right" aria-label={`جدول ارجاع رشته‌ی ${activeField}`}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th
                  scope="col"
                  className="sticky right-0 z-20 bg-slate-50 px-4 py-3.5 text-xs font-extrabold text-slate-700 min-w-[230px] border-l border-slate-200"
                >
                  دانش‌آموز و وضعیت کارنامه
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
                              className="p-1 rounded-lg text-slate-400 hover:text-[#445D84] hover:bg-[#445D84]/10 cursor-pointer shrink-0"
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
              {fieldStudents.map((student) => (
                <tr key={student.student_id} className="hover:bg-slate-50/50">
                  <th
                    scope="row"
                    className="sticky right-0 z-10 bg-white px-4 py-3 text-right font-normal border-l border-slate-200 align-middle"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-slate-800 truncate">
                            {student.name}
                          </span>
                          {student.grade && (
                            <span className="text-[11px] text-slate-500 font-medium">
                              (پایه {toPersianDigits(student.grade)})
                            </span>
                          )}
                        </div>
                        <div>
                          {student.report_card_ready ? (
                            <Badge variant="success" size="sm">
                              <FileCheck2 className="w-3 h-3" aria-hidden="true" />
                              <span>کارنامه آماده است</span>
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
                        <button
                          type="button"
                          onClick={() => setRemoveStudentTarget(student)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                          title={`حذف ${student.name} از جلسه‌ی امروز`}
                          aria-label={`حذف ${student.name} از جلسه‌ی امروز`}
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </th>

                  {fieldClassrooms.map((col) => {
                    const cellKey = `${student.student_id}-${col.classroom_id}`;
                    const referral = resolveCellReferral(
                      referralsById,
                      student.student_id,
                      col.classroom_id
                    );
                    const cell = getReferralCellView(referral, { isSessionClosed });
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
                              !student.report_card_ready && cell.canRefer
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
                              </>
                            )}
                          </button>
                        ) : cell.status === 'referred' && cell.referral ? (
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
                              className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${cell.containerClass} ${
                                cell.canCancel ? 'cursor-pointer' : 'cursor-default'
                              }`}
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

                            {isMenuOpen && cell.canCancel && (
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
                            className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 ${cell.containerClass}`}
                          >
                            {renderCellIcon(cell.iconName)}
                            <span>{cell.label}</span>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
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
