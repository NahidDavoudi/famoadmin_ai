import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  X,
  Pencil,
  KeyRound,
  UserPlus,
  Minus,
  Trash2,
  Users,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  Headset,
  Wallet,
  Contact,
  TriangleAlert,
  UserCheck,
} from 'lucide-react';
import {
  useFeatureApi,
  canCreateOrEditStudent,
  canToggleStudentStatus,
  canDeleteStudent,
  canManageStudentAccount,
  canViewStudentCourses,
  canManageStudentAssignment,
  canAccessTuition,
  canViewParentContacts,
  resolveStudentParentSummary,
  StudentParentContactsModal,
  ResetPasswordModal,
  OneTimePasswordModal,
  extractOneTimePasswordResponse,
  type OneTimePasswordPayload,
} from '@famo/feature-core';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { useTableSort, type TableSortConfig, type TableSortState } from '@famo/ui';
import { validateStudentForm, type FieldErrors } from '@famo/feature-core';
import type {
  AcademicField,
  ParentContactRecord,
  SortOrder,
  Student,
  StudentSortKey,
  ToastType,
  UserRole,
} from '@famo/feature-core';
import { Modal, ConfirmModal, ActionButton, FieldError, FilterBar, getFieldClass, DataTable, Badge, RowActions, useHasOuterTabGroup, type ActiveFilterChip, type Column, type RowActionItem } from '@famo/ui';
import { StudentSubscriptionsModal } from './components/StudentSubscriptionsModal';
import { StudentAssignmentModal } from './components/StudentAssignmentModal';
import { StudentTuitionStatementModal } from '@famo/feature-tuition';

const STUDENTS_SORT_CONFIG: TableSortConfig<StudentSortKey> = {
  allowedKeys: ['created_at', 'name', 'grade', 'field', 'status'],
  defaultSort: 'created_at',
  defaultOrder: 'desc',
  paginationParam: 'perPage',
  columns: [
    { key: 'created_at', label: 'تاریخ ثبت‌نام', defaultOrder: 'desc' },
    { key: 'name', label: 'نام', defaultOrder: 'asc' },
    { key: 'grade', label: 'پایه', defaultOrder: 'asc' },
    { key: 'field', label: 'رشته', defaultOrder: 'asc' },
    { key: 'status', label: 'وضعیت', defaultOrder: 'desc' },
  ],
};

export interface StudentsPageProps {
  showToast: (message: string, type?: ToastType) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  userRole?: UserRole | null;
  authLoaded?: boolean;
  onImpersonateStudent?: (student: Student) => void | Promise<void>;
}

const FIELDS: AcademicField[] = [
  'ریاضی',
  'تجربی',
  'انسانی',
  'زبان',
  'هنر',
  'عمومی',
  'راهنمایی',
];

type StudentFieldKey = 'name' | 'phone' | 'national_id' | 'grade' | 'field';

