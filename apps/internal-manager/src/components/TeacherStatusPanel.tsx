import React, { useMemo, useState } from 'react';
import {
  Clock,
  PenLine,
  QrCode,
  UserCheck,
  Users,
  Plus,
} from 'lucide-react';
import { ActionButton, Badge, getFieldClass, Modal, toPersianDigits } from '@famo/ui';
import {
  formatTimePersian,
  type CatalogInstructor,
  type TeacherRosterItem,
} from '../lib/daily-session';

export interface ManualCheckinRequest {
  is_guest: boolean;
  instructor_id?: number;
  guest_teacher_name?: string;
  classroom_id?: number;
  reason?: string;
}

export interface TeacherStatusPanelProps {
  roster: readonly TeacherRosterItem[];
  catalogInstructors: readonly CatalogInstructor[];
  isSessionClosed: boolean;
  submitting: boolean;
  onManualCheckin: (payload: ManualCheckinRequest) => Promise<void>;
  isHistorical?: boolean;
}

interface PendingManualCheckin {
  is_guest: boolean;
  instructorId?: number;
  teacherName: string;
  classroomId?: number;
}

export const TeacherStatusPanel: React.FC<TeacherStatusPanelProps> = ({
  roster,
  catalogInstructors,
  isSessionClosed,
  submitting,
  onManualCheckin,
  isHistorical = false,
}) => {
  const [confirmTarget, setConfirmTarget] = useState<PendingManualCheckin | null>(null);
  const [reason, setReason] = useState('');
  const [showOtherPicker, setShowOtherPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState<'official' | 'guest'>('official');
  const [selectedOtherId, setSelectedOtherId] = useState('');
  const [guestNameInput, setGuestNameInput] = useState('');

  const checkedInCount = useMemo(
    () => roster.filter((t) => Boolean(t.checkin)).length,
    [roster]
  );

  const rosterOfficialIdSet = useMemo(
    () =>
      new Set(
        roster
          .filter((r) => !r.is_guest && r.instructor_id !== null)
          .map((r) => r.instructor_id as number)
      ),
    [roster]
  );

  const extraInstructors = useMemo(
    () => catalogInstructors.filter((i) => !rosterOfficialIdSet.has(i.id)),
    [catalogInstructors, rosterOfficialIdSet]
  );

  const openOfficialConfirm = (instructorId: number, teacherName: string) => {
    setReason('');
    setConfirmTarget({ is_guest: false, instructorId, teacherName });
  };

  const openGuestConfirm = (guestTeacherName: string, classroomId?: number) => {
    setReason('');
    setConfirmTarget({ is_guest: true, teacherName: guestTeacherName, classroomId });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget || submitting) return;
    const trimmedReason = reason.trim() || undefined;

    if (confirmTarget.is_guest) {
      await onManualCheckin({
        is_guest: true,
        guest_teacher_name: confirmTarget.teacherName,
        ...(confirmTarget.classroomId ? { classroom_id: confirmTarget.classroomId } : {}),
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
    } else if (confirmTarget.instructorId) {
      await onManualCheckin({
        is_guest: false,
        instructor_id: confirmTarget.instructorId,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
    }

    setConfirmTarget(null);
    setReason('');
    setShowOtherPicker(false);
    setSelectedOtherId('');
    setGuestNameInput('');
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-800">
            {isHistorical ? 'وضعیت ورود مدرسین' : 'وضعیت ورود مدرسین امروز'}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info" size="sm">
            {toPersianDigits(checkedInCount)} از {toPersianDigits(roster.length)} وارد شده
          </Badge>
          {!isSessionClosed && (
            <ActionButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowOtherPicker((v) => !v)}
              icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
              className="px-2.5 py-1 text-xs"
            >
              مدرس دیگر / مهمان
            </ActionButton>
          )}
        </div>
      </div>

      {showOtherPicker && !isSessionClosed && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPickerMode('official')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                pickerMode === 'official'
                  ? 'bg-primary text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              مدرس رسمی
            </button>
            <button
              type="button"
              onClick={() => setPickerMode('guest')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                pickerMode === 'guest'
                  ? 'bg-primary text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              مدرس مهمان
            </button>
          </div>

          {pickerMode === 'official' ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                aria-label="انتخاب مدرس رسمی برای ثبت ورود دستی"
                value={selectedOtherId}
                onChange={(e) => setSelectedOtherId(e.target.value)}
                className={getFieldClass(false, 'flex-1 py-2 text-xs font-medium bg-white')}
              >
                <option value="">انتخاب مدرس رسمی خارج از لیست کلاس‌ها...</option>
                {extraInstructors.map((inst) => (
                  <option key={inst.id} value={String(inst.id)}>
                    {inst.name}
                    {inst.title ? ` (${inst.title})` : ''}
                  </option>
                ))}
              </select>
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={!selectedOtherId}
                onClick={() => {
                  const found = extraInstructors.find((i) => String(i.id) === selectedOtherId);
                  if (found) openOfficialConfirm(found.id, found.name);
                }}
                icon={<PenLine className="w-3.5 h-3.5" aria-hidden="true" />}
                className="px-3 py-2 text-xs"
              >
                ثبت ورود دستی
              </ActionButton>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                aria-label="نام مدرس مهمان برای ثبت ورود دستی"
                placeholder="نام و نام خانوادگی مدرس مهمان..."
                value={guestNameInput}
                onChange={(e) => setGuestNameInput(e.target.value)}
                className={getFieldClass(false, 'flex-1 py-2 text-xs font-medium bg-white')}
              />
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={guestNameInput.trim().length < 2}
                onClick={() => {
                  const trimmed = guestNameInput.trim();
                  if (trimmed.length >= 2) openGuestConfirm(trimmed);
                }}
                icon={<PenLine className="w-3.5 h-3.5" aria-hidden="true" />}
                className="px-3 py-2 text-xs"
              >
                ثبت ورود مهمان
              </ActionButton>
            </div>
          )}
        </div>
      )}

      {roster.length === 0 ? (
        <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs text-slate-500">
            {isHistorical
              ? 'مدرسی به ستون کلاس‌های این جلسه اختصاص داده نشده است.'
              : 'هنوز مدرسی به ستون کلاس‌های امروز اختصاص داده نشده است.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl max-h-72 overflow-y-auto">
          {roster.map((teacher) => {
            const checkin = teacher.checkin;
            return (
              <div
                key={teacher.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-3 hover:bg-slate-50/70"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-800">{teacher.name}</span>
                    {teacher.is_guest && (
                      <Badge variant="warning" size="sm">
                        مهمان
                      </Badge>
                    )}
                    {!teacher.is_guest && teacher.is_substitute && (
                      <Badge variant="info" size="sm">
                        جایگزین
                      </Badge>
                    )}
                    {checkin ? (
                      checkin.method === 'manual' ? (
                        <Badge variant="warning" size="sm">
                          <PenLine className="w-3 h-3" aria-hidden="true" />
                          <span>وارد شده (دستی)</span>
                        </Badge>
                      ) : (
                        <Badge variant="success" size="sm">
                          <QrCode className="w-3 h-3" aria-hidden="true" />
                          <span>وارد شده (QR)</span>
                        </Badge>
                      )
                    ) : (
                      <Badge variant="neutral" size="sm">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>هنوز نیامده</span>
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {teacher.classroom_names.length > 0 && (
                      <span>کلاس‌ها: {teacher.classroom_names.join('، ')}</span>
                    )}
                    {checkin?.checked_in_at && (
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600 tabular-nums">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>ساعت ورود: {formatTimePersian(checkin.checked_in_at)}</span>
                      </span>
                    )}
                  </div>

                  {checkin?.method === 'manual' && (checkin.reason || checkin.recorded_by_name) && (
                    <div className="text-[11px] text-amber-800">
                      {[
                        checkin.recorded_by_name ? `ثبت توسط: ${checkin.recorded_by_name}` : null,
                        checkin.reason ? `دلیل: ${checkin.reason}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                </div>

                {!checkin && !isSessionClosed && (
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => {
                      if (teacher.is_guest) {
                        openGuestConfirm(teacher.name, teacher.classroom_id ?? undefined);
                      } else if (teacher.instructor_id !== null) {
                        openOfficialConfirm(teacher.instructor_id, teacher.name);
                      }
                    }}
                    icon={<PenLine className="w-3.5 h-3.5" aria-hidden="true" />}
                    className="px-3 py-1.5 text-xs shrink-0 self-start sm:self-center"
                  >
                    {teacher.is_guest ? 'ثبت ورود مهمان' : 'ثبت ورود دستی'}
                  </ActionButton>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal Before Manual Check-in (Official or Guest) */}
      <Modal
        isOpen={Boolean(confirmTarget)}
        onClose={() => {
          if (!submitting) {
            setConfirmTarget(null);
            setReason('');
          }
        }}
        title={
          confirmTarget?.is_guest
            ? 'تأیید ثبت ورود دستی مدرس مهمان'
            : 'تأیید ثبت ورود دستی مدرس'
        }
        subtitle={confirmTarget ? `ثبت ورود برای «${confirmTarget.teacherName}»` : undefined}
        icon={<UserCheck className="w-5 h-5" />}
        size="md"
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="submit"
              form="manualCheckinForm"
              loading={submitting}
              loadingText="در حال ثبت..."
              className="flex-1 py-2.5 px-4"
            >
              تأیید و ثبت ورود دستی
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => {
                setConfirmTarget(null);
                setReason('');
              }}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <form id="manualCheckinForm" onSubmit={handleConfirm} className="space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            آیا از ثبت ورود دستی برای <strong>{confirmTarget?.teacherName}</strong>{' '}
            {confirmTarget?.is_guest && (
              <Badge variant="warning" size="sm" className="mx-1">
                مهمان
              </Badge>
            )}
            اطمینان دارید؟ این ورود با نام کاربری شما در گزارش ورود مدرسین ثبت خواهد شد.
          </p>

          <div>
            <label
              htmlFor="manual-checkin-reason"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              دلیل یا توضیح <span className="text-slate-400 font-normal">(اختیاری)</span>
            </label>
            <textarea
              id="manual-checkin-reason"
              rows={3}
              placeholder={
                confirmTarget?.is_guest
                  ? 'مثال: مدرس مهمان جایگزین جلسه امروز'
                  : 'مثال: مشکل دوربین گوشی مدرس یا عدم دسترسی به اینترنت'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={getFieldClass(false, 'resize-none')}
            />
          </div>
        </form>
      </Modal>
    </section>
  );
};
