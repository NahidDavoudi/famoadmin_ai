import React, { useCallback, useEffect, useState } from 'react';
import {
  UserCog,
  Plus,
  Pencil,
  KeyRound,
  CheckCircle2,
  Ban,
  Power,
  RefreshCw,
  LogIn,
} from 'lucide-react';
import { isApiError } from '@famo/api-client';
import {
  ActionButton,
  Badge,
  ConfirmModal,
  DataTable,
  FieldError,
  Modal,
  RowActions,
  getFieldClass,
  getFriendlyErrorMessage,
  toEnglishDigits,
  toPersianDigits,
  useHasOuterTabGroup,
  formatGregorianToJalali,
  type Column,
  type RowActionItem,
} from '@famo/ui';
import { famoApiClient } from '../lib/api-client';
import { canAccessAdminOnlySections } from '../lib/admissions-testimonials';
import {
  normalizeInternalManagersList,
  validateInternalManagerForm,
  type InternalManagerRecord,
} from '../lib/daily-session-admin';
import {
  extractOneTimePasswordResponse,
  type OneTimePasswordPayload,
} from '../lib/one-time-password';
import { AdminOnlyGuard } from '../components/AdminOnlyGuard';
import { OneTimePasswordModal } from '../components/OneTimePasswordModal';
import { ResetPasswordModal } from '../components/ResetPasswordModal';
import type { ToastType, UserRole } from '../types';

export interface InternalManagersPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
  authLoaded?: boolean;
  onImpersonateManager?: (manager: InternalManagerRecord) => void | Promise<void>;
}

