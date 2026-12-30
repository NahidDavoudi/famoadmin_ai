import React, { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, RefreshCw, X } from 'lucide-react';
import { ActionButton, formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { formatToman, type ToastType } from '@famo/feature-core';

export interface StudentTuitionReceiptItem {
  id: number;
  student_id: number;
  student_name?: string;
  student_phone?: string | null;
  term_id: number;
  term_number: number | null;
  course_name: string | null;
  amount: number;
  paid_on: string;
  tracking_code: string | null;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  approved_payment_id: number | null;
  created_at: string;
}

interface TuitionReceiptsTabProps {
  isAdmin: boolean;
  showToast: (message: string, type?: ToastType) => void;
  onApproved?: () => void;
}

function getApiBase(): string {
  const envBase =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL) ||
    'https://api.famoacademy.ir';
  const trimmed = String(envBase).replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = payload?.error?.message || `خطا (${res.status})`;
    throw new Error(msg);
  }
  return (payload?.data ?? payload) as T;
}

export const TuitionReceiptsTab: React.FC<TuitionReceiptsTabProps> = ({
  isAdmin,
  showToast,
  onApproved,
}) => {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [items, setItems] = useState<StudentTuitionReceiptItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectTarget, setRejectTarget] = useState<StudentTuitionReceiptItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadReceipts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const data = await apiJson<StudentTuitionReceiptItem[]>(`/tuition/receipts${qs}`);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت لیست رسیدها', 'error');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  const handleApprove = async (item: StudentTuitionReceiptItem) => {
    if (!window.confirm(`رسید مبلغ ${formatToman(item.amount)} برای ${item.student_name || 'دانش‌آموز'} تایید و در دفتر پرداخت ثبت شود؟`)) {
      return;
    }
    setBusyId(item.id);
    try {
      await apiJson(`/tuition/receipts/${item.id}/approve`, { method: 'POST', body: '{}' });
      showToast('رسید تایید و پرداخت ثبت شد.', 'success');
      await loadReceipts();
      onApproved?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تایید رسید', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (!reason) {
      showToast('لطفاً دلیل رد رسید را وارد کنید.', 'error');
      return;
    }
    setBusyId(rejectTarget.id);
    try {
      await apiJson(`/tuition/receipts/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      showToast('رسید رد شد.', 'success');
      setRejectTarget(null);
      setRejectReason('');
      await loadReceipts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در رد رسید', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const fileBase = getApiBase();

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {([
            ['pending', 'در انتظار بررسی'],
            ['approved', 'تایید شده'],
            ['rejected', 'رد شده'],
            ['all', 'همه'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                statusFilter === val
                  ? 'bg-primary text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <ActionButton
          type="button"
          variant="secondary"
          size="sm"
          onClick={loadReceipts}
          icon={<RefreshCw className="w-4 h-4" />}
        >
          به‌روزرسانی
        </ActionButton>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm text-slate-500">
          در حال بارگذاری رسیدها...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm text-slate-500">
          رسیدی در این وضعیت وجود ندارد.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-slate-800">
                    {item.student_name || `دانش‌آموز #${toPersianDigits(item.student_id)}`}
                  </span>
                  <span className="text-xs text-slate-500">
                    {item.course_name || 'دوره'} — ترم {toPersianDigits(item.term_number ?? '')}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      item.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : item.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {item.status === 'approved'
                      ? 'تایید شده'
                      : item.status === 'rejected'
                        ? 'رد شده'
                        : 'در انتظار بررسی'}
                  </span>
                </div>
                <div className="text-xs text-slate-600 flex flex-wrap gap-3 tabular-nums">
                  <span>مبلغ: <strong>{formatToman(item.amount)}</strong></span>
                  <span>تاریخ واریز: {formatGregorianToJalali(item.paid_on)}</span>
                  {item.tracking_code && <span>کد پیگیری: {item.tracking_code}</span>}
                </div>
                {item.note && <p className="text-xs text-slate-500">یادداشت دانش‌آموز: {item.note}</p>}
                {item.rejection_reason && (
                  <p className="text-xs text-rose-600">دلیل رد: {item.rejection_reason}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={`${fileBase}/tuition/receipts/${item.id}/file`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>مشاهده فایل</span>
                </a>
                {isAdmin && item.status === 'pending' && (
                  <>
                    <ActionButton
                      type="button"
                      size="sm"
                      disabled={busyId === item.id}
                      onClick={() => handleApprove(item)}
                      icon={<Check className="w-4 h-4" />}
                    >
                      تایید و ثبت
                    </ActionButton>
                    <ActionButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyId === item.id}
                      onClick={() => {
                        setRejectTarget(item);
                        setRejectReason('');
                      }}
                      icon={<X className="w-4 h-4" />}
                    >
                      رد رسید
                    </ActionButton>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleRejectSubmit} className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-3">
            <h3 className="font-bold text-base text-slate-800">رد رسید #{toPersianDigits(rejectTarget.id)}</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              required
              maxLength={500}
              placeholder="دلیل رد رسید (برای دانش‌آموز نمایش داده می‌شود)..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                ثبت رد رسید
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
