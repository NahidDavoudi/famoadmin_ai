import React from 'react';
import { createPortal } from 'react-dom';
import type { TuitionPaymentReceipt, TuitionStudentStatement } from '../../types';
import { formatGregorianToJalali, formatJalaliLong, getTodayGregorianIso, toPersianDigits } from '../../lib/jalali';
import { formatToman } from '../../lib/money';
import {
  TUITION_PAYMENT_METHOD_LABELS,
  TUITION_SETTLEMENT_LABELS,
  TUITION_TERM_STATUS_LABELS,
} from '../../lib/tuition';

export type TuitionPrintPayload =
  | { type: 'receipt'; receipt: TuitionPaymentReceipt }
  | { type: 'statement'; statement: TuitionStudentStatement };

interface TuitionPrintSheetProps {
  payload: TuitionPrintPayload | null;
}

/**
 * Portal-mounted A4 print sheet (`#printable-tuition-sheet`) scoped via body classes
 * (`print-mode-tuition-receipt` / `print-mode-tuition-statement` + optional landscape)
 * so printing receipts or statements never conflicts with exam report cards.
 */
export const TuitionPrintSheet: React.FC<TuitionPrintSheetProps> = ({ payload }) => {
  if (!payload || typeof document === 'undefined') return null;

  const todayJalali = formatJalaliLong(getTodayGregorianIso());

  const content = (
    <div id="printable-tuition-sheet" className="hidden print:block w-full text-slate-900" dir="rtl">
      {payload.type === 'receipt' ? (
        <ReceiptPrintBody receipt={payload.receipt} todayJalali={todayJalali} />
      ) : (
        <StatementPrintBody statement={payload.statement} todayJalali={todayJalali} />
      )}
    </div>
  );

  return createPortal(content, document.body);
};

