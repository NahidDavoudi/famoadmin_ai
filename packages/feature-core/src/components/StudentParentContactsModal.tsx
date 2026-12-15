import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Contact,
  Pencil,
  Phone,
  RefreshCw,
  ShieldAlert,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ActionButton,
  Badge,
  ConfirmModal,
  FieldError,
  getFieldClass,
  Modal,
  toPersianDigits,
} from '@famo/ui';
import { useFeatureApi } from '../api-adapter';
import { canManageParentContacts, canViewParentContacts } from '../permissions';
import {
  PARENT_NAME_MAX_LENGTH,
  PARENT_NOTES_MAX_LENGTH,
  PARENT_RELATIONSHIP_LABELS,
  PARENT_RELATIONSHIP_OPTIONS,
  validateParentContactEntry,
  type ParentContactFieldKey,
} from '../lib/parent-contacts';
import type { FieldErrors } from '../lib/form-validation';
import type {
  ParentContactRecord,
  ParentRelationship,
  ToastType,
  UserRole,
} from '../types';

export interface ParentContactStudentTarget {
  id: number;
  name: string;
  grade?: number | null;
  field?: string | null;
}

export interface StudentParentContactsModalProps {
  student: ParentContactStudentTarget | null;
  isOpen: boolean;
  onClose: () => void;
  showToast: (message: string, type?: ToastType) => void;
  userRole?: UserRole | null;
  /** Optional hint for pre-filling parent name when no contact exists yet. */
  initialParentName?: string | null;
  /** Fired whenever the student's parent contacts list changes or refreshes. */
  onContactsChanged?: (studentId: number, contacts: ParentContactRecord[]) => void;
}

interface ContactFormState {
  parent_name: string;
  relationship: ParentRelationship;
  phone: string;
  secondary_phone: string;
  notes: string;
  is_primary: boolean;
}

const EMPTY_FORM = (defaultPrimary: boolean, defaultName = ''): ContactFormState => ({
  parent_name: defaultName,
  relationship: 'father',
  phone: '',
  secondary_phone: '',
  notes: '',
  is_primary: defaultPrimary,
});

/**
 * Single-source-of-truth modal for managing a student's parent/guardian contacts
 * (`/api/v1/students/{studentId}/parent-contacts`). Shared between StudentsPage
 * and AppointmentsPage so both screens read and mutate the exact same records.
 */
