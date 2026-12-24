import { useFeatureApi } from '@famo/feature-core';
import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History, RefreshCw, X } from 'lucide-react';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import {
  buildAuditDiffEntries,
  translateTuitionError,
  TUITION_ACTION_LABELS,
  TUITION_ENTITY_TYPE_LABELS,
} from '../lib/tuition';
import type { ToastType, TuitionAuditLogItem } from '@famo/feature-core';
import { ActionButton, DataTable, type Column, getFieldClass, JalaliDatePicker } from '@famo/ui';

interface TuitionAuditLogTabProps {
  showToast: (message: string, type?: ToastType) => void;
}

export const TuitionAuditLogTab: React.FC<TuitionAuditLogTabProps> = ({ showToast }) => {
  const API = useFeatureApi();
  const [items, setItems] = useState<TuitionAuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [entityType, setEntityType] = useState('');
  const [entityId, setEntityId] = useState('');
  const [actorUserId, setActorUserId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadLogs = useCallback(
    async (
      targetPage = 1,
      override?: {
        entityType?: string;
        entityId?: string;
        actorUserId?: string;
        fromDate?: string;
        toDate?: string;
      }
    ) => {
      setLoading(true);
      try {
        const res = await API.getTuitionAuditLog({
          entity_type: (override?.entityType ?? entityType) || undefined,
          entity_id: (override?.entityId ?? entityId) || undefined,
          actor_user_id: (override?.actorUserId ?? actorUserId) || undefined,
          from: (override?.fromDate ?? fromDate) || undefined,
          to: (override?.toDate ?? toDate) || undefined,
          page: targetPage,
          per_page: 25,
        });
        setItems(res.data || []);
        setPage(res.pagination?.page || targetPage);
        setTotalPages(Math.max(1, res.pagination?.total_pages || 1));
        setTotal(res.pagination?.total ?? (res.data || []).length);
      } catch (err) {
        showToast(translateTuitionError(err, 'خطا در دریافت لاگ ممیزی شهریه'), 'error');
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [entityType, entityId, actorUserId, fromDate, toDate, showToast]
  );

  useEffect(() => {
    loadLogs(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasFilters = Boolean(entityType || entityId || actorUserId || fromDate || toDate);

  const handleResetFilters = () => {
    setEntityType('');
    setEntityId('');
    setActorUserId('');
    setFromDate('');
    setToDate('');
    loadLogs(1, {
      entityType: '',
      entityId: '',
      actorUserId: '',
      fromDate: '',
      toDate: '',
    });
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label
              htmlFor="auditEntityType"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              نوع موجودیت:
            </label>
            <select
              id="auditEntityType"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className={getFieldClass(false, 'py-2 text-xs')}
            >
              <option value="">همه</option>
              <option value="term">ترم شهریه</option>
              <option value="payment">پرداخت</option>
              <option value="subscription">اشتراک</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="auditEntityId"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              شناسه مورد:
            </label>
            <input
              id="auditEntityId"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={entityId}
              onChange={(e) => setEntityId(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="مثلاً 124"
              className={getFieldClass(false, 'py-2 text-xs text-left tabular-nums')}
            />
          </div>

          <div>
            <label
              htmlFor="auditActorId"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              شناسه کاربر اقدام‌کننده:
            </label>
            <input
              id="auditActorId"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={actorUserId}
              onChange={(e) => setActorUserId(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="اختیاری"
              className={getFieldClass(false, 'py-2 text-xs text-left tabular-nums')}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">از تاریخ:</label>
            <JalaliDatePicker
              value={fromDate}
              clearable
              placeholder="همه"
              onChange={(iso) => setFromDate(iso)}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">تا تاریخ:</label>
            <JalaliDatePicker
              value={toDate}
              clearable
              placeholder="همه"
              onChange={(iso) => setToDate(iso)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="text-xs text-slate-500 tabular-nums">
            مجموع موارد: <strong className="text-slate-700">{toPersianDigits(total)}</strong>
          </div>
          <div className="flex items-center gap-2">
            {hasFilters && (
              <ActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResetFilters}
                icon={<X className="w-3.5 h-3.5" />}
              >
                پاک کردن فیلترها
              </ActionButton>
            )}
            <ActionButton
              type="button"
              size="sm"
              loading={loading}
              onClick={() => loadLogs(1)}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              اعمال فیلتر
            </ActionButton>
          </div>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <History className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-600">موردی در لاگ ممیزی یافت نشد</p>
          </div>
        ) : (
          <>
            <DataTable<TuitionAuditLogItem>
              columns={[
                {
                  key: 'action',
                  header: 'عملیات / موجودیت',
                  priority: 'primary',
                  isMobileTitle: true,
                  cell: (log) => (
                    <div>
                      <div className="font-extrabold text-primary-700">
                        {TUITION_ACTION_LABELS[log.action] || log.action}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {TUITION_ENTITY_TYPE_LABELS[log.entity_type] || log.entity_type} #
                        {toPersianDigits(log.entity_id)}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'created_at',
                  header: 'تاریخ',
                  priority: 'secondary',
                  cellClassName: 'whitespace-nowrap tabular-nums text-xs text-slate-600',
                  cell: (log) =>
                    log.created_at
                      ? toPersianDigits(formatGregorianToJalali(log.created_at))
                      : '—',
                },
                {
                  key: 'actor',
                  header: 'اقدام‌کننده',
                  priority: 'secondary',
                  cell: (log) => (
                    <div>
                      <div className="font-bold text-slate-800">{log.actor.name}</div>
                      {log.actor.role && (
                        <div className="text-[10.5px] text-slate-400">{log.actor.role}</div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'diffs',
                  header: 'تغییرات (قبل ← بعد)',
                  priority: 'secondary',
                  cell: (log) => {
                    const diffs = buildAuditDiffEntries(log.before, log.after);
                    const changedDiffs = diffs.filter((d) => d.changed);
                    const displayDiffs = changedDiffs.length > 0 ? changedDiffs : diffs;
                    if (displayDiffs.length === 0) {
                      return <span className="text-slate-400">—</span>;
                    }
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {displayDiffs.map((d) => (
                          <span
                            key={d.key}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                          >
                            <span className="font-bold text-slate-600">{d.label}:</span>
                            {d.beforeText !== '—' && (
                              <>
                                <span className="text-slate-400 line-through">{d.beforeText}</span>
                                <span className="text-slate-400">←</span>
                              </>
                            )}
                            <span className="font-bold text-emerald-700">{d.afterText}</span>
                          </span>
                        ))}
                      </div>
                    );
                  },
                },
                {
                  key: 'reason',
                  header: 'علت',
                  priority: 'secondary',
                  hideWhenEmpty: true,
                  value: (log) => log.reason,
                  cell: (log) =>
                    log.reason ? (
                      <span className="text-slate-700">{log.reason}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    ),
                },
              ]}
              data={items}
              rowKey={(log) => log.id}
              ariaLabel="جدول لاگ ممیزی شهریه"
            />

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs">
                <span className="text-slate-500 tabular-nums">
                  صفحه {toPersianDigits(page)} از {toPersianDigits(totalPages)}
                </span>
                <div className="flex items-center gap-1.5">
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => loadLogs(page - 1)}
                    icon={<ChevronRight className="w-3.5 h-3.5" />}
                    className="min-h-11 md:min-h-0"
                  >
                    قبلی
                  </ActionButton>
                  <ActionButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages || loading}
                    onClick={() => loadLogs(page + 1)}
                    className="min-h-11 md:min-h-0"
                  >
                    <span>بعدی</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </ActionButton>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