const ReceiptPrintBody: React.FC<{
  receipt: TuitionPaymentReceipt;
  todayJalali: string;
}> = ({ receipt, todayJalali }) => {
  const { payment, term, student, course } = receipt;
  const isReversal = payment.kind === 'reversal';

  return (
    <div className="space-y-4">
      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <td className="border-2 border-slate-800 p-3 bg-slate-100 text-start w-2/3">
              <div className="text-[11px] font-bold text-slate-600">گروه آموزشی فامو</div>
              <div className="text-base font-extrabold text-slate-900 mt-0.5">
                {isReversal ? 'سند ابطال پرداخت شهریه' : 'رسید پرداخت شهریه'}
              </div>
            </td>
            <td className="border-2 border-slate-800 p-3 bg-slate-50 text-end w-1/3 align-middle">
              <div className="text-xs font-extrabold text-slate-900 tabular-nums">
                شماره رسید: {toPersianDigits(receipt.receipt_number || `FMO-${payment.id}`)}
              </div>
              <div className="text-[10.5px] text-slate-600 mt-1">تاریخ چاپ: {todayJalali}</div>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <th className="bg-slate-100 text-start w-1/5">نام دانش‌آموز</th>
            <td className="font-bold w-3/10">{student.name}</td>
            <th className="bg-slate-100 text-start w-1/5">شماره تماس</th>
            <td className="tabular-nums w-3/10" dir="ltr">
              {student.phone ? toPersianDigits(student.phone) : '—'}
            </td>
          </tr>
          <tr>
            <th className="bg-slate-100 text-start">دوره آموزشی</th>
            <td className="font-bold">{course.name}</td>
            <th className="bg-slate-100 text-start">شماره ترم</th>
            <td className="tabular-nums font-bold">
              ترم {toPersianDigits(term.term_number)} ({toPersianDigits(formatGregorianToJalali(term.start_date))} تا{' '}
              {toPersianDigits(formatGregorianToJalali(term.end_date))})
            </td>
          </tr>
          <tr>
            <th className="bg-slate-100 text-start">تاریخ پرداخت</th>
            <td className="tabular-nums font-bold">
              {toPersianDigits(formatGregorianToJalali(payment.paid_on))}
            </td>
            <th className="bg-slate-100 text-start">روش پرداخت</th>
            <td>{TUITION_PAYMENT_METHOD_LABELS[payment.method] || payment.method}</td>
          </tr>
          <tr>
            <th className="bg-slate-100 text-start">مبلغ پرداختی</th>
            <td className="text-sm font-extrabold tabular-nums">{formatToman(payment.amount)}</td>
            <th className="bg-slate-100 text-start">شماره پیگیری</th>
            <td className="tabular-nums">{payment.reference ? toPersianDigits(payment.reference) : '—'}</td>
          </tr>
          <tr>
            <th className="bg-slate-100 text-start">وضعیت کل ترم</th>
            <td className="tabular-nums">
              مبلغ ترم: {formatToman(term.amount)} | پرداخت‌شده: {formatToman(term.paid_total)} | مانده:{' '}
              <strong>{formatToman(term.remaining)}</strong>
            </td>
            <th className="bg-slate-100 text-start">ثبت‌کننده</th>
            <td>{payment.recorded_by?.name || '—'}</td>
          </tr>
          {payment.note && (
            <tr>
              <th className="bg-slate-100 text-start">یادداشت</th>
              <td colSpan={3}>{payment.note}</td>
            </tr>
          )}
        </tbody>
      </table>

      <table className="w-full border-collapse print-avoid-break">
        <tbody>
          <tr>
            <td className="p-3 text-center w-1/2">
              <div className="text-xs font-bold text-slate-700 mb-10">مهر و امضای امور مالی آموزشگاه فامو</div>
              <div className="text-[10px] text-slate-400">........................................</div>
            </td>
            <td className="p-3 text-center w-1/2">
              <div className="text-xs font-bold text-slate-700 mb-10">امضای پرداخت‌کننده / ولی دانش‌آموز</div>
              <div className="text-[10px] text-slate-400">........................................</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

const StatementPrintBody: React.FC<{
  statement: TuitionStudentStatement;
  todayJalali: string;
}> = ({ statement, todayJalali }) => {
  const { student, totals, subscriptions } = statement;

  return (
    <div className="space-y-4">
      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <td className="border-2 border-slate-800 p-3 bg-slate-100 text-start w-2/3">
              <div className="text-[11px] font-bold text-slate-600">گروه آموزشی فامو</div>
              <div className="text-base font-extrabold text-slate-900 mt-0.5">
                صورت‌حساب شهریه دانش‌آموز
              </div>
            </td>
            <td className="border-2 border-slate-800 p-3 bg-slate-50 text-end w-1/3 align-middle">
              <div className="text-xs font-extrabold text-slate-900">{student.name}</div>
              {student.phone && (
                <div className="text-[10.5px] text-slate-600 tabular-nums mt-0.5" dir="ltr">
                  {toPersianDigits(student.phone)}
                </div>
              )}
              <div className="text-[10px] text-slate-500 mt-0.5">تاریخ صدور: {todayJalali}</div>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse text-center">
        <thead>
          <tr className="bg-slate-100 text-xs">
            <th className="w-1/3">جمع کل مطالبات</th>
            <th className="w-1/3">جمع کل پرداخت‌شده</th>
            <th className="w-1/3">مانده کل قابل پرداخت</th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-extrabold text-sm tabular-nums">
            <td>{formatToman(totals.amount)}</td>
            <td>{formatToman(totals.paid_total)}</td>
            <td>{formatToman(totals.remaining)}</td>
          </tr>
        </tbody>
      </table>

      {subscriptions.map((sub) => (
        <section key={sub.subscription_id} className="space-y-1.5">
          <div className="print-avoid-break bg-slate-200 border border-slate-700 px-3 py-1.5 font-extrabold text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              دوره: {sub.course.name}
              {sub.monthly_fee !== null && sub.monthly_fee !== undefined && (
                <span className="font-bold text-slate-700 mr-2 tabular-nums">
                  (شهریه ماهانه:{' '}
                  {sub.monthly_fee === 0 ? 'معاف — ۰ تومان' : formatToman(sub.monthly_fee)})
                </span>
              )}
            </span>
            <span className="tabular-nums">
              اشتراک #{toPersianDigits(sub.subscription_id)} ({toPersianDigits(sub.terms.length)} ترم)
            </span>
          </div>

          <table className="w-full border-collapse text-center">
            <thead>
              <tr className="bg-slate-800 text-white text-[10.5px]">
                <th className="w-14">ترم</th>
                <th>بازه ترم</th>
                <th className="w-24">سررسید</th>
                <th>مبلغ ترم</th>
                <th>پرداخت‌شده</th>
                <th>مانده</th>
                <th className="w-28">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {sub.terms.map((t) => (
                <tr key={t.id} className="print-avoid-break">
                  <td className="font-bold tabular-nums">{toPersianDigits(t.term_number)}</td>
                  <td className="tabular-nums">
                    {toPersianDigits(formatGregorianToJalali(t.start_date))} تا{' '}
                    {toPersianDigits(formatGregorianToJalali(t.end_date))}
                  </td>
                  <td className="tabular-nums">
                    {toPersianDigits(formatGregorianToJalali(t.due_date))}
                  </td>
                  <td className="tabular-nums font-semibold">{formatToman(t.amount)}</td>
                  <td className="tabular-nums">{formatToman(t.paid_total)}</td>
                  <td className="tabular-nums font-extrabold">{formatToman(t.remaining)}</td>
                  <td>
                    {t.status === 'cancelled'
                      ? TUITION_TERM_STATUS_LABELS.cancelled
                      : `${TUITION_SETTLEMENT_LABELS[t.settlement]}${t.is_overdue ? ' (معوق)' : ''}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
};
