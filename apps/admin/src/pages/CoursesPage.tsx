import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Users,
  UserPlus,
  Search,
  X,
  CheckCircle2,
  Clock,
  XCircle,
  Calendar,
  ChevronRight,
  ChevronLeft,
  Lock,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import API from '../lib/api';
import { JalaliDatePicker, Modal, ConfirmModal, ActionButton, FieldError, FilterBar, getFieldClass, DataTable, RowActions, toPersianDigits, useHasOuterTabGroup, type ActiveFilterChip, type Column, type RowActionItem } from '@famo/ui';
import { validateCourseForm, type FieldErrors } from '../lib/form-validation';
import {
  SUBSCRIPTION_STATUS_OPTIONS,
  getSubscriptionStatusBadgeClass,
  getSubscriptionStatusLabel,
  formatSubscriptionDateInput,
  formatSubscriptionJalaliDate,
  formatCoursePrice,
  parseCoursePriceToToman,
  isCustomMonthlyFee,
  subscriptionHasTerms,
  translateSubscriptionError,
  validateSubscriptionForm,
  resolveSubscriptionIsActive,
  computeSubscriptionStats,
  filterSubscriptions,
  type SubscriptionFormErrors,
} from '../lib/subscriptions';
import { canManageTuitionAdmin } from '../lib/tuition';
import { formatToman } from '../lib/money';
import type {
  Course,
  Student,
  Subscription,
  SubscriptionStatus,
  ToastType,
  UserRole,
} from '../types';
import { StudentSubscriptionsModal } from '../components/StudentSubscriptionsModal';
import { SubscriptionMonthlyFeeField } from '../components/SubscriptionMonthlyFeeField';

interface CoursesPageProps {
  showToast: (message: string, type?: ToastType) => void;
  initialTab?: 'courses' | 'subscriptions';
  userRole?: UserRole | null;
}