export const StudentsPage: React.FC<StudentsPageProps> = ({
  showToast,
  searchInputRef,
  userRole = null,
  authLoaded = true,
  onImpersonateStudent,
}) => {
  const API = useFeatureApi();
  const allowCreateEdit = canCreateOrEditStudent(userRole);
  const allowToggleStatus = canToggleStudentStatus(userRole);
  const allowDelete = canDeleteStudent(userRole);
  const allowAccountMgmt = authLoaded && canManageStudentAccount(userRole);
  const allowViewCourses = canViewStudentCourses(userRole);
  const allowAssignment = canManageStudentAssignment(userRole);
  const allowTuitionStatement = canAccessTuition(userRole);
  const allowViewParents = authLoaded && canViewParentContacts(userRole);
  const hasTuitionAccess = authLoaded && canAccessTuition(userRole);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [search, setSearch] = useState('');
  const [fieldFilter, setFieldFilter] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
  const [parentContactFilter, setParentContactFilter] = useState<'' | 'missing' | 'has'>('');
  const [parentContactsByStudent, setParentContactsByStudent] = useState<
    Record<number, ParentContactRecord[]>
  >({});
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Add Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    phone: '',
    national_id: '',
    grade: '12',
    field: '' as AcademicField | '',
  });
  const [addErrors, setAddErrors] = useState<FieldErrors<StudentFieldKey>>({});
  const [submitting, setSubmitting] = useState(false);

  // Edit Modal State
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    national_id: '',
    grade: '12',
    field: 'تجربی' as AcademicField | '',
  });
  const [editErrors, setEditErrors] = useState<FieldErrors<StudentFieldKey>>({});
  const [subscriptionStudent, setSubscriptionStudent] = useState<Student | null>(null);
  const [tuitionStudent, setTuitionStudent] = useState<Student | null>(null);
  const [assignmentStudent, setAssignmentStudent] = useState<Student | null>(null);
  const [parentContactsStudent, setParentContactsStudent] = useState<Student | null>(null);
  const [resetPasswordStudent, setResetPasswordStudent] = useState<Student | null>(null);
  const [resetPasswordSubmitting, setResetPasswordSubmitting] = useState(false);
  const [oneTimePassword, setOneTimePassword] = useState<OneTimePasswordPayload | null>(null);

  // Confirmation Dialog State
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    variant?: 'danger' | 'primary' | 'warning';
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const internalSearchRef = useRef<HTMLInputElement | null>(null);
  const activeSearchRef = searchInputRef || internalSearchRef;
  const sortCtrlRef = useRef<ReturnType<typeof useTableSort<StudentSortKey>> | null>(null);
  const attemptedParentIdsRef = useRef<Set<number>>(new Set());

  const fetchStudents = useCallback(
    async (
      targetPage = 1,
      overrides?: {
        search?: string;
        field?: string;
        grade?: string;
        status?: '' | 'active' | 'inactive';
        sort?: StudentSortKey;
        order?: SortOrder;
      }
    ) => {
      const activeSort = overrides?.sort ?? sortCtrlRef.current?.sort ?? 'created_at';
      const activeOrder = overrides?.order ?? sortCtrlRef.current?.order ?? 'desc';
      const guard = sortCtrlRef.current?.startRequest();
      sortCtrlRef.current?.setPage(targetPage);

      setLoading(true);
      try {
        const res = await API.getStudents(
          {
            search: overrides?.search !== undefined ? overrides.search : search,
            field: overrides?.field !== undefined ? overrides.field : fieldFilter,
            grade: overrides?.grade !== undefined ? overrides.grade : gradeFilter,
            status: overrides?.status !== undefined ? overrides.status : statusFilter,
            page: targetPage,
            perPage: 20,
            sort: activeSort,
            order: activeOrder,
          },
          guard?.signal
        );
        if (guard && !guard.isLatest()) return;

        setStudents(Array.isArray(res.data) ? res.data : []);
        setPage(res.pagination?.page || targetPage);
        setTotalPages(res.pagination?.total_pages || 1);
        setTotalRecords(res.pagination?.total || 0);
        sortCtrlRef.current?.syncFromResponse(res.pagination);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || (guard && !guard.isLatest())) {
          return;
        }
        showToast((err as Error)?.message || 'خطا در بارگذاری دانش‌آموزان', 'error');
      } finally {
        if (!guard || guard.isLatest()) {
          setLoading(false);
        }
      }
    },
    [search, fieldFilter, gradeFilter, statusFilter, showToast]
  );

  const sortCtrl = useTableSort<StudentSortKey>(
    STUDENTS_SORT_CONFIG,
    useCallback(
      (next: TableSortState<StudentSortKey>) => {
        fetchStudents(next.page, { sort: next.sort, order: next.order });
      },
      [fetchStudents]
    )
  );
  sortCtrlRef.current = sortCtrl;

  useEffect(() => {
    fetchStudents(sortCtrl.page, { sort: sortCtrl.sort, order: sortCtrl.order });
    // Only run on initial mount; filter/sort/pagination handlers invoke fetchStudents directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!allowViewParents || students.length === 0) return;
    const missingIds = students
      .filter(
        (s) =>
          s.parent_contacts_count === undefined &&
          s.has_parent_contact === undefined &&
          !attemptedParentIdsRef.current.has(s.id)
      )
      .map((s) => s.id);
    if (missingIds.length === 0) return;

    for (const id of missingIds) {
      attemptedParentIdsRef.current.add(id);
    }

    let cancelled = false;
    const loadBatches = async () => {
      const BATCH_SIZE = 5;
      for (let i = 0; i < missingIds.length; i += BATCH_SIZE) {
        if (cancelled) return;
        const batch = missingIds.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map(async (id) => {
            const res = await API.getParentContacts(id);
            return { id, contacts: res.data || [] };
          })
        );
        if (cancelled) return;
        const patch: Record<number, ParentContactRecord[]> = {};
        for (const r of results) {
          if (r.status === 'fulfilled') {
            patch[r.value.id] = r.value.contacts;
          }
        }
        if (Object.keys(patch).length > 0) {
          setParentContactsByStudent((prev) => ({ ...prev, ...patch }));
        }
      }
    };
    void loadBatches();
    return () => {
      cancelled = true;
    };
  }, [API, allowViewParents, students]);

  const handleFilterClick = async () => {
    setFiltering(true);
    try {
      await fetchStudents(1);
    } finally {
      setFiltering(false);
    }
  };

  const handleClearFilters = async () => {
    setClearing(true);
    try {
      setSearch('');
      setFieldFilter('');
      setGradeFilter('');
      setStatusFilter('');
      setParentContactFilter('');
      await fetchStudents(1, { search: '', field: '', grade: '', status: '' });
    } finally {
      setClearing(false);
    }
  };

  const openAddModal = () => {
    setAddForm({ name: '', phone: '', national_id: '', grade: '12', field: '' });
    setAddErrors({});
    setIsAddOpen(true);
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const errors = validateStudentForm(addForm);
    setAddErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast('لطفاً خطاهای فرم را برطرف کنید', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await API.addStudent({
        name: addForm.name.trim(),
        phone: addForm.phone.trim(),
        nationalId: addForm.national_id.trim(),
        grade: Number(addForm.grade),
        field: addForm.field as AcademicField,
      });
      setIsAddOpen(false);
      setAddForm({ name: '', phone: '', national_id: '', grade: '12', field: '' });
      setAddErrors({});
      await fetchStudents(1);
      showToast('دانش‌آموز اضافه شد و حساب کاربری ایجاد شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در افزودن دانش‌آموز', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setEditErrors({});
    setEditForm({
      name: String(student.name ?? ''),
      phone: String(student.phone ?? ''),
      national_id: String(student.national_id ?? ''),
      grade: String(student.grade ?? '12'),
      field: (student.field as AcademicField) || 'تجربی',
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || submitting) return;

    const errors = validateStudentForm(editForm);
    setEditErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast('لطفاً خطاهای فرم را برطرف کنید', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await API.updateStudent(editingStudent.id, {
        name: String(editForm.name ?? '').trim(),
        phone: String(editForm.phone ?? '').trim(),
        nationalId: String(editForm.national_id ?? '').trim(),
        grade: Number(editForm.grade),
        field: editForm.field as AcademicField,
      });
      setEditingStudent(null);
      setEditErrors({});
      await fetchStudents(page);
      showToast('تغییرات ذخیره شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در ذخیره تغییرات', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = (student: Student) => {
    const isActive = Number(student.status ?? student.is_active ?? 1) === 1;
    setConfirmState({
      isOpen: true,
      title: isActive ? 'غیرفعال کردن دانش‌آموز' : 'فعال کردن دانش‌آموز',
      message: `آیا از تغییر وضعیت حساب «${student.name}» اطمینان دارید؟`,
      variant: isActive ? 'danger' : 'primary',
      onConfirm: async () => {
        try {
          await API.toggleStudentStatus(student.id);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          await fetchStudents(page);
          showToast('وضعیت دانش‌آموز تغییر یافت', 'success');
        } catch (err) {
          showToast((err as Error).message || 'خطا در تغییر وضعیت دانش‌آموز', 'error');
        }
      },
    });
  };

  const handleCreateAccount = (student: Student) => {
    setConfirmState({
      isOpen: true,
      title: 'ایجاد حساب کاربری',
      message: `حساب کاربری برای «${student.name}» ایجاد شود؟`,
      variant: 'primary',
      onConfirm: async () => {
        try {
          const res = await API.createStudentAccount(student.id);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          await fetchStudents(page);
          const { password } = extractOneTimePasswordResponse(res.data);
          const pwd = password ? ` (رمز: ${password})` : '';
          showToast(`حساب کاربری ایجاد شد${pwd}`, 'success');
        } catch (err) {
          showToast((err as Error).message || 'خطا در ایجاد حساب کاربری', 'error');
        }
      },
    });
  };

  const handleResetPassword = (student: Student) => {
    if (!allowAccountMgmt) {
      showToast('دسترسی ندارید', 'error');
      return;
    }
    setResetPasswordStudent(student);
  };

  const handleResetPasswordSubmit = async (payload: { password?: string }) => {
    if (!resetPasswordStudent || resetPasswordSubmitting) return;
    if (!allowAccountMgmt) {
      showToast('دسترسی ندارید', 'error');
      return;
    }

    const target = resetPasswordStudent;
    setResetPasswordSubmitting(true);
    try {
      const res = await API.resetStudentPassword(target.id, payload);
      const { password, username } = extractOneTimePasswordResponse(res.data);
      const displayPassword = password || payload.password || null;

      setResetPasswordStudent(null);

      if (displayPassword) {
        setOneTimePassword({
          password: displayPassword,
          username: username || target.phone || null,
          recipientName: target.name,
          title: 'رمز عبور دانش‌آموز بازنشانی شد',
          subtitle: 'رمز عبور جدید حساب کاربری دانش‌آموز',
        });
      } else {
        showToast(`رمز عبور «${target.name}» بازنشانی شد`, 'success');
      }
    } catch (err) {
      showToast((err as Error).message || 'خطا در بازنشانی رمز عبور', 'error');
    } finally {
      setResetPasswordSubmitting(false);
    }
  };

  const handleDeleteStudent = (student: Student) => {
    setConfirmState({
      isOpen: true,
      title: 'حذف دانش‌آموز',
      message: `آیا از حذف دانش‌آموز «${student.name}» و حساب کاربری مرتبط اطمینان دارید؟`,
      variant: 'danger',
      onConfirm: async () => {
        try {
          await API.deleteStudent(student.id);
          setConfirmState((prev) => ({ ...prev, isOpen: false }));
          await fetchStudents(page);
          showToast('دانش‌آموز حذف شد', 'success');
        } catch (err) {
          showToast((err as Error).message || 'خطا در حذف دانش‌آموز', 'error');
        }
      },
    });
  };

  const displayedStudents = parentContactFilter
    ? students.filter((s) => {
        const summary = resolveStudentParentSummary(s, parentContactsByStudent[s.id]);
        if (parentContactFilter === 'missing') return summary.status === 'missing';
        if (parentContactFilter === 'has') return summary.status === 'has_contacts';
        return true;
      })
    : students;

  const studentColumns: Column<Student>[] = [
    {
      key: 'name',
      header: 'نام',
      sortKey: 'name',
      priority: 'primary',
      cellClassName: 'min-w-0 font-semibold text-slate-800 whitespace-normal break-words',
      cell: (s) => {
        const parentSummary = allowViewParents
          ? resolveStudentParentSummary(s, parentContactsByStudent[s.id])
          : null;
        return (
          <div className="space-y-1">
            <span className="block whitespace-normal break-words">{s.name}</span>
            {allowViewParents && parentSummary?.status === 'missing' && (
              <button
                type="button"
                onClick={() => setParentContactsStudent(s)}
                data-testid={`student-missing-parent-${s.id}`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <TriangleAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>بدون اطلاعات والدین</span>
              </button>
            )}
            {allowViewParents && parentSummary?.status === 'has_contacts' && (
              <button
                type="button"
                onClick={() => setParentContactsStudent(s)}
                data-testid={`student-has-parent-${s.id}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-primary transition-colors cursor-pointer"
              >
                <Contact className="w-3 h-3 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[180px]">
                  {parentSummary.primaryName
                    ? `ولی: ${parentSummary.primaryName}`
                    : `${toPersianDigits(parentSummary.count)} ولی`}
                </span>
                {parentSummary.count > 1 && (
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    (+{toPersianDigits(parentSummary.count - 1)})
                  </span>
                )}
              </button>
            )}
          </div>
        );
      },
    },
    {
      key: 'contact',
      header: 'تماس / کد ملی',
      priority: 'secondary',
      mobileLabel: 'شماره تماس',
      headerClassName: 'w-28 xl:w-36 text-center',
      cellClassName: 'w-28 xl:w-36 text-center tabular-nums',
      value: (s) => s.phone || s.national_id || '-',
      cell: (s) => (
        <div className="flex flex-col md:items-center text-xs tabular-nums" dir="ltr">
          <span className="text-slate-700 font-medium">{s.phone || '-'}</span>
          <span className="text-slate-400 hidden md:inline">{s.national_id || '-'}</span>
        </div>
      ),
    },
    {
      key: 'grade',
      header: 'پایه',
      sortKey: 'grade',
      priority: 'desktop-only',
      headerClassName: 'hidden lg:table-cell w-20 text-center',
      cellClassName: 'hidden lg:table-cell w-20 text-center text-slate-600 tabular-nums',
      cell: (s) => `پایه ${s.grade}`,
    },
    {
      key: 'field',
      header: 'رشته',
      sortKey: 'field',
      priority: 'secondary',
      mobileLabel: 'پایه و رشته',
      headerClassName: 'w-24 xl:w-28 text-center',
      cellClassName: 'w-24 xl:w-28 text-center font-medium text-slate-700',
      cell: (s) => (
        <span>
          <span className="lg:hidden">پایه {s.grade} • </span>
          {s.field}
        </span>
      ),
    },
    {
      key: 'account',
      header: 'وضعیت',
      sortKey: 'status',
      priority: 'secondary',
      mobileLabel: 'وضعیت حساب',
      headerClassName: 'hidden lg:table-cell w-20 xl:w-24 text-center',
      cellClassName: 'hidden lg:table-cell w-20 xl:w-24 text-center',
      cell: (s) => {
        const isActive = Number(s.status ?? s.is_active ?? 1) === 1;
        return (
          <Badge variant={isActive ? 'success' : 'neutral'} size="md">
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isActive ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <span>{isActive ? 'فعال' : 'غیرفعال'}</span>
          </Badge>
        );
      },
    },
    {
      key: 'created_at',
      header: 'تاریخ ثبت‌نام',
      sortKey: 'created_at',
      priority: 'desktop-only',
      headerClassName: 'hidden xl:table-cell w-28 text-center',
      cellClassName: 'hidden xl:table-cell w-28 text-center tabular-nums text-xs text-slate-500',
      cell: (s) =>
        s.created_at ? toPersianDigits(formatGregorianToJalali(s.created_at)) : '-',
    },
  ];

  const renderStudentActions = (s: Student) => {
    const isActive = Number(s.status ?? s.is_active ?? 1) === 1;
    const hasAccount = s.user_id !== undefined ? Boolean(s.user_id) : true;

    // Permission-filtered overflow-menu items, grouped:
    // view (مشاهده و دسترسی‌ها) → manage (مدیریت) → danger (حذف، همیشه آخر)
    const menuItems: RowActionItem[] = [];
    if (allowViewParents) {
      menuItems.push({
        id: 'parents',
        label: 'اطلاعات والدین',
        icon: Contact,
        group: 'view',
        onSelect: () => setParentContactsStudent(s),
      });
    }
    if (
      typeof onImpersonateStudent === 'function' &&
      s.user_id &&
      Number(s.user_id) > 0 &&
      isActive
    ) {
      menuItems.push({
        id: 'impersonate',
        label: 'ورود موقت به پنل کاربر',
        icon: UserCheck,
        group: 'view',
        onSelect: () => {
          setConfirmState({
            isOpen: true,
            title: 'ورود موقت به پنل دانش‌آموز',
            message: `شما به‌صورت موقت و با دسترسی «${s.name}» وارد پنل کاربر می‌شوید. تمامی تغییرات در این حالت با حساب این کاربر ثبت می‌شود. آیا ادامه می‌دهید؟`,
            variant: 'warning',
            onConfirm: () => {
              setConfirmState((prev) => ({ ...prev, isOpen: false }));
              void onImpersonateStudent(s);
            },
          });
        },
      });
    }
    if (allowAssignment) {
      menuItems.push({
        id: 'assignment',
        label: 'پشتیبان و تاریخچه',
        icon: Headset,
        group: 'view',
        onSelect: () => setAssignmentStudent(s),
      });
    }
    if (allowViewCourses) {
      menuItems.push({
        id: 'courses',
        label: 'دوره‌ها و اشتراک‌ها',
        icon: BookOpen,
        group: 'view',
        onSelect: () => setSubscriptionStudent(s),
      });
    }
    if (hasTuitionAccess) {
      menuItems.push({
        id: 'tuition',
        label: 'شهریه و پرداخت‌ها',
        icon: Wallet,
        group: 'view',
        onSelect: () => setTuitionStudent(s),
      });
    }
    if (allowAccountMgmt) {
      menuItems.push(
        hasAccount
          ? {
              id: 'reset_password',
              label: 'بازنشانی رمز عبور',
              icon: KeyRound,
              group: 'manage',
              onSelect: () => handleResetPassword(s),
            }
          : {
              id: 'create_account',
              label: 'ایجاد حساب کاربری',
              icon: UserPlus,
              group: 'manage',
              onSelect: () => handleCreateAccount(s),
            }
      );
    }
    if (allowToggleStatus) {
      menuItems.push({
        id: 'toggle_status',
        label: isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی',
        icon: isActive ? Minus : Plus,
        group: 'manage',
        onSelect: () => handleToggleStatus(s),
      });
    }
    if (allowDelete) {
      // Always last, visually separated, red — confirm handled by ConfirmModal
      menuItems.push({
        id: 'delete',
        label: 'حذف دانش‌آموز',
        icon: Trash2,
        group: 'danger',
        onSelect: () => handleDeleteStudent(s),
      });
    }

    return (
      <RowActions
        primary={
          allowCreateEdit
            ? {
                label: 'ویرایش',
                icon: Pencil,
                onClick: () => openEditModal(s),
              }
            : undefined
        }
        items={menuItems}
        rowLabel={s.name}
      />
    );
  };

  const hasOuterGroupHeader = useHasOuterTabGroup();

  return (
    <div id="page-students" className="space-y-5">
      {(allowCreateEdit || !hasOuterGroupHeader) && (
        <div className={`flex flex-col sm:flex-row ${hasOuterGroupHeader ? 'justify-end' : 'justify-between'} items-start sm:items-center gap-3`}>
          {!hasOuterGroupHeader && (
            <h1 className="text-2xl font-bold text-primary">دانش‌آموزان</h1>
          )}
          {allowCreateEdit && (
            <ActionButton
              type="button"
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
              aria-label="افزودن دانش‌آموز"
              className="w-full sm:w-auto px-4 py-2.5 whitespace-nowrap"
            >
              <span>افزودن دانش‌آموز</span>
            </ActionButton>
          )}
        </div>
      )}

      {/* Filter Bar (Search + Filter Modal) */}
      {(() => {
        const activeChips: ActiveFilterChip[] = [];
        if (fieldFilter) {
          activeChips.push({
            key: 'field',
            label: `رشته: ${fieldFilter}`,
            onRemove: () => {
              setFieldFilter('');
              fetchStudents(1, { field: '' });
            },
          });
        }
        if (gradeFilter) {
          activeChips.push({
            key: 'grade',
            label: `پایه: ${toPersianDigits(gradeFilter)}`,
            onRemove: () => {
              setGradeFilter('');
              fetchStudents(1, { grade: '' });
            },
          });
        }
        if (statusFilter) {
          activeChips.push({
            key: 'status',
            label: statusFilter === 'active' ? 'وضعیت: فعال' : 'وضعیت: غیرفعال',
            onRemove: () => {
              setStatusFilter('');
              fetchStudents(1, { status: '' });
            },
          });
        }
        if (allowViewParents && parentContactFilter) {
          activeChips.push({
            key: 'parent',
            label:
              parentContactFilter === 'missing'
                ? 'بدون اطلاعات والدین'
                : 'دارای اطلاعات والدین',
            onRemove: () => setParentContactFilter(''),
          });
        }
        return (
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            onSearchSubmit={handleFilterClick}
            searchPlaceholder="جستجو نام، موبایل یا کد ملی..."
            searchAriaLabel="جستجو دانش‌آموزان"
            searchInputId="filterSearch"
            searchInputRef={activeSearchRef}
            activeCount={activeChips.length}
            modalTitle="فیلترهای دانش‌آموزان"
            filterButtonAriaLabel="باز کردن فیلترهای دانش‌آموزان"
            onApply={handleFilterClick}
            onReset={handleClearFilters}
            loading={filtering || clearing}
            activeChips={activeChips}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="filterField" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  رشته
                </label>
                <select
                  id="filterField"
                  aria-label="فیلتر رشته"
                  value={fieldFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFieldFilter(val);
                    fetchStudents(1, { field: val });
                  }}
                  className={getFieldClass(false, 'w-full py-2.5 text-sm bg-white')}
                >
                  <option value="">همه رشته‌ها</option>
                  {FIELDS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="filterGrade" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  پایه (۷ تا ۱۲)
                </label>
                <input
                  id="filterGrade"
                  type="number"
                  min={7}
                  max={12}
                  value={gradeFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGradeFilter(val);
                    fetchStudents(1, { grade: val });
                  }}
                  placeholder="مثلاً ۱۲"
                  className={getFieldClass(false, 'w-full py-2.5 text-sm bg-white')}
                />
              </div>
              <div>
                <label htmlFor="filterStatus" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  وضعیت
                </label>
                <select
                  id="filterStatus"
                  aria-label="فیلتر وضعیت"
                  value={statusFilter}
                  onChange={(e) => {
                    const val = e.target.value as '' | 'active' | 'inactive';
                    setStatusFilter(val);
                    fetchStudents(1, { status: val });
                  }}
                  className={getFieldClass(false, 'w-full py-2.5 text-sm bg-white')}
                >
                  <option value="">همه وضعیت‌ها</option>
                  <option value="active">فعال</option>
                  <option value="inactive">غیرفعال</option>
                </select>
              </div>
              {allowViewParents && (
                <div>
                  <label htmlFor="filterParentContact" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    اطلاعات والدین
                  </label>
                  <select
                    id="filterParentContact"
                    aria-label="فیلتر وضعیت اطلاعات والدین"
                    value={parentContactFilter}
                    onChange={(e) =>
                      setParentContactFilter(e.target.value as '' | 'missing' | 'has')
                    }
                    className={getFieldClass(false, 'w-full py-2.5 text-sm bg-white')}
                  >
                    <option value="">همه والدین</option>
                    <option value="missing">بدون اطلاعات والدین</option>
                    <option value="has">دارای اطلاعات والدین</option>
                  </select>
                </div>
              )}
            </div>
          </FilterBar>
        );
      })()}

      {/* Table / Empty / Skeleton */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : displayedStudents.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
          <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
            <Users className="w-10 h-10" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-slate-700 mb-2">هیچ دانش‌آموزی یافت نشد</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
            {parentContactFilter
              ? 'در این صفحه دانش‌آموزی مطابق فیلتر وضعیت اطلاعات والدین یافت نشد.'
              : 'دانش‌آموزی با این مشخصات در سیستم ثبت نشده است. می‌توانید دانش‌آموز جدیدی اضافه کنید.'}
          </p>
          {allowCreateEdit && !parentContactFilter && (
            <ActionButton
              type="button"
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
              className="px-5 py-2.5"
            >
              <span>افزودن دانش‌آموز</span>
            </ActionButton>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <DataTable
            columns={studentColumns}
            data={displayedStudents}
            rowKey={(s) => s.id}
            ariaLabel="جدول دانش‌آموزان"
            sortController={sortCtrl}
            actionsHeader="عملیات"
            actionsHeaderClassName="w-24 text-center"
            actionsCellClassName="w-24 text-center whitespace-nowrap"
            renderActions={renderStudentActions}
          />

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                کل {totalRecords} دانش‌آموز • صفحه {page} از {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <ActionButton
                  type="button"
                  variant="ghost"
                  disabled={page <= 1 || loading}
                  onClick={() => fetchStudents(page - 1)}
                  aria-label="صفحه قبلی"
                  className="min-w-11 min-h-11 md:min-w-0 md:min-h-0 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </ActionButton>
                <ActionButton
                  type="button"
                  variant="ghost"
                  disabled={page >= totalPages || loading}
                  onClick={() => fetchStudents(page + 1)}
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

      {/* Add Student Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => {
          if (!submitting) {
            setIsAddOpen(false);
            setAddErrors({});
          }
        }}
        title="افزودن دانش‌آموز"
        subtitle="اطلاعات دانش‌آموز جدید را وارد کنید"
        icon={<UserPlus className="w-5 h-5" />}
        size="sm"
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="submit"
              form="addStudentForm"
              loading={submitting}
              loadingText="در حال افزودن..."
              className="flex-1 py-2.5 px-4"
            >
              ذخیره
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => {
                setIsAddOpen(false);
                setAddErrors({});
              }}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <form id="addStudentForm" noValidate onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              نام و نام خانوادگی <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="name"
              placeholder="نام دانش‌آموز"
              aria-invalid={Boolean(addErrors.name)}
              value={addForm.name}
              onChange={(e) => {
                setAddForm({ ...addForm, name: e.target.value });
                if (addErrors.name) setAddErrors((prev) => ({ ...prev, name: undefined }));
              }}
              className={getFieldClass(Boolean(addErrors.name))}
            />
            <FieldError message={addErrors.name} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                شماره موبایل <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                name="phone"
                maxLength={11}
                placeholder="09123456789"
                dir="ltr"
                aria-invalid={Boolean(addErrors.phone)}
                value={addForm.phone}
                onChange={(e) => {
                  setAddForm({ ...addForm, phone: e.target.value });
                  if (addErrors.phone) setAddErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                className={getFieldClass(Boolean(addErrors.phone), 'text-start')}
              />
              <FieldError message={addErrors.phone} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                کد ملی <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="national_id"
                maxLength={10}
                placeholder="0012345678"
                dir="ltr"
                aria-invalid={Boolean(addErrors.national_id)}
                value={addForm.national_id}
                onChange={(e) => {
                  setAddForm({ ...addForm, national_id: e.target.value });
                  if (addErrors.national_id)
                    setAddErrors((prev) => ({ ...prev, national_id: undefined }));
                }}
                className={getFieldClass(Boolean(addErrors.national_id), 'text-start')}
              />
              <FieldError message={addErrors.national_id} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                پایه <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                name="grade"
                min={7}
                max={12}
                aria-invalid={Boolean(addErrors.grade)}
                value={addForm.grade}
                onChange={(e) => {
                  setAddForm({ ...addForm, grade: e.target.value });
                  if (addErrors.grade) setAddErrors((prev) => ({ ...prev, grade: undefined }));
                }}
                className={getFieldClass(Boolean(addErrors.grade))}
              />
              <FieldError message={addErrors.grade} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                رشته <span className="text-red-500">*</span>
              </label>
              <select
                name="field"
                aria-invalid={Boolean(addErrors.field)}
                value={addForm.field}
                onChange={(e) => {
                  setAddForm({ ...addForm, field: e.target.value as AcademicField });
                  if (addErrors.field) setAddErrors((prev) => ({ ...prev, field: undefined }));
                }}
                className={getFieldClass(Boolean(addErrors.field))}
              >
                <option value="">انتخاب کنید</option>
                {FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <FieldError message={addErrors.field} />
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
            حساب کاربری با شماره موبایل و رمز پیش‌فرض <strong>1234</strong> ساخته می‌شود.
          </div>
        </form>
      </Modal>

      {/* Edit Student Modal */}
      <Modal
        isOpen={Boolean(editingStudent)}
        onClose={() => {
          if (!submitting) {
            setEditingStudent(null);
            setEditErrors({});
          }
        }}
        title="ویرایش دانش‌آموز"
        subtitle="تغییر اطلاعات پایه و تماس"
        icon={<Pencil className="w-5 h-5" />}
        iconColorClass="bg-amber-500 text-white"
        size="sm"
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="submit"
              form="editStudentForm"
              loading={submitting}
              loadingText="در حال ذخیره..."
              className="flex-1 py-2.5 px-4"
            >
              ذخیره تغییرات
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => {
                setEditingStudent(null);
                setEditErrors({});
              }}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <form id="editStudentForm" noValidate onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              نام و نام خانوادگی <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              name="name"
              aria-invalid={Boolean(editErrors.name)}
              value={editForm.name}
              onChange={(e) => {
                setEditForm({ ...editForm, name: e.target.value });
                if (editErrors.name) setEditErrors((prev) => ({ ...prev, name: undefined }));
              }}
              className={getFieldClass(Boolean(editErrors.name))}
            />
            <FieldError message={editErrors.name} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                شماره موبایل <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                name="phone"
                maxLength={11}
                dir="ltr"
                aria-invalid={Boolean(editErrors.phone)}
                value={editForm.phone}
                onChange={(e) => {
                  setEditForm({ ...editForm, phone: e.target.value });
                  if (editErrors.phone) setEditErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                className={getFieldClass(Boolean(editErrors.phone), 'text-start')}
              />
              <FieldError message={editErrors.phone} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                کد ملی <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="national_id"
                maxLength={10}
                dir="ltr"
                aria-invalid={Boolean(editErrors.national_id)}
                value={editForm.national_id}
                onChange={(e) => {
                  setEditForm({ ...editForm, national_id: e.target.value });
                  if (editErrors.national_id)
                    setEditErrors((prev) => ({ ...prev, national_id: undefined }));
                }}
                className={getFieldClass(Boolean(editErrors.national_id), 'text-start')}
              />
              <FieldError message={editErrors.national_id} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                پایه <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                name="grade"
                min={7}
                max={12}
                aria-invalid={Boolean(editErrors.grade)}
                value={editForm.grade}
                onChange={(e) => {
                  setEditForm({ ...editForm, grade: e.target.value });
                  if (editErrors.grade) setEditErrors((prev) => ({ ...prev, grade: undefined }));
                }}
                className={getFieldClass(Boolean(editErrors.grade))}
              />
              <FieldError message={editErrors.grade} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                رشته <span className="text-red-500">*</span>
              </label>
              <select
                name="field"
                aria-invalid={Boolean(editErrors.field)}
                value={editForm.field}
                onChange={(e) => {
                  setEditForm({ ...editForm, field: e.target.value as AcademicField });
                  if (editErrors.field) setEditErrors((prev) => ({ ...prev, field: undefined }));
                }}
                className={getFieldClass(Boolean(editErrors.field))}
              >
                {FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <FieldError message={editErrors.field} />
            </div>
          </div>

          {allowViewParents && editingStudent && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 flex items-center gap-1.5">
                <Contact className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>اطلاعات تماس والدین</span>
              </span>
              <ActionButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const target = editingStudent;
                  setEditingStudent(null);
                  setEditErrors({});
                  setParentContactsStudent(target);
                }}
              >
                مدیریت والدین
              </ActionButton>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        variant={confirmState.variant}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />

      <StudentSubscriptionsModal
        student={subscriptionStudent}
        isOpen={Boolean(subscriptionStudent)}
        onClose={() => setSubscriptionStudent(null)}
        showToast={showToast}
        userRole={userRole}
      />

      <StudentTuitionStatementModal
        student={
          tuitionStudent
            ? {
                id: tuitionStudent.id,
                name: tuitionStudent.name,
                phone: tuitionStudent.phone,
              }
            : null
        }
        isOpen={Boolean(tuitionStudent)}
        userRole={userRole}
        onClose={() => setTuitionStudent(null)}
        showToast={showToast}
      />

      <StudentAssignmentModal
        student={
          assignmentStudent
            ? {
                student_id: assignmentStudent.id,
                name: assignmentStudent.name,
                phone: assignmentStudent.phone,
                grade: assignmentStudent.grade,
                field: assignmentStudent.field,
              }
            : null
        }
        isOpen={Boolean(assignmentStudent)}
        onClose={() => setAssignmentStudent(null)}
        showToast={showToast}
        onAssignmentChanged={() => fetchStudents(page)}
      />

      <StudentParentContactsModal
        student={
          parentContactsStudent
            ? {
                id: parentContactsStudent.id,
                name: parentContactsStudent.name,
                grade: parentContactsStudent.grade,
                field: parentContactsStudent.field,
              }
            : null
        }
        isOpen={Boolean(parentContactsStudent)}
        onClose={() => setParentContactsStudent(null)}
        showToast={showToast}
        userRole={userRole}
        onContactsChanged={(studentId, contacts) => {
          setParentContactsByStudent((prev) => ({
            ...prev,
            [studentId]: contacts,
          }));
        }}
      />

      <ResetPasswordModal
        isOpen={Boolean(resetPasswordStudent)}
        recipientName={resetPasswordStudent?.name || ''}
        submitting={resetPasswordSubmitting}
        onClose={() => {
          if (!resetPasswordSubmitting) setResetPasswordStudent(null);
        }}
        onSubmit={handleResetPasswordSubmit}
      />

      <OneTimePasswordModal
        payload={oneTimePassword}
        onClose={() => setOneTimePassword(null)}
      />
    </div>
  );
};
