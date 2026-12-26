import React from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  Loader2,
  QrCode,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  TUTORING_STATUS_OPTIONS,
  formatIranTime,
  type TeacherCheckinState,
  type TeacherTutoringStatus,
} from '../lib/teacher-panel';

export interface TeacherStatusBarProps {
  checkin: TeacherCheckinState | null;
  tutoringStatus: TeacherTutoringStatus | null;
  savingStatus: TeacherTutoringStatus | null;
  isOnline: boolean;
  onChangeStatus: (next: TeacherTutoringStatus) => void;
  onOpenCheckinPage: () => void;
}

function StatusOptionIcon({ status }: { status: TeacherTutoringStatus }) {
  switch (status) {
    case 'ready':
      return <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'break':
      return <Coffee className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'absent':
      return <UserX className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

function getActiveStatusClass(status: TeacherTutoringStatus): string {
  switch (status) {
    case 'ready':
      return 'bg-emerald-700 text-white border-emerald-700 shadow-xs';
    case 'break':
      return 'bg-amber-600 text-white border-amber-600 shadow-xs';
    case 'absent':
      return 'bg-red-700 text-white border-red-700 shadow-xs';
  }
}

export const TeacherStatusBar: React.FC<TeacherStatusBarProps> = ({
  checkin,
  tutoringStatus,
  savingStatus,
  isOnline,
  onChangeStatus,
  onOpenCheckinPage,
}) => {
  const isCheckedIn = Boolean(checkin?.checked_in);
  const checkinMethodLabel =
    checkin?.method === 'manual'
      ? 'دستی'
      : checkin?.method === 'qr'
        ? 'QR'
        : null;

  return (
    <section
      aria-label="وضعیت حضور و آمادگی مدرس"
      className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-4"
    >
      {/* Today's Check-in Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          {isCheckedIn ? (
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">
              {isCheckedIn
                ? checkinMethodLabel
                  ? `وارد شده (${checkinMethodLabel})`
                  : 'وارد شده'
                : 'ورود امروز ثبت نشده'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {isCheckedIn && checkin?.checked_in_at
                ? `زمان ثبت ورود: ${formatIranTime(checkin.checked_in_at)}`
                : isCheckedIn
                  ? 'حضور شما برای جلسه‌ی امروز ثبت شده است'
                  : 'برای ثبت حضور، کد QR صفحه‌ی مدیر داخلی را اسکن کنید'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCheckinPage}
          className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:scale-[0.98] text-slate-800 text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <QrCode className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
          <span>{isCheckedIn ? 'جزئیات ورود' : 'صفحه‌ی ورود'}</span>
        </button>
      </div>

      {/* Teacher Status Selector: PUT /api/v1/tutoring/status */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700">وضعیت فعلی شما</span>
          {tutoringStatus && (
            <span className="text-xs text-slate-500">
              {TUTORING_STATUS_OPTIONS.find((opt) => opt.value === tutoringStatus)?.description}
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="تغییر وضعیت مدرس"
          className="grid grid-cols-3 gap-2"
        >
          {TUTORING_STATUS_OPTIONS.map((option) => {
            const isActive = tutoringStatus === option.value;
            const isSavingThis = savingStatus === option.value;
            const disabled = !isOnline || savingStatus !== null;

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                disabled={disabled}
                onClick={() => onChangeStatus(option.value)}
                className={`min-h-[48px] px-2.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                  isActive
                    ? getActiveStatusClass(option.value)
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {isSavingThis ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <StatusOptionIcon status={option.value} />
                )}
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
