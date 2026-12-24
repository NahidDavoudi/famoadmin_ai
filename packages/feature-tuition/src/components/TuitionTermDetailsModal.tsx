import { useFeatureApi } from '@famo/feature-core';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Ban,
  History,
  Pencil,
  Printer,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { computeTuitionTermEndDate, formatToman } from '@famo/feature-core';
import { triggerScopedPrint } from '@famo/feature-core';
import {
  buildAuditDiffEntries,
  canManageTuitionAdmin,
  canViewTuitionAuditLog,
  translateTuitionError,
  TUITION_ACTION_LABELS,
  validateTuitionTermEditForm,
} from '../lib/tuition';
import type {
  ToastType,
  TuitionAuditLogItem,
  TuitionPayment,
  TuitionPaymentReceipt,
  TuitionTerm,
  TuitionTermDetails,
  UserRole,
} from '@famo/feature-core';
import { Modal, ConfirmModal, ActionButton, FieldError, getFieldClass, MoneyInput, JalaliDatePicker } from '@famo/ui';
import { TuitionMethodBadge, TuitionSettlementBadge } from './TuitionBadges';

interface TuitionTermDetailsModalProps {
  isOpen: boolean;
  termId: number | null;
  initialDetails?: TuitionTermDetails | null;
  userRole: UserRole | null;
  refreshKey?: number;
  onClose: () => void;
  onOpenRecordPayment: (term: TuitionTerm) => void;
  onPrintReceipt: (receipt: TuitionPaymentReceipt) => void;
  onChanged: () => void | Promise<void>;
  showToast: (message: string, type?: ToastType) => void;
}

