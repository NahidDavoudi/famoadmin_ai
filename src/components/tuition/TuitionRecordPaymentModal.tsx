import React, { useEffect, useRef, useState } from 'react';
import { Banknote, AlertCircle } from 'lucide-react';
import API from '../../lib/api';
import { formatGregorianToJalali, getTodayGregorianIso, toPersianDigits } from '../../lib/jalali';
import { formatToman } from '../../lib/money';
import {
  generateClientUuid,
  translateTuitionError,
  TUITION_PAYMENT_METHOD_LABELS,
  validateTuitionPaymentForm,
} from '../../lib/tuition';
import type { ToastType, TuitionPayment, TuitionPaymentMethod, TuitionTerm } from '../../types';
import { Modal } from '../Modal';
import { ActionButton, FieldError, getFieldClass } from '../FormControls';
import { MoneyInput } from '../MoneyInput';
import { JalaliDatePicker } from '../JalaliDatePicker';

interface TuitionRecordPaymentModalProps {
  isOpen: boolean;
  term: TuitionTerm | null;
  onClose: () => void;
  onSuccess: (payment: TuitionPayment) => void | Promise<void>;
  showToast: (message: string, type?: ToastType) => void;
}

const PAYMENT_METHODS: readonly TuitionPaymentMethod[] = ['card_transfer', 'cash', 'gateway'];

export const TuitionRecordPaymentModal: React.FC<TuitionRecordPaymentModalProps> = ({
  isOpen,
  term,
  onClose,
  onSuccess,
  showToast,
}) => {
  const [amount, setAmount] = useState<number | null>(null);
  const [paidOn, setPaidOn] = useState<string>(() => getTodayGregorianIso());
  const [method, setMethod] = useState<TuitionPaymentMethod>('card_transfer');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Stable idempotency key per modal open — reused on double-click / network retry
  const clientUuidRef = useRef<string>('');

  useEffect(() => {
    if (isOpen && term) {
      clientUuidRef.current = generateClientUuid();
      setAmount(term.remaining > 0 ? term.remaining : null);
      setPaidOn(getTodayGregorianIso());
      setMethod('card_transfer');
      setReference('');
      setNote('');
      setErrors({});
    }
  }, [isOpen, term]);

  if (!term) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const validationErrors = validateTuitionPaymentForm({
      amount,
      paid_on: paidOn,
      method,
      remaining: term.remaining,
      termStatus: term.status,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    if (!clientUuidRef.current) {
      clientUuidRef.current = generateClientUuid();
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await API.recordTuitionPayment(term.id, {
        amount: amount as number,
        paid_on: paidOn,
        method,
        reference: reference.trim() || null,
        note: note.trim() || null,
        client_uuid: clientUuidRef.current,
      });

      showToast('پرداخت شهریه با موفقیت ثبت شد', 'success');
      await onSuccess(res.data);
      onClose();
    } catch (err) {
      const code = (err as { code?: string | null })?.code?.toUpperCase();
      const friendly = translateTuitionError(err, 'خطا در ثبت پرداخت شهریه');
      if (code === 'OVERPAYMENT') {
        setErrors({ amount: friendly });
      } else {
        setErrors({ form: friendly });
      }
      showToast(friendly, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="ثبت پرداخت شهریه"
      subtitle={`${term.student.name} — ${term.course.name} (ترم ${toPersianDigits(term.term_number)})`}
      icon={<Banknote className="w-5 h-5" />}
      iconColorClass="bg-emerald-600 text-white"
      size="md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <ActionButton
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            انصراف
          </ActionButton>
          <ActionButton
            type="submit"
            form="tuition-record-payment-form"
            variant="emerald"
            loading={submitting}
            loadingText="در حال ثبت پرداخت..."
            disabled={term.status === 'cancelled' || term.remaining <= 0}
          >
            ثبت پرداخت
          </ActionButton>
        </div>
      }
    >
      <form id="tuition-record-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Term Financial Summary */}
        <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
          <div>
            <div className="text-[11px] text-slate-500">مبلغ ترم</div>
            <div className="text-xs sm:text-sm font-bold text-slate-800 mt-0.5 tabular-nums">
              {formatToman(term.amount)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">پرداخت‌شده</div>
            <div className="text-xs sm:text-sm font-bold text-emerald-700 mt-0.5 tabular-nums">
              {formatToman(term.paid_total)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">مانده فعلی</div>
            <div className="text-xs sm:text-sm font-extrabold text-red-600 mt-0.5 tabular-nums">
              {formatToman(term.remaining)}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 flex items-center justify-between px-1 tabular-nums">
          <span>بازه ترم: {toPersianDigits(formatGregorianToJalali(term.start_date))} تا {toPersianDigits(formatGregorianToJalali(term.end_date))}</span>
          <span>سررسید: {toPersianDigits(formatGregorianToJalali(term.due_date))}</span>
        </div>

        {errors.form && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errors.form}</span>
          </div>
        )}

        <MoneyInput
          id="tuitionPaymentAmount"
          label="مبلغ پرداختی"
          required
          value={amount}
          onChange={(val) => {
            setAmount(val);
            if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
          }}
          error={errors.amount}
          disabled={submitting}
        />

        {term.remaining > 0 && amount !== term.remaining && (
          <button
            type="button"
            onClick={() => {
              setAmount(term.remaining);
              if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
            }}
            className="text-xs font-bold text-[#445D84] hover:underline cursor-pointer"
          >
            تنظیم برابر با کل مانده ({formatToman(term.remaining)})
          </button>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            تاریخ پرداخت (شمسی) <span className="text-red-500">*</span>
          </label>
          <JalaliDatePicker
            value={paidOn}
            defaultToToday
            hasError={Boolean(errors.paid_on)}
            disabled={submitting}
            onChange={(iso) => {
              setPaidOn(iso);
              if (errors.paid_on) setErrors((prev) => ({ ...prev, paid_on: '' }));
            }}
          />
          <FieldError message={errors.paid_on} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="tuitionPaymentMethod"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              روش پرداخت <span className="text-red-500">*</span>
            </label>
            <select
              id="tuitionPaymentMethod"
              value={method}
              disabled={submitting}
              onChange={(e) => setMethod(e.target.value as TuitionPaymentMethod)}
              className={getFieldClass(Boolean(errors.method))}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {TUITION_PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
            <FieldError message={errors.method} />
          </div>

          <div>
            <label
              htmlFor="tuitionPaymentRef"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              شماره پیگیری / فیش
            </label>
            <input
              id="tuitionPaymentRef"
              type="text"
              dir="ltr"
              disabled={submitting}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="اختیاری"
              className={getFieldClass(false, 'text-left tabular-nums')}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="tuitionPaymentNote"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            یادداشت
          </label>
          <textarea
            id="tuitionPaymentNote"
            rows={2}
            disabled={submitting}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="توضیحات اختیاری درباره این پرداخت..."
            className={getFieldClass(false, 'resize-y')}
          />
        </div>
      </form>
    </Modal>
  );
};
