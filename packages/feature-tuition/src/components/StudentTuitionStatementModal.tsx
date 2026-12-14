import { useFeatureApi } from '@famo/feature-core';
import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Eye, Printer, Wallet } from 'lucide-react';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { formatToman } from '@famo/feature-core';
import { triggerScopedPrint, type PrintOrientation } from '@famo/feature-core';
import { translateTuitionError } from '../lib/tuition';
import type {
  ToastType,
  TuitionPaymentReceipt,
  TuitionStudentRef,
  TuitionStudentStatement,
  TuitionTerm,
  UserRole,
} from '@famo/feature-core';
import { Modal, ActionButton } from '@famo/ui';
import { TuitionSettlementBadge } from './TuitionBadges';
import { TuitionRecordPaymentModal } from './TuitionRecordPaymentModal';
import { TuitionTermDetailsModal } from './TuitionTermDetailsModal';
import { TuitionPrintSheet, type TuitionPrintPayload } from './TuitionPrintSheet';

interface StudentTuitionStatementModalProps {
  student: TuitionStudentRef | null;
  isOpen: boolean;
  userRole: UserRole | null;
  onClose: () => void;
  onChanged?: () => void | Promise<void>;
  showToast: (message: string, type?: ToastType) => void;
}

export const StudentTuitionStatementModal: React.FC<StudentTuitionStatementModalProps> = ({
  student,
  isOpen,
  userRole,
  onClose,
  onChanged,
  showToast,
}) => {
  const API = useFeatureApi();
  const [statement, setStatement] = useState<TuitionStudentStatement | null>(null);
  const [loading, setLoading] = useState(false);
  const [orientation, setOrientation] = useState<PrintOrientation>('portrait');

  const [paymentTerm, setPaymentTerm] = useState<TuitionTerm | null>(null);
  const [detailsTermId, setDetailsTermId] = useState<number | null>(null);
  const [detailsRefreshKey, setDetailsRefreshKey] = useState(0);
  const [printPayload, setPrintPayload] = useState<TuitionPrintPayload | null>(null);

  const loadStatement = useCallback(
    async (studentId: number) => {
      setLoading(true);
      try {
        const res = await API.getStudentTuitionStatement(studentId);
        setStatement(res.data);
      } catch (err) {
        showToast(translateTuitionError(err, 'خطا در بارگذاری صورت‌حساب شهریه'), 'error');
        setStatement(null);
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (isOpen && student?.id) {
      loadStatement(student.id);
    } else {
      setStatement(null);
      setPaymentTerm(null);
      setDetailsTermId(null);
    }
  }, [isOpen, student?.id, loadStatement]);

  const handlePrintStatement = () => {
    if (!statement) return;
    setPrintPayload({ type: 'statement', statement });
    triggerScopedPrint('tuition-statement', orientation);
  };

  const handlePrintReceipt = (receipt: TuitionPaymentReceipt) => {
    setPrintPayload({ type: 'receipt', receipt });
  };

  const handleRefresh = async () => {
    setDetailsRefreshKey((k) => k + 1);
    if (student?.id) {
      await loadStatement(student.id);
    }
    if (onChanged) {
      await onChanged();
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={student ? `صورت‌حساب شهریه — ${student.name}` : 'صورت‌حساب شهریه'}
        subtitle={student?.phone ? `شماره تماس: ${toPersianDigits(student.phone)}` : undefined}
        icon={<Wallet className="w-5 h-5" />}
        size="xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {statement && (
                <>
                  <select
                    aria-label="جهت چاپ صورت‌حساب"
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as PrintOrientation)}
                    className="px-2.5 py-2 border border-slate-200 rounded-xl text-xs bg-white text-slate-700 font-semibold focus:outline-none focus:border-[#445D84]"
                  >
                    <option value="portrait">A4 عمودی</option>
                    <option value="landscape">A4 افقی</option>
                  </select>
                  <ActionButton
                    type="button"
                    variant="emerald"
                    size="sm"
                    icon={<Printer className="w-4 h-4" />}
                    onClick={handlePrintStatement}
                  >
                    چاپ صورت‌حساب
                  </ActionButton>
                </>
              )}
            </div>
            <ActionButton type="button" variant="secondary" size="sm" onClick={onClose}>
              بستن
            </ActionButton>
          </div>
        }
      >
        {loading ? (
          <div className="space-y-3 py-4">
            <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        ) : !statement ? (
          <div className="p-10 text-center text-sm text-slate-500">
            اطلاعات صورت‌حساب شهریه در دسترس نیست.
          </div>
        ) : (
          <div className="space-y-5">
            {/* Overall Totals */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
                <div className="text-xs text-slate-500">جمع کل مطالبات</div>
                <div className="text-base font-extrabold text-slate-800 mt-1 tabular-nums">
                  {formatToman(statement.totals.amount)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-center">
                <div className="text-xs text-emerald-700">جمع کل پرداخت‌شده</div>
                <div className="text-base font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {formatToman(statement.totals.paid_total)}
                </div>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 text-center">
                <div className="text-xs text-red-700">مانده کل</div>
                <div className="text-base font-extrabold text-red-600 mt-1 tabular-nums">
                  {formatToman(statement.totals.remaining)}
                </div>
              </div>
            </div>

            {/* Grouped Subscriptions */}
            {statement.subscriptions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                هنوز ترم شهریه‌ای برای این دانش‌آموز ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-4">
                {statement.subscriptions.map((sub) => (
                  <section
                    key={sub.subscription_id}
                    className="rounded-2xl border border-slate-200 overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-[#445D84]/5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-[#344868]">{sub.course.name}</h4>
                        {sub.monthly_fee !== null && sub.monthly_fee !== undefined && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-white border border-slate-200 text-slate-700 tabular-nums">
                            شهریه ماهانه:{' '}
                            {sub.monthly_fee === 0
                              ? 'معاف (۰ تومان)'
                              : formatToman(sub.monthly_fee)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        اشتراک #{toPersianDigits(sub.subscription_id)} ·{' '}
                        {toPersianDigits(sub.terms.length)} ترم
                      </span>
                    </div>

                    {sub.terms.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">
                        ترمی برای این اشتراک ثبت نشده است.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-right border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                              <th className="py-2.5 px-3 text-center">ترم</th>
                              <th className="py-2.5 px-3">بازه / سررسید</th>
                              <th className="py-2.5 px-3">مبلغ</th>
                              <th className="py-2.5 px-3">پرداخت‌شده</th>
                              <th className="py-2.5 px-3">مانده</th>
                              <th className="py-2.5 px-3">وضعیت</th>
                              <th className="py-2.5 px-3 text-center">عملیات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sub.terms.map((t) => (
                              <tr key={t.id} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3 text-center font-extrabold tabular-nums">
                                  {toPersianDigits(t.term_number)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                                  <div className="text-slate-700 font-medium">
                                    {toPersianDigits(formatGregorianToJalali(t.start_date))} تا{' '}
                                    {toPersianDigits(formatGregorianToJalali(t.end_date))}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    سررسید: {toPersianDigits(formatGregorianToJalali(t.due_date))}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 tabular-nums font-bold text-slate-800 whitespace-nowrap">
                                  {formatToman(t.amount)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                                  {formatToman(t.paid_total)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums font-extrabold text-red-600 whitespace-nowrap">
                                  {formatToman(t.remaining)}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <TuitionSettlementBadge
                                    settlement={t.settlement}
                                    isOverdue={t.is_overdue}
                                    status={t.status}
                                  />
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <ActionButton
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setDetailsTermId(t.id)}
                                      icon={<Eye className="w-3.5 h-3.5" />}
                                      className="text-blue-600 hover:bg-blue-50 text-[11px]"
                                    >
                                      جزئیات
                                    </ActionButton>
                                    {t.status !== 'cancelled' && t.remaining > 0 && (
                                      <ActionButton
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setPaymentTerm(t)}
                                        icon={<Banknote className="w-3.5 h-3.5" />}
                                        className="text-emerald-700 hover:bg-emerald-50 text-[11px]"
                                      >
                                        پرداخت
                                      </ActionButton>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <TuitionRecordPaymentModal
        isOpen={Boolean(paymentTerm)}
        term={paymentTerm}
        onClose={() => setPaymentTerm(null)}
        onSuccess={handleRefresh}
        showToast={showToast}
      />

      <TuitionTermDetailsModal
        isOpen={Boolean(detailsTermId)}
        termId={detailsTermId}
        userRole={userRole}
        refreshKey={detailsRefreshKey}
        onClose={() => setDetailsTermId(null)}
        onOpenRecordPayment={(t) => setPaymentTerm(t)}
        onPrintReceipt={handlePrintReceipt}
        onChanged={handleRefresh}
        showToast={showToast}
      />

      <TuitionPrintSheet payload={printPayload} />
    </>
  );
};
