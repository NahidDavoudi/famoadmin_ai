import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react';
import { toPersianDigits } from '@famo/ui';
import type { PageId } from '../types';

interface AtRiskStudent {
  student_id: number;
  name: string;
  grade: number | null;
  field: string | null;
  risk_level: 'high' | 'medium' | 'low';
  risk_score: number;
  reasons: string[];
}

interface SmartAlertsResponse {
  summary: {
    pending_receipts: number;
    overdue_terms: number;
    high_risk_students: number;
    medium_risk_students: number;
    inactive_report_students: number;
    total_alerts: number;
  };
  at_risk_students: AtRiskStudent[];
}

function getApiBase(): string {
  const envBase =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL) ||
    'https://api.famoacademy.ir';
  const trimmed = String(envBase).replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

interface SmartAlertsCardProps {
  onNavigate?: (page: PageId) => void;
}

export const SmartAlertsCard: React.FC<SmartAlertsCardProps> = ({ onNavigate }) => {
  const [data, setData] = useState<SmartAlertsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/dashboard/smart-alerts?limit=8`, {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('خطا در دریافت هشدارهای هوشمند');
      }
      const payload = await res.json();
      setData(payload?.data || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const summary = data?.summary;
  const students = data?.at_risk_students ?? [];

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-primary">
          <Sparkles className="w-5 h-5 text-amber-500" aria-hidden="true" />
          <span>هشدارهای هوشمند پیش‌نگر</span>
        </h2>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-primary px-2.5 py-1.5 rounded-lg border border-slate-200"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>به‌روزرسانی</span>
        </button>
      </div>

      {error ? (
        <div className="text-xs text-rose-600 py-2">{error}</div>
      ) : loading && !data ? (
        <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => onNavigate?.('tuition')}
              className="text-right rounded-xl border border-slate-200 p-3 hover:border-primary/40 transition"
            >
              <div className="text-xs text-slate-500">رسید در انتظار بررسی</div>
              <div className="text-lg font-bold text-primary tabular-nums mt-0.5">
                {toPersianDigits(summary?.pending_receipts ?? 0)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('tuition')}
              className="text-right rounded-xl border border-slate-200 p-3 hover:border-primary/40 transition"
            >
              <div className="text-xs text-slate-500">ترم شهریه معوق</div>
              <div className="text-lg font-bold text-amber-600 tabular-nums mt-0.5">
                {toPersianDigits(summary?.overdue_terms ?? 0)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('students')}
              className="text-right rounded-xl border border-slate-200 p-3 hover:border-primary/40 transition"
            >
              <div className="text-xs text-slate-500">دانش‌آموز پرخطر</div>
              <div className="text-lg font-bold text-rose-600 tabular-nums mt-0.5">
                {toPersianDigits(summary?.high_risk_students ?? 0)}
              </div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('reports')}
              className="text-right rounded-xl border border-slate-200 p-3 hover:border-primary/40 transition"
            >
              <div className="text-xs text-slate-500">بدون گزارش (۵+ روز)</div>
              <div className="text-lg font-bold text-slate-700 tabular-nums mt-0.5">
                {toPersianDigits(summary?.inactive_report_students ?? 0)}
              </div>
            </button>
          </div>

          {students.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>در حال حاضر هیچ دانش‌آموزی در وضعیت پرخطر شناسایی نشده است.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {students.map((s) => (
                <div key={s.student_id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 ${s.risk_level === 'high' ? 'text-rose-500' : 'text-amber-500'}`}
                      />
                      <span className="font-semibold text-sm text-slate-800">{s.name}</span>
                      {s.grade && (
                        <span className="text-xs text-slate-500">
                          پایه {toPersianDigits(s.grade)} {s.field || ''}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{s.reasons.join(' · ')}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 w-fit ${
                      s.risk_level === 'high'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    ریسک {toPersianDigits(s.risk_score)}٪
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
