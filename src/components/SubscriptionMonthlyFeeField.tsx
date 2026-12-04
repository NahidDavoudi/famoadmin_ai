import React from 'react';
import { Lock } from 'lucide-react';
import { MoneyInput } from './MoneyInput';
import { FieldError, getFieldClass } from './FormControls';
import { formatToman } from '../lib/money';
import {
  formatCoursePrice,
  isCustomMonthlyFee,
  parseCoursePriceToToman,
} from '../lib/subscriptions';

export interface SubscriptionMonthlyFeeFieldProps {
  idPrefix: string;
  isAdmin: boolean;
  isEdit: boolean;
  monthlyFee: number | null;
  originalMonthlyFee?: number | null;
  isExempt: boolean;
  feeChangeReason: string;
  courseBasePrice?: number | string | null;
  hasSelectedCourse: boolean;
  monthlyFeeError?: string;
  feeChangeReasonError?: string;
  onMonthlyFeeChange: (val: number | null) => void;
  onIsExemptChange: (checked: boolean) => void;
  onFeeChangeReasonChange: (val: string) => void;
}

export const SubscriptionMonthlyFeeField: React.FC<SubscriptionMonthlyFeeFieldProps> = ({
  idPrefix,
  isAdmin,
  isEdit,
  monthlyFee,
  originalMonthlyFee = null,
  isExempt,
  feeChangeReason,
  courseBasePrice,
  hasSelectedCourse,
  monthlyFeeError,
  feeChangeReasonError,
  onMonthlyFeeChange,
  onIsExemptChange,
  onFeeChangeReasonChange,
}) => {
  const basePriceNum = parseCoursePriceToToman(courseBasePrice);
  const basePriceLabel = !hasSelectedCourse
    ? null
    : basePriceNum !== null
      ? basePriceNum === 0
        ? '۰ تومان (رایگان)'
        : formatToman(basePriceNum)
      : courseBasePrice !== undefined &&
          courseBasePrice !== null &&
          String(courseBasePrice).trim() !== ''
        ? formatCoursePrice(courseBasePrice)
        : 'تعیین نشده';

  const effectiveFee = isExempt ? 0 : monthlyFee;
  const isCustom =
    hasSelectedCourse && isCustomMonthlyFee(effectiveFee, courseBasePrice);
  const feeChanged = isEdit && effectiveFee !== (originalMonthlyFee ?? null);

  if (!isAdmin) {
    const readonlyValueLabel = isEdit
      ? monthlyFee === 0
        ? 'معاف از شهریه (۰ تومان)'
        : monthlyFee !== null
          ? formatToman(monthlyFee)
          : 'تعیین نشده'
      : basePriceNum !== null
        ? formatToman(basePriceNum)
        : 'توسط مدیر سیستم تعیین می‌شود';

    return (
      <div className="rounded-xl border border-slate-200 bg-slate-100/70 p-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>شهریه ماهانه‌ی این شاگرد (تومان)</span>
          </span>
          {basePriceLabel && (
            <span className="text-[11px] text-slate-500 tabular-nums">
              قیمت پایه‌ی دوره: {basePriceLabel}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-slate-800 tabular-nums">
            {readonlyValueLabel}
          </span>
          {isEdit && isCustom && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              مبلغ اختصاصی
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500">
          فقط مدیر سیستم مجاز به تعیین یا تغییر شهریه ماهانه است (فقط‌خواندنی).
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#445D84]/20 bg-white p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={`${idPrefix}-monthly-fee`}
          className="text-xs font-bold text-slate-700 flex flex-wrap items-center gap-1.5"
        >
          <span>
            شهریه ماهانه‌ی این شاگرد (تومان) <span className="text-red-500">*</span>
          </span>
          {isCustom && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              مبلغ اختصاصی
            </span>
          )}
        </label>
        {basePriceLabel && (
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            قیمت پایه‌ی دوره: <strong className="text-slate-700">{basePriceLabel}</strong>
          </span>
        )}
      </div>

      <MoneyInput
        id={`${idPrefix}-monthly-fee`}
        value={isExempt ? 0 : monthlyFee}
        disabled={isExempt}
        onChange={onMonthlyFeeChange}
        error={monthlyFeeError}
        placeholder="مثلاً ۴٬۵۰۰٬۰۰۰"
        ariaLabel="شهریه ماهانه‌ی این شاگرد (تومان)"
        inputClassName={isExempt ? 'bg-slate-100 text-slate-500' : 'bg-white'}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isExempt}
            onChange={(e) => onIsExemptChange(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-[#445D84] focus:ring-[#445D84]"
          />
          <span>معاف از شهریه (مبلغ ۰ تومان)</span>
        </label>
        <span className="text-[11px] text-slate-400">
          دوره فقط پیش‌فرض است و مبلغ کاملاً قابل ویرایش است
        </span>
      </div>

      {feeChanged && (
        <div className="pt-2 border-t border-slate-100">
          <label
            htmlFor={`${idPrefix}-fee-change-reason`}
            className="block text-xs font-bold text-amber-800 mb-1"
          >
            دلیل تغییر شهریه ماهانه <span className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-fee-change-reason`}
            type="text"
            maxLength={500}
            aria-invalid={Boolean(feeChangeReasonError)}
            placeholder="مثال: اعمال تخفیف برادران، تغییر تعرفه توافقی، بورسیه..."
            value={feeChangeReason}
            onChange={(e) => onFeeChangeReasonChange(e.target.value)}
            className={getFieldClass(Boolean(feeChangeReasonError), 'bg-amber-50/30')}
          />
          <FieldError message={feeChangeReasonError} />
        </div>
      )}
    </div>
  );
};
