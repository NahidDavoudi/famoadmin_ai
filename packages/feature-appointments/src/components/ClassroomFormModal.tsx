import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { ActionButton, FieldError, Modal, getFieldClass } from '@famo/ui';
import {
  TEMPLATE_ACADEMIC_FIELDS,
  type SessionClassroomOption,
} from '../lib/session-templates';
import {
  suggestStandardLessonsFromName,
  validateClassroomForm,
  type ClassroomFormErrors,
  type OfficialInstructorOption,
} from '../lib/classroom-teacher';
import { SearchableInstructorSelect } from './SearchableInstructorSelect';

export interface ClassroomFormSubmitPayload {
  name: string;
  field: string | null;
  instructor_id: number | null;
  teacher_name: string | null;
  is_active?: boolean;
  lessons?: string[];
}

export interface ClassroomFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialClassroom?: SessionClassroomOption | null;
  defaultField?: string;
  instructors: readonly OfficialInstructorOption[];
  instructorsLoading?: boolean;
  standardLessons?: readonly string[];
  standardLessonsLoading?: boolean;
  standardLessonsError?: string | null;
  isSubmitting?: boolean;
  onSubmit: (payload: ClassroomFormSubmitPayload) => Promise<void> | void;
}

/**
 * Shared classroom create/edit modal used by BOTH:
 * - «الگوهای حضور → کلاس‌ها» (`SessionTemplatesPage`)
 * - Legacy «رفع اشکال» tab (`RemedialTabPanel`)
 */