export const TuitionTermDetailsModal: React.FC<TuitionTermDetailsModalProps> = ({
  isOpen,
  termId,
  initialDetails = null,
  userRole,
  refreshKey = 0,
  onClose,
  onOpenRecordPayment,
  onPrintReceipt,
  onChanged,
  showToast,
}) => {
  const API = useFeatureApi();
  const isAdmin = canManageTuitionAdmin(userRole);
  const canSeeAuditLog = canViewTuitionAuditLog(userRole);

  const [details, setDetails] = useState<TuitionTermDetails | null>(initialDetails);
  const [loading, setLoading] = useState(false);
  const [auditLogs, setAuditLogs] = useState<TuitionAuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Admin Edit Term state
  const [isEditingTerm, setIsEditingTerm] = useState(false);
  const [editAmount, setEditAmount] = useState<number | null>(null);
  const [editStartDate, setEditStartDate] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editReason, setEditReason] = useState('');
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Admin Reverse Payment ConfirmModal state
  const [reversingPayment, setReversingPayment] = useState<TuitionPayment | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseError, setReverseError] = useState('');

  // Admin Cancel Term ConfirmModal state
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  const [printingPaymentId, setPrintingPaymentId] = useState<number | null>(null);

  const loadDetails = useCallback(
    async (id: number) => {
      setLoading(true);
      try {
        const res = await API.getTuitionTermDetails(id);
        setDetails(res.data);
      } catch (err) {
        showToast(translateTuitionError(err, 'خطا در دریافت جزئیات ترم'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const loadTermAudit = useCallback(
    async (id: number) => {
      if (!canSeeAuditLog) return;
      setAuditLoading(true);
      try {
        const res = await API.getTuitionAuditLog({
          entity_type: 'term',
          entity_id: id,
          page: 1,
          per_page: 25,
        });
        setAuditLogs(res.data || []);
      } catch {
        setAuditLogs([]);
      } finally {
        setAuditLoading(false);
      }
    },
    [canSeeAuditLog]
  );

  useEffect(() => {
    if (isOpen && termId) {
      setIsEditingTerm(false);
      setReversingPayment(null);
      setCancelConfirmOpen(false);
      loadDetails(termId);
      if (canSeeAuditLog) {
        loadTermAudit(termId);
      }
    } else {
      setDetails(null);
      setAuditLogs([]);
    }
  }, [isOpen, termId, refreshKey, canSeeAuditLog, loadDetails, loadTermAudit]);

  const openTermEditor = () => {
    if (!details) return;
    setEditAmount(details.amount);
    setEditStartDate(details.start_date);
    setEditDueDate(details.due_date);
    setEditReason('');
    setSetAsDefault(true);
    setEditErrors({});
    setIsEditingTerm(true);
  };

  const handleSaveTermEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!details || savingEdit) return;

    const validation = validateTuitionTermEditForm({
      originalAmount: details.amount,
      paidTotal: details.paid_total,
      amount: editAmount,
      start_date: editStartDate,
      due_date: editDueDate,
      reason: editReason,
    });
    if (Object.keys(validation).length > 0) {
      setEditErrors(validation);
      return;
    }

    setSavingEdit(true);
    setEditErrors({});
    try {
      await API.updateTuitionTerm(details.id, {
        amount: editAmount as number,
        start_date: editStartDate,
        due_date: editDueDate,
        reason: editReason.trim() || 'ویرایش تاریخ ترم',
        set_as_default: setAsDefault,
      });
      showToast('تغییرات ترم با موفقیت ذخیره شد', 'success');
      setIsEditingTerm(false);
      await loadDetails(details.id);
      if (canSeeAuditLog) await loadTermAudit(details.id);
      await onChanged();
    } catch (err) {
      const msg = translateTuitionError(err, 'خطا در ویرایش ترم');
      setEditErrors({ form: msg });
      showToast(msg, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmReverse = async () => {
    if (!reversingPayment || !details) return;
    if (!reverseReason.trim()) {
      setReverseError('ذکر علت ابطال پرداخت الزامی است');
      return;
    }
    setReverseError('');
    try {
      await API.reverseTuitionPayment(reversingPayment.id, {
        reason: reverseReason.trim(),
      });
      showToast('پرداخت با موفقیت باطل شد', 'success');
      setReversingPayment(null);
      setReverseReason('');
      await loadDetails(details.id);
      if (canSeeAuditLog) await loadTermAudit(details.id);
      await onChanged();
    } catch (err) {
      showToast(translateTuitionError(err, 'خطا در ابطال پرداخت'), 'error');
    }
  };

  const handleConfirmCancelTerm = async () => {
    if (!details) return;
    if (!cancelReason.trim()) {
      setCancelError('ذکر علت لغو ترم الزامی است');
      return;
    }
    setCancelError('');
    try {
      await API.updateTuitionTerm(details.id, {
        status: 'cancelled',
        reason: cancelReason.trim(),
      });
      showToast('ترم شهریه لغو شد', 'success');
      setCancelConfirmOpen(false);
      setCancelReason('');
      await loadDetails(details.id);
      if (canSeeAuditLog) await loadTermAudit(details.id);
      await onChanged();
    } catch (err) {
      showToast(translateTuitionError(err, 'خطا در لغو ترم'), 'error');
    }
  };

  const handlePrintPaymentReceipt = async (payment: TuitionPayment) => {
    if (!details || printingPaymentId) return;
    setPrintingPaymentId(payment.id);
    try {
      const res = await API.getTuitionPaymentReceipt(payment.id, details, payment);
      onPrintReceipt(res.data);
      triggerScopedPrint('tuition-receipt', 'portrait');
    } catch (err) {
      showToast(translateTuitionError(err, 'خطا در دریافت داده‌های رسید'), 'error');
    } finally {
      setPrintingPaymentId(null);
    }
  };

  const computedPreviewEndDate = editStartDate ? computeTuitionTermEndDate(editStartDate) : '';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={
          details
            ? `جزئیات ترم ${toPersianDigits(details.term_number)} — ${details.student.name}`
            : 'جزئیات ترم شهریه'
        }
        subtitle={details ? `دوره: ${details.course.name}` : undefined}
        icon={<Receipt className="w-5 h-5" />}
        size="xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {details && details.status !== 'cancelled' && details.remaining > 0 && (
                <ActionButton
                  type="button"
                  variant="emerald"
                  size="sm"
                  icon={<Banknote className="w-4 h-4" />}
                  onClick={() => onOpenRecordPayment(details)}
                >
                  ثبت پرداخت
                </ActionButton>
              )}
              {details && isAdmin && details.status !== 'cancelled' && !isEditingTerm && (
                <ActionButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={<Pencil className="w-4 h-4" />}
                  onClick={openTermEditor}
                >
                  ویرایش مبلغ / تاریخ
                </ActionButton>
              )}
              {details && isAdmin && details.status !== 'cancelled' && details.paid_total === 0 && (
                <ActionButton
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={<Ban className="w-4 h-4" />}
                  onClick={() => {
                    setCancelReason('');
                    setCancelError('');
                    setCancelConfirmOpen(true);
                  }}
                >
                  لغو ترم
                </ActionButton>
              )}
            </div>
            <ActionButton type="button" variant="secondary" size="sm" onClick={onClose}>
              بستن
            </ActionButton>
          </div>
        }
      >
        {loading || !details ? (
          <div className="space-y-3 py-6">
            <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Term KPI Overview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                <div className="text-[11px] text-slate-500">مبلغ ترم</div>
                <div className="text-sm font-extrabold text-slate-800 mt-1 tabular-nums">
                  {formatToman(details.amount)}
                </div>
              </div>
              <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3 text-center">
                <div className="text-[11px] text-emerald-700">جمع پرداخت‌شده</div>
                <div className="text-sm font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {formatToman(details.paid_total)}
                </div>
              </div>
              <div className="bg-red-50/50 border border-red-200/80 rounded-xl p-3 text-center">
                <div className="text-[11px] text-red-700">مانده</div>
                <div className="text-sm font-extrabold text-red-600 mt-1 tabular-nums">
                  {formatToman(details.remaining)}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col items-center justify-center gap-1">
                <div className="text-[11px] text-slate-500">وضعیت تسویه</div>
                <TuitionSettlementBadge
                  settlement={details.settlement}
                  isOverdue={details.is_overdue}
                  status={details.status}
                />
              </div>
            </div>

            {/* Dates & Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-slate-50/70 border border-slate-200/70 rounded-xl p-3 tabular-nums">
              <div>
                <span className="text-slate-500">تاریخ شروع: </span>
                <strong className="text-slate-800">
                  {toPersianDigits(formatGregorianToJalali(details.start_date))}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">تاریخ پایان (۲۸ روزه): </span>
                <strong className="text-slate-800">
                  {toPersianDigits(formatGregorianToJalali(details.end_date))}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">سررسید: </span>
                <strong className={details.is_overdue ? 'text-red-600' : 'text-slate-800'}>
                  {toPersianDigits(formatGregorianToJalali(details.due_date))}
                </strong>
              </div>
              {details.adjustment_reason && (
                <div className="sm:col-span-3 pt-1.5 border-t border-slate-200/70 text-amber-800">
                  <span className="font-bold">علت تعدیل: </span>
                  <span>{details.adjustment_reason}</span>
                </div>
              )}
            </div>

            {/* Admin Term Edit Form */}
            {isAdmin && isEditingTerm && (
              <form
                onSubmit={handleSaveTermEdit}
                className="rounded-2xl border-2 border-primary/30 bg-slate-50/80 p-4 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-primary-700 flex items-center gap-1.5">
                    <Pencil className="w-4 h-4" />
                    <span>ویرایش مبلغ و تاریخ‌های ترم</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsEditingTerm(false)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    بستن ویرایش
                  </button>
                </div>

                {editErrors.form && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {editErrors.form}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <MoneyInput
                    id="editTermAmount"
                    label="مبلغ جدید ترم"
                    required
                    value={editAmount}
                    onChange={(val) => {
                      setEditAmount(val);
                      if (editErrors.amount) setEditErrors((p) => ({ ...p, amount: '' }));
                    }}
                    error={editErrors.amount}
                    disabled={savingEdit}
                  />

                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={setAsDefault}
                        onChange={(e) => setSetAsDefault(e.target.checked)}
                        className="rounded border-slate-300 text-primary focus:ring-primary"
                      />
                      <span>از این به بعد هم همین باشد (به‌روزرسانی شهریه پیش‌فرض اشتراک)</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      تاریخ شروع ترم (پایان خودکار ۲۸ روزه)
                    </label>
                    <JalaliDatePicker
                      value={editStartDate}
                      hasError={Boolean(editErrors.start_date)}
                      disabled={savingEdit}
                      onChange={(iso) => {
                        setEditStartDate(iso);
                        if (editErrors.start_date) setEditErrors((p) => ({ ...p, start_date: '' }));
                      }}
                    />
                    {computedPreviewEndDate && (
                      <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                        تاریخ پایان محاسبه‌شده:{' '}
                        <strong>{toPersianDigits(formatGregorianToJalali(computedPreviewEndDate))}</strong>
                      </p>
                    )}
                    <FieldError message={editErrors.start_date} />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      تاریخ سررسید
                    </label>
                    <JalaliDatePicker
                      value={editDueDate}
                      hasError={Boolean(editErrors.due_date)}
                      disabled={savingEdit}
                      onChange={(iso) => {
                        setEditDueDate(iso);
                        if (editErrors.due_date) setEditErrors((p) => ({ ...p, due_date: '' }));
                      }}
                    />
                    <FieldError message={editErrors.due_date} />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="editTermReason"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    علت تغییر <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="editTermReason"
                    type="text"
                    value={editReason}
                    disabled={savingEdit}
                    onChange={(e) => {
                      setEditReason(e.target.value);
                      if (editErrors.reason) setEditErrors((p) => ({ ...p, reason: '' }));
                    }}
                    placeholder="مثلاً تخفیف ویژه، اصلاح تاریخ ثبت‌نام..."
                    className={getFieldClass(Boolean(editErrors.reason))}
                  />
                  <FieldError message={editErrors.reason} />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingEdit}
                    onClick={() => setIsEditingTerm(false)}
                  >
                    انصراف
                  </ActionButton>
                  <ActionButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={savingEdit}
                    loadingText="در حال ذخیره..."
                  >
                    ذخیره تغییرات ترم
                  </ActionButton>
                </div>
              </form>
            )}

            {/* Payments History */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-extrabold text-primary-700 flex items-center gap-1.5">
                <Banknote className="w-4 h-4 text-primary" />
                <span>فهرست پرداخت‌ها و ابطال‌ها ({toPersianDigits(details.payments.length)})</span>
              </h4>

              {details.payments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  هنوز پرداختی برای این ترم ثبت نشده است.
                </div>
              ) : (
                <>
                  {/* Mobile Payment Cards */}
                  <div className="md:hidden space-y-2.5">
                    {details.payments.map((p) => {
                      const isReversal = p.kind === 'reversal';
                      return (
                        <div
                          key={p.id}
                          className={`rounded-xl border border-slate-200 p-3 space-y-2 text-xs ${
                            isReversal
                              ? 'bg-rose-50/50'
                              : p.is_reversed
                                ? 'bg-slate-50/70 opacity-75'
                                : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`font-extrabold tabular-nums ${
                                    isReversal
                                      ? 'text-red-600'
                                      : p.is_reversed
                                        ? 'text-slate-500 line-through'
                                        : 'text-emerald-700'
                                  }`}
                                >
                                  {formatToman(p.amount)}
                                </span>
                                {isReversal && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                                    ابطال #{toPersianDigits(p.reverses_payment_id)}
                                  </span>
                                )}
                                {!isReversal && p.is_reversed && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">
                                    باطل‌شده
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {toPersianDigits(formatGregorianToJalali(p.paid_on))}
                                {p.recorded_by?.name ? ` • ${p.recorded_by.name}` : ''}
                              </div>
                            </div>
                            <TuitionMethodBadge method={p.method} />
                          </div>
                          {(p.reference || p.note) && (
                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              {p.reference && (
                                <div className="font-mono tabular-nums">
                                  پیگیری: {toPersianDigits(p.reference)}
                                </div>
                              )}
                              {p.note && <div className="text-slate-500">{p.note}</div>}
                            </div>
                          )}
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <ActionButton
                              type="button"
                              variant="ghost"
                              size="sm"
                              loading={printingPaymentId === p.id}
                              onClick={() => handlePrintPaymentReceipt(p)}
                              icon={<Printer className="w-3.5 h-3.5" />}
                              className="min-h-11 text-primary hover:bg-slate-100 text-xs"
                            >
                              رسید
                            </ActionButton>
                            {isAdmin && !isReversal && !p.is_reversed && (
                              <ActionButton
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setReversingPayment(p);
                                  setReverseReason('');
                                  setReverseError('');
                                }}
                                icon={<RotateCcw className="w-3.5 h-3.5" />}
                                className="min-h-11 text-red-600 hover:bg-red-50 text-xs"
                              >
                                ابطال
                              </ActionButton>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Payments Table */}
                  <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                        <th className="py-2.5 px-3">تاریخ</th>
                        <th className="py-2.5 px-3">نوع / مبلغ</th>
                        <th className="py-2.5 px-3">روش</th>
                        <th className="py-2.5 px-3">پیگیری / یادداشت</th>
                        <th className="py-2.5 px-3">ثبت‌کننده</th>
                        <th className="py-2.5 px-3 text-center">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {details.payments.map((p) => {
                        const isReversal = p.kind === 'reversal';
                        return (
                          <tr
                            key={p.id}
                            className={
                              isReversal
                                ? 'bg-rose-50/50'
                                : p.is_reversed
                                  ? 'bg-slate-50/70 opacity-75'
                                  : 'bg-white'
                            }
                          >
                            <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                              {toPersianDigits(formatGregorianToJalali(p.paid_on))}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`font-extrabold ${
                                    isReversal
                                      ? 'text-red-600'
                                      : p.is_reversed
                                        ? 'text-slate-500 line-through'
                                        : 'text-emerald-700'
                                  }`}
                                >
                                  {formatToman(p.amount)}
                                </span>
                                {isReversal && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                                    ابطال #{toPersianDigits(p.reverses_payment_id)}
                                  </span>
                                )}
                                {!isReversal && p.is_reversed && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">
                                    باطل‌شده
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <TuitionMethodBadge method={p.method} />
                            </td>
                            <td className="py-2.5 px-3 max-w-xs">
                              {p.reference && (
                                <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                                  پیگیری: {toPersianDigits(p.reference)}
                                </div>
                              )}
                              {p.note && (
                                <div className="text-[11px] text-slate-500 mt-0.5">{p.note}</div>
                              )}
                              {!p.reference && !p.note && <span className="text-slate-400">—</span>}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                              {p.recorded_by?.name || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <ActionButton
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  loading={printingPaymentId === p.id}
                                  onClick={() => handlePrintPaymentReceipt(p)}
                                  icon={<Printer className="w-3.5 h-3.5" />}
                                  className="text-primary hover:bg-slate-100 text-[11px]"
                                >
                                  رسید
                                </ActionButton>
                                {isAdmin && !isReversal && !p.is_reversed && (
                                  <ActionButton
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setReversingPayment(p);
                                      setReverseReason('');
                                      setReverseError('');
                                    }}
                                    icon={<RotateCcw className="w-3.5 h-3.5" />}
                                    className="text-red-600 hover:bg-red-50 text-[11px]"
                                  >
                                    ابطال
                                  </ActionButton>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>

            {/* Admin-only Term Audit Log */}
            {canSeeAuditLog && (
              <div className="space-y-2.5">
                <h4 className="text-sm font-extrabold text-primary-700 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-primary" />
                  <span>تاریخچه تغییرات این ترم</span>
                </h4>

                {auditLoading ? (
                  <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                ) : auditLogs.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
                    لاگ ممیزی برای این ترم ثبت نشده است.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {auditLogs.map((log) => {
                      const diffs = buildAuditDiffEntries(log.before, log.after).filter(
                        (d) => d.changed
                      );
                      return (
                        <div
                          key={log.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-primary-700">
                                {TUITION_ACTION_LABELS[log.action] || log.action}
                              </span>
                              <span className="text-slate-500">توسط {log.actor.name}</span>
                            </div>
                            {log.created_at && (
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {toPersianDigits(formatGregorianToJalali(log.created_at))}
                              </span>
                            )}
                          </div>
                          {log.reason && (
                            <div className="text-slate-700">
                              <span className="text-slate-500">علت: </span>
                              {log.reason}
                            </div>
                          )}
                          {diffs.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {diffs.map((d) => (
                                <span
                                  key={d.key}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px]"
                                >
                                  <span className="font-bold text-slate-600">{d.label}:</span>
                                  <span className="text-slate-400 line-through">{d.beforeText}</span>
                                  <span className="text-slate-400">←</span>
                                  <span className="font-bold text-emerald-700">{d.afterText}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Reverse Payment ConfirmModal (Admin only, mandatory reason) */}
      <ConfirmModal
        isOpen={Boolean(reversingPayment)}
        title="ابطال پرداخت شهریه"
        message={
          reversingPayment
            ? `آیا از ابطال پرداخت به مبلغ ${formatToman(reversingPayment.amount)} مطمئن هستید؟ یک ردیف اصلاحی منفی ثبت خواهد شد.`
            : ''
        }
        confirmText="تأیید ابطال پرداخت"
        cancelText="انصراف"
        variant="danger"
        confirmDisabled={!reverseReason.trim()}
        onConfirm={handleConfirmReverse}
        onCancel={() => {
          setReversingPayment(null);
          setReverseReason('');
          setReverseError('');
        }}
      >
        <div>
          <label
            htmlFor="reversePaymentReason"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            علت ابطال <span className="text-red-500">*</span>
          </label>
          <textarea
            id="reversePaymentReason"
            rows={2}
            value={reverseReason}
            onChange={(e) => {
              setReverseReason(e.target.value);
              if (reverseError) setReverseError('');
            }}
            placeholder="علت ابطال این پرداخت را وارد کنید (اجباری)..."
            className={getFieldClass(Boolean(reverseError))}
          />
          <FieldError message={reverseError} />
        </div>
      </ConfirmModal>

      {/* Cancel Term ConfirmModal (Admin only, paid_total === 0, mandatory reason) */}
      <ConfirmModal
        isOpen={cancelConfirmOpen}
        title="لغو ترم شهریه"
        message="آیا از لغو این ترم مطمئن هستید؟ ترم لغوشده در محاسبه مانده لحاظ نخواهد شد."
        confirmText="لغو ترم"
        cancelText="انصراف"
        variant="danger"
        confirmDisabled={!cancelReason.trim()}
        onConfirm={handleConfirmCancelTerm}
        onCancel={() => {
          setCancelConfirmOpen(false);
          setCancelReason('');
          setCancelError('');
        }}
      >
        <div>
          <label
            htmlFor="cancelTermReason"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            علت لغو ترم <span className="text-red-500">*</span>
          </label>
          <textarea
            id="cancelTermReason"
            rows={2}
            value={cancelReason}
            onChange={(e) => {
              setCancelReason(e.target.value);
              if (cancelError) setCancelError('');
            }}
            placeholder="علت لغو این ترم را وارد کنید (اجباری)..."
            className={getFieldClass(Boolean(cancelError))}
          />
          <FieldError message={cancelError} />
        </div>
      </ConfirmModal>
    </>
  );
};
