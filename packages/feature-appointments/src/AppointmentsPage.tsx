import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Calendar,
  Clock,
  Send,
  History,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Plus,
  Trash2,
  Search,
  Users,
  Phone,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  UserCheck,
  AlertCircle,
  MessageSquare,
  X,
  PhoneOff,
  UserPlus,
  Star,
  LogIn,
  LogOut,
  RotateCcw,
  Check,
  ClipboardList,
  Save,
} from 'lucide-react';
import type {
  AcademicField,
  AppointmentRecord,
  AppointmentSmsPreviewItem,
  AppointmentSmsPreviewSummary,
  AppointmentSmsLogItem,
  AppointmentSmsLogStatus,
  AppointmentSortKey,
  AppointmentStatus,
  ParentContactRecord,
  SortOrder,
  WeeklySessionInfo,
  ToastType,
  Student,
  UserRole,
} from '@famo/feature-core';
import { useFeatureApi, StudentParentContactsModal } from '@famo/feature-core';
import {
  DataTable,
  PageTabs,
  useHasOuterTabGroup,
  type Column,
  type PageTabItem,
  ActionButton,
  ConfirmModal,
} from '@famo/ui';
import { useTableSort, type TableSortConfig, type TableSortState } from '@famo/ui';
import {
  formatGregorianToJalali,
  getJalaliMonths,
  getTodayGregorianIso,
  toJalali,
  toPersianDigits,
  JALALI_WEEKDAYS,
} from '@famo/ui';
import { JalaliWeekCalendarModal } from './components/JalaliWeekCalendarModal';
import {
  normalizeTimeInput,
  isValidAppointmentTimeHm,
  computeSpreadsheetSyncPlan,
  type ExistingDayAppointment,
} from './lib/appointments-logic';

export interface AppointmentsPageProps {
  showToast: (message: string, type?: ToastType) => void;
  extraTabs?: readonly AppointmentsExtraTab[];
  userRole?: UserRole | null;
}

export type AppointmentMainTab = 'appointments' | 'list' | (string & {});

export interface AppointmentsExtraTab {
  id: string;
  label: string;
  icon?: React.ReactNode;
  render: (ctx: {
    items: AppointmentSmsPreviewItem[];
    showToast: (message: string, type?: ToastType) => void;
  }) => React.ReactNode;
}

const APPOINTMENTS_SORT_CONFIG: TableSortConfig<AppointmentSortKey> = {
  allowedKeys: ['appointment_date', 'time', 'student', 'status'],
  defaultSort: 'appointment_date',
  defaultOrder: 'desc',
  paginationParam: 'perPage',
  columns: [
    { key: 'appointment_date', label: 'تاریخ نوبت', defaultOrder: 'desc' },
    { key: 'time', label: 'ساعت نوبت', defaultOrder: 'asc' },
    { key: 'student', label: 'دانش‌آموز', defaultOrder: 'asc' },
    { key: 'status', label: 'وضعیت', defaultOrder: 'desc' },
  ],
};

