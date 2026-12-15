import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, UserCheck, UserPlus, Users } from 'lucide-react';
import { ActionButton, Badge, FieldError, Modal, getFieldClass } from '@famo/ui';
import {
  validateSessionTeacherOverride,
  type OfficialInstructorOption,
  type SessionTeacherOverrideMode,
  type SessionTeacherOverridePayload,
} from '../lib/classroom-teacher';
import { SearchableInstructorSelect } from './SearchableInstructorSelect';

export interface SessionTeacherOverrideModalProps {
  isOpen: boolean;
  onClose: () => void;
  classroomName: string;
  defaultTeacherName: string | null;
  initialMode: SessionTeacherOverrideMode;
  initialOverrideInstructorId: number | null;
  initialGuestTeacherName: string | null;
  instructors: readonly OfficialInstructorOption[];
  instructorsLoading?: boolean;
  isSubmitting?: boolean;
  onSubmit: (payload: SessionTeacherOverridePayload) => Promise<void> | void;
}

/**
 * Per-session teacher override modal enforcing 3 mutually exclusive states:
 * 1) Default teacher of the classroom
 * 2) Official substitute instructor (`override_instructor_id`)
 * 3) Guest teacher (`is_guest_teacher: true`, `guest_teacher_name`) — no user account, manual check-in
 */
export const SessionTeacherOverrideModal: React.FC<SessionTeacherOverrideModalProps> = ({
  isOpen,
  onClose,
  classroomName,
  defaultTeacherName,
  initialMode,
  initialOverrideInstructorId,
  initialGuestTeacherName,
  instructors,
  instructorsLoading = false,
  isSubmitting = false,
  onSubmit,
}) => {
  const [mode, setMode] = useState<SessionTeacherOverrideMode>('default');
  const [overrideInstructorId, setOverrideInstructorId] = useState<number | null>(null);
  const [guestName, setGuestName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setOverrideInstructorId(
      initialMode === 'official_substitute' ? initialOverrideInstructorId : null
    );
    setGuestName(initialMode === 'guest' ? initialGuestTeacherName ?? '' : '');
    setError(null);
  }, [isOpen, initialMode, initialOverrideInstructorId, initialGuestTeacherName]);

  const handleModeChange = (nextMode: SessionTeacherOverrideMode) => {
    setMode(nextMode);
    setError(null);
    // Keep mutually exclusive state clean on mode switch
    if (nextMode === 'default') {
      setOverrideInstructorId(null);
      setGuestName('');
    } else if (nextMode === 'official_substitute') {
      setGuestName('');
    } else if (nextMode === 'guest') {
      setOverrideInstructorId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateSessionTeacherOverride(
      mode === 'official_substitute'
        ? {
            override_instructor_id: overrideInstructorId,
            guest_teacher_name: null,
            is_guest_teacher: false,
          }
        : mode === 'guest'
          ? {
              override_instructor_id: null,
              guest_teacher_name: guestName,
              is_guest_teacher: true,
            }
          : {
              override_instructor_id: null,
              guest_teacher_name: null,
              is_guest_teacher: false,
            }
    );

    if (!validation.valid || !validation.payload) {
      setError(validation.error ?? 'اطلاعات مدرس این جلسه معتبر نیست.');
      return;
    }

    if (mode === 'official_substitute' && !validation.payload.override_instructor_id) {
      setError('لطفاً مدرس جایگزین رسمی را انتخاب کنید.');
      return;
    }

    await onSubmit(validation.payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`تعیین مدرس جلسه — ${classroomName}`}
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="text-xs leading-6 text-slate-600">
          تغییر مدرس در این پنجره فقط برای <strong className="text-slate-800">همین جلسه</strong> اعمال می‌شود و مدرس پیش‌فرض کلاس در «الگوهای حضور» تغییر نمی‌کند.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleModeChange('default')}
            className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-right transition-colors ${
              mode === 'default'
                ? 'border-[#445D84] bg-[#445D84]/5 text-[#445D84]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Users className="h-4 w-4 shrink-0" />
              <span>مدرس پیش‌فرض</span>
            </div>
            <span className="truncate text-[11px] text-slate-500">
              {defaultTeacherName || 'بدون مدرس پیش‌فرض'}
            </span>
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleModeChange('official_substitute')}
            className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-right transition-colors ${
              mode === 'official_substitute'
                ? 'border-[#445D84] bg-[#445D84]/5 text-[#445D84]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>جایگزین رسمی</span>
            </div>
            <span className="text-[11px] text-slate-500">از لیست اساتید رسمی</span>
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleModeChange('guest')}
            className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-right transition-colors ${
              mode === 'guest'
                ? 'border-[#445D84] bg-[#445D84]/5 text-[#445D84]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <UserPlus className="h-4 w-4 shrink-0" />
              <span>مدرس مهمان</span>
            </div>
            <span className="text-[11px] text-slate-500">بدون حساب کاربری</span>
          </button>
        </div>

        {mode === 'default' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-700">
            <span className="font-bold">مدرس مؤثر این جلسه: </span>
            {defaultTeacherName ? (
              <span className="font-bold text-[#445D84]">{defaultTeacherName}</span>
            ) : (
              <span className="text-slate-500">بدون مدرس پیش‌فرض</span>
            )}
          </div>
        )}

        {mode === 'official_substitute' && (
          <SearchableInstructorSelect
            id="session-override-instructor"
            label="انتخاب مدرس جایگزین رسمی"
            instructors={instructors}
            value={overrideInstructorId}
            onChange={(nextId) => {
              setOverrideInstructorId(nextId);
              if (error) setError(null);
            }}
            allowEmpty={false}
            placeholder="جست‌وجو و انتخاب مدرس جایگزین..."
            loading={instructorsLoading}
            disabled={isSubmitting}
            error={error ?? undefined}
            helperText="ثبت ورود (QR یا دستی) در این جلسه برای مدرس جایگزین انتخاب‌شده ثبت خواهد شد."
          />
        )}

        {mode === 'guest' && (
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="session-override-guest-name"
                  className="block text-xs font-bold text-slate-600"
                >
                  نام و نام خانوادگی مدرس مهمان <span className="text-rose-500">*</span>
                </label>
                <Badge variant="warning" size="sm">
                  مهمان
                </Badge>
              </div>
              <input
                id="session-override-guest-name"
                type="text"
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="مثلاً: استاد حمید مرادی"
                disabled={isSubmitting}
                className={getFieldClass(Boolean(error))}
                autoFocus
              />
              <FieldError message={error ?? undefined} />
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="leading-5">
                مدرس مهمان حساب کاربری ندارد و با QR وارد نمی‌شود. مدیر داخلی می‌تواند ورود این مدرس را در بخش «حضور مدرسین» به‌صورت دستی ثبت کند.
              </p>
            </div>
          </div>
        )}

        {error && mode === 'default' && <FieldError message={error} />}

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
          <ActionButton
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
            disabled={isSubmitting}
          >
            انصراف
          </ActionButton>
          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            loading={isSubmitting}
            icon={<CheckCircle2 className="h-4 w-4" />}
          >
            ثبت مدرس جلسه
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
};
