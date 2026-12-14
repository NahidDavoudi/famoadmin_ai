import React from 'react';
import { Badge, type BadgeVariant } from '@famo/ui';
import type { TuitionPaymentMethod, TuitionSettlement, TuitionTermStatus } from '@famo/feature-core';
import {
  TUITION_PAYMENT_METHOD_LABELS,
  TUITION_SETTLEMENT_LABELS,
  TUITION_TERM_STATUS_LABELS,
} from '../lib/tuition';

const SETTLEMENT_VARIANTS: Record<TuitionSettlement, BadgeVariant> = {
  paid: 'success',
  partial: 'warning',
  unpaid: 'danger',
  exempt: 'info',
};

const STATUS_VARIANTS: Record<TuitionTermStatus, BadgeVariant> = {
  open: 'neutral',
  closed: 'success',
  cancelled: 'rose',
};

export const TuitionSettlementBadge: React.FC<{
  settlement: TuitionSettlement;
  isOverdue?: boolean;
  status?: TuitionTermStatus;
}> = ({ settlement, isOverdue = false, status }) => {
  if (status === 'cancelled') {
    return (
      <Badge variant="rose" strike>
        {TUITION_TERM_STATUS_LABELS.cancelled}
      </Badge>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant={SETTLEMENT_VARIANTS[settlement]}>
        {TUITION_SETTLEMENT_LABELS[settlement]}
      </Badge>
      {isOverdue && <Badge variant="danger-solid">معوق</Badge>}
    </span>
  );
};

export const TuitionTermStatusBadge: React.FC<{ status: TuitionTermStatus }> = ({ status }) => (
  <Badge variant={STATUS_VARIANTS[status]} strike={status === 'cancelled'}>
    {TUITION_TERM_STATUS_LABELS[status]}
  </Badge>
);

export const TuitionMethodBadge: React.FC<{ method: TuitionPaymentMethod }> = ({ method }) => (
  <Badge variant="neutral-subtle" className="font-semibold">
    {TUITION_PAYMENT_METHOD_LABELS[method] || method}
  </Badge>
);