export const InternalManagersPage: React.FC<InternalManagersPageProps> = ({
  showToast,
  userRole,
  authLoaded = true,
  onImpersonateManager,
}) => {
  const isAdmin = authLoaded && canAccessAdminOnlySections(userRole);
  const hasOuterGroupHeader = useHasOuterTabGroup();

  const [managers, setManagers] = useState<InternalManagerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingManager, setEditingManager] = useState<InternalManagerRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({ full_name: '', phone: '' });
  const [errors, setErrors] = useState<Partial<Record<'full_name' | 'phone', string>>>({});

  const [toggleTarget, setToggleTarget] = useState<InternalManagerRecord | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [resetTarget, setResetTarget] = useState<InternalManagerRecord | null>(null);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [oneTimePassword, setOneTimePassword] = useState<OneTimePasswordPayload | null>(null);
  const [impersonateTarget, setImpersonateTarget] = useState<InternalManagerRecord | null>(null);

  const loadManagers = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setForbidden(false);
    try {
      const res = await famoApiClient.admin.listInternalManagers();
      setManagers(normalizeInternalManagersList(res.data));
    } catch (err) {
      if (isApiError(err) && err.isForbidden) {
        setForbidden(true);
        showToast('شما مجوز دسترسی به این بخش را ندارید', 'error');
      } else {
        showToast(
          getFriendlyErrorMessage(err, 'خطا در بارگذاری فهرست مدیران داخلی'),
          'error'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (authLoaded && isAdmin) {
      loadManagers();
    } else if (authLoaded && !isAdmin) {
      setLoading(false);
    }
  }, [authLoaded, isAdmin, loadManagers]);

  if (authLoaded && (!isAdmin || forbidden)) {
    return <AdminOnlyGuard />;
  }

  const openAdd = () => {
    setErrors({});
    setFormState({ full_name: '', phone: '' });
    setEditingManager(null);
    setIsAddOpen(true);
  };

  const openEdit = (manager: InternalManagerRecord) => {
    setErrors({});
    setFormState({
      full_name: manager.full_name,
      phone: manager.phone,
    });
    setIsAddOpen(false);
    setEditingManager(manager);
  };

  const closeFormModal = () => {
    if (submitting) return;
    setIsAddOpen(false);
    setEditingManager(null);
    setErrors({});
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const normalizedPhone = toEnglishDigits(formState.phone).trim();
    const trimmedName = formState.full_name.trim();
    const validationErrors = validateInternalManagerForm({
      full_name: trimmedName,
      phone: normalizedPhone,
    });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      showToast('لطفاً اطلاعات فرم را به‌درستی تکمیل کنید', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingManager) {
        await famoApiClient.admin.updateInternalManager(editingManager.id, {
          full_name: trimmedName,
          phone: normalizedPhone,
        });
        setEditingManager(null);
        showToast('اطلاعات مدیر داخلی به‌روزرسانی شد', 'success');
        await loadManagers();
      } else {
        const res = await famoApiClient.admin.createInternalManager({
          full_name: trimmedName,
          phone: normalizedPhone,
        });
        const { password, username } = extractOneTimePasswordResponse(res.data);
        setIsAddOpen(false);
        await loadManagers();

        if (password) {
          setOneTimePassword({
            password,
            username: username || normalizedPhone,
            recipientName: trimmedName,
            title: 'حساب مدیر داخلی ایجاد شد',
            subtitle: 'اطلاعات ورود به پنل مدیر داخلی',
          });
        } else {
          showToast(`مدیر داخلی «${trimmedName}» ایجاد شد`, 'success');
        }
      }
    } catch (err) {
      if (isApiError(err)) {
        if (err.isForbidden) {
          setForbidden(true);
          showToast('شما مجوز انجام این کار را ندارید', 'error');
        } else {
          showToast(getFriendlyErrorMessage(err, 'خطا در ذخیره اطلاعات مدیر داخلی'), 'error');
        }
      } else {
        showToast(getFriendlyErrorMessage(err, 'خطا در ذخیره اطلاعات مدیر داخلی'), 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (manager: InternalManagerRecord) => {
    if (togglingId !== null) return;
    setTogglingId(manager.id);
    const nextActive = !manager.is_active;
    try {
      await famoApiClient.admin.updateInternalManager(manager.id, {
        is_active: nextActive,
      });
      setToggleTarget(null);
      showToast(
        nextActive
          ? `حساب «${manager.full_name}» فعال شد`
          : `حساب «${manager.full_name}» غیرفعال شد`,
        'success'
      );
      await loadManagers();
    } catch (err) {
      if (isApiError(err) && err.isForbidden) {
        setForbidden(true);
        showToast('شما مجوز تغییر وضعیت این حساب را ندارید', 'error');
      } else {
        showToast(getFriendlyErrorMessage(err, 'خطا در تغییر وضعیت حساب'), 'error');
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleResetPasswordSubmit = async (payload: { password?: string }) => {
    if (!resetTarget || resetSubmitting) return;
    const target = resetTarget;
    setResetSubmitting(true);
    try {
      const res = await famoApiClient.admin.resetInternalManagerPassword(
        target.id,
        payload.password ? { password: payload.password } : {}
      );
      const { password, username } = extractOneTimePasswordResponse(res.data);
      const displayPassword = password || payload.password || null;

      setResetTarget(null);
      if (displayPassword) {
        setOneTimePassword({
          password: displayPassword,
          username: username || target.phone || target.username,
          recipientName: target.full_name,
          title: 'رمز عبور مدیر داخلی بازنشانی شد',
          subtitle: 'رمز عبور جدید حساب مدیر داخلی',
        });
      } else {
        showToast(`رمز عبور «${target.full_name}» بازنشانی شد`, 'success');
      }
    } catch (err) {
      if (isApiError(err) && err.isForbidden) {
        setForbidden(true);
        showToast('شما مجوز بازنشانی رمز عبور را ندارید', 'error');
      } else {
        showToast(getFriendlyErrorMessage(err, 'خطا در بازنشانی رمز عبور'), 'error');
      }
    } finally {
      setResetSubmitting(false);
    }
  };

  const columns: Column<InternalManagerRecord>[] = [
    {
      key: 'full_name',
      header: 'نام و نام خانوادگی',
      priority: 'primary',
      isMobileTitle: true,
      cellClassName: 'font-semibold text-slate-800 whitespace-normal break-words',
      cell: (m) => (
        <div>
          <div className="font-semibold text-slate-800">{m.full_name}</div>
          {m.username && m.username !== m.phone && (
            <div className="hidden md:block text-xs text-slate-400 font-mono mt-0.5" dir="ltr">
              {m.username}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'شماره تماس',
      priority: 'secondary',
      mobileLabel: 'شماره تماس',
      headerClassName: 'w-36',
      cellClassName: 'w-36 tabular-nums',
      cell: (m) => (
        <span className="font-mono text-xs font-medium text-slate-700" dir="ltr">
          {m.phone || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'وضعیت',
      priority: 'secondary',
      mobileLabel: 'وضعیت',
      headerClassName: 'w-28',
      cellClassName: 'w-28',
      cell: (m) =>
        m.is_active ? (
          <Badge variant="success" size="sm">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>فعال</span>
          </Badge>
        ) : (
          <Badge variant="neutral" size="sm">
            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
            <span>غیرفعال</span>
          </Badge>
        ),
    },
    {
      key: 'created_at',
      header: 'تاریخ ایجاد',
      priority: 'desktop-only',
      mobileVisible: false,
      headerClassName: 'hidden lg:table-cell w-32',
      cellClassName: 'hidden lg:table-cell w-32 text-xs text-slate-500 tabular-nums',
      cell: (m) =>
        m.created_at && /^\d{4}-\d{2}-\d{2}/.test(m.created_at)
          ? toPersianDigits(formatGregorianToJalali(m.created_at))
          : '—',
    },
  ];

  const renderManagerActions = (m: InternalManagerRecord) => {
    const items: RowActionItem[] = [];

    if (m.is_active && typeof onImpersonateManager === 'function') {
      items.push({
        id: 'impersonate',
        label: 'ورود موقت به پنل کاربر',
        icon: LogIn,
        group: 'view',
        onSelect: () => setImpersonateTarget(m),
      });
    }

    items.push({
      id: 'reset-password',
      label: 'بازنشانی رمز عبور',
      icon: KeyRound,
      group: 'manage',
      onSelect: () => setResetTarget(m),
    });

    items.push({
      id: 'toggle-active',
      label: m.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی',
      icon: Power,
      group: m.is_active ? 'danger' : 'manage',
      onSelect: () => {
        if (togglingId === null) setToggleTarget(m);
      },
    });

    return (
      <RowActions
        primary={{
          label: 'ویرایش',
          icon: Pencil,
          onClick: () => openEdit(m),
        }}
        items={items}
        rowLabel={m.full_name}
      />
    );
  };

  const activeCount = managers.filter((m) => m.is_active).length;

  return (
    <div id="page-internal-managers" className="space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="min-w-0 flex-1">
          {hasOuterGroupHeader ? (
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-2">
              <UserCog className="w-5 h-5" aria-hidden="true" />
              <span>مدیران داخلی</span>
            </h2>
          ) : (
            <h1 className="text-2xl font-bold text-primary flex items-center gap-2">
              <UserCog className="w-6 h-6" aria-hidden="true" />
              <span>مدیران داخلی</span>
            </h1>
          )}
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            مدیریت حساب‌ها و دسترسی مدیران داخلی برای اداره جلسه‌های روزانه ({toPersianDigits(activeCount)} فعال از {toPersianDigits(managers.length)})
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <ActionButton
            type="button"
            variant="secondary"
            onClick={loadManagers}
            disabled={loading}
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />}
            className="px-3.5 py-2.5 whitespace-nowrap"
            title="به‌روزرسانی فهرست"
          >
            به‌روزرسانی
          </ActionButton>
          <ActionButton
            type="button"
            onClick={openAdd}
            icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            aria-label="افزودن مدیر داخلی"
            className="flex-1 sm:flex-initial px-4 py-2.5 whitespace-nowrap"
          >
            افزودن مدیر
          </ActionButton>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : managers.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
          <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
            <UserCog className="w-10 h-10" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-slate-700 mb-2">
            هنوز مدیر داخلی تعریف نشده است
          </h3>
          <p className="text-sm text-slate-500 mb-6">
            برای شروع استفاده از پنل مدیر داخلی، اولین مدیر را به فهرست اضافه کنید.
          </p>
          <ActionButton
            type="button"
            onClick={openAdd}
            icon={<Plus className="w-4 h-4" />}
            className="px-5 py-2.5"
          >
            افزودن مدیر داخلی
          </ActionButton>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <DataTable
            columns={columns}
            data={managers}
            rowKey={(m) => m.id}
            ariaLabel="جدول مدیران داخلی"
            actionsHeader="عملیات"
            actionsHeaderClassName="w-24 text-center"
            actionsCellClassName="w-24 text-center whitespace-nowrap"
            renderActions={renderManagerActions}
          />
        </div>
      )}

      <Modal
        isOpen={isAddOpen || Boolean(editingManager)}
        onClose={closeFormModal}
        title={editingManager ? 'ویرایش مدیر داخلی' : 'افزودن مدیر داخلی جدید'}
        subtitle={
          editingManager
            ? 'به‌روزرسانی مشخصات حساب مدیر داخلی'
            : 'پس از ایجاد، رمز عبور یک‌بارمصرف نمایش داده می‌شود'
        }
        icon={<UserCog className="w-5 h-5" />}
        footer={
          <div className="flex items-center gap-3">
            <ActionButton
              type="submit"
              form="internalManagerForm"
              loading={submitting}
              loadingText="در حال ذخیره..."
              className="flex-1 py-2.5 px-4"
            >
              {editingManager ? 'ذخیره تغییرات' : 'ایجاد حساب'}
            </ActionButton>
            <ActionButton
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={closeFormModal}
              className="py-2.5 px-5"
            >
              انصراف
            </ActionButton>
          </div>
        }
      >
        <form id="internalManagerForm" noValidate onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="im-full-name"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              نام و نام خانوادگی <span className="text-red-500">*</span>
            </label>
            <input
              id="im-full-name"
              type="text"
              placeholder="مثال: سارا کریمی"
              aria-invalid={Boolean(errors.full_name)}
              value={formState.full_name}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, full_name: e.target.value }));
                if (errors.full_name) setErrors((prev) => ({ ...prev, full_name: undefined }));
              }}
              className={getFieldClass(Boolean(errors.full_name))}
            />
            <FieldError message={errors.full_name} />
          </div>

          <div>
            <label htmlFor="im-phone" className="block text-xs font-medium text-slate-600 mb-1">
              شماره موبایل <span className="text-red-500">*</span>
            </label>
            <input
              id="im-phone"
              type="tel"
              dir="ltr"
              placeholder="09123456789"
              aria-invalid={Boolean(errors.phone)}
              value={formState.phone}
              onChange={(e) => {
                setFormState((prev) => ({ ...prev, phone: e.target.value }));
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
              }}
              className={getFieldClass(Boolean(errors.phone), 'font-mono text-left')}
            />
            <FieldError message={errors.phone} />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(impersonateTarget)}
        title="ورود موقت به پنل مدیر داخلی"
        message={`شما به‌صورت موقت و با دسترسی «${impersonateTarget?.full_name || ''}» وارد پنل مدیر داخلی می‌شوید. تمامی تغییرات در این حالت با حساب این کاربر ثبت می‌شود. آیا ادامه می‌دهید؟`}
        confirmText="ورود موقت به پنل"
        variant="warning"
        onConfirm={() => {
          if (impersonateTarget && typeof onImpersonateManager === 'function') {
            const target = impersonateTarget;
            setImpersonateTarget(null);
            void onImpersonateManager(target);
          }
        }}
        onCancel={() => setImpersonateTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(toggleTarget)}
        title={toggleTarget?.is_active ? 'غیرفعال‌سازی مدیر داخلی' : 'فعال‌سازی مدیر داخلی'}
        message={
          toggleTarget?.is_active
            ? `آیا از غیرفعال کردن حساب «${toggleTarget?.full_name || ''}» اطمینان دارید؟ پس از غیرفعال‌سازی، این کاربر امکان ورود به پنل مدیر داخلی را نخواهد داشت.`
            : `آیا حساب «${toggleTarget?.full_name || ''}» مجدداً فعال شود؟`
        }
        confirmText={toggleTarget?.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
        variant={toggleTarget?.is_active ? 'warning' : 'primary'}
        onConfirm={() => {
          if (toggleTarget) handleToggleActive(toggleTarget);
        }}
        onCancel={() => setToggleTarget(null)}
      />

      <ResetPasswordModal
        isOpen={Boolean(resetTarget)}
        recipientName={resetTarget?.full_name || ''}
        submitting={resetSubmitting}
        onClose={() => setResetTarget(null)}
        onSubmit={handleResetPasswordSubmit}
      />

      <OneTimePasswordModal
        payload={oneTimePassword}
        onClose={() => setOneTimePassword(null)}
      />
    </div>
  );
};