export const ClassroomFormModal: React.FC<ClassroomFormModalProps> = ({
  isOpen,
  onClose,
  mode,
  initialClassroom = null,
  defaultField = '',
  instructors,
  instructorsLoading = false,
  standardLessons = [],
  standardLessonsLoading = false,
  standardLessonsError = null,
  isSubmitting = false,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [field, setField] = useState('');
  const [instructorId, setInstructorId] = useState<number | null>(null);
  const [selectedLessons, setSelectedLessons] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<ClassroomFormErrors>({});

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialClassroom) {
      setName(initialClassroom.name);
      setField(initialClassroom.field ?? '');
      setInstructorId(initialClassroom.instructor_id ?? null);
      setSelectedLessons(Array.isArray(initialClassroom.lessons) ? initialClassroom.lessons : []);
      setIsActive(initialClassroom.is_active);
    } else {
      setName('');
      setField(defaultField);
      setInstructorId(null);
      setSelectedLessons([]);
      setIsActive(true);
    }
    setErrors({});
  }, [isOpen, mode, initialClassroom, defaultField]);

  const toggleLesson = (lesson: string) => {
    setSelectedLessons((prev) =>
      prev.includes(lesson) ? prev.filter((item) => item !== lesson) : [...prev, lesson]
    );
  };

  const suggestedLessons = useMemo(
    () =>
      selectedLessons.length === 0
        ? suggestStandardLessonsFromName(name, standardLessons)
        : [],
    [name, selectedLessons.length, standardLessons]
  );

  const selectedInstructor = useMemo(
    () => (instructorId !== null ? instructors.find((i) => i.id === instructorId) ?? null : null),
    [instructors, instructorId]
  );

  const legacyUnlinkedTeacherName = useMemo(() => {
    if (mode !== 'edit' || !initialClassroom) return null;
    if (initialClassroom.instructor_id !== null) return null;
    const legacy = initialClassroom.teacher_name?.trim();
    return legacy ? legacy : null;
  }, [mode, initialClassroom]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validateClassroomForm({
      name,
      instructor_id: instructorId,
    });
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const trimmedName = name.trim();
    const trimmedField = field.trim();
    const resolvedTeacherName =
      instructorId !== null
        ? selectedInstructor?.name ?? null
        : legacyUnlinkedTeacherName && instructorId === null && mode === 'edit'
          ? null
          : null;

    const shouldSendLessons =
      standardLessons.length > 0 || selectedLessons.length > 0 || mode === 'create';

    await onSubmit({
      name: trimmedName,
      field: trimmedField || null,
      instructor_id: instructorId,
      teacher_name: resolvedTeacherName,
      ...(shouldSendLessons ? { lessons: selectedLessons } : {}),
      ...(mode === 'edit' ? { is_active: isActive } : {}),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'ویرایش کلاس رفع اشکال' : 'افزودن کلاس رفع اشکال جدید'}
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="classroom-form-name"
            className="mb-1.5 block text-xs font-bold text-slate-600"
          >
            نام درس / کلاس <span className="text-rose-500">*</span>
          </label>
          <input
            id="classroom-form-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            placeholder="مثلاً: زیست‌شناسی، ریاضی ۱، عربی، فیزیک..."
            className={getFieldClass(Boolean(errors.name))}
            autoFocus
            disabled={isSubmitting}
          />
          <FieldError message={errors.name} />
        </div>

        <div>
          <label
            htmlFor="classroom-form-field"
            className="mb-1.5 block text-xs font-bold text-slate-600"
          >
            رشته تحصیلی (اختیاری)
          </label>
          <select
            id="classroom-form-field"
            value={field}
            onChange={(e) => setField(e.target.value)}
            disabled={isSubmitting}
            className={getFieldClass(false)}
          >
            <option value="">همه رشته‌ها / عمومی</option>
            {TEMPLATE_ACADEMIC_FIELDS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <SearchableInstructorSelect
          id="classroom-form-instructor"
          label="مدرس پیش‌فرض کلاس (اختیاری — از لیست اساتید رسمی)"
          instructors={instructors}
          value={instructorId}
          onChange={(nextId) => {
            setInstructorId(nextId);
            if (errors.instructor_id) {
              setErrors((prev) => ({ ...prev, instructor_id: undefined }));
            }
          }}
          allowEmpty
          emptyLabel="بدون مدرس پیش‌فرض"
          placeholder="جست‌وجو و انتخاب مدرس رسمی (یا خالی بگذارید)..."
          loading={instructorsLoading}
          disabled={isSubmitting}
          error={errors.instructor_id}
          helperText="مدرس پیش‌فرض برای جلسات آینده به این کلاس متصل می‌شود. در هر جلسه می‌توانید جایگزین رسمی یا مدرس مهمان تعیین کنید."
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-600">
              درس‌های استاندارد متصل به این کلاس
            </span>
            {standardLessons.length > 0 && (
              <span
                className={`text-[11px] font-semibold ${
                  selectedLessons.length > 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {selectedLessons.length > 0
                  ? `${selectedLessons.length} درس انتخاب شده`
                  : 'انتخاب نشده'}
              </span>
            )}
          </div>

          {standardLessonsLoading ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
              در حال بارگذاری لیست درس‌های استاندارد...
            </div>
          ) : standardLessons.length === 0 ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-1">
                <p className="font-bold">لیست درس‌های استاندارد بارگذاری نشد</p>
                <p className="text-[11px] leading-5 text-amber-700">
                  {standardLessonsError ||
                    'بدون اتصال کلاس به حداقل یک درس استاندارد، استاد در پنل خود سؤالات آزمون را نمی‌بیند. لطفاً صفحه را بازنشانی کنید.'}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 max-h-44 overflow-y-auto">
                {standardLessons.map((lesson) => {
                  const active = selectedLessons.includes(lesson);
                  return (
                    <button
                      key={lesson}
                      type="button"
                      disabled={isSubmitting}
                      aria-pressed={active}
                      onClick={() => toggleLesson(lesson)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-primary text-white border-primary'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-primary/50'
                      }`}
                    >
                      {lesson}
                    </button>
                  );
                })}
              </div>

              {selectedLessons.length === 0 ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="space-y-2">
                    <p className="text-[11px] leading-5">
                      هنوز درسی برای این کلاس انتخاب نشده است. تا زمانی که حداقل یک درس استاندارد متصل نشود، استاد در پنل خود پیام «درس‌های کلاس هنوز تعریف نشده‌اند» را می‌بیند و سؤالات آزمون بارگذاری نمی‌شود.
                    </p>
                    {suggestedLessons.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-amber-800">پیشنهاد سریع:</span>
                        {suggestedLessons.map((lesson) => (
                          <button
                            key={lesson}
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => toggleLesson(lesson)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="h-3 w-3" />
                            <span>اتصال به «{lesson}»</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 leading-5">
                  استاد این کلاس فقط سؤال‌های همین درس‌ها را می‌بیند. علوم راهنمایی برای کلاس‌های فیزیک، شیمی و زیست‌شناسی به‌صورت خودکار قابل مشاهده است.
                </p>
              )}
            </>
          )}
        </div>

        {legacyUnlinkedTeacherName && instructorId === null && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">
                نام مدرس قبلی (متن آزاد متصل‌نشده): {legacyUnlinkedTeacherName}
              </p>
              <p className="mt-0.5 text-[11px] leading-5 text-amber-700">
                این کلاس هنوز به مدرس رسمی متصل نشده است. در صورت وجود این مدرس در لیست اساتید رسمی، از کادر بالا انتخاب کنید؛ در غیر این صورت ذخیره بدون انتخاب، کلاس را «بدون مدرس پیش‌فرض» ثبت می‌کند.
              </p>
            </div>
          </div>
        )}

        {mode === 'edit' && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-slate-700">وضعیت کلاس</p>
              <p className="text-[11px] text-slate-500">
                کلاس‌های غیرفعال در جلسات جدید قابل انتخاب نخواهند بود.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                disabled={isSubmitting}
                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
              />
              <span>{isActive ? 'فعال' : 'غیرفعال'}</span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
          <ActionButton
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
            disabled={isSubmitting}
          >
            انصراف
          </ActionButton>
          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            loading={isSubmitting}
            icon={mode === 'edit' ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          >
            {mode === 'edit' ? 'ذخیره تغییرات کلاس' : 'افزودن کلاس'}
          </ActionButton>
        </div>
      </form>
    </Modal>
  );
};