const APPOINTMENT_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: 'زمان‌بندی‌شده', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  confirmed: { label: 'تأییدشده', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending: { label: 'در انتظار', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  completed: { label: 'انجام‌شده', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  done: { label: 'انجام‌شده', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelled: { label: 'لغوشده', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  canceled: { label: 'لغوشده', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  absent: { label: 'غایب', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function getInitialAppointmentsSubtab(
  extraTabIds: readonly string[]
): AppointmentMainTab {
  if (typeof window === 'undefined') return 'appointments';
  const sub = new URLSearchParams(window.location.search).get('subtab');
  if (sub === 'list') return sub;
  if (sub && extraTabIds.includes(sub)) return sub;
  return 'appointments';
}

type SpreadsheetField = 'تجربی' | 'ریاضی' | 'انسانی';

const ACADEMIC_FIELDS: SpreadsheetField[] = ['تجربی', 'ریاضی', 'انسانی'];

const WEEKDAY_LETTERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

function parseIsoToJalaliTuple(iso: string): [number, number, number] | null {
  const clean = iso.split('T')[0].split(' ')[0];
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return toJalali(parts[0], parts[1], parts[2]);
}

function formatWeekRangeLabel(satIso: string, friIso: string): string {
  const months = getJalaliMonths();
  const s = parseIsoToJalaliTuple(satIso);
  const e = parseIsoToJalaliTuple(friIso);
  if (!s || !e) {
    return `${toPersianDigits(formatGregorianToJalali(satIso))} تا ${toPersianDigits(formatGregorianToJalali(friIso))}`;
  }
  const [sy, sm, sd] = s;
  const [ey, em, ed] = e;
  if (sy !== ey) {
    return `${toPersianDigits(sd)} ${months[sm - 1]} ${toPersianDigits(sy)} تا ${toPersianDigits(ed)} ${months[em - 1]} ${toPersianDigits(ey)}`;
  }
  return `${toPersianDigits(sd)} ${months[sm - 1]} تا ${toPersianDigits(ed)} ${months[em - 1]}`;
}

function formatShortDayJalaliLabel(iso: string): string {
  const months = getJalaliMonths();
  const tuple = parseIsoToJalaliTuple(iso);
  if (!tuple) return toPersianDigits(formatGregorianToJalali(iso));
  const [gy, gm, gd] = iso.split('-').map(Number);
  const weekdayIdx = !Number.isNaN(gy) && !Number.isNaN(gm) && !Number.isNaN(gd)
    ? (new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay() + 1) % 7
    : -1;
  const weekday = weekdayIdx >= 0 ? JALALI_WEEKDAYS[weekdayIdx] : '';
  return `${weekday ? `${weekday} ` : ''}${toPersianDigits(tuple[2])} ${months[tuple[1] - 1]}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return getTodayGregorianIso();
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getSaturdayOfWeek(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return getTodayGregorianIso();
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const diffFromSaturday = (d.getUTCDay() + 1) % 7;
  d.setUTCDate(d.getUTCDate() - diffFromSaturday);
  return d.toISOString().slice(0, 10);
}

function buildWeekSession(
  weekStartIso: string,
  id: number,
  customTitle?: string
): WeeklySessionInfo {
  const satIso = getSaturdayOfWeek(weekStartIso);
  const friIso = addDaysIso(satIso, 6);
  const startJalali = formatGregorianToJalali(satIso);
  const endJalali = formatGregorianToJalali(friIso);
  return {
    id,
    title:
      customTitle ||
      `${toPersianDigits(startJalali)} تا ${toPersianDigits(endJalali)}`,
    week_date: satIso,
    start_date_jalali: startJalali,
    end_date_jalali: endJalali,
  };
}

export const AppointmentsPage: React.FC<AppointmentsPageProps> = ({
  showToast,
  extraTabs = [],
  userRole = null,
}) => {
  const API = useFeatureApi();
  const todayIso = useMemo(() => getTodayGregorianIso(), []);
  const initialSatIso = useMemo(() => getSaturdayOfWeek(todayIso), [todayIso]);

  // Navigation & Compact Week Selection
  const [activeTab, setActiveTab] = useState<AppointmentMainTab>(() =>
    getInitialAppointmentsSubtab(extraTabs.map((t) => t.id))
  );
  const [weeks, setWeeks] = useState<WeeklySessionInfo[]>(() => [
    buildWeekSession(initialSatIso, 1, 'هفته جاری'),
  ]);
  const [selectedWeekId, setSelectedWeekId] = useState<number>(1);

  // Excel-like Appointment Sheet State: Field Tab + Selected Day + Inline Time Drafts
  const [appointmentFieldTab, setAppointmentFieldTab] =
    useState<SpreadsheetField>('تجربی');
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [draftTimesByDay, setDraftTimesByDay] = useState<
    Record<string, Record<number, string>>
  >({});
  const [allAppointments, setAllAppointments] = useState<AppointmentRecord[]>([]);
  const [listAppointments, setListAppointments] = useState<AppointmentRecord[]>([]);
  const [listLoading, setListLoading] = useState<boolean>(false);
  const [listPage, setListPage] = useState<number>(1);
  const [listTotalPages, setListTotalPages] = useState<number>(1);
  const [listTotal, setListTotal] = useState<number>(0);
  const [isSubmittingSheet, setIsSubmittingSheet] = useState<boolean>(false);
  const [isSavingOnly, setIsSavingOnly] = useState<boolean>(false);
  const timeInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const listSortRef = useRef<ReturnType<typeof useTableSort<AppointmentSortKey>> | null>(null);

  // Backend Data State
  const [items, setItems] = useState<AppointmentSmsPreviewItem[]>([]);
  const [previewStudentIds, setPreviewStudentIds] = useState<Set<number>>(
    () => new Set()
  );
  const [serverSummary, setServerSummary] =
    useState<AppointmentSmsPreviewSummary | null>(null);
  const [smsLogs, setSmsLogs] = useState<AppointmentSmsLogItem[]>([]);
  const [parentContactsMap, setParentContactsMap] = useState<
    Record<number, ParentContactRecord[]>
  >({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorState, setErrorState] = useState<string | null>(null);

  // Send SMS Confirmation Modal State
  const [isSendConfirmOpen, setIsSendConfirmOpen] = useState<boolean>(false);

  // SMS Log Drawer State
  const [isLogDrawerOpen, setIsLogDrawerOpen] = useState<boolean>(false);
  const [logStatusFilter, setLogStatusFilter] = useState<
    'all' | AppointmentSmsLogStatus
  >('all');
  const filteredLogs = useMemo(() => {
    if (logStatusFilter === 'all') return smsLogs;
    return smsLogs.filter((log) => log.status === logStatusFilter);
  }, [smsLogs, logStatusFilter]);

  // Parent Contacts Modal State (/api/v1/students/{studentId}/parent-contacts)
  const [contactModalStudent, setContactModalStudent] =
    useState<AppointmentSmsPreviewItem | null>(null);

  // Week Calendar Modal State
  const [isNewWeekModalOpen, setIsNewWeekModalOpen] = useState<boolean>(false);

  const currentWeek = useMemo(
    () => weeks.find((w) => w.id === selectedWeekId) || weeks[0],
    [weeks, selectedWeekId]
  );

  const currentWeekEndIso = useMemo(
    () => addDaysIso(currentWeek.week_date, 6),
    [currentWeek.week_date]
  );

  const weekRangeLabel = useMemo(
    () => formatWeekRangeLabel(currentWeek.week_date, currentWeekEndIso),
    [currentWeek.week_date, currentWeekEndIso]
  );

  // Days of the current Saturday–Friday week
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const iso = addDaysIso(currentWeek.week_date, idx);
      const jalali = formatGregorianToJalali(iso);
      const shortJalali = jalali.slice(5); // MM/DD
      const tuple = parseIsoToJalaliTuple(iso);
      const dayNumber = tuple ? String(tuple[2]) : jalali.slice(8);
      return {
        iso,
        weekday: JALALI_WEEKDAYS[idx] || '',
        letter: WEEKDAY_LETTERS[idx] || '',
        dayNumber,
        jalali,
        shortJalali,
      };
    });
  }, [currentWeek.week_date]);

  // Keep selectedDayIso inside currentWeek when week changes
  useEffect(() => {
    const start = currentWeek.week_date;
    const end = addDaysIso(start, 6);
    if (selectedDayIso < start || selectedDayIso > end) {
      setSelectedDayIso(start);
    }
  }, [currentWeek.week_date, selectedDayIso]);


  // Fetch preview, students list, appointments list, logs
  const fetchWeekData = useCallback(
    async (weekDate: string, showRefreshToast = false) => {
      setIsLoading(true);
      setErrorState(null);
      try {
        const [previewRes, logRes, apptsRes, studentsRes] =
          await Promise.allSettled([
            API.getAppointmentsSmsPreview(weekDate),
            API.getAppointmentsSmsLog({ week_date: weekDate, per_page: 50 }),
            API.getAppointmentsList({ page: 1, per_page: 200 }),
            API.getStudentsList(),
          ]);

        let mergedItems: AppointmentSmsPreviewItem[] = [];

        if (previewRes.status === 'fulfilled') {
          const data = previewRes.value.data;
          mergedItems = [...(data?.items || [])];
          setPreviewStudentIds(new Set(mergedItems.map((i) => i.student_id)));
          setServerSummary(data?.summary || null);

          if (data?.week_start) {
            const startJalali =
              data.week_start_jalali || formatGregorianToJalali(data.week_start);
            const endJalali =
              data.week_end_jalali ||
              formatGregorianToJalali(
                data.week_end || addDaysIso(data.week_start, 6)
              );
            setWeeks((prev) =>
              prev.map((w) =>
                w.week_date === weekDate
                  ? {
                      ...w,
                      start_date_jalali: startJalali,
                      end_date_jalali: endJalali,
                    }
                  : w
              )
            );
          }
        } else {
          setPreviewStudentIds(new Set());
          setServerSummary(null);
          const errMsg =
            (previewRes.reason as Error)?.message ||
            'خطا در دریافت لیست نوبت‌های هفتگی از سرور';
          setErrorState(errMsg);
          showToast(errMsg, 'error');
        }

        // Merge any active students from /api/v1/students if not already present in preview
        if (studentsRes.status === 'fulfilled') {
          const rawStudents: Student[] = studentsRes.value.data || [];
          const knownIds = new Set(mergedItems.map((i) => i.student_id));
          for (const st of rawStudents) {
            if (st.is_active !== 0 && !knownIds.has(st.id)) {
              knownIds.add(st.id);
              mergedItems.push({
                student_id: st.id,
                student_name: st.name,
                grade: st.grade,
                field: st.field,
                status: 'no_appointment',
                recipient_type: 'parent',
                parent_name: null,
                mobile: null,
                mobile_mask: null,
                appointment_id: null,
                appointment_date: null,
                start_time: null,
                end_time: null,
                appointment_at: null,
                active_appointments_count: 0,
                multiple_appointments: false,
                last_error: null,
                last_sent_at: null,
                attempts: 0,
              });
            }
          }
        }

        setItems(mergedItems);

        if (studentsRes.status === 'rejected' && previewRes.status === 'fulfilled') {
          showToast(
            (studentsRes.reason as Error)?.message || 'خطا در دریافت لیست دانش‌آموزان',
            'error'
          );
        }

        if (apptsRes.status === 'fulfilled') {
          setAllAppointments(apptsRes.value.data || []);
        } else {
          setAllAppointments([]);
          if (previewRes.status === 'fulfilled') {
            showToast(
              (apptsRes.reason as Error)?.message || 'خطا در دریافت لیست نوبت‌ها',
              'error'
            );
          }
        }

        if (logRes.status === 'fulfilled') {
          setSmsLogs(logRes.value.data?.items || []);
        } else {
          setSmsLogs([]);
          if (previewRes.status === 'fulfilled') {
            showToast(
              (logRes.reason as Error)?.message || 'خطا در دریافت گزارش پیامک نوبت‌ها',
              'error'
            );
          }
        }

        if (showRefreshToast && previewRes.status === 'fulfilled') {
          showToast('اطلاعات نوبت‌ها از سرور بروزرسانی شد', 'info');
        }
      } catch (err) {
        const errMsg = (err as Error)?.message || 'خطا در برقراری ارتباط با سرور';
        setItems([]);
        setPreviewStudentIds(new Set());
        setServerSummary(null);
        setSmsLogs([]);
        setErrorState(errMsg);
        showToast(errMsg, 'error');
      } finally {
        setIsLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchWeekData(currentWeek.week_date, false);
  }, [currentWeek.week_date, fetchWeekData]);

  const fetchPaginatedAppointments = useCallback(
    async (
      targetPage?: number,
      sortOverride?: { sort?: AppointmentSortKey; order?: SortOrder },
      silent = false
    ) => {
      const pageToLoad = targetPage ?? listSortRef.current?.page ?? 1;
      const activeSort = sortOverride?.sort ?? listSortRef.current?.sort ?? 'appointment_date';
      const activeOrder = sortOverride?.order ?? listSortRef.current?.order ?? 'desc';
      const guard = listSortRef.current?.startRequest();
      listSortRef.current?.setPage(pageToLoad);

      if (!silent) {
        setListLoading(true);
      }
      try {
        const res = await API.getAppointmentsList(
          {
            page: pageToLoad,
            perPage: 20,
            sort: activeSort,
            order: activeOrder,
          },
          guard?.signal
        );
        if (guard && !guard.isLatest()) return;

        const rows = res.data || [];
        setListAppointments(rows);
        setListPage(res.pagination?.page || pageToLoad);
        setListTotalPages(Math.max(1, res.pagination?.total_pages || 1));
        setListTotal(res.pagination?.total ?? rows.length);
        listSortRef.current?.syncFromResponse(res.pagination);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || (guard && !guard.isLatest())) {
          return;
        }
        if (!silent) {
          showToast((err as Error)?.message || 'خطا در بارگذاری لیست نوبت‌ها', 'error');
        }
      } finally {
        if ((!guard || guard.isLatest()) && !silent) {
          setListLoading(false);
        }
      }
    },
    [showToast]
  );

  const listSortCtrl = useTableSort<AppointmentSortKey>(
    { ...APPOINTMENTS_SORT_CONFIG, isActive: activeTab === 'list' },
    useCallback(
      (next: TableSortState<AppointmentSortKey>) => {
        fetchPaginatedAppointments(next.page, { sort: next.sort, order: next.order });
      },
      [fetchPaginatedAppointments]
    )
  );
  listSortRef.current = listSortCtrl;

  const switchMainTab = useCallback(
    (nextTab: AppointmentMainTab) => {
      setActiveTab(nextTab);
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (nextTab === 'appointments') {
          params.delete('subtab');
        } else {
          params.set('subtab', nextTab);
        }
        if (nextTab !== 'list') {
          params.delete('sort');
          params.delete('order');
          params.delete('page');
        }
        const qs = params.toString();
        const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', nextUrl);
      }
      if (nextTab === 'list') {
        fetchPaginatedAppointments(listSortRef.current?.page ?? 1, {
          sort: listSortRef.current?.sort,
          order: listSortRef.current?.order,
        });
      }
    },
    [fetchPaginatedAppointments]
  );

  useEffect(() => {
    if (activeTab === 'list') {
      fetchPaginatedAppointments(listSortCtrl.page, {
        sort: listSortCtrl.sort,
        order: listSortCtrl.order,
      });
      // Live polling every 30s reuses current sort/order/page without resetting state
      const timer = window.setInterval(() => {
        fetchPaginatedAppointments(
          listSortRef.current?.page ?? 1,
          {
            sort: listSortRef.current?.sort,
            order: listSortRef.current?.order,
          },
          true
        );
      }, 30000);
      return () => window.clearInterval(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Navigate to previous / next week dynamically
  const handleShiftWeek = (deltaDays: number) => {
    const targetSat = getSaturdayOfWeek(
      addDaysIso(currentWeek.week_date, deltaDays)
    );
    const existing = weeks.find((w) => w.week_date === targetSat);
    if (existing) {
      setSelectedWeekId(existing.id);
      setSelectedDayIso(targetSat);
      return;
    }
    const newId = Date.now();
    const created = buildWeekSession(targetSat, newId);
    setWeeks((prev) => [created, ...prev]);
    setSelectedWeekId(newId);
    setSelectedDayIso(targetSat);
  };

  // Summary counts
  const summary: AppointmentSmsPreviewSummary & { total: number } = useMemo(() => {
    if (serverSummary && items.length === 0) {
      const totalVal = serverSummary.total ?? serverSummary.total_students ?? 0;
      return {
        total: totalVal,
        total_students: totalVal,
        will_send: serverSummary.will_send ?? 0,
        already_sent: serverSummary.already_sent ?? 0,
        changed_since_sent: serverSummary.changed_since_sent ?? 0,
        failed: serverSummary.failed ?? 0,
        no_phone: serverSummary.no_phone ?? 0,
        no_appointment: serverSummary.no_appointment ?? 0,
        multiple_appointments: serverSummary.multiple_appointments ?? 0,
      };
    }

    const total = items.length;
    const will_send = items.filter((i) => i.status === 'will_send').length;
    const already_sent = items.filter((i) => i.status === 'already_sent').length;
    const changed_since_sent = items.filter(
      (i) => i.status === 'changed_since_sent'
    ).length;
    const failed = items.filter((i) => i.status === 'failed').length;
    const no_phone = items.filter((i) => i.status === 'no_phone').length;
    const no_appointment = items.filter((i) => i.status === 'no_appointment').length;
    const multiple_appointments = items.filter((i) => i.multiple_appointments).length;

    return {
      total,
      total_students: total,
      will_send,
      already_sent,
      changed_since_sent,
      failed,
      no_phone,
      no_appointment,
      multiple_appointments,
    };
  }, [items, serverSummary]);

  // Existing appointments on selectedDayIso indexed by student_id
  const existingAppointmentsForSelectedDay = useMemo(() => {
    const map: Record<number, ExistingDayAppointment | undefined> = {};

    // 1. From preview items (including nested item.appointments array if provided by backend)
    for (const item of items) {
      const itemWithList = item as AppointmentSmsPreviewItem & {
        appointments?: Array<{
          id: number;
          date?: string;
          appointment_date?: string;
          time_start?: string;
          start_time?: string;
          status?: string;
        }>;
      };

      if (Array.isArray(itemWithList.appointments)) {
        for (const ap of itemWithList.appointments) {
          const apDate = ap.appointment_date || ap.date;
          const apTime = ap.start_time || ap.time_start;
          if (
            apDate === selectedDayIso &&
            apTime &&
            ap.status !== 'cancelled' &&
            ap.status !== 'canceled'
          ) {
            map[item.student_id] = {
              appointment_id: ap.id,
              student_id: item.student_id,
              appointment_date: apDate,
              start_time: String(apTime).slice(0, 5),
            };
          }
        }
      }

      if (
        item.appointment_id &&
        item.appointment_date === selectedDayIso &&
        item.start_time &&
        item.appointment_status !== 'cancelled' &&
        item.appointment_status !== 'canceled'
      ) {
        map[item.student_id] = {
          appointment_id: item.appointment_id,
          student_id: item.student_id,
          appointment_date: item.appointment_date,
          start_time: String(item.start_time).slice(0, 5),
        };
      }
    }

    // 2. From /api/v1/appointments list
    for (const ap of allAppointments) {
      if (
        ap.appointment_date === selectedDayIso &&
        ap.start_time &&
        ap.status !== 'cancelled' &&
        ap.status !== 'canceled'
      ) {
        map[ap.student_id] = {
          appointment_id: ap.id,
          student_id: ap.student_id,
          appointment_date: ap.appointment_date,
          start_time: String(ap.start_time).slice(0, 5),
        };
      }
    }

    return map;
  }, [items, allAppointments, selectedDayIso]);

  // Draft map for current selectedDayIso
  const currentDayDrafts = useMemo(
    () => draftTimesByDay[selectedDayIso] || {},
    [draftTimesByDay, selectedDayIso]
  );

  // Get displayed value for a student's time input on selectedDayIso
  const getStudentInputTime = useCallback(
    (studentId: number): string => {
      if (studentId in currentDayDrafts) {
        return currentDayDrafts[studentId];
      }
      return existingAppointmentsForSelectedDay[studentId]?.start_time || '';
    },
    [currentDayDrafts, existingAppointmentsForSelectedDay]
  );

  const handleTimeInputChange = (studentId: number, value: string) => {
    setDraftTimesByDay((prev) => ({
      ...prev,
      [selectedDayIso]: {
        ...(prev[selectedDayIso] || {}),
        [studentId]: value,
      },
    }));
  };

  const handleTimeInputBlur = (studentId: number) => {
    const currentVal = getStudentInputTime(studentId);
    if (!currentVal.trim()) return;
    const normalized = normalizeTimeInput(currentVal);
    if (normalized !== currentVal) {
      handleTimeInputChange(studentId, normalized);
    }
  };

  // Students filtered by selected academic field tab & search query
  const spreadsheetStudents = useMemo(() => {
    return items.filter((item) => {
      const itemField = item.field || 'تجربی';
      if (itemField !== appointmentFieldTab) return false;
      if (searchQuery.trim() !== '') {
        const q = searchQuery.trim();
        if (!String(item.student_name ?? '').includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [items, appointmentFieldTab, searchQuery]);

  // Counts per field tab
  const fieldTabCounts = useMemo(() => {
    const counts: Record<SpreadsheetField, { total: number; filled: number }> = {
      تجربی: { total: 0, filled: 0 },
      ریاضی: { total: 0, filled: 0 },
      انسانی: { total: 0, filled: 0 },
    };

    for (const item of items) {
      const f: SpreadsheetField =
        item.field === 'ریاضی' || item.field === 'انسانی' ? item.field : 'تجربی';
      counts[f].total += 1;
      const t = getStudentInputTime(item.student_id).trim();
      if (t && isValidAppointmentTimeHm(t)) {
        counts[f].filled += 1;
      }
    }

    return counts;
  }, [items, getStudentInputTime]);

  // Sync plan across ALL students for selectedDayIso (so switching field tabs never loses edits)
  const syncPlan = useMemo(
    () =>
      computeSpreadsheetSyncPlan(
        items,
        existingAppointmentsForSelectedDay,
        currentDayDrafts
      ),
    [items, existingAppointmentsForSelectedDay, currentDayDrafts]
  );

  const pendingChangesCount =
    syncPlan.toCreate.length + syncPlan.toUpdate.length + syncPlan.toDelete.length;

  // Compute exact SMS recipient breakdown matching backend AppointmentService::sendSms
  const smsConfirmPlan = useMemo(() => {
    const itemsById = new Map<number, AppointmentSmsPreviewItem>();
    for (const item of items) {
      itemsById.set(item.student_id, item);
    }

    const getField = (item?: AppointmentSmsPreviewItem | null): SpreadsheetField =>
      item?.field === 'ریاضی' || item?.field === 'انسانی' ? item.field : 'تجربی';

    // Changes to persist on selectedDayIso (all 3 disciplines)
    const changesByField: Record<
      SpreadsheetField,
      { create: number; update: number; delete: number }
    > = {
      تجربی: { create: 0, update: 0, delete: 0 },
      ریاضی: { create: 0, update: 0, delete: 0 },
      انسانی: { create: 0, update: 0, delete: 0 },
    };
    for (const c of syncPlan.toCreate) {
      changesByField[getField(itemsById.get(c.student_id))].create += 1;
    }
    for (const u of syncPlan.toUpdate) {
      changesByField[getField(itemsById.get(u.student_id))].update += 1;
    }
    for (const d of syncPlan.toDelete) {
      changesByField[getField(itemsById.get(d.student_id))].delete += 1;
    }

    const targetIds = Array.from(
      new Set([
        ...syncPlan.toCreate.map((i) => i.student_id),
        ...syncPlan.toUpdate.map((i) => i.student_id),
        ...syncPlan.activeStudentIdsWithTime,
      ])
    );
    const updateIds = new Set(syncPlan.toUpdate.map((u) => u.student_id));
    const deleteIds = new Set(syncPlan.toDelete.map((d) => d.student_id));

    type RecipientEntry = {
      studentId: number;
      dayIso: string;
      field: SpreadsheetField;
      kind: 'unsent' | 'changed';
    };

    const confirmedRecipients = new Map<number, RecipientEntry>();
    const unknownStudents: string[] = [];
    const noPhoneStudents: string[] = [];
    let hasMultipleApptUncertainty = false;

    // 1. Call #1 in handlePersistAndSend(true): mode='unsent', student_ids=targetIds
    for (const sid of targetIds) {
      const item = itemsById.get(sid);
      const field = getField(item);
      const inPreview = previewStudentIds.has(sid);

      if (!item || !inPreview) {
        unknownStudents.push(item?.student_name || `#${sid}`);
        continue;
      }

      if (item.multiple_appointments && item.appointment_date !== selectedDayIso) {
        hasMultipleApptUncertainty = true;
      }

      if (item.status === 'no_phone' || !item.mobile_mask) {
        noPhoneStudents.push(item.student_name);
        continue;
      }

      if (item.status === 'already_sent' || item.status === 'changed_since_sent' || item.status === 'failed') {
        continue;
      }

      // will_send or no_appointment (with verified parent mobile in preview)
      const effectiveDayIso =
        item.appointment_date && item.appointment_date < selectedDayIso
          ? item.appointment_date
          : selectedDayIso;
      confirmedRecipients.set(sid, {
        studentId: sid,
        dayIso: effectiveDayIso,
        field,
        kind: 'unsent',
      });
    }

    // 2. Call #2 in handlePersistAndSend(true): mode='changed'
    const willCallChanged =
      syncPlan.toUpdate.length > 0 || summary.changed_since_sent > 0;
    let changedUsesUndefinedStudentIds = false;

    if (willCallChanged) {
      if (syncPlan.toUpdate.length > 0) {
        for (const upd of syncPlan.toUpdate) {
          const item = itemsById.get(upd.student_id);
          const inPreview = previewStudentIds.has(upd.student_id);
          if (!item || !inPreview) {
            if (!unknownStudents.includes(item?.student_name || `#${upd.student_id}`)) {
              unknownStudents.push(item?.student_name || `#${upd.student_id}`);
            }
            continue;
          }
          if (item.multiple_appointments && item.appointment_date !== selectedDayIso) {
            hasMultipleApptUncertainty = true;
          }
          if (item.status === 'no_phone' || !item.mobile_mask) {
            continue;
          }
          if (item.status === 'already_sent' || item.status === 'changed_since_sent') {
            const effectiveDayIso =
              item.appointment_date && item.appointment_date < selectedDayIso
                ? item.appointment_date
                : selectedDayIso;
            confirmedRecipients.set(upd.student_id, {
              studentId: upd.student_id,
              dayIso: effectiveDayIso,
              field: getField(item),
              kind: 'changed',
            });
          }
        }
      } else {
        // student_ids is undefined -> backend sends to ALL changed_since_sent students across the whole week!
        changedUsesUndefinedStudentIds = true;
        for (const item of items) {
          if (item.status !== 'changed_since_sent') continue;
          if (deleteIds.has(item.student_id) && !item.multiple_appointments) continue;
          if (deleteIds.has(item.student_id) && item.multiple_appointments) {
            hasMultipleApptUncertainty = true;
          }
          if (!previewStudentIds.has(item.student_id) || !item.mobile_mask) {
            continue;
          }
          confirmedRecipients.set(item.student_id, {
            studentId: item.student_id,
            dayIso: item.appointment_date || selectedDayIso,
            field: getField(item),
            kind: 'changed',
          });
        }
      }
    }

    // Group confirmed recipients by day -> field
    const byDayMap = new Map<
      string,
      {
        dayIso: string;
        total: number;
        unsent: number;
        changed: number;
        fields: Record<SpreadsheetField, number>;
      }
    >();
    for (const rec of confirmedRecipients.values()) {
      let bucket = byDayMap.get(rec.dayIso);
      if (!bucket) {
        bucket = {
          dayIso: rec.dayIso,
          total: 0,
          unsent: 0,
          changed: 0,
          fields: { تجربی: 0, ریاضی: 0, انسانی: 0 },
        };
        byDayMap.set(rec.dayIso, bucket);
      }
      bucket.total += 1;
      if (rec.kind === 'unsent') bucket.unsent += 1;
      else bucket.changed += 1;
      bucket.fields[rec.field] += 1;
    }

    const byDay = Array.from(byDayMap.values()).sort((a, b) =>
      a.dayIso.localeCompare(b.dayIso)
    );

    const otherDaysChangedCount = Array.from(confirmedRecipients.values()).filter(
      (r) => r.kind === 'changed' && r.dayIso !== selectedDayIso
    ).length;

    const skippedOtherDaysChangedCount =
      syncPlan.toUpdate.length > 0
        ? items.filter(
            (i) =>
              i.status === 'changed_since_sent' &&
              !updateIds.has(i.student_id)
          ).length
        : 0;

    const isExact = unknownStudents.length === 0 && !hasMultipleApptUncertainty;

    return {
      confirmedTotal: confirmedRecipients.size,
      byDay,
      changesByField,
      unknownCount: unknownStudents.length,
      noPhoneCount: noPhoneStudents.length,
      hasMultipleApptUncertainty,
      changedUsesUndefinedStudentIds,
      otherDaysChangedCount,
      skippedOtherDaysChangedCount,
      isExact,
    };
  }, [items, previewStudentIds, selectedDayIso, summary.changed_since_sent, syncPlan]);

  // Open confirmation modal before running handlePersistAndSend(true)
  const handleRequestSend = () => {
    if (syncPlan.invalidRows.length > 0) {
      const firstInvalid = syncPlan.invalidRows[0];
      showToast(
        `ساعت واردشده برای «${firstInvalid.student_name}» معتبر نیست (فرمت صحیح: مثلاً ۱۴:۳۰)`,
        'error'
      );
      timeInputRefs.current[firstInvalid.student_id]?.focus();
      return;
    }

    if (
      pendingChangesCount === 0 &&
      syncPlan.activeStudentIdsWithTime.length === 0 &&
      summary.will_send === 0 &&
      summary.changed_since_sent === 0
    ) {
      showToast(
        'ابتدا ساعت نوبت حداقل یک دانش‌آموز را در جدول وارد کنید',
        'warning'
      );
      return;
    }

    setIsSendConfirmOpen(true);
  };

  // Excel-like Enter / ArrowDown / ArrowUp navigation between row inputs
  const handleTimeInputKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    studentId: number
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      handleTimeInputBlur(studentId);
      const nextStudent = spreadsheetStudents[rowIndex + 1];
      if (nextStudent) {
        const nextEl = timeInputRefs.current[nextStudent.student_id];
        nextEl?.focus();
        nextEl?.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleTimeInputBlur(studentId);
      const prevStudent = spreadsheetStudents[rowIndex - 1];
      if (prevStudent) {
        const prevEl = timeInputRefs.current[prevStudent.student_id];
        prevEl?.focus();
        prevEl?.select();
      }
    }
  };

  // Save all entered/modified times for selectedDayIso, and optionally dispatch SMS immediately
  const handlePersistAndSend = async (sendSmsAfterSave: boolean) => {
    if (syncPlan.invalidRows.length > 0) {
      const firstInvalid = syncPlan.invalidRows[0];
      showToast(
        `ساعت واردشده برای «${firstInvalid.student_name}» معتبر نیست (فرمت صحیح: مثلاً ۱۴:۳۰)`,
        'error'
      );
      timeInputRefs.current[firstInvalid.student_id]?.focus();
      return;
    }

    if (
      !sendSmsAfterSave &&
      pendingChangesCount === 0
    ) {
      showToast('تغییر جدیدی برای ذخیره وجود ندارد', 'info');
      return;
    }

    if (
      sendSmsAfterSave &&
      pendingChangesCount === 0 &&
      syncPlan.activeStudentIdsWithTime.length === 0 &&
      summary.will_send === 0 &&
      summary.changed_since_sent === 0
    ) {
      showToast(
        'ابتدا ساعت نوبت حداقل یک دانش‌آموز را در جدول وارد کنید',
        'warning'
      );
      return;
    }

    if (sendSmsAfterSave) {
      setIsSubmittingSheet(true);
    } else {
      setIsSavingOnly(true);
    }

    try {
      let savedCount = 0;
      let deletedCount = 0;

      // 1. Delete cleared appointments
      for (const delItem of syncPlan.toDelete) {
        await API.deleteAppointment(delItem.appointment_id);
        deletedCount += 1;
      }

      // 2. Update modified appointments (PUT or DELETE + POST fallback)
      for (const updItem of syncPlan.toUpdate) {
        try {
          await API.upsertAppointment({
            id: updItem.appointment_id,
            student_id: updItem.student_id,
            appointment_date: selectedDayIso,
            start_time: updItem.start_time,
            status: 'confirmed',
          });
        } catch {
          await API.deleteAppointment(updItem.appointment_id);
          await API.upsertAppointment({
            student_id: updItem.student_id,
            appointment_date: selectedDayIso,
            start_time: updItem.start_time,
            status: 'confirmed',
          });
        }
        savedCount += 1;
      }

      // 3. Create newly entered appointments
      for (const newItem of syncPlan.toCreate) {
        await API.upsertAppointment({
          student_id: newItem.student_id,
          appointment_date: selectedDayIso,
          start_time: newItem.start_time,
          status: 'confirmed',
        });
        savedCount += 1;
      }

      // Clear local draft overrides for selectedDayIso now that they're persisted
      setDraftTimesByDay((prev) => {
        const next = { ...prev };
        delete next[selectedDayIso];
        return next;
      });

      // 4. If sendSmsAfterSave is true, dispatch SMS reminders via POST /api/v1/appointments/sms/send
      if (sendSmsAfterSave) {
        const targetStudentIds = Array.from(
          new Set([
            ...syncPlan.toCreate.map((i) => i.student_id),
            ...syncPlan.toUpdate.map((i) => i.student_id),
            ...syncPlan.activeStudentIdsWithTime,
          ])
        );

        let totalSent = 0;
        let totalFailed = 0;

        // Send unsent appointments
        const unsentRes = await API.sendAppointmentsSms({
          week_date: currentWeek.week_date,
          mode: 'unsent',
          student_ids: targetStudentIds.length > 0 ? targetStudentIds : undefined,
          operation_id: `op-unsent-${currentWeek.week_date.replace(/-/g, '')}-${Date.now()}`,
        });
        totalSent += unsentRes.data?.summary?.sent ?? 0;
        totalFailed += unsentRes.data?.summary?.failed ?? 0;

        // If any existing appointments were updated, also send 'changed' mode for them
        if (syncPlan.toUpdate.length > 0 || summary.changed_since_sent > 0) {
          const changedIds = syncPlan.toUpdate.map((u) => u.student_id);
          try {
            const changedRes = await API.sendAppointmentsSms({
              week_date: currentWeek.week_date,
              mode: 'changed',
              student_ids: changedIds.length > 0 ? changedIds : undefined,
              operation_id: `op-changed-${currentWeek.week_date.replace(/-/g, '')}-${Date.now()}`,
            });
            totalSent += changedRes.data?.summary?.sent ?? 0;
            totalFailed += changedRes.data?.summary?.failed ?? 0;
          } catch {
            // Ignore if no changed items needed SMS
          }
        }

        await fetchWeekData(currentWeek.week_date, false);

        if (totalFailed > 0) {
          showToast(
            `${toPersianDigits(savedCount)} نوبت ذخیره شد • پیامک: ${toPersianDigits(totalSent)} موفق، ${toPersianDigits(totalFailed)} ناموفق`,
            'warning'
          );
        } else {
          showToast(
            `نوبت‌ها ثبت و پیامک یادآوری برای ${toPersianDigits(totalSent)} نفر ارسال شد`,
            'success'
          );
        }
      } else {
        await fetchWeekData(currentWeek.week_date, false);
        showToast(
          `${toPersianDigits(savedCount)} نوبت ذخیره${
            deletedCount > 0 ? ` و ${toPersianDigits(deletedCount)} نوبت حذف` : ''
          } شد`,
          'success'
        );
      }
    } catch (err) {
      showToast(
        (err as Error)?.message || 'خطا در ثبت نوبت‌ها یا ارسال پیامک',
        'error'
      );
    } finally {
      setIsSubmittingSheet(false);
      setIsSavingOnly(false);
    }
  };

  // Clear a single student's appointment on selectedDayIso immediately or in draft
  const handleClearStudentRowTime = async (studentId: number, studentName: string) => {
    const existing = existingAppointmentsForSelectedDay[studentId];
    if (existing && existing.appointment_id) {
      try {
        await API.deleteAppointment(existing.appointment_id);
        setDraftTimesByDay((prev) => {
          const dayMap = { ...(prev[selectedDayIso] || {}) };
          delete dayMap[studentId];
          return { ...prev, [selectedDayIso]: dayMap };
        });
        await fetchWeekData(currentWeek.week_date, false);
        showToast(`نوبت «${studentName}» حذف شد`, 'info');
      } catch (err) {
        showToast((err as Error)?.message || 'خطا در حذف نوبت', 'error');
      }
    } else {
      handleTimeInputChange(studentId, '');
    }
  };

  // Parent Contacts Modal Handler (shared single source of truth via StudentParentContactsModal)
  const openParentContactsModal = (item: AppointmentSmsPreviewItem) => {
    setContactModalStudent(item);
  };

  // Select any Gregorian ISO date from the Jalali calendar modal and jump to its Saturday–Friday week
  const handlePickWeekDate = (isoDate: string) => {
    const satIso = getSaturdayOfWeek(isoDate);
    const existing = weeks.find((w) => w.week_date === satIso);
    if (existing) {
      setSelectedWeekId(existing.id);
      setSelectedDayIso(isoDate);
      setIsNewWeekModalOpen(false);
      return;
    }
    const newId = Date.now();
    const created = buildWeekSession(satIso, newId);
    setWeeks((prev) => [created, ...prev]);
    setSelectedWeekId(newId);
    setSelectedDayIso(isoDate);
    setIsNewWeekModalOpen(false);
  };


  const selectedDayMeta = useMemo(
    () =>
      weekDays.find((d) => d.iso === selectedDayIso) || {
        iso: selectedDayIso,
        weekday: '',
        letter: '',
        dayNumber: '',
        jalali: formatGregorianToJalali(selectedDayIso),
        shortJalali: formatGregorianToJalali(selectedDayIso).slice(5),
      },
    [weekDays, selectedDayIso]
  );

  const hasOuterGroupHeader = useHasOuterTabGroup();
  const appointmentViewTabs: PageTabItem<AppointmentMainTab>[] = useMemo(
    () => [
      {
        id: 'appointments',
        label: `جدول نوبت‌دهی (${toPersianDigits(summary.total)})`,
        icon: Clock,
      },
      {
        id: 'list',
        label: 'لیست نوبت‌ها',
        icon: ClipboardList,
      },
      ...extraTabs.map((tab) => ({
        id: tab.id,
        label: tab.label,
      })),
    ],
    [summary.total, extraTabs]
  );

  const sendButtonLabel = useMemo(() => {
    if (isSubmittingSheet) return 'در حال ثبت و ارسال...';
    if (!smsConfirmPlan.isExact) {
      return pendingChangesCount > 0 ? 'ثبت و ارسال پیامک' : 'ارسال پیامک';
    }
    const n = smsConfirmPlan.confirmedTotal;
    if (pendingChangesCount > 0 && n > 0) {
      return `ثبت و ارسال (${toPersianDigits(n)} نفر)`;
    }
    if (pendingChangesCount > 0 && n === 0) {
      return `ثبت تغییرات (${toPersianDigits(pendingChangesCount)})`;
    }
    if (n > 0) {
      return `ارسال پیامک (${toPersianDigits(n)} نفر)`;
    }
    return 'ارسال پیامک';
  }, [isSubmittingSheet, pendingChangesCount, smsConfirmPlan.confirmedTotal, smsConfirmPlan.isExact]);

  const tabBarActions = (
    <>
      <button
        type="button"
        onClick={() => setIsLogDrawerOpen(true)}
        aria-label={`لاگ پیامک (${toPersianDigits(smsLogs.length)})`}
        title={`لاگ پیامک (${toPersianDigits(smsLogs.length)})`}
        className="relative min-w-[44px] min-h-[44px] rounded-xl text-slate-600 hover:bg-white/80 hover:text-primary inline-flex items-center justify-center transition-colors cursor-pointer"
      >
        <History className="w-[18px] h-[18px] translate-y-0.5" aria-hidden="true" />
        <span
          className={`absolute top-1 left-0.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold leading-none inline-flex items-center justify-center tabular-nums pointer-events-none ${
            smsLogs.length > 0
              ? 'bg-primary text-white ring-1 ring-white'
              : 'bg-slate-200 text-slate-600'
          }`}
        >
          {toPersianDigits(smsLogs.length > 99 ? '99+' : smsLogs.length)}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          if (activeTab === 'list') {
            fetchPaginatedAppointments(listSortRef.current?.page ?? 1, {
              sort: listSortRef.current?.sort,
              order: listSortRef.current?.order,
            });
          } else {
            fetchWeekData(currentWeek.week_date, true);
          }
        }}
        disabled={isLoading || listLoading}
        aria-label="به‌روزرسانی از سرور"
        title="به‌روزرسانی از سرور"
        className="min-w-[44px] min-h-[44px] rounded-xl text-slate-600 hover:bg-white/80 hover:text-primary inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
      >
        <RefreshCw
          className={`w-[18px] h-[18px] ${isLoading || listLoading ? 'animate-spin text-primary' : ''}`}
          aria-hidden="true"
        />
      </button>
    </>
  );

  return (
    <div
      id="page-appointments"
      className="space-y-2 md:space-y-4 pb-24 md:pb-4 max-w-full"
    >
      <PageTabs<AppointmentMainTab>
        tabs={appointmentViewTabs}
        active={activeTab}
        onChange={switchMainTab}
        ariaLabel="بخش‌های نوبت‌دهی"
        idPrefix="appointments-subtab"
        variant={hasOuterGroupHeader ? 'sub' : 'primary'}
        noPanelPadding={true}
        panelClassName="overflow-hidden"
        endSlot={tabBarActions}
      >
      {activeTab === 'appointments' ? (
        /* ======================================================================
           Excel-Like Fast Appointment Scheduling View
           1. Week range + 7-day strip (شنبه تا جمعه)
           2. Field Tabs (تجربی | ریاضی | انسانی) + Search
           3. Spreadsheet Table (desktop) / Compact List (mobile)
           4. Fixed bottom bar (mobile) with secondary Save & primary Send SMS
           ====================================================================== */
        <div>
          {/* Compact Control Strip */}
          <div className="px-0.5 py-2 sm:px-4 sm:py-3.5 border-b border-slate-200/80 space-y-2 sm:space-y-3 bg-slate-50/50">
            {/* Week Range Navigation (tap text to open Jalali calendar modal) */}
            <div className="flex items-center justify-between gap-1 px-1 sm:px-0">
              <button
                type="button"
                onClick={() => handleShiftWeek(-7)}
                aria-label="هفته قبل"
                title="هفته قبل"
                className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-slate-600 hover:bg-white hover:text-primary transition-colors cursor-pointer shrink-0"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setIsNewWeekModalOpen(true)}
                className="flex-1 sm:flex-initial min-w-0 min-h-[44px] px-2.5 rounded-xl hover:bg-white transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="انتخاب هفته از تقویم شمسی"
                aria-label={`بازه هفته ${weekRangeLabel}، لمس برای باز کردن تقویم`}
              >
                <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span className="text-sm font-bold text-slate-800 tabular-nums whitespace-nowrap truncate">
                  {weekRangeLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleShiftWeek(7)}
                aria-label="هفته بعد"
                title="هفته بعد"
                className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-slate-600 hover:bg-white hover:text-primary transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            {/* 7-Day Strip (Saturday–Friday, single row, no horizontal scroll) */}
            <div
              role="group"
              aria-label="انتخاب روز هفته"
              className="grid grid-cols-7 gap-1"
            >
              {weekDays.map((day) => {
                const isSelectedDay = day.iso === selectedDayIso;
                const isToday = day.iso === todayIso;
                return (
                  <button
                    key={day.iso}
                    type="button"
                    onClick={() => setSelectedDayIso(day.iso)}
                    aria-label={`${day.weekday} ${toPersianDigits(day.jalali)}${isToday ? ' (امروز)' : ''}`}
                    aria-pressed={isSelectedDay}
                    className={`min-h-[48px] w-full px-0.5 py-1 rounded-xl transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 border ${
                      isSelectedDay
                        ? 'bg-primary text-white border-primary shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-medium leading-none ${
                        isSelectedDay ? 'text-white/80' : 'text-slate-500'
                      }`}
                    >
                      <span className="sm:hidden">{day.letter}</span>
                      <span className="hidden sm:inline">{day.weekday}</span>
                    </span>
                    <span className="text-xs sm:text-sm font-bold leading-tight tabular-nums">
                      {toPersianDigits(day.dayNumber)}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        isToday
                          ? isSelectedDay
                            ? 'bg-white'
                            : 'bg-primary'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Field Tabs (3 equal-width tabs, no "رشته" prefix) + Search */}
            <div className="flex flex-col md:flex-row md:items-center gap-2 px-1 sm:px-0">
              <div
                role="tablist"
                aria-label="تب‌های رشته تحصیلی"
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 border border-slate-200/80 md:inline-grid md:min-w-[340px]"
              >
                {ACADEMIC_FIELDS.map((field) => {
                  const isActive = appointmentFieldTab === field;
                  const stat = fieldTabCounts[field];
                  return (
                    <button
                      key={field}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setAppointmentFieldTab(field)}
                      className={`min-h-[44px] md:min-h-[38px] px-1.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 ${
                        isActive
                          ? 'bg-white text-primary shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{field}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        ({toPersianDigits(stat.filled)}/{toPersianDigits(stat.total)})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Student Name Filter */}
              <div className="relative flex-1 min-w-0 md:max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجوی نام شاگرد..."
                  aria-label="جستجوی نام شاگرد"
                  className="w-full min-h-[44px] md:min-h-[40px] ps-9 pe-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm md:text-xs focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          </div>

          {/* Error Banner if API failed */}
          {errorState && (
            <div className="m-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-rose-700 text-xs font-bold">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorState}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchWeekData(currentWeek.week_date, true)}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                تلاش مجدد
              </button>
            </div>
          )}

          {/* Step 3: Excel-Like Spreadsheet Table */}
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-11 rounded-lg bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : spreadsheetStudents.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Users className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-700">
                دانش‌آموزی در رشته {appointmentFieldTab} یافت نشد
              </p>
              {searchQuery.trim() !== '' && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  پاک کردن جستجو
                </button>
              )}
            </div>
          ) : (
            <div>
              {/* Desktop View: Full Table */}
              <table
                aria-label={`جدول اکسل نوبت‌دهی رشته ${appointmentFieldTab}`}
                className="hidden md:table w-full text-start border-collapse"
              >
                <thead>
                  <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700 text-xs">
                    <th className="py-2.5 px-3 font-bold w-12 text-center border-e border-slate-200/80">
                      #
                    </th>
                    <th className="py-2.5 px-4 font-bold min-w-[180px] border-e border-slate-200/80">
                      نام شاگرد ({appointmentFieldTab})
                    </th>
                    <th className="py-2.5 px-4 font-bold w-56 border-e border-slate-200/80">
                      ساعت نوبت ({selectedDayMeta.weekday}{' '}
                      {toPersianDigits(selectedDayMeta.shortJalali)})
                    </th>
                    <th className="py-2.5 px-4 font-bold min-w-[190px]">
                      وضعیت و شماره ولی
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 text-xs">
                  {spreadsheetStudents.map((student, idx) => {
                    const existingOnDay =
                      existingAppointmentsForSelectedDay[student.student_id];
                    const existingTime = existingOnDay?.start_time || '';
                    const inputVal = getStudentInputTime(student.student_id);
                    const trimmedVal = inputVal.trim();
                    const isValidTime =
                      !trimmedVal || isValidAppointmentTimeHm(trimmedVal);
                    const normalizedVal = trimmedVal
                      ? normalizeTimeInput(trimmedVal)
                      : '';
                    const isModified = normalizedVal !== existingTime;
                    const hasPhone =
                      Boolean(student.mobile_mask || student.mobile) &&
                      student.status !== 'no_phone';

                    return (
                      <tr
                        key={student.student_id}
                        className={`transition-colors ${
                          !isValidTime
                            ? 'bg-rose-50/50'
                            : isModified
                            ? 'bg-amber-50/40'
                            : existingTime
                            ? 'bg-emerald-50/20 hover:bg-slate-50'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        {/* Row Number */}
                        <td className="py-2 px-3 text-center text-slate-400 font-mono tabular-nums border-e border-slate-200/60">
                          {toPersianDigits(idx + 1)}
                        </td>

                        {/* Student Name & Grade */}
                        <td className="py-2 px-4 border-e border-slate-200/60">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 text-sm whitespace-nowrap">
                              {student.student_name}
                            </span>
                            {student.grade && (
                              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                پایه {toPersianDigits(student.grade)}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Spreadsheet Time Input Cell */}
                        <td className="py-1.5 px-3 border-e border-slate-200/60">
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={(el) => {
                                timeInputRefs.current[student.student_id] = el;
                              }}
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              aria-label={`ساعت نوبت ${student.student_name}`}
                              value={inputVal}
                              placeholder="مثلاً 14:30"
                              onChange={(e) =>
                                handleTimeInputChange(
                                  student.student_id,
                                  e.target.value
                                )
                              }
                              onBlur={() => handleTimeInputBlur(student.student_id)}
                              onKeyDown={(e) =>
                                handleTimeInputKeyDown(
                                  e,
                                  idx,
                                  student.student_id
                                )
                              }
                              className={`w-full h-9 px-3 rounded-lg border font-mono text-sm font-bold text-center tabular-nums transition-colors focus:outline-none ${
                                !isValidTime
                                  ? 'border-rose-400 bg-white text-rose-700 focus:border-rose-600'
                                  : isModified
                                  ? 'border-amber-400 bg-white text-slate-900 focus:border-primary'
                                  : trimmedVal
                                  ? 'border-emerald-300 bg-white text-emerald-900 focus:border-primary'
                                  : 'border-slate-200 bg-slate-50/70 text-slate-800 focus:bg-white focus:border-primary'
                              }`}
                            />
                            {(trimmedVal || existingTime) && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleClearStudentRowTime(
                                    student.student_id,
                                    student.student_name
                                  )
                                }
                                title="پاک کردن ساعت نوبت"
                                aria-label={`پاک کردن ساعت نوبت ${student.student_name}`}
                                className="min-w-[32px] min-h-[32px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Status & Parent Phone Info */}
                        <td className="py-2 px-4">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {!isValidTime ? (
                                <span className="text-rose-600 font-bold">
                                  ساعت نامعتبر (مثال: 14:30)
                                </span>
                              ) : isModified && normalizedVal ? (
                                <span className="text-amber-700 font-bold">
                                  آماده ثبت ({toPersianDigits(normalizedVal)})
                                </span>
                              ) : isModified && !normalizedVal ? (
                                <span className="text-rose-600 font-bold">
                                  حذف نوبت پس از ارسال
                                </span>
                              ) : existingTime ? (
                                student.status === 'already_sent' ? (
                                  <span className="text-emerald-700 font-bold">
                                    ثبت و پیامک شده ({toPersianDigits(existingTime)})
                                  </span>
                                ) : (
                                  <span className="text-primary font-bold">
                                    ثبت شده ({toPersianDigits(existingTime)})
                                  </span>
                                )
                              ) : student.appointment_date &&
                                student.appointment_date !== selectedDayIso &&
                                student.start_time ? (
                                <span className="text-slate-400">
                                  نوبت در{' '}
                                  {toPersianDigits(
                                    formatGregorianToJalali(
                                      student.appointment_date
                                    ).slice(5)
                                  )}{' '}
                                  ساعت {toPersianDigits(student.start_time.slice(0, 5))}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => openParentContactsModal(student)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                                hasPhone
                                  ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                                  : 'text-orange-600 bg-orange-50 hover:bg-orange-100 font-bold'
                              }`}
                              title="مدیریت شماره موبایل ولی"
                            >
                              {hasPhone ? (
                                <>
                                  <Phone className="w-3 h-3" />
                                  <span dir="ltr" className="font-mono tabular-nums">
                                    {toPersianDigits(
                                      student.mobile_mask || student.mobile || ''
                                    )}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <PhoneOff className="w-3 h-3" />
                                  <span>ثبت شماره ولی</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Mobile View: Compact Flat List (reduces nested cards & shows more rows above fold) */}
              <ul className="md:hidden divide-y divide-slate-200/80" role="list">
                {spreadsheetStudents.map((student) => {
                  const existingOnDay =
                    existingAppointmentsForSelectedDay[student.student_id];
                  const existingTime = existingOnDay?.start_time || '';
                  const inputVal = getStudentInputTime(student.student_id);
                  const trimmedVal = inputVal.trim();
                  const isValidTime =
                    !trimmedVal || isValidAppointmentTimeHm(trimmedVal);
                  const normalizedVal = trimmedVal
                    ? normalizeTimeInput(trimmedVal)
                    : '';
                  const isModified = normalizedVal !== existingTime;
                  const hasPhone =
                    Boolean(student.mobile_mask || student.mobile) &&
                    student.status !== 'no_phone';

                  return (
                    <li
                      key={student.student_id}
                      className={`px-2 py-2 ${
                        !isValidTime
                          ? 'bg-rose-50/50'
                          : isModified
                          ? 'bg-amber-50/40'
                          : existingTime
                          ? 'bg-emerald-50/20'
                          : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {student.student_name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                            {student.grade && (
                              <span className="tabular-nums shrink-0">
                                پایه {toPersianDigits(student.grade)}
                              </span>
                            )}
                            {!isValidTime ? (
                              <span className="text-rose-600 font-bold truncate">
                                ساعت نامعتبر
                              </span>
                            ) : isModified && normalizedVal ? (
                              <span className="text-amber-700 font-bold truncate">
                                آماده ثبت ({toPersianDigits(normalizedVal)})
                              </span>
                            ) : isModified && !normalizedVal ? (
                              <span className="text-rose-600 font-bold truncate">
                                حذف پس از ثبت
                              </span>
                            ) : existingTime ? (
                              student.status === 'already_sent' ? (
                                <span className="text-emerald-700 font-bold truncate">
                                  پیامک‌شده
                                </span>
                              ) : (
                                <span className="text-primary font-bold truncate">
                                  ثبت‌شده
                                </span>
                              )
                            ) : student.appointment_date &&
                              student.appointment_date !== selectedDayIso &&
                              student.start_time ? (
                              <span className="text-slate-400 truncate">
                                نوبت {toPersianDigits(formatGregorianToJalali(student.appointment_date).slice(5))} ({toPersianDigits(student.start_time.slice(0, 5))})
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openParentContactsModal(student)}
                          className={`min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                            hasPhone
                              ? 'text-slate-500 hover:bg-slate-100'
                              : 'text-orange-700 bg-orange-50 hover:bg-orange-100'
                          }`}
                          title="مدیریت شماره موبایل ولی"
                          aria-label={`شماره ولی ${student.student_name}`}
                        >
                          {hasPhone ? (
                            <Phone className="w-4 h-4" />
                          ) : (
                            <PhoneOff className="w-4 h-4" />
                          )}
                        </button>

                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          aria-label={`ساعت نوبت ${student.student_name}`}
                          value={inputVal}
                          placeholder="14:30"
                          onChange={(e) =>
                            handleTimeInputChange(
                              student.student_id,
                              e.target.value
                            )
                          }
                          onBlur={() => handleTimeInputBlur(student.student_id)}
                          className={`w-[74px] min-h-[44px] px-1.5 rounded-xl border font-mono text-sm font-bold text-center tabular-nums transition-colors focus:outline-none shrink-0 ${
                            !isValidTime
                              ? 'border-rose-400 bg-white text-rose-700 focus:border-rose-600'
                              : isModified
                              ? 'border-amber-400 bg-white text-slate-900 focus:border-primary'
                              : trimmedVal
                              ? 'border-emerald-300 bg-white text-emerald-900 focus:border-primary'
                              : 'border-slate-200 bg-slate-50 text-slate-800 focus:bg-white focus:border-primary'
                          }`}
                        />

                        {(trimmedVal || existingTime) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleClearStudentRowTime(
                                student.student_id,
                                student.student_name
                              )
                            }
                            title="پاک کردن ساعت نوبت"
                            aria-label={`پاک کردن ساعت نوبت ${student.student_name}`}
                            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Action Bar: Fixed at bottom on mobile, normal footer bar on desktop */}
          <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 px-3 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.08)] md:static md:z-auto md:bg-slate-50/80 md:backdrop-blur-none md:border-t md:border-slate-200/80 md:px-4 md:py-3 md:shadow-none">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <div className="hidden md:flex flex-wrap items-center gap-2 min-w-0">
                <span>
                  روز انتخابی:{' '}
                  <strong className="text-slate-800">
                    {selectedDayMeta.weekday}{' '}
                    {toPersianDigits(selectedDayMeta.jalali)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  دارای ساعت در این روز:{' '}
                  <strong className="text-slate-800 tabular-nums">
                    {toPersianDigits(syncPlan.activeStudentIdsWithTime.length)} نفر
                  </strong>
                </span>
                {pendingChangesCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 font-bold tabular-nums">
                      {toPersianDigits(pendingChangesCount)} تغییر ذخیره‌نشده
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                <button
                  type="button"
                  disabled={isSavingOnly || isSubmittingSheet || pendingChangesCount === 0}
                  onClick={() => handlePersistAndSend(false)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  {isSavingOnly ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 text-slate-500" />
                  )}
                  <span>
                    {pendingChangesCount > 0
                      ? `ذخیره (${toPersianDigits(pendingChangesCount)})`
                      : 'ذخیره'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSubmittingSheet || isSavingOnly}
                  onClick={handleRequestSend}
                  className="flex-1 md:flex-initial min-h-[44px] px-4 md:px-6 py-2 rounded-xl bg-primary hover:bg-primary-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSubmittingSheet ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{sendButtonLabel}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === 'list' ? (
        /* Paginated & Sortable Appointments List View (GET /api/v1/appointments) */
        <div>
          {listLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (
            <DataTable<AppointmentRecord>
              tableAriaLabel="جدول لیست نوبت‌ها"
              data={listAppointments}
              rowKey={(ap) => ap.id}
              sortController={listSortCtrl}
              emptyState={
                <div className="p-12 text-center">
                  <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3 text-slate-400">
                    <Calendar className="w-8 h-8" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">نوبتی برای نمایش یافت نشد</p>
                </div>
              }
              columns={
                [
                  {
                    key: 'student',
                    header: 'دانش‌آموز',
                    sortKey: 'student',
                    priority: 'primary',
                    cellClassName: 'min-w-0 whitespace-normal break-words',
                    cell: (ap) => (
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800">
                          {ap.student_name || `دانش‌آموز #${toPersianDigits(ap.student_id)}`}
                        </div>
                        {ap.supporter_name && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            پشتیبان: {ap.supporter_name}
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'appointment_date',
                    header: 'تاریخ نوبت',
                    sortKey: 'appointment_date',
                    priority: 'secondary',
                    headerClassName: 'w-32 text-center',
                    cellClassName: 'w-32 text-center tabular-nums text-xs font-medium text-slate-700',
                    cell: (ap) =>
                      ap.appointment_date
                        ? toPersianDigits(formatGregorianToJalali(ap.appointment_date))
                        : '-',
                  },
                  {
                    key: 'time',
                    header: 'ساعت نوبت',
                    sortKey: 'time',
                    priority: 'secondary',
                    headerClassName: 'w-28 text-center',
                    cellClassName: 'w-28 text-center tabular-nums font-mono text-xs font-bold text-slate-800',
                    cell: (ap) => {
                      const st = ap.start_time ? String(ap.start_time).slice(0, 5) : '';
                      const et = ap.end_time ? String(ap.end_time).slice(0, 5) : '';
                      if (!st) return '-';
                      return (
                        <span dir="ltr">
                          {toPersianDigits(et ? `${st} - ${et}` : st)}
                        </span>
                      );
                    },
                  },
                  {
                    key: 'status',
                    header: 'وضعیت',
                    sortKey: 'status',
                    priority: 'secondary',
                    headerClassName: 'w-32 text-center',
                    cellClassName: 'w-32 text-center',
                    cell: (ap) => {
                      const meta = APPOINTMENT_STATUS_LABELS[ap.status] || {
                        label: ap.status || '-',
                        cls: 'bg-slate-100 text-slate-600 border-slate-200',
                      };
                      return (
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                      );
                    },
                  },
                  {
                    key: 'description',
                    header: 'توضیحات',
                    priority: 'desktop-only',
                    headerClassName: 'hidden lg:table-cell',
                    cellClassName: 'hidden lg:table-cell text-xs text-slate-500 whitespace-normal break-words',
                    value: (ap) => ap.description || '-',
                    cell: (ap) => ap.description || '-',
                  },
                ] satisfies Column<AppointmentRecord>[]
              }
            />
          )}

          {listTotalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                کل {toPersianDigits(listTotal)} مورد • صفحه {toPersianDigits(listPage)} از{' '}
                {toPersianDigits(listTotalPages)}
              </span>
              <div className="flex items-center gap-1.5">
                <ActionButton
                  type="button"
                  variant="ghost"
                  disabled={listPage <= 1 || listLoading}
                  onClick={() => fetchPaginatedAppointments(listPage - 1)}
                  aria-label="صفحه قبلی"
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </ActionButton>
                <ActionButton
                  type="button"
                  variant="ghost"
                  disabled={listPage >= listTotalPages || listLoading}
                  onClick={() => fetchPaginatedAppointments(listPage + 1)}
                  aria-label="صفحه بعدی"
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </ActionButton>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4">
          {extraTabs.find((t) => t.id === activeTab)?.render({ items, showToast }) ?? null}
        </div>
      )}
      </PageTabs>

      {/* Shared Parent Contacts CRUD Modal (single source of truth with StudentsPage) */}
      <StudentParentContactsModal
        student={
          contactModalStudent
            ? {
                id: contactModalStudent.student_id,
                name: contactModalStudent.student_name,
                grade: contactModalStudent.grade,
                field: contactModalStudent.field,
              }
            : null
        }
        isOpen={Boolean(contactModalStudent)}
        onClose={() => setContactModalStudent(null)}
        showToast={showToast}
        userRole={userRole}
        initialParentName={contactModalStudent?.parent_name || ''}
        onContactsChanged={(studentId, contacts) => {
          setParentContactsMap((prev) => ({
            ...prev,
            [studentId]: contacts,
          }));
          void fetchWeekData(currentWeek.week_date, false);
        }}
      />

      {/* SMS Log Slide-Over / Bottom Sheet Drawer */}
      {isLogDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="گزارش لاگ پیامک‌های یادآوری نوبت"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsLogDrawerOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end"
        >
          <div className="w-full sm:max-w-md max-h-[88vh] sm:max-h-full bg-white rounded-t-3xl sm:rounded-none shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 bg-primary-700 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4" />
                <h3 className="text-sm font-bold">
                  تاریخچه ارسال پیامک ({toPersianDigits(smsLogs.length)})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLogDrawerOpen(false)}
                aria-label="بستن"
                className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'sent', label: 'ارسال موفق' },
                  { id: 'failed', label: 'ناموفق' },
                  { id: 'skipped_no_phone', label: 'بدون شماره' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLogStatusFilter(tab.id)}
                  className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                    logStatusFilter === tab.id
                      ? 'bg-primary text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {filteredLogs.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  لاگی برای نمایش وجود ندارد.
                </div>
              ) : (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-2xl border border-slate-200/80 bg-white space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">
                        {log.student_name || `دانش‌آموز #${log.student_id}`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : log.status === 'failed'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-orange-50 text-orange-700 border border-orange-200'
                        }`}
                      >
                        {log.status === 'sent'
                          ? 'موفق'
                          : log.status === 'failed'
                          ? 'ناموفق'
                          : 'بدون شماره'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span dir="ltr" className="font-mono">
                        {toPersianDigits(log.mobile_mask || log.mobile || '—')}
                      </span>
                      <span>
                        {log.sent_at
                          ? toPersianDigits(formatGregorianToJalali(log.sent_at))
                          : ''}
                      </span>
                    </div>
                    {log.last_error && (
                      <div className="text-[11px] text-rose-600 bg-rose-50 p-2 rounded-lg">
                        {log.last_error}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Jalali Calendar Modal for Week Selection */}
      <JalaliWeekCalendarModal
        isOpen={isNewWeekModalOpen}
        selectedIso={selectedDayIso}
        weekStartIso={currentWeek.week_date}
        weekEndIso={currentWeekEndIso}
        todayIso={todayIso}
        onSelectDate={handlePickWeekDate}
        onClose={() => setIsNewWeekModalOpen(false)}
      />

      {/* Send Confirmation Modal (exact breakdown before dispatching SMS) */}
      <ConfirmModal
        isOpen={isSendConfirmOpen}
        variant={smsConfirmPlan.isExact ? 'primary' : 'warning'}
        title="تأیید ثبت و ارسال پیامک"
        message={
          smsConfirmPlan.isExact
            ? 'لطفاً خلاصه تغییرات قابل ذخیره و فهرست گیرندگان پیامک یادآوری را بررسی و تأیید کنید.'
            : 'تعداد دقیق برخی گیرندگان از داده‌های فعلی صفحه قابل محاسبه نیست. لطفاً موارد زیر را بررسی کنید.'
        }
        confirmText={
          smsConfirmPlan.isExact && smsConfirmPlan.confirmedTotal > 0
            ? `تأیید و ارسال (${toPersianDigits(smsConfirmPlan.confirmedTotal)} نفر)`
            : 'تأیید و ادامه'
        }
        cancelText="انصراف"
        loading={isSubmittingSheet}
        onCancel={() => {
          if (!isSubmittingSheet) setIsSendConfirmOpen(false);
        }}
        onConfirm={async () => {
          setIsSendConfirmOpen(false);
          await handlePersistAndSend(true);
        }}
      >
        <div className="space-y-3 text-xs">
          {/* Section 1: Pending changes on selected day (all 3 disciplines) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <div className="font-bold text-slate-800 flex items-center justify-between gap-2">
              <span>تغییرات ذخیره‌شونده ({formatShortDayJalaliLabel(selectedDayIso)})</span>
              <span className="tabular-nums text-primary">
                {toPersianDigits(pendingChangesCount)} مورد
              </span>
            </div>
            {pendingChangesCount === 0 ? (
              <p className="text-slate-500">تغییر ذخیره‌نشده‌ای در جدول وجود ندارد.</p>
            ) : (
              <div className="space-y-1 pt-1">
                {ACADEMIC_FIELDS.map((field) => {
                  const ch = smsConfirmPlan.changesByField[field];
                  const sum = ch.create + ch.update + ch.delete;
                  if (sum === 0) return null;
                  const parts: string[] = [];
                  if (ch.create > 0) parts.push(`${toPersianDigits(ch.create)} جدید`);
                  if (ch.update > 0) parts.push(`${toPersianDigits(ch.update)} ویرایش`);
                  if (ch.delete > 0) parts.push(`${toPersianDigits(ch.delete)} حذف`);
                  return (
                    <div key={field} className="flex items-center justify-between text-slate-700">
                      <span className="font-semibold">{field}</span>
                      <span className="tabular-nums">{parts.join(' · ')}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: SMS recipients breakdown by day and discipline */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
            <div className="font-bold text-slate-800 flex items-center justify-between gap-2">
              <span>گیرندگان پیامک یادآوری</span>
              <span className="tabular-nums text-primary">
                {smsConfirmPlan.isExact
                  ? `${toPersianDigits(smsConfirmPlan.confirmedTotal)} نفر`
                  : 'تعداد دقیق نامشخص'}
              </span>
            </div>

            {smsConfirmPlan.byDay.length === 0 ? (
              <p className="text-slate-500">
                {smsConfirmPlan.isExact
                  ? 'هیچ گیرنده‌ی واجد شرایطی برای ارسال پیامک شناسایی نشد.'
                  : 'گیرنده‌ی تأییدشده‌ای در پیش‌نمایش فعلی وجود ندارد.'}
              </p>
            ) : (
              <div className="space-y-2 pt-1 max-h-48 overflow-y-auto">
                {smsConfirmPlan.byDay.map((dayGroup) => {
                  const fieldParts = ACADEMIC_FIELDS.filter(
                    (f) => dayGroup.fields[f] > 0
                  ).map((f) => `${f}: ${toPersianDigits(dayGroup.fields[f])}`);
                  const isOtherDay = dayGroup.dayIso !== selectedDayIso;
                  return (
                    <div
                      key={dayGroup.dayIso}
                      className={`rounded-lg border p-2 space-y-1 ${
                        isOtherDay
                          ? 'border-amber-200 bg-amber-50/50'
                          : 'border-slate-100 bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>
                          {formatShortDayJalaliLabel(dayGroup.dayIso)}
                          {isOtherDay ? ' (روز دیگر)' : ''}
                        </span>
                        <span className="tabular-nums">
                          {toPersianDigits(dayGroup.total)} نفر
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                        <span>{fieldParts.join(' · ')}</span>
                        <span className="tabular-nums text-slate-500">
                          {[
                            dayGroup.unsent > 0
                              ? `${toPersianDigits(dayGroup.unsent)} اولیه`
                              : '',
                            dayGroup.changed > 0
                              ? `${toPersianDigits(dayGroup.changed)} تغییر ساعت`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' + ')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {smsConfirmPlan.noPhoneCount > 0 && (
              <div className="text-[11px] text-orange-700 bg-orange-50 border border-orange-200 rounded-lg p-2">
                {toPersianDigits(smsConfirmPlan.noPhoneCount)} نفر به دلیل ثبت‌نشدن شماره ولی پیامک دریافت نمی‌کنند.
              </div>
            )}

            {smsConfirmPlan.changedUsesUndefinedStudentIds &&
              smsConfirmPlan.otherDaysChangedCount > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  به دلیل نبود ویرایش در روز انتخابی، ارسال حالت «تغییر ساعت» شامل{' '}
                  {toPersianDigits(smsConfirmPlan.otherDaysChangedCount)} نفر از روزهای دیگر همین هفته هم می‌شود.
                </div>
              )}

            {smsConfirmPlan.skippedOtherDaysChangedCount > 0 && (
              <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2">
                {toPersianDigits(smsConfirmPlan.skippedOtherDaysChangedCount)} نفر با وضعیت «تغییر ساعت» در روزهای دیگر هفته در این ارسال قرار نمی‌گیرند.
              </div>
            )}

            {!smsConfirmPlan.isExact && (
              <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-2 space-y-1">
                <div className="font-bold">چرا تعداد دقیق قابل محاسبه نیست؟</div>
                {smsConfirmPlan.unknownCount > 0 && (
                  <div>
                    • وضعیت شماره ولی برای {toPersianDigits(smsConfirmPlan.unknownCount)} دانش‌آموز در پیش‌نمایش هفته موجود نیست.
                  </div>
                )}
                {smsConfirmPlan.hasMultipleApptUncertainty && (
                  <div>
                    • برخی دانش‌آموزان چند نوبت فعال در این هفته دارند و نوبت ملاک سرور ممکن است متفاوت باشد.
                  </div>
                )}
                {smsConfirmPlan.confirmedTotal > 0 && (
                  <div className="pt-0.5 text-slate-700">
                    موارد نمایش‌داده‌شده در بالا فقط گیرندگان قطعی تأییدشده ({toPersianDigits(smsConfirmPlan.confirmedTotal)} نفر) هستند.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </ConfirmModal>

    </div>
  );
};

export default AppointmentsPage;
