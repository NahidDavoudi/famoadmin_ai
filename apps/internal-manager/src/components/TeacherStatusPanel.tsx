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

export interface TeacherStatusPanelProps {
  roster: readonly TeacherRosterItem[];
  catalogInstructors: readonly CatalogInstructor[];
  isSessionClosed: boolean;
  submitting: boolean;
  onManualCheckin: (instructorId: number, reason?: string) => Promise<void>;
}

interface PendingManualCheckin {
  instructorId: number;
  instructorName: string;
}

export const TeacherStatusPanel: React.FC<TeacherStatusPanelProps> = ({
  roster,
  catalogInstructors,
  isSessionClosed,
  submitting,
  onManualCheckin,
}) => {
  const [confirmTarget, setConfirmTarget] = useState<PendingManualCheckin | null>(null);
  const [reason, setReason] = useState('');
  const [showOtherPicker, setShowOtherPicker] = useState(false);
  const [selectedOtherId, setSelectedOtherId] = useState('');

  const checkedInCount = useMemo(
    () => roster.filter((t) => Boolean(t.checkin)).length,
    [roster]
  );

  const rosterIdSet = useMemo(
    () => new Set(roster.map((r) => r.instructor_id)),
    [roster]
  );

  const extraInstructors = useMemo(
    () => catalogInstructors.filter((i) => !rosterIdSet.has(i.id)),
    [catalogInstructors, rosterIdSet]
  );

  const openConfirmModal = (instructorId: number, instructorName: string) => {
    setReason('');
    setConfirmTarget({ instructorId, instructorName });
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget || submitting) return;
    await onManualCheckin(confirmTarget.instructorId, reason.trim() || undefined);
    setConfirmTarget(null);
    setReason('');
    setShowOtherPicker(false);
    setSelectedOtherId('');
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-[#445D84]" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-800">وضعیت ورود مدرسین امروز</h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info" size="sm">
            {toPersianDigits(checkedInCount)} از {toPersianDigits(roster.length)} وارد شده
          </Badge>
          {!isSessionClosed && extraInstructors.length > 0 && (
            <ActionButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowOtherPicker((v) => !v)}
              icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
              className="px-2.5 py-1 text-xs"
            >
              مدرس دیگر
            </ActionButton>
          )}
        </div>
      </div>

      {showOtherPicker && !isSessionClosed && extraInstructors.length > 0 && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <select
            aria-label="انتخاب مدرس برای ثبت ورود دستی"
            value={selectedOtherId}
            onChange={(e) => setSelectedOtherId(e.target.value)}
            className={getFieldClass(false, 'flex-1 py-2 text-xs font-medium bg-white')}
          >
            <option value="">انتخاب مدرس خارج از لیست کلاس‌ها...</option>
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
              if (found) openConfirmModal(found.id, found.name);
            }}
            icon={<PenLine className="w-3.5 h-3.5" aria-hidden="true" />}
            className="px-3 py-2 text-xs"
          >
            ثبت ورود دستی
          </ActionButton>
        </div>
      )}

      {roster.length === 0 ? (
        <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 space-y-2">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs text-slate-500">
            هنوز مدرسی به ستون کلاس‌های امروز اختصاص داده نشده است.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl max-h-72 overflow-y-auto">
          {roster.map((teacher) => {
            const checkin = teacher.checkin;
            return (
              <div
                key={teacher.instructor_id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-3 hover:bg-slate-50/70"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-800">{teacher.name}</span>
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

                  {checkin?.method === 'manual' && checkin.reason && (
                    <div className="text-[11px] text-amber-800">دلیل: {checkin.reason}</div>
                  )}
                </div>

                {!checkin && !isSessionClosed && (
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => openConfirmModal(teacher.instructor_id, teacher.name)}
                    icon={<PenLine className="w-3.5 h-3.5" aria-hidden="true" />}
                    className="px-3 py-1.5 text-xs shrink-0 self-start sm:self-center"
                  >
                    ثبت ورود دستی
                  </ActionButton>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal Before Manual Check-in */}
      <Modal
        isOpen={Boolean(confirmTarget)}
        onClose={() => {
          if (!submitting) {
            setConfirmTarget(null);
            setReason('');
          }
        }}
        title="تأیید ثبت ورود دستی مدرس"
        subtitle={confirmTarget ? `ثبت ورود برای «${confirmTarget.instructorName}»` : undefined}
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
            آیا از ثبت ورود دستی برای <strong>{confirmTarget?.instructorName}</strong> اطمینان دارید؟
            این ورود با نام کاربری شما در گزارش ورود مدرسین ثبت خواهد شد.
          </p>

          <div>
            <label
              htmlFor="manual-checkin-reason"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              دلیل ثبت ورود دستی <span className="text-slate-400 font-normal">(اختیاری)</span>
            </label>
            <textarea
              id="manual-checkin-reason"
              rows={3}
              placeholder="مثال: مشکل دوربین گوشی مدرس یا عدم دسترسی به اینترنت"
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