export const StudentParentContactsModal: React.FC<StudentParentContactsModalProps> = ({
  student,
  isOpen,
  onClose,
  showToast,
  userRole = null,
  initialParentName = '',
  onContactsChanged,
}) => {
  const API = useFeatureApi();
  const allowView = canViewParentContacts(userRole);
  const allowManage = canManageParentContacts(userRole);

  const [contacts, setContacts] = useState<ParentContactRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [promotingId, setPromotingId] = useState<number | null>(null);

  const [editingContact, setEditingContact] = useState<ParentContactRecord | null>(null);
  const [form, setForm] = useState<ContactFormState>(() => EMPTY_FORM(true));
  const [errors, setErrors] = useState<FieldErrors<ParentContactFieldKey>>({});

  const [deleteTarget, setDeleteTarget] = useState<ParentContactRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchContacts = useCallback(
    async (studentId: number, notifyParent = false) => {
      if (!allowView) return;
      setLoading(true);
      try {
        const res = await API.getParentContacts(studentId);
        const list = res.data || [];
        setContacts(list);
        if (notifyParent) {
          onContactsChanged?.(studentId, list);
        }
        return list;
      } catch (err) {
        showToast(
          (err as Error)?.message || 'خطا در دریافت اطلاعات تماس والدین',
          'error'
        );
        return null;
      } finally {
        setLoading(false);
      }
    },
    [API, allowView, onContactsChanged, showToast]
  );

  useEffect(() => {
    if (!isOpen || !student) return;
    setEditingContact(null);
    setDeleteTarget(null);
    setErrors({});
    if (!allowView) {
      setContacts([]);
      return;
    }
    let active = true;
    void fetchContacts(student.id, false).then((list) => {
      if (!active || !list) return;
      setForm(
        EMPTY_FORM(list.length === 0, list.length === 0 ? (initialParentName || '') : '')
      );
      onContactsChanged?.(student.id, list);
    });
    return () => {
      active = false;
    };
  }, [isOpen, student?.id, allowView]); // eslint-disable-line react-hooks/exhaustive-deps

  const startEdit = (contact: ParentContactRecord) => {
    setEditingContact(contact);
    setErrors({});
    setForm({
      parent_name: contact.parent_name || '',
      relationship: contact.relationship || 'father',
      phone: contact.phone || '',
      secondary_phone: contact.secondary_phone || '',
      notes: contact.notes || '',
      is_primary: Boolean(contact.is_primary),
    });
  };

  const cancelEdit = () => {
    setEditingContact(null);
    setErrors({});
    setForm(EMPTY_FORM(contacts.length === 0));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !allowManage || saving) return;

    const validation = validateParentContactEntry(
      form,
      contacts,
      editingContact ? editingContact.id : null
    );
    setErrors(validation.errors);
    if (validation.hasErrors) {
      showToast('لطفاً خطاهای فرم اطلاعات ولی را برطرف کنید', 'error');
      return;
    }

    setSaving(true);
    try {
      if (editingContact) {
        await API.updateParentContact(student.id, editingContact.id, validation.payload);
        showToast('اطلاعات تماس ولی به‌روزرسانی شد', 'success');
      } else {
        await API.createParentContact(student.id, validation.payload);
        showToast('اطلاعات تماس ولی ثبت شد', 'success');
      }

      const refreshed = await fetchContacts(student.id, true);
      setEditingContact(null);
      setErrors({});
      setForm(EMPTY_FORM((refreshed?.length ?? contacts.length) === 0));
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در ذخیره اطلاعات تماس ولی', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSetPrimary = async (contact: ParentContactRecord) => {
    if (!student || !allowManage || promotingId !== null || Boolean(contact.is_primary)) return;
    setPromotingId(contact.id);
    try {
      await API.updateParentContact(student.id, contact.id, {
        parent_name: contact.parent_name,
        relationship: contact.relationship,
        phone: contact.phone,
        secondary_phone: contact.secondary_phone ?? null,
        notes: contact.notes ?? null,
        is_primary: true,
      });
      await fetchContacts(student.id, true);
      showToast(`«${contact.parent_name}» به عنوان تماس اصلی انتخاب شد`, 'success');
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در تغییر تماس اصلی', 'error');
    } finally {
      setPromotingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!student || !deleteTarget || !allowManage || deleting) return;
    setDeleting(true);
    try {
      await API.deleteParentContact(student.id, deleteTarget.id);
      if (editingContact?.id === deleteTarget.id) {
        setEditingContact(null);
        setErrors({});
      }
      setDeleteTarget(null);
      const refreshed = await fetchContacts(student.id, true);
      if (!editingContact || editingContact.id === deleteTarget.id) {
        setForm(EMPTY_FORM((refreshed?.length ?? 0) === 0));
      }
      showToast('اطلاعات تماس ولی حذف شد', 'info');
    } catch (err) {
      showToast((err as Error)?.message || 'خطا در حذف اطلاعات تماس ولی', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const subtitle = student
    ? [
        student.name,
        student.grade ? `پایه ${toPersianDigits(student.grade)}` : null,
        student.field || null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  return (
    <>
      <Modal
        isOpen={isOpen && Boolean(student)}
        onClose={() => {
          if (!saving && !deleting) {
            setEditingContact(null);
            setErrors({});
            onClose();
          }
        }}
        title="اطلاعات تماس والدین"
        subtitle={subtitle}
        icon={<Contact className="w-5 h-5" />}
        size="md"
      >
        {!allowView ? (
          <div className="p-6 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" aria-hidden="true" />
            <p className="text-sm font-bold text-slate-700">عدم دسترسی به اطلاعات تماس والدین</p>
            <p className="text-xs text-slate-500">
              مشاهده و ویرایش شماره‌های والدین فقط برای نقش‌های مجاز مدیریت دانش‌آموزان امکان‌پذیر است.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Existing Guardians List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#445D84]" aria-hidden="true" />
                  <span>والدین ثبت‌شده</span>
                  {!loading && (
                    <span className="text-slate-400 font-normal tabular-nums">
                      ({toPersianDigits(contacts.length)})
                    </span>
                  )}
                </h3>
                {student && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void fetchContacts(student.id, true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#445D84] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>بروزرسانی</span>
                  </button>
                )}
              </div>

              {loading ? (
                <div className="space-y-2">
                  {[1, 2].map((i) => (
                    <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : contacts.length === 0 ? (
                <div
                  data-testid="parent-contacts-empty"
                  className="p-4 rounded-xl border border-dashed border-amber-200 bg-amber-50/50 text-amber-800 text-xs text-center leading-5"
                >
                  هنوز اطلاعات تماس والدی برای این دانش‌آموز ثبت نشده است. این اطلاعات به‌صورت خودکار در نوبت‌دهی هفتگی هم استفاده می‌شود.
                </div>
              ) : (
                <div className="space-y-2" data-testid="parent-contacts-list">
                  {contacts.map((c) => {
                    const isPrimary = Boolean(c.is_primary);
                    const isBeingEdited = editingContact?.id === c.id;
                    return (
                      <div
                        key={c.id}
                        data-testid={`parent-contact-item-${c.id}`}
                        className={`p-3 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                          isBeingEdited
                            ? 'border-[#445D84] bg-[#445D84]/[0.04]'
                            : isPrimary
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 truncate">
                              {c.parent_name}
                            </span>
                            <Badge variant="neutral" size="sm">
                              {PARENT_RELATIONSHIP_LABELS[c.relationship] || 'ولی'}
                            </Badge>
                            {isPrimary && (
                              <Badge variant="success" size="sm">
                                <Star className="w-3 h-3 fill-emerald-600 ml-0.5 inline" aria-hidden="true" />
                                تماس اصلی
                              </Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-700 tabular-nums">
                            <span dir="ltr" className="font-mono font-semibold">
                              {toPersianDigits(c.phone)}
                            </span>
                            {c.secondary_phone && (
                              <span className="text-[11px] text-slate-500">
                                شماره دوم:{' '}
                                <span dir="ltr" className="font-mono">
                                  {toPersianDigits(c.secondary_phone)}
                                </span>
                              </span>
                            )}
                          </div>

                          {c.notes && (
                            <p className="text-[11px] text-slate-500 leading-4 break-words">
                              {c.notes}
                            </p>
                          )}
                        </div>

                        {allowManage && (
                          <div className="flex items-center gap-1 shrink-0">
                            {!isPrimary && (
                              <button
                                type="button"
                                disabled={promotingId === c.id}
                                onClick={() => void handleSetPrimary(c)}
                                title="تنظیم به عنوان تماس اصلی"
                                aria-label={`تنظیم ${c.parent_name} به عنوان تماس اصلی`}
                                className="p-2 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Star className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEdit(c)}
                              title="ویرایش اطلاعات ولی"
                              aria-label={`ویرایش اطلاعات ${c.parent_name}`}
                              className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              title="حذف اطلاعات ولی"
                              aria-label={`حذف اطلاعات ${c.parent_name}`}
                              className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add / Edit Form */}
            {allowManage && (
              <form
                noValidate
                onSubmit={handleSubmit}
                data-testid="parent-contact-form"
                className="pt-4 border-t border-slate-200/80 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    {editingContact ? (
                      <>
                        <Pencil className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                        <span>ویرایش اطلاعات ولی: {editingContact.parent_name}</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5 text-[#445D84]" aria-hidden="true" />
                        <span>افزودن ولی جدید</span>
                      </>
                    )}
                  </h4>
                  {editingContact && (
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>انصراف از ویرایش</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      نام و نام خانوادگی ولی <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="parent_name"
                      maxLength={PARENT_NAME_MAX_LENGTH}
                      placeholder="مثال: حسین محمدی"
                      aria-invalid={Boolean(errors.parent_name)}
                      value={form.parent_name}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, parent_name: e.target.value }));
                        if (errors.parent_name) {
                          setErrors((prev) => ({ ...prev, parent_name: undefined }));
                        }
                      }}
                      className={getFieldClass(Boolean(errors.parent_name))}
                    />
                    <FieldError message={errors.parent_name} />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      نسبت <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="relationship"
                      aria-invalid={Boolean(errors.relationship)}
                      value={form.relationship}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          relationship: e.target.value as ParentRelationship,
                        }))
                      }
                      className={getFieldClass(Boolean(errors.relationship))}
                    >
                      {PARENT_RELATIONSHIP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.relationship} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      شماره موبایل <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      inputMode="tel"
                      dir="ltr"
                      placeholder="09123456789"
                      aria-invalid={Boolean(errors.phone)}
                      value={form.phone}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, phone: e.target.value }));
                        if (errors.phone) {
                          setErrors((prev) => ({ ...prev, phone: undefined }));
                        }
                      }}
                      className={getFieldClass(Boolean(errors.phone), 'text-start font-mono')}
                    />
                    <FieldError message={errors.phone} />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      شماره دوم (اختیاری)
                    </label>
                    <input
                      type="tel"
                      name="secondary_phone"
                      inputMode="tel"
                      dir="ltr"
                      placeholder="09123456789"
                      aria-invalid={Boolean(errors.secondary_phone)}
                      value={form.secondary_phone}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, secondary_phone: e.target.value }));
                        if (errors.secondary_phone) {
                          setErrors((prev) => ({ ...prev, secondary_phone: undefined }));
                        }
                      }}
                      className={getFieldClass(
                        Boolean(errors.secondary_phone),
                        'text-start font-mono'
                      )}
                    />
                    <FieldError message={errors.secondary_phone} />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    توضیح کوتاه (اختیاری)
                  </label>
                  <input
                    type="text"
                    name="notes"
                    maxLength={PARENT_NOTES_MAX_LENGTH}
                    placeholder="مثلاً تماس فقط بعدازظهرها یا شماره هماهنگی اردو"
                    aria-invalid={Boolean(errors.notes)}
                    value={form.notes}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, notes: e.target.value }));
                      if (errors.notes) {
                        setErrors((prev) => ({ ...prev, notes: undefined }));
                      }
                    }}
                    className={getFieldClass(Boolean(errors.notes))}
                  />
                  <FieldError message={errors.notes} />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.is_primary}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, is_primary: e.target.checked }))
                    }
                    className="w-4 h-4 rounded border-slate-300 text-[#445D84] focus:ring-[#445D84]"
                  />
                  <span>تماس اصلی (پیش‌فرض برای نوبت‌دهی و پیامک‌ها)</span>
                </label>

                <div className="flex items-center gap-2 pt-1">
                  <ActionButton
                    type="submit"
                    loading={saving}
                    loadingText={editingContact ? 'در حال ذخیره...' : 'در حال ثبت...'}
                    icon={<Check className="w-4 h-4" aria-hidden="true" />}
                    className="flex-1 py-2.5 px-4"
                  >
                    <span>{editingContact ? 'ذخیره تغییرات ولی' : 'افزودن اطلاعات ولی'}</span>
                  </ActionButton>
                  {editingContact && (
                    <ActionButton
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={cancelEdit}
                      className="py-2.5 px-4"
                    >
                      انصراف
                    </ActionButton>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="حذف اطلاعات تماس ولی"
        message={
          deleteTarget
            ? `آیا از حذف اطلاعات تماس «${deleteTarget.parent_name}» برای دانش‌آموز «${student?.name ?? ''}» اطمینان دارید؟`
            : ''
        }
        confirmText="حذف"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </>
  );
};
