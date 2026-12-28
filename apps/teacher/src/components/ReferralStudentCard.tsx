import React from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  Loader2,
  Play,
  Square,
  XCircle,
} from 'lucide-react';
import {
  formatGradeLabel,
  formatIranTime,
  getTeacherReferralStatusView,
  type TeacherReferralItem,
  type VisibleReferralStatus,
} from '../lib/teacher-panel';

export interface ReferralStudentCardProps {
  referral: TeacherReferralItem;
  sessionClosed: boolean;
  isOnline: boolean;
  isBusy: boolean;
  onStart: (referral: TeacherReferralItem) => void;
  onRequestEnd: (referral: TeacherReferralItem) => void;
  onOpenQuestions?: (referral: TeacherReferralItem) => void;
}

function StatusIcon({ status }: { status: VisibleReferralStatus }) {
  switch (status) {
    case 'referred':
      return <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'in_progress':
      return <Play className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'completed':
      return <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'no_show':
      return <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export const ReferralStudentCard: React.FC<ReferralStudentCardProps> = ({
  referral,
  sessionClosed,
  isOnline,
  isBusy,
  onStart,
  onRequestEnd,
  onOpenQuestions,
}) => {
  const statusView = getTeacherReferralStatusView(referral.status);
  const gradeLabel = formatGradeLabel(referral.grade);
  const metaParts = [gradeLabel, referral.field].filter(Boolean);

  const canStart = referral.status === 'referred' && !sessionClosed;
  const canEnd = referral.status === 'in_progress' && !sessionClosed;

  return (
    <article
      data-referral-id={referral.id}
      data-referral-status={referral.status}
      className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col justify-between gap-3.5"
    >
      {/* Student Identity & Status */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-slate-900 leading-snug break-words">
              {referral.student_name}
            </h3>
            {metaParts.length > 0 && (
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                {metaParts.map((part, idx) => (
                  <React.Fragment key={`${part}-${idx}`}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>{part}</span>
                  </React.Fragment>
                ))}
              </p>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap ${statusView.badgeClass}`}
          >
            <StatusIcon status={referral.status} />
            <span>{statusView.label}</span>
          </span>
        </div>

        {/* Report Card Ready Indicator */}
        {referral.report_card_ready && (
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
            <FileCheck2 className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>کارنامه آماده است</span>
          </div>
        )}

        {/* Timestamps (Clean, Non-tabular, Readable on 360px) */}
        <dl className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1 border-t border-slate-100 tabular-nums">
          <div className="flex items-center gap-1">
            <dt className="text-slate-500">ارجاع:</dt>
            <dd className="font-semibold text-slate-800">
              {formatIranTime(referral.referred_at)}
            </dd>
          </div>

          {referral.started_at && (
            <div className="flex items-center gap-1">
              <dt className="text-slate-500">شروع:</dt>
              <dd className="font-semibold text-sky-900">
                {formatIranTime(referral.started_at)}
              </dd>
            </div>
          )}

          {referral.ended_at && (
            <div className="flex items-center gap-1">
              <dt className="text-slate-500">پایان:</dt>
              <dd className="font-semibold text-emerald-900">
                {formatIranTime(referral.ended_at)}
              </dd>
            </div>
          )}
        </dl>
      </div>

      {/* Large One-Handed Action CTA (>= 48px) */}
      {canStart && (
        <button
          type="button"
          disabled={!isOnline || isBusy}
          aria-busy={isBusy}
          onClick={() => onStart(referral)}
          className="w-full min-h-[48px] px-4 rounded-xl bg-accent hover:bg-accent/90 active:scale-[0.98] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1"
        >
          {isBusy ? (
            <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Play className="w-5 h-5 shrink-0" aria-hidden="true" />
          )}
          <span>{isBusy ? 'در حال شروع...' : 'شروع رفع اشکال'}</span>
        </button>
      )}

      {canEnd && (
        <button
          type="button"
          disabled={!isOnline || isBusy}
          aria-busy={isBusy}
          onClick={() => onRequestEnd(referral)}
          className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-1"
        >
          {isBusy ? (
            <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Square className="w-4 h-4 shrink-0 fill-current" aria-hidden="true" />
          )}
          <span>{isBusy ? 'در حال ثبت پایان...' : 'پایان'}</span>
        </button>
      )}

      {onOpenQuestions && referral.status !== 'no_show' && (
        <button
          type="button"
          disabled={!isOnline}
          onClick={() => onOpenQuestions(referral)}
          className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-800 text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ClipboardList className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{referral.status === 'in_progress' ? 'ادامه رفع اشکال' : 'سؤال‌های آزمون'}</span>
        </button>
      )}
    </article>
  );
};