export const CoursesPage: React.FC<CoursesPageProps> = ({
  showToast,
  initialTab = 'courses',
  userRole,
}) => {
  const isAdmin = canManageTuitionAdmin(userRole);
  const [activeTab, setActiveTab] = useState<'courses' | 'subscriptions'>(initialTab);

  // Courses Catalog State
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [submittingCourse, setSubmittingCourse] = useState(false);
  const [isAddCourseOpen, setIsAddCourseOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [deleteCourseTarget, setDeleteCourseTarget] = useState<Course | null>(null);

  const [courseFormState, setCourseFormState] = useState({
    name: '',
    gradient_color_from: '#445D84',
    gradient_color_to: '#5a779e',
    description: '',
    price: '',
    display_order: '0',
  });
  const [courseErrors, setCourseErrors] = useState<FieldErrors<'name' | 'display_order'>>({});

  // Subscriptions Management State
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [studentsList, setStudentsList] = useState<Student[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [subPage, setSubPage] = useState(1);
  const [subTotalPages, setSubTotalPages] = useState(1);
  const [subTotalRecords, setSubTotalRecords] = useState(0);

  // Subscription Filters
  const [subSearch, setSubSearch] = useState('');
  const [subCourseFilter, setSubCourseFilter] = useState<string>('');
  const [subStatusFilter, setSubStatusFilter] = useState<SubscriptionStatus | ''>('');
  const [subActiveFilter, setSubActiveFilter] = useState<'' | '1' | '0'>('');

  // Create / Edit Subscription Modal State
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [editingSubscription, setEditingSubscription] = useState<Subscription | null>(null);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [subForm, setSubForm] = useState<{
    student_id: string;
    course_id: string;
    status: SubscriptionStatus;
    monthly_fee: number | null;
    is_exempt: boolean;
    fee_change_reason: string;
    started_at: string;
    end_at: string;
    note: string;
  }>({
    student_id: '',
    course_id: '',
    status: 'active',
    monthly_fee: null,
    is_exempt: false,
    fee_change_reason: '',
    started_at: '',
    end_at: '',
    note: '',
  });
  const [subFormErrors, setSubFormErrors] = useState<SubscriptionFormErrors>({});
  const [submittingSub, setSubmittingSub] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<Subscription | null>(null);

  // Student-specific Subscriptions Modal
  const [selectedStudentForModal, setSelectedStudentForModal] = useState<Student | null>(null);
  const [showSubFilters, setShowSubFilters] = useState(false);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await API.getCourses();
      setCourses(res.data || []);
    } catch {
      showToast('خطا در بارگذاری دوره‌ها', 'error');
    } finally {
      setLoadingCourses(false);
    }
  }, [showToast]);

  const loadStudentsDirectory = useCallback(async () => {
    try {
      const res = await API.getStudents({ page: 1, perPage: 200 });
      setStudentsList(Array.isArray(res.data) ? res.data : []);
    } catch {
      // Student list is optional for dropdown enrichment
    }
  }, []);

  const loadSubscriptions = useCallback(
    async (
      targetPage = 1,
      overrides?: {
        search?: string;
        course_id?: string;
        status?: SubscriptionStatus | '';
        is_active?: '' | '1' | '0';
      }
    ) => {
      setLoadingSubs(true);
      try {
        const activeVal =
          overrides?.is_active !== undefined ? overrides.is_active : subActiveFilter;
        const res = await API.getSubscriptions({
          page: targetPage,
          per_page: 50,
          search: overrides?.search !== undefined ? overrides.search : subSearch,
          course_id:
            overrides?.course_id !== undefined ? overrides.course_id : subCourseFilter,
          status: overrides?.status !== undefined ? overrides.status : subStatusFilter,
          is_active: activeVal === '1' ? 1 : activeVal === '0' ? 0 : '',
        });
        setSubscriptions(res.data || []);
        setSubPage(targetPage);
        setSubTotalPages(res.pagination?.total_pages || 1);
        setSubTotalRecords(res.pagination?.total || (res.data || []).length);
      } catch {
        showToast('خطا در بارگذاری لیست اشتراک‌ها', 'error');
      } finally {
        setLoadingSubs(false);
      }
    },
    [subSearch, subCourseFilter, subStatusFilter, subActiveFilter, showToast]
  );

  useEffect(() => {
    loadCourses();
    loadStudentsDirectory();
    loadSubscriptions(1);
  }, [loadCourses, loadStudentsDirectory, loadSubscriptions]);

  // Filtered subscriptions (handles both server-side and instant client-side filtering)
  const displayedSubscriptions = useMemo(() => {
    return filterSubscriptions(subscriptions, {
      search: subSearch,
      course_id: subCourseFilter,
      status: subStatusFilter,
      is_active: subActiveFilter === '1' ? 1 : subActiveFilter === '0' ? 0 : '',
    });
  }, [subscriptions, subSearch, subCourseFilter, subStatusFilter, subActiveFilter]);

  const subStats = useMemo(
    () => computeSubscriptionStats(displayedSubscriptions),
    [displayedSubscriptions]
  );

  const filteredStudentsForSelect = useMemo(() => {
    const q = studentSearchTerm.trim().toLowerCase();
    if (!q) return studentsList;
    return studentsList.filter(
      (s) =>
        String(s.name || '')
          .toLowerCase()
          .includes(q) ||
        String(s.phone || '').includes(q) ||
        String(s.national_id || '').includes(q)
    );
  }, [studentsList, studentSearchTerm]);

  // ────────────────────── Course Catalog Handlers ──────────────────────
  const openAddCourse = () => {
    setCourseErrors({});
    setCourseFormState({
      name: '',
      gradient_color_from: '#445D84',
      gradient_color_to: '#5a779e',
      description: '',
      price: '',
      display_order: String(courses.length + 1),
    });
    setIsAddCourseOpen(true);
  };

  const openEditCourse = (course: Course) => {
    setCourseErrors({});
    setEditingCourse(course);
    setCourseFormState({
      name: String(course.name ?? ''),
      gradient_color_from: String(course.gradient_color_from || '#445D84'),
      gradient_color_to: String(course.gradient_color_to || '#E2D9C6'),
      description: String(course.description ?? ''),
      price: String(course.price ?? ''),
      display_order: String(course.display_order ?? 0),
    });
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCourse) return;

    const validationErrors = validateCourseForm(courseFormState);
    setCourseErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      showToast('لطفاً فیلدهای الزامی دوره را تکمیل کنید', 'error');
      return;
    }

    setSubmittingCourse(true);
    try {
      if (editingCourse) {
        await API.updateCourse(editingCourse.id, {
          name: String(courseFormState.name ?? '').trim(),
          gradient_color_from: courseFormState.gradient_color_from,
          gradient_color_to: courseFormState.gradient_color_to,
          description: String(courseFormState.description ?? '').trim(),
          price: String(courseFormState.price ?? '').trim(),
          display_order: Number(courseFormState.display_order) || 0,
        });
        setEditingCourse(null);
        showToast('دوره به‌روزرسانی شد', 'success');
      } else {
        await API.addCourse({
          name: String(courseFormState.name ?? '').trim(),
          icon: 'fa-book',
          gradient_color_from: courseFormState.gradient_color_from,
          gradient_color_to: courseFormState.gradient_color_to,
          description: String(courseFormState.description ?? '').trim(),
          price: String(courseFormState.price ?? '').trim(),
          display_order: Number(courseFormState.display_order) || 0,
        });
        setIsAddCourseOpen(false);
        showToast('دوره جدید اضافه شد', 'success');
      }
      setCourseErrors({});
      await loadCourses();
    } catch (err) {
      showToast((err as Error).message || 'خطا در ذخیره دوره', 'error');
    } finally {
      setSubmittingCourse(false);
    }
  };

  const confirmDeleteCourse = async () => {
    if (!deleteCourseTarget) return;
    try {
      await API.deleteCourse(deleteCourseTarget.id);
      setDeleteCourseTarget(null);
      await loadCourses();
      showToast('دوره حذف شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در حذف دوره', 'error');
    }
  };

  // ────────────────────── Subscription Handlers ──────────────────────
  const openAddSubscription = (preselectedCourseId?: number) => {
    setEditingSubscription(null);
    setStudentSearchTerm('');
    setSubFormErrors({});
    const initialCourseId = preselectedCourseId
      ? String(preselectedCourseId)
      : subCourseFilter || (courses[0]?.id ? String(courses[0].id) : '');
    const initialCourse = courses.find((c) => String(c.id) === initialCourseId);
    const parsedFee = parseCoursePriceToToman(initialCourse?.price);
    setSubForm({
      student_id: '',
      course_id: initialCourseId,
      status: 'active',
      monthly_fee: parsedFee !== null && parsedFee > 0 ? parsedFee : null,
      is_exempt: false,
      fee_change_reason: '',
      started_at: '',
      end_at: '',
      note: '',
    });
    setIsSubModalOpen(true);
  };

  const openEditSubscription = (sub: Subscription) => {
    setEditingSubscription(sub);
    setStudentSearchTerm('');
    setSubFormErrors({});
    setSubForm({
      student_id: String(sub.student_id || sub.student?.id || ''),
      course_id: String(sub.course_id || sub.course?.id || ''),
      status: sub.status || 'active',
      monthly_fee: sub.monthly_fee ?? null,
      is_exempt: sub.monthly_fee === 0,
      fee_change_reason: '',
      started_at: formatSubscriptionDateInput(sub.started_at),
      end_at: formatSubscriptionDateInput(sub.end_at),
      note: sub.note || '',
    });
    setIsSubModalOpen(true);
  };

  const handleSubCourseChange = (nextCourseId: string) => {
    if (!editingSubscription) {
      const selected = courses.find((c) => String(c.id) === nextCourseId);
      const parsed = parseCoursePriceToToman(selected?.price);
      setSubForm((prev) => ({
        ...prev,
        course_id: nextCourseId,
        monthly_fee: parsed !== null && parsed > 0 ? parsed : null,
        is_exempt: false,
      }));
      setSubFormErrors((prev) => ({
        ...prev,
        course_id: undefined,
        monthly_fee: undefined,
      }));
    } else {
      setSubForm((prev) => ({ ...prev, course_id: nextCourseId }));
      if (subFormErrors.course_id) {
        setSubFormErrors((prev) => ({ ...prev, course_id: undefined }));
      }
    }
  };

  const isEditingStatusLocked = subscriptionHasTerms(editingSubscription);
  const selectedSubCourse =
    courses.find((c) => String(c.id) === subForm.course_id) ||
    (editingSubscription && String(editingSubscription.course_id) === subForm.course_id
      ? editingSubscription.course
      : undefined);

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingSub) return;

    const effectiveFee = subForm.is_exempt ? 0 : subForm.monthly_fee;
    const errors = validateSubscriptionForm({
      student_id: subForm.student_id,
      course_id: subForm.course_id,
      status: subForm.status,
      started_at: subForm.started_at,
      end_at: subForm.end_at,
      note: subForm.note,
      monthly_fee: effectiveFee,
      is_exempt: subForm.is_exempt,
      is_edit: Boolean(editingSubscription),
      original_monthly_fee: editingSubscription?.monthly_fee ?? null,
      fee_change_reason: subForm.fee_change_reason,
      can_edit_monthly_fee: isAdmin,
    });
    setSubFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast('لطفاً فیلدهای الزامی اشتراک را تکمیل کنید', 'error');
      return;
    }

    setSubmittingSub(true);
    try {
      const isActive = resolveSubscriptionIsActive(subForm.status);
      if (editingSubscription) {
        const feeChanged = effectiveFee !== (editingSubscription.monthly_fee ?? null);
        await API.updateSubscription(editingSubscription.id, {
          student_id: Number(subForm.student_id),
          course_id: Number(subForm.course_id),
          ...(!isEditingStatusLocked ? { status: subForm.status, is_active: isActive } : {}),
          ...(isAdmin && effectiveFee !== null ? { monthly_fee: effectiveFee } : {}),
          ...(isAdmin && feeChanged && subForm.fee_change_reason.trim()
            ? { fee_change_reason: subForm.fee_change_reason.trim() }
            : {}),
          started_at: subForm.started_at ? subForm.started_at : null,
          end_at: subForm.end_at ? subForm.end_at : null,
          note: subForm.note.trim() || null,
        });
        showToast('اشتراک دوره با موفقیت ویرایش شد', 'success');
      } else {
        await API.createSubscription({
          student_id: Number(subForm.student_id),
          course_id: Number(subForm.course_id),
          status: subForm.status,
          is_active: isActive,
          ...(isAdmin && effectiveFee !== null ? { monthly_fee: effectiveFee } : {}),
          started_at: subForm.started_at ? subForm.started_at : null,
          end_at: subForm.end_at ? subForm.end_at : null,
          note: subForm.note.trim() || null,
        });
        showToast('دانش‌آموز با موفقیت در دوره ثبت‌نام شد', 'success');
      }
      setIsSubModalOpen(false);
      setEditingSubscription(null);
      await loadSubscriptions(subPage);
    } catch (err) {
      showToast(translateSubscriptionError(err, 'خطا در ذخیره اشتراک دوره'), 'error');
    } finally {
      setSubmittingSub(false);
    }
  };

  const handleQuickStatusChange = async (
    sub: Subscription,
    nextStatus: SubscriptionStatus
  ) => {
    if (updatingStatusId === sub.id || sub.status === nextStatus || subscriptionHasTerms(sub)) {
      return;
    }
    setUpdatingStatusId(sub.id);
    try {
      await API.updateSubscriptionStatus(sub.id, {
        status: nextStatus,
        note: sub.note,
      });
      showToast(
        `وضعیت اشتراک «${sub.student?.name || ''}» به «${getSubscriptionStatusLabel(
          nextStatus
        )}» تغییر یافت`,
        'success'
      );
      await loadSubscriptions(subPage);
    } catch (err) {
      showToast(translateSubscriptionError(err, 'خطا در تغییر وضعیت اشتراک'), 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const confirmDeleteSubscription = async () => {
    if (!deleteSubTarget) return;
    try {
      await API.deleteSubscription(deleteSubTarget.id);
      setDeleteSubTarget(null);
      await loadSubscriptions(subPage);
      showToast('اشتراک دوره حذف شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در حذف اشتراک دوره', 'error');
    }
  };

  const handleResetSubFilters = async () => {
    setSubSearch('');
    setSubCourseFilter('');
    setSubStatusFilter('');
    setSubActiveFilter('');
    await loadSubscriptions(1, {
      search: '',
      course_id: '',
      status: '',
      is_active: '',
    });
  };

  const handleOpenStudentCoursesModal = (sub: Subscription) => {
    const matchedStudent = studentsList.find((s) => s.id === sub.student_id);
    if (matchedStudent) {
      setSelectedStudentForModal(matchedStudent);
      return;
    }
    setSelectedStudentForModal({
      id: sub.student_id,
      name: sub.student?.name || `دانش‌آموز #${sub.student_id}`,
      phone: sub.student?.phone || '',
      national_id: '',
      grade: Number(sub.student?.grade || 12),
      field: (sub.student?.field as Student['field']) || 'تجربی',
    });
  };

  // ────────────────────── Columns Definitions ──────────────────────
  const courseColumns: Column<Course>[] = [
    {
      key: 'display_order',
      header: 'ترتیب',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'hidden lg:table-cell w-16',
      cellClassName: 'hidden lg:table-cell w-16 tabular-nums font-medium text-slate-600',
      cell: (c) => c.display_order,
    },
    {
      key: 'name',
      header: 'نام دوره',
      priority: 'primary',
      isMobileTitle: true,
      cellClassName: 'min-w-0 font-semibold text-slate-800 whitespace-normal break-words',
      cell: (c) => (
        <div className="font-semibold text-slate-800 whitespace-normal break-words">{c.name}</div>
      ),
    },
    {
      key: 'description',
      header: 'توضیحات',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'hidden lg:table-cell',
      cellClassName: 'hidden lg:table-cell min-w-0 text-slate-600',
      cell: (c) => (
        <div className="whitespace-normal break-words line-clamp-2 max-w-prose text-xs text-slate-600 leading-relaxed">
          {c.description || '—'}
        </div>
      ),
    },
    {
      key: 'price',
      header: 'قیمت',
      priority: 'secondary',
      mobileLabel: 'قیمت',
      headerClassName: 'w-28 xl:w-36',
      cellClassName: 'w-28 xl:w-36 text-slate-600 tabular-nums whitespace-normal break-words',
      value: (c) => formatCoursePrice(c.price),
      cell: (c) => formatCoursePrice(c.price),
    },
    {
      key: 'colors',
      header: 'رنگ‌بندی',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'hidden xl:table-cell w-20',
      cellClassName: 'hidden xl:table-cell w-20',
      cell: (c) => (
        <div
          className="w-10 h-10 rounded-xl shadow-xs border border-slate-200"
          style={{
            background: `linear-gradient(135deg, ${c.gradient_color_from || '#445D84'}, ${c.gradient_color_to || '#E2D9C6'})`,
          }}
        />
      ),
    },
  ];

  const subscriptionColumns: Column<Subscription>[] = [
    {
      key: 'student',
      header: 'دانش‌آموز',
      priority: 'primary',
      isMobileTitle: true,
      cellClassName: 'min-w-0 whitespace-normal break-words',
      cell: (sub) => (
        <div className="min-w-0 space-y-0.5">
          <button
            type="button"
            onClick={() => handleOpenStudentCoursesModal(sub)}
            className="font-bold text-slate-800 hover:text-primary text-start whitespace-normal break-words cursor-pointer transition-colors"
            title="مشاهده تمام دوره‌های این دانش‌آموز"
          >
            {sub.student?.name || `دانش‌آموز #${sub.student_id}`}
          </button>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            {sub.student?.grade && <span>پایه {sub.student.grade}</span>}
            {sub.student?.field && <span>· {sub.student.field}</span>}
            {sub.student?.phone && (
              <span dir="ltr" className="tabular-nums font-medium text-slate-600">
                {sub.student.phone}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'دوره آموزشی',
      priority: 'secondary',
      mobileLabel: 'دوره',
      headerClassName: 'w-32 lg:w-44 xl:w-52',
      cellClassName: 'w-32 lg:w-44 xl:w-52 min-w-0 whitespace-normal break-words',
      cell: (sub) => (
        <div className="min-w-0">
          <div className="font-semibold text-slate-800 whitespace-normal break-words">
            {sub.course?.name || `دوره #${sub.course_id}`}
          </div>
          {sub.course?.price !== undefined && sub.course?.price !== null && (
            <div className="text-xs text-slate-500 tabular-nums mt-0.5">
              پایه: {formatCoursePrice(sub.course.price)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'monthly_fee',
      header: 'شهریه ماهانه',
      priority: 'secondary',
      mobileLabel: 'شهریه ماهانه',
      headerClassName: 'w-36 lg:w-40',
      cellClassName: 'w-36 lg:w-40 tabular-nums',
      cell: (sub) => {
        if (sub.monthly_fee === null || sub.monthly_fee === undefined) {
          return <span className="text-xs text-slate-400">—</span>;
        }
        const custom = isCustomMonthlyFee(sub.monthly_fee, sub.course?.price);
        return (
          <div className="space-y-1">
            {sub.monthly_fee === 0 ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                معاف از شهریه (۰)
              </span>
            ) : (
              <div className="font-bold text-xs text-slate-800 whitespace-nowrap">
                {formatToman(sub.monthly_fee)}
              </div>
            )}
            {custom && (
              <div>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  مبلغ اختصاصی
                </span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'dates_note',
      header: 'بازه زمانی و یادداشت',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'hidden xl:table-cell w-52',
      cellClassName: 'hidden xl:table-cell w-52 min-w-0 text-xs text-slate-600',
      cell: (sub) => (
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>شروع: {formatSubscriptionJalaliDate(sub.started_at)}</span>
            </span>
            <span>پایان: {formatSubscriptionJalaliDate(sub.end_at)}</span>
          </div>
          {sub.note && (
            <div className="text-slate-500 whitespace-normal break-words line-clamp-2">
              {sub.note}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'وضعیت اشتراک',
      priority: 'secondary',
      mobileLabel: 'وضعیت',
      headerClassName: 'w-36 lg:w-44',
      cellClassName: 'w-36 lg:w-44',
      cell: (sub) => {
        const hasTerms = subscriptionHasTerms(sub);
        return (
          <div className="flex flex-col gap-1.5">
            <div>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold border ${getSubscriptionStatusBadgeClass(
                  sub.status,
                  sub.is_active
                )}`}
              >
                {getSubscriptionStatusLabel(sub.status, sub.is_active)}
              </span>
            </div>
            <select
              aria-label={`تغییر وضعیت اشتراک ${sub.student?.name || sub.id}`}
              disabled={updatingStatusId === sub.id || hasTerms}
              title={
                hasTerms
                  ? 'این اشتراک دارای ترم شهریه است و وضعیت آن فقط‌خواندنی است'
                  : 'تغییر وضعیت اشتراک'
              }
              value={sub.status}
              onChange={(e) =>
                handleQuickStatusChange(sub, e.target.value as SubscriptionStatus)
              }
              className="w-full min-h-11 md:min-h-0 px-2.5 py-2 md:px-1.5 md:py-1 border border-slate-200 rounded-lg text-xs font-medium bg-slate-50 text-slate-700 focus:outline-none focus:border-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {SUBSCRIPTION_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {hasTerms && (
              <span className="text-[10px] text-amber-700 inline-flex items-center gap-1">
                <Lock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                <span>مدیریت از بخش شهریه</span>
              </span>
            )}
          </div>
        );
      },
    },
  ];

  const activeSubAdvancedFilters =
    Number(Boolean(subCourseFilter)) +
    Number(Boolean(subStatusFilter)) +
    Number(Boolean(subActiveFilter));

  const renderCourseActions = (c: Course) => {
    const items: RowActionItem[] = [
      {
        id: 'subscribers',
        label: 'مشاهده مشترکین دوره',
        icon: Users,
        group: 'view',
        onSelect: () => {
          setSubCourseFilter(String(c.id));
          setActiveTab('subscriptions');
          loadSubscriptions(1, { course_id: String(c.id) });
        },
      },
      {
        id: 'delete',
        label: 'حذف دوره',
        icon: Trash2,
        group: 'danger',
        onSelect: () => setDeleteCourseTarget(c),
      },
    ];

    return (
      <RowActions
        primary={{
          label: 'ویرایش',
          icon: Pencil,
          onClick: () => openEditCourse(c),
        }}
        items={items}
        rowLabel={c.name}
      />
    );
  };

  const renderSubscriptionActions = (sub: Subscription) => {
    const items: RowActionItem[] = [
      {
        id: 'student-courses',
        label: 'همه دوره‌های دانش‌آموز',
        icon: BookOpen,
        group: 'view',
        onSelect: () => handleOpenStudentCoursesModal(sub),
      },
      {
        id: 'delete',
        label: 'حذف اشتراک',
        icon: Trash2,
        group: 'danger',
        onSelect: () => setDeleteSubTarget(sub),
      },
    ];

    return (
      <RowActions
        primary={{
          label: 'ویرایش',
          icon: Pencil,
          onClick: () => openEditSubscription(sub),
        }}
        items={items}
        rowLabel={sub.student?.name || `اشتراک #${sub.id}`}
      />
    );
  };

  const hasOuterGroupHeader = useHasOuterTabGroup();
  const coursesViewOptions = useMemo(
    () => [
      {
        id: 'courses' as const,
        label: `دوره‌ها (${toPersianDigits(courses.length)})`,
        icon: BookOpen,
      },
      {
        id: 'subscriptions' as const,
        label: `اشتراک‌ها (${toPersianDigits(subTotalRecords || subscriptions.length)})`,
        icon: Users,
      },
    ],
    [courses.length, subTotalRecords, subscriptions.length]
  );

  return (
    <div id="page-courses" className="space-y-5">
      {!hasOuterGroupHeader && (
        <div>
          <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
            <BookOpen className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>مدیریت دوره‌ها و اشتراک‌ها</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            تعریف دوره‌های آموزشی، ثبت‌نام دانش‌آموزان و مدیریت وضعیت اشتراک‌ها
          </p>
        </div>
      )}

      {/* Single-row Toolbar: Segmented View Switch + Primary CTA */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div
          role="group"
          aria-label="نمای بخش دوره‌ها و اشتراک‌ها"
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/80 self-start max-w-full overflow-x-auto"
        >
          {coursesViewOptions.map((opt) => {
            const Icon = opt.icon;
            const isActive = activeTab === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveTab(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                  isActive
                    ? 'bg-white text-primary shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          {activeTab === 'courses' ? (
            <ActionButton
              type="button"
              onClick={openAddCourse}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto px-4 py-2.5 whitespace-nowrap"
            >
              <span>افزودن دوره</span>
            </ActionButton>
          ) : (
            <ActionButton
              type="button"
              onClick={() => openAddSubscription()}
              icon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
              aria-label="ثبت‌نام دانش‌آموز در دوره"
              className="w-full sm:w-auto px-4 py-2.5 whitespace-nowrap"
            >
              <span>ثبت‌نام در دوره</span>
            </ActionButton>
          )}
        </div>
      </div>

      {/* ========================================================================
          VIEW 1: COURSES CATALOG
         ======================================================================== */}
      {activeTab === 'courses' && (
        <>
          {loadingCourses ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-slate-200 animate-pulse" />
              ))}
            </div>
          ) : courses.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
              <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
                <BookOpen className="w-10 h-10" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-slate-700 mb-2">هیچ دوره‌ای یافت نشد</h3>
              <p className="text-sm text-slate-500 mb-6">
                هنوز دوره‌ای در سیستم ثبت نشده است. اولین دوره را اضافه کنید.
              </p>
              <ActionButton
                type="button"
                onClick={openAddCourse}
                icon={<Plus className="w-4 h-4" />}
                className="px-5 py-2.5"
              >
                <span>افزودن دوره</span>
              </ActionButton>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
              <DataTable
                columns={courseColumns}
                data={courses}
                rowKey={(c) => c.id}
                ariaLabel="جدول دوره‌های آموزشی"
                actionsHeader="عملیات"
                actionsHeaderClassName="w-24 text-center"
                actionsCellClassName="w-24 text-center whitespace-nowrap"
                renderActions={renderCourseActions}
              />
            </div>
          )}
        </>
      )}

      {/* ========================================================================
          TAB 2: SUBSCRIPTIONS MANAGEMENT
         ======================================================================== */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-5">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500">کل اشتراک‌ها</div>
                <div className="text-xl font-extrabold text-slate-800 tabular-nums">
                  {subStats.total}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-xs flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-emerald-700 font-medium">اشتراک‌های فعال</div>
                <div className="text-xl font-extrabold text-emerald-800 tabular-nums">
                  {subStats.active}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-xs flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-amber-700 font-medium">در انتظار تأیید / معلق</div>
                <div className="text-xl font-extrabold text-amber-800 tabular-nums">
                  {subStats.pending}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-red-200/80 shadow-xs flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-red-700 font-medium">لغو / منقضی / ردشده</div>
                <div className="text-xl font-extrabold text-red-800 tabular-nums">
                  {subStats.cancelled + subStats.expired + subStats.rejected}
                </div>
              </div>
            </div>
          </div>

          {/* Unified Filter Bar (Search + Filter Modal) */}
          {(() => {
            const activeChips: ActiveFilterChip[] = [];
            if (subCourseFilter) {
              const found = courses.find((c) => String(c.id) === subCourseFilter);
              activeChips.push({
                key: 'course',
                label: `دوره: ${found?.name || subCourseFilter}`,
                onRemove: () => {
                  setSubCourseFilter('');
                  loadSubscriptions(1, { course_id: '' });
                },
              });
            }
            if (subStatusFilter) {
              const found = SUBSCRIPTION_STATUS_OPTIONS.find((o) => o.value === subStatusFilter);
              activeChips.push({
                key: 'status',
                label: `وضعیت: ${found?.label || subStatusFilter}`,
                onRemove: () => {
                  setSubStatusFilter('');
                  loadSubscriptions(1, { status: '' });
                },
              });
            }
            if (subActiveFilter) {
              activeChips.push({
                key: 'active',
                label: subActiveFilter === '1' ? 'فقط فعال' : 'غیرفعال / معلق',
                onRemove: () => {
                  setSubActiveFilter('');
                  loadSubscriptions(1, { is_active: '' });
                },
              });
            }
            return (
              <FilterBar
                searchValue={subSearch}
                onSearchChange={setSubSearch}
                onSearchSubmit={() => loadSubscriptions(1)}
                searchPlaceholder="جستجو دانش‌آموز، موبایل، دوره یا یادداشت..."
                searchAriaLabel="جستجو در اشتراک‌ها"
                activeCount={activeChips.length}
                modalTitle="فیلترهای اشتراک‌ها"
                filterButtonAriaLabel="باز کردن فیلترهای اشتراک‌ها"
                onApply={() => loadSubscriptions(1)}
                onReset={handleResetSubFilters}
                loading={loadingSubs}
                activeChips={activeChips}
                endSlot={
                  <button
                    type="button"
                    onClick={() => loadSubscriptions(subPage)}
                    disabled={loadingSubs}
                    title="به‌روزرسانی فهرست"
                    aria-label="به‌روزرسانی فهرست اشتراک‌ها"
                    className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingSubs ? 'animate-spin' : ''}`} aria-hidden="true" />
                  </button>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">دوره آموزشی</label>
                    <select
                      aria-label="فیلتر بر اساس دوره"
                      value={subCourseFilter}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSubCourseFilter(val);
                        loadSubscriptions(1, { course_id: val });
                      }}
                      className={getFieldClass(false, 'py-2.5 text-sm')}
                    >
                      <option value="">همه دوره‌های آموزشی</option>
                      {courses.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">وضعیت اشتراک</label>
                    <select
                      aria-label="فیلتر وضعیت اشتراک"
                      value={subStatusFilter}
                      onChange={(e) => {
                        const val = e.target.value as SubscriptionStatus | '';
                        setSubStatusFilter(val);
                        loadSubscriptions(1, { status: val });
                      }}
                      className={getFieldClass(false, 'py-2.5 text-sm')}
                    >
                      <option value="">همه وضعیت‌ها</option>
                      {SUBSCRIPTION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">وضعیت دسترسی</label>
                    <select
                      aria-label="فیلتر فعال بودن اشتراک"
                      value={subActiveFilter}
                      onChange={(e) => {
                        const val = e.target.value as '' | '1' | '0';
                        setSubActiveFilter(val);
                        loadSubscriptions(1, { is_active: val });
                      }}
                      className={getFieldClass(false, 'py-2.5 text-sm')}
                    >
                      <option value="">همه</option>
                      <option value="1">فقط فعال (دارای دسترسی)</option>
                      <option value="0">غیرفعال / معلق</option>
                    </select>
                  </div>
                </div>
              </FilterBar>
            );
          })()}

          {/* Subscriptions Table */}
          {loadingSubs ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-slate-200 animate-pulse" />
              ))}
            </div>
          ) : displayedSubscriptions.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
              <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
                <Users className="w-10 h-10" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-slate-700 mb-2">
                هیچ اشتراکی با این مشخصات یافت نشد
              </h3>
              <p className="text-sm text-slate-500 mb-6">
                می‌توانید دانش‌آموزان را در دوره‌های آموزشی ثبت‌نام کنید و وضعیت اشتراک آن‌ها را مدیریت نمایید.
              </p>
              <ActionButton
                type="button"
                onClick={() => openAddSubscription()}
                icon={<UserPlus className="w-4 h-4" />}
                className="px-5 py-2.5"
              >
                <span>ثبت‌نام دانش‌آموز در دوره</span>
              </ActionButton>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
              <DataTable
                columns={subscriptionColumns}
                data={displayedSubscriptions}
                rowKey={(sub) => sub.id}
                ariaLabel="جدول اشتراک‌ها و ثبت‌نام دوره‌ها"
                actionsHeader="عملیات"
                actionsHeaderClassName="w-24 text-center"
                actionsCellClassName="w-24 text-center whitespace-nowrap"
                renderActions={renderSubscriptionActions}
              />

              {subTotalPages > 1 && (
                <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="tabular-nums">
                    کل {subTotalRecords} اشتراک • صفحه {subPage} از {subTotalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <ActionButton
                      type="button"
                      variant="ghost"
                      disabled={subPage <= 1 || loadingSubs}
                      onClick={() => loadSubscriptions(subPage - 1)}
                      aria-label="صفحه قبلی"
                      className="min-w-11 min-h-11 md:min-w-0 md:min-h-0 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </ActionButton>
                    <ActionButton
                      type="button"
                      variant="ghost"
                      disabled={subPage >= subTotalPages || loadingSubs}
                      onClick={() => loadSubscriptions(subPage + 1)}
                      aria-label="صفحه بعدی"
                      className="min-w-11 min-h-11 md:min-w-0 md:min-h-0 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </ActionButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          ADD / EDIT COURSE MODAL
         ======================================================================== */}
      <Modal
        isOpen={isAddCourseOpen || Boolean(editingCourse)}
        onClose={() => {
          if (!submittingCourse) {
            setIsAddCourseOpen(false);
            setEditingCourse(null);
            setCourseErrors({});
          }
        }}
        title={editingCourse ? 'ویرایش دوره' : 'افزودن دوره جدید'}
        subtitle="اطلاعات دوره آموزشی"
        icon={<BookOpen className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="submit"
              form="courseModalForm"
              loading={submittingCourse}
              loadingText="در حال ذخیره..."
              className="flex-1 py-2.5 px-4"
            >
              {editingCourse ? 'ذخیره تغییرات' : 'ذخیره'}
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submittingCourse}
              onClick={() => {
                setIsAddCourseOpen(false);
                setEditingCourse(null);
                setCourseErrors({});
              }}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <form id="courseModalForm" noValidate onSubmit={handleSaveCourse} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              نام دوره <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="مثال: دوره جامع کنکور تجربی"
              aria-invalid={Boolean(courseErrors.name)}
              value={courseFormState.name}
              onChange={(e) => {
                setCourseFormState({ ...courseFormState, name: e.target.value });
                if (courseErrors.name) setCourseErrors((prev) => ({ ...prev, name: undefined }));
              }}
              className={getFieldClass(Boolean(courseErrors.name))}
            />
            <FieldError message={courseErrors.name} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">رنگ شروع</label>
              <input
                type="color"
                value={courseFormState.gradient_color_from}
                onChange={(e) =>
                  setCourseFormState({ ...courseFormState, gradient_color_from: e.target.value })
                }
                className="w-full h-11 border-2 border-slate-200 rounded-xl cursor-pointer p-1"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">رنگ پایان</label>
              <input
                type="color"
                value={courseFormState.gradient_color_to}
                onChange={(e) =>
                  setCourseFormState({ ...courseFormState, gradient_color_to: e.target.value })
                }
                className="w-full h-11 border-2 border-slate-200 rounded-xl cursor-pointer p-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">توضیحات</label>
            <textarea
              rows={3}
              value={courseFormState.description}
              onChange={(e) =>
                setCourseFormState({ ...courseFormState, description: e.target.value })
              }
              className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm resize-none focus:outline-none focus:border-primary"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">قیمت</label>
              <input
                type="text"
                placeholder="4,500,000 تومان"
                value={courseFormState.price}
                onChange={(e) => setCourseFormState({ ...courseFormState, price: e.target.value })}
                className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ترتیب نمایش</label>
              <input
                type="number"
                min={0}
                aria-invalid={Boolean(courseErrors.display_order)}
                value={courseFormState.display_order}
                onChange={(e) => {
                  setCourseFormState({ ...courseFormState, display_order: e.target.value });
                  if (courseErrors.display_order)
                    setCourseErrors((prev) => ({ ...prev, display_order: undefined }));
                }}
                className={getFieldClass(Boolean(courseErrors.display_order), 'text-center')}
              />
              <FieldError message={courseErrors.display_order} />
            </div>
          </div>
        </form>
      </Modal>

      {/* ========================================================================
          ADD / EDIT SUBSCRIPTION MODAL
         ======================================================================== */}
      <Modal
        isOpen={isSubModalOpen}
        onClose={() => {
          if (!submittingSub) {
            setIsSubModalOpen(false);
            setEditingSubscription(null);
            setSubFormErrors({});
          }
        }}
        title={
          editingSubscription
            ? 'ویرایش اشتراک دوره'
            : 'ثبت‌نام دانش‌آموز در دوره آموزشی'
        }
        subtitle="تعیین دوره، وضعیت اشتراک و بازه زمانی دسترسی دانش‌آموز"
        icon={<UserPlus className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="submit"
              form="subscriptionModalForm"
              loading={submittingSub}
              loadingText="در حال ثبت..."
              className="flex-1 py-2.5 px-4"
            >
              {editingSubscription ? 'ذخیره تغییرات اشتراک' : 'ثبت‌نام در دوره'}
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submittingSub}
              onClick={() => {
                setIsSubModalOpen(false);
                setEditingSubscription(null);
                setSubFormErrors({});
              }}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <form
          id="subscriptionModalForm"
          noValidate
          onSubmit={handleSaveSubscription}
          className="space-y-4"
        >
          {/* Student Selection with Quick Search */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              دانش‌آموز <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={studentSearchTerm}
              onChange={(e) => setStudentSearchTerm(e.target.value)}
              placeholder="فیلتر سریع نام یا موبایل دانش‌آموز..."
              className="w-full px-3 py-2 mb-2 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:outline-none focus:border-primary"
            />
            <select
              aria-label="انتخاب دانش‌آموز برای اشتراک"
              aria-invalid={Boolean(subFormErrors.student_id)}
              value={subForm.student_id}
              onChange={(e) => {
                setSubForm({ ...subForm, student_id: e.target.value });
                if (subFormErrors.student_id) {
                  setSubFormErrors((prev) => ({ ...prev, student_id: undefined }));
                }
              }}
              className={getFieldClass(Boolean(subFormErrors.student_id))}
            >
              <option value="">انتخاب دانش‌آموز...</option>
              {editingSubscription &&
                !filteredStudentsForSelect.some(
                  (s) => String(s.id) === String(editingSubscription.student_id)
                ) && (
                  <option value={String(editingSubscription.student_id)}>
                    {editingSubscription.student?.name ||
                      `دانش‌آموز #${editingSubscription.student_id}`}
                  </option>
                )}
              {filteredStudentsForSelect.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} — پایه {s.grade} {s.field} ({s.phone})
                </option>
              ))}
            </select>
            <FieldError message={subFormErrors.student_id} />
          </div>

          {/* Course Selection */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              دوره آموزشی <span className="text-red-500">*</span>
            </label>
            <select
              aria-label="انتخاب دوره آموزشی برای اشتراک"
              aria-invalid={Boolean(subFormErrors.course_id)}
              value={subForm.course_id}
              onChange={(e) => handleSubCourseChange(e.target.value)}
              className={getFieldClass(Boolean(subFormErrors.course_id))}
            >
              <option value="">انتخاب دوره آموزشی...</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} ({formatCoursePrice(c.price)})
                </option>
              ))}
            </select>
            <FieldError message={subFormErrors.course_id} />
          </div>

          {/* Monthly Fee (Admin editable, Supporter read-only) */}
          <SubscriptionMonthlyFeeField
            idPrefix="courses-sub"
            isAdmin={isAdmin}
            isEdit={Boolean(editingSubscription)}
            monthlyFee={subForm.monthly_fee}
            originalMonthlyFee={editingSubscription?.monthly_fee ?? null}
            isExempt={subForm.is_exempt}
            feeChangeReason={subForm.fee_change_reason}
            courseBasePrice={selectedSubCourse?.price}
            hasSelectedCourse={Boolean(subForm.course_id)}
            monthlyFeeError={subFormErrors.monthly_fee}
            feeChangeReasonError={subFormErrors.fee_change_reason}
            onMonthlyFeeChange={(val) => {
              setSubForm((prev) => ({ ...prev, monthly_fee: val }));
              if (subFormErrors.monthly_fee) {
                setSubFormErrors((prev) => ({ ...prev, monthly_fee: undefined }));
              }
            }}
            onIsExemptChange={(checked) => {
              setSubForm((prev) => ({
                ...prev,
                is_exempt: checked,
                monthly_fee: checked ? 0 : prev.monthly_fee === 0 ? null : prev.monthly_fee,
              }));
              if (subFormErrors.monthly_fee) {
                setSubFormErrors((prev) => ({ ...prev, monthly_fee: undefined }));
              }
            }}
            onFeeChangeReasonChange={(val) => {
              setSubForm((prev) => ({ ...prev, fee_change_reason: val }));
              if (subFormErrors.fee_change_reason) {
                setSubFormErrors((prev) => ({ ...prev, fee_change_reason: undefined }));
              }
            }}
          />

          {/* Status Selection */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              وضعیت اشتراک
            </label>
            <select
              aria-label="وضعیت اشتراک دوره"
              value={subForm.status}
              disabled={isEditingStatusLocked}
              onChange={(e) =>
                setSubForm({ ...subForm, status: e.target.value as SubscriptionStatus })
              }
              className={getFieldClass(
                false,
                isEditingStatusLocked ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
              )}
            >
              {SUBSCRIPTION_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {isEditingStatusLocked && (
              <p className="mt-1 text-[11px] text-amber-700 flex items-center gap-1">
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>این اشتراک دارای ترم شهریه است و وضعیت آن فقط‌خواندنی است.</span>
              </p>
            )}
          </div>

          {/* Start & End Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                تاریخ شروع (اختیاری)
              </label>
              <JalaliDatePicker
                value={subForm.started_at}
                onChange={(val) => setSubForm({ ...subForm, started_at: val })}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                تاریخ پایان (اختیاری)
              </label>
              <JalaliDatePicker
                value={subForm.end_at}
                onChange={(val) => {
                  setSubForm({ ...subForm, end_at: val });
                  if (subFormErrors.end_at) {
                    setSubFormErrors((prev) => ({ ...prev, end_at: undefined }));
                  }
                }}
              />
              <FieldError message={subFormErrors.end_at} />
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              یادداشت یا توضیحات اشتراک (اختیاری)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              placeholder="توضیحات پرداخت، شماره فیش، تخفیف یا شرایط ثبت‌نام..."
              value={subForm.note}
              onChange={(e) => {
                setSubForm({ ...subForm, note: e.target.value });
                if (subFormErrors.note) {
                  setSubFormErrors((prev) => ({ ...prev, note: undefined }));
                }
              }}
              className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm resize-none focus:outline-none focus:border-primary"
            />
            <FieldError message={subFormErrors.note} />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteCourseTarget)}
        title="حذف دوره"
        message={`آیا از حذف دوره «${deleteCourseTarget?.name || ''}» اطمینان دارید؟`}
        confirmText="حذف"
        variant="danger"
        onConfirm={confirmDeleteCourse}
        onCancel={() => setDeleteCourseTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteSubTarget)}
        title="حذف اشتراک دوره"
        message={`آیا از حذف اشتراک دوره «${deleteSubTarget?.course?.name || ''}» برای دانش‌آموز «${deleteSubTarget?.student?.name || ''}» اطمینان دارید؟`}
        confirmText="حذف اشتراک"
        variant="danger"
        onConfirm={confirmDeleteSubscription}
        onCancel={() => setDeleteSubTarget(null)}
      />

      <StudentSubscriptionsModal
        student={selectedStudentForModal}
        isOpen={Boolean(selectedStudentForModal)}
        onClose={() => setSelectedStudentForModal(null)}
        showToast={showToast}
        userRole={userRole}
        onSubscriptionsChanged={() => loadSubscriptions(subPage)}
      />
    </div>
  );
};
