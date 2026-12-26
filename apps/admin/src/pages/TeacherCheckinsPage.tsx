import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  QrCode,
  PenLine,
  RefreshCw,
  Filter,
  UserCheck,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { isApiError } from '@famo/api-client';
import {
  ActionButton,
  Badge,
  DataTable,
  FilterBar,
  JalaliDatePicker,
  toPersianDigits,
  useHasOuterTabGroup,
  type ActiveFilterChip,
  type Column,
} from '@famo/ui';
import { famoApiClient } from '../lib/api-client';
import { canAccessAdminOnlySections } from '../lib/admissions-testimonials';
import {
  formatCheckinDateTimeJalali,
  normalizeTeacherCheckinsList,
  type TeacherCheckinMethod,
  type TeacherCheckinRecord,
} from '../lib/daily-session-admin';
import { AdminOnlyGuard } from '../components/AdminOnlyGuard';
import type { ToastType, UserRole } from '../types';

export interface TeacherCheckinsPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
  authLoaded?: boolean;
}

type MethodFilter = '' | TeacherCheckinMethod;

export const TeacherCheckinsPage: React.FC<TeacherCheckinsPageProps> = ({
  showToast,
  userRole,
  authLoaded = true,
}) => {
  const isAdmin = authLoaded && canAccessAdminOnlySections(userRole);

  const [checkins, setCheckins] = useState<TeacherCheckinRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('');

  const loadCheckins = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    if (dateFrom && dateTo && dateTo < dateFrom) {
      showToast('تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد', 'warning');
      return;
    }

    setLoading(true);
    setForbidden(false);
    try {
      const res = await famoApiClient.checkins.list({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        method: methodFilter || undefined,
      });
      setCheckins(normalizeTeacherCheckinsList(res.data));
    } catch (err) {
      if (isApiError(err) && err.isForbidden) {
        setForbidden(true);
        showToast('دسترسی ندارید', 'error');
      } else {
        showToast((err as Error).message || 'خطا در بارگذاری گزارش ورود مدرسین', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, dateFrom, dateTo, methodFilter, showToast]);

  useEffect(() => {
    if (authLoaded && isAdmin) {
      loadCheckins();
    } else if (authLoaded && !isAdmin) {
      setLoading(false);
    }
  }, [authLoaded, isAdmin, loadCheckins]);

  const stats = useMemo(() => {
    const manualCount = checkins.filter((c) => c.method === 'manual').length;
    const qrCount = checkins.length - manualCount;
    return { total: checkins.length, qrCount, manualCount };
  }, [checkins]);

  if (authLoaded && (!isAdmin || forbidden)) {
    return <AdminOnlyGuard />;
  }

  const hasActiveFilters = Boolean(dateFrom || dateTo || methodFilter);

  const renderMethodBadge = (method: TeacherCheckinMethod) => {
    if (method === 'manual') {
      return (
        <Badge variant="warning" size="sm">
          <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
          <span>ثبت دستی</span>
        </Badge>
      );
    }
    return (
      <Badge variant="success" size="sm">
        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
        <span>اسکن QR</span>
      </Badge>
    );
  };

  const columns: Column<TeacherCheckinRecord>[] = [
    {
      key: 'instructor_name',
      header: 'مدرس',
      priority: 'primary',
      cellClassName: 'font-semibold text-slate-800 whitespace-normal break-words',
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-slate-800">{row.instructor_name}</span>
          {row.is_guest && (
            <Badge variant="warning" size="sm">
              مهمان
            </Badge>
          )}
          {row.classroom_name && (
            <span className="text-[11px] text-slate-500">({row.classroom_name})</span>
          )}
        </div>
      ),
    },
    {
      key: 'checked_in_at',
      header: 'تاریخ و ساعت ورود',
      priority: 'secondary',
      headerClassName: 'w-44',
      cellClassName: 'w-44 tabular-nums',
      cell: (row) => {
        const { dateLabel, timeLabel } = formatCheckinDateTimeJalali(
          row.checked_in_at || row.session_date
        );
        return (
          <div className="flex flex-col text-xs">
            <span className="font-semibold text-slate-700">{dateLabel}</span>
            {timeLabel !== '—' && (
              <span className="text-slate-500 inline-flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>ساعت {timeLabel}</span>
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'method',
      header: 'روش ثبت',
      priority: 'secondary',
      headerClassName: 'w-32',
      cellClassName: 'w-32',
      cell: (row) => renderMethodBadge(row.method),
    },
    {
      key: 'recorded_by',
      header: 'ثبت‌شده توسط',
      priority: 'secondary',
      cellClassName: 'text-slate-600 whitespace-normal break-words',
      cell: (row) => {
        if (row.method === 'manual') {
          return (
            <div className="space-y-1 text-xs">
              <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>
                  {row.recorded_by_name ||
                    (row.recorded_by_id
                      ? `کاربر #${toPersianDigits(row.recorded_by_id)}`
                      : 'مدیر داخلی')}
                </span>
              </div>
              {row.reason && (
                <div className="text-slate-500 leading-relaxed">علت: {row.reason}</div>
              )}
            </div>
          );
        }
        return <span className="text-xs text-slate-400">خود مدرس (اسکن کد)</span>;
      },
    },
  ];

  const hasOuterGroupHeader = useHasOuterTabGroup();

  return (
    <div id="page-teacher-checkins" className="space-y-5">
      <div className={`flex flex-col sm:flex-row ${hasOuterGroupHeader ? 'justify-end' : 'justify-between'} items-start sm:items-center gap-3`}>
        {!hasOuterGroupHeader && (
          <div>
            <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
              <QrCode className="w-6 h-6" aria-hidden="true" />
              <span>ورود مدرسین</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              گزارش ورود روزانه مدرسین به جلسه‌ها (اسکن QR و ثبت دستی توسط مدیر داخلی)
            </p>
          </div>
        )}

        <ActionButton
          type="button"
          variant="secondary"
          onClick={loadCheckins}
          disabled={loading}
          icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />}
          className="w-full sm:w-auto px-4 py-2.5 whitespace-nowrap"
        >
          به‌روزرسانی
        </ActionButton>
      </div>

      {/* Unified Filter Bar (Date/Method Modal + Compact Counters) */}
      {(() => {
        const activeChips: ActiveFilterChip[] = [];
        if (dateFrom) {
          activeChips.push({
            key: 'from',
            label: `از: ${toPersianDigits(dateFrom)}`,
            onRemove: () => setDateFrom(''),
          });
        }
        if (dateTo) {
          activeChips.push({
            key: 'to',
            label: `تا: ${toPersianDigits(dateTo)}`,
            onRemove: () => setDateTo(''),
          });
        }
        if (methodFilter) {
          activeChips.push({
            key: 'method',
            label: methodFilter === 'qr' ? 'روش: اسکن QR' : 'روش: ثبت دستی',
            onRemove: () => setMethodFilter(''),
          });
        }
        return (
          <FilterBar
            activeCount={activeChips.length}
            modalTitle="فیلترهای ورود مدرسین"
            filterButtonAriaLabel="باز کردن فیلترهای ورود مدرسین"
            showFilterLabel
            onReset={() => {
              setDateFrom('');
              setDateTo('');
              setMethodFilter('');
            }}
            activeChips={activeChips}
            startSlot={
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="info" size="sm">
                  کل ورودها: {toPersianDigits(stats.total)}
                </Badge>
                <Badge variant="success" size="sm">
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>اسکن QR: {toPersianDigits(stats.qrCount)}</span>
                </Badge>
                <Badge variant="warning" size="sm">
                  <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ثبت دستی: {toPersianDigits(stats.manualCount)}</span>
                </Badge>
              </div>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">از تاریخ</label>
                <JalaliDatePicker
                  value={dateFrom}
                  onChange={(iso) => setDateFrom(iso)}
                  placeholder="انتخاب تاریخ شروع..."
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">تا تاریخ</label>
                <JalaliDatePicker
                  value={dateTo}
                  onChange={(iso) => setDateTo(iso)}
                  placeholder="انتخاب تاریخ پایان..."
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="checkin-method-filter" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  روش ثبت ورود
                </label>
                <select
                  id="checkin-method-filter"
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value as MethodFilter)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:border-primary"
                >
                  <option value="">همه روش‌ها</option>
                  <option value="qr">اسکن QR</option>
                  <option value="manual">ثبت دستی</option>
                </select>
              </div>
            </div>
          </FilterBar>
        );
      })()}

      {/* Results Table */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : checkins.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
            <QrCode className="w-8 h-8" aria-hidden="true" />
          </div>
          <h3 className="text-base font-bold text-slate-700 mb-1.5">
            موردی برای ورود مدرسین یافت نشد
          </h3>
          <p className="text-xs sm:text-sm text-slate-500">
            {hasActiveFilters
              ? 'با فیلترهای انتخاب‌شده موردی ثبت نشده است. بازه تاریخ یا روش ثبت را تغییر دهید.'
              : 'هنوز هیچ ورودی برای مدرسین ثبت نشده است.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <DataTable
            columns={columns}
            data={checkins}
            rowKey={(row) => row.id}
            ariaLabel="جدول ورود مدرسین"
            renderMobileCard={(row) => {
              const { dateLabel, timeLabel } = formatCheckinDateTimeJalali(
                row.checked_in_at || row.session_date
              );
              return (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-extrabold text-slate-900">
                          {row.instructor_name}
                        </span>
                        {row.is_guest && (
                          <Badge variant="warning" size="sm">
                            مهمان
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {dateLabel}
                        {timeLabel !== '—' ? ` • ساعت ${timeLabel}` : ''}
                      </div>
                    </div>
                    {renderMethodBadge(row.method)}
                  </div>

                  {row.method === 'manual' && (
                    <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                        <UserCheck className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                        <span>
                          ثبت‌شده توسط:{' '}
                          {row.recorded_by_name ||
                            (row.recorded_by_id
                              ? `کاربر #${toPersianDigits(row.recorded_by_id)}`
                              : 'مدیر داخلی')}
                        </span>
                      </div>
                      {row.reason && (
                        <div className="text-amber-800">علت: {row.reason}</div>
                      )}
                    </div>
                  )}
                </div>
              );
            }}
          />
        </div>
      )}
    </div>
  );
};
