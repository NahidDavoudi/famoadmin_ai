import React from 'react';
import type { TuitionPaymentMethod, TuitionSettlement, TuitionTermStatus } from '../../types';
import {
  TUITION_PAYMENT_METHOD_LABELS,
  TUITION_SETTLEMENT_LABELS,
  TUITION_TERM_STATUS_LABELS,
} from '../../lib/tuition';

const SETTLEMENT_STYLES: Record<TuitionSettlement, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  unpaid: 'bg-red-50 text-red-700 border-red-200',
  exempt: 'bg-sky-50 text-sky-700 border-sky-200',
};

const STATUS_STYLES: Record<TuitionTermStatus, string> = {
  open: 'bg-slate-100 text-slate-700 border-slate-200',
  closed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200 line-through',
};

export const TuitionSettlementBadge: React.FC<{
  settlement: TuitionSettlement;
  isOverdue?: boolean;
  status?: TuitionTermStatus;
}> = ({ settlement, isOverdue = false, status }) => {
  if (status === 'cancelled') {
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-bold ${STATUS_STYLES.cancelled}`}
      >
        {TUITION_TERM_STATUS_LABELS.cancelled}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-bold ${SETTLEMENT_STYLES[settlement]}`}
      >
        {TUITION_SETTLEMENT_LABELS[settlement]}
      </span>
      {isOverdue && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-extrabold bg-red-600 text-white border-red-700">
          معوق
        </span>
      )}
    </span>
  );
};

export const TuitionTermStatusBadge: React.FC<{ status: TuitionTermStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-bold ${STATUS_STYLES[status]}`}
  >
    {TUITION_TERM_STATUS_LABELS[status]}
  </span>
);

export const TuitionMethodBadge: React.FC<{ method: TuitionPaymentMethod }> = ({ method }) => (
  <span className="inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-semibold bg-slate-50 text-slate-700 border-slate-200">
    {TUITION_PAYMENT_METHOD_LABELS[method] || method}
  </span>
);
