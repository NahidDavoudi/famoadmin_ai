import React from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import { ActionButton, Modal, toPersianDigits } from '@famo/ui';

export interface CloseSessionModalProps {
  isOpen: boolean;
  referredCount: number;
  inProgressCount: number;
  completedCount: number;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

export const CloseSessionModal: React.FC<CloseSessionModalProps> = ({
  isOpen,
  referredCount,
  inProgressCount,
  completedCount,
  submitting,
  onClose,
  onConfirm,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="بستن جلسه‌ی امروز"
      subtitle="این عملیات غیرقابل بازگشت است"
      icon={<Lock className="w-5 h-5" />}
      size="md"
      footer={
        <div className="flex items-center gap-3">
          <ActionButton
            type="button"
            variant="danger"
            loading={submitting}
            loadingText="در حال بستن جلسه..."
            onClick={onConfirm}
            className="flex-1 py-2.5 px-4"
          >
            تأیید و بستن جلسه
          </ActionButton>
          <ActionButton
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
            className="py-2.5 px-5"
          >
            انصراف
          </ActionButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900"
        >
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed">
            <div className="font-bold">
              {toPersianDigits(referredCount)} نفر غایب ثبت می‌شوند
            </div>
            <p className="text-rose-800/90">
              تمام ارجاع‌های در انتظار (ارجاع‌شده) که هنوز شروع نشده‌اند به وضعیت «غایب» تغییر
              می‌کنند.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-lg font-extrabold text-rose-600 tabular-nums">
              {toPersianDigits(referredCount)}
            </div>
            <div className="text-[11px] font-medium text-slate-600 mt-0.5">
              ارجاع باقی‌مانده (غایب)
            </div>
          </div>

          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70">
            <div className="text-lg font-extrabold text-blue-700 tabular-nums">
              {toPersianDigits(inProgressCount)}
            </div>
            <div className="text-[11px] font-medium text-blue-800 mt-0.5">
              جلسه‌ی باز (در حال انجام)
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
            <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
              {toPersianDigits(completedCount)}
            </div>
            <div className="text-[11px] font-medium text-emerald-800 mt-0.5">
              تمام‌شده
            </div>
          </div>
        </div>

        {inProgressCount > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            توجه: <strong>{toPersianDigits(inProgressCount)} جلسه‌ی باز</strong> که هنوز توسط مدرس
            پایان داده نشده‌اند، به‌صورت خودکار بسته شده و با برچسب نیاز به بررسی ثبت می‌شوند.
          </div>
        )}
      </div>
    </Modal>
  );
};
