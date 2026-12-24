import React, { useMemo, useState } from 'react';
import { DoorOpen, Plus, Search, UserPlus } from 'lucide-react';
import { ActionButton, getFieldClass, Modal, toPersianDigits } from '@famo/ui';
import {
  ACADEMIC_FIELD_ORDER,
  type CatalogClassroom,
  type CatalogStudent,
  type SessionClassroom,
  type SessionStudent,
} from '../lib/daily-session';

export interface AddSessionStudentModalProps {
  isOpen: boolean;
  catalogStudents: readonly CatalogStudent[];
  sessionStudents: readonly SessionStudent[];
  studentsError?: string | null;
  submitting: boolean;
  onClose: () => void;
  onAddStudent: (studentId: number) => Promise<void>;
}

export const AddSessionStudentModal: React.FC<AddSessionStudentModalProps> = ({
  isOpen,
  catalogStudents,
  sessionStudents,
  studentsError,
  submitting,
  onClose,
  onAddStudent,
}) => {
  const [query, setQuery] = useState('');

  const activeIds = useMemo(
    () => new Set(sessionStudents.map((s) => s.student_id)),
    [sessionStudents]
  );

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalogStudents
      .filter((s) => !activeIds.has(s.id))
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          s.national_id.includes(q) ||
          s.field.toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [catalogStudents, activeIds, query]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) {
          setQuery('');
          onClose();
        }
      }}
      title="افزودن شاگرد به جلسه‌ی امروز"
      subtitle="فقط برای همین جلسه اضافه می‌شود؛ الگوی پایه تغییر نمی‌کند"
      icon={<UserPlus className="w-5 h-5" />}
      size="md"
      footer={
        <div className="flex justify-end">
          <ActionButton
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => {
              setQuery('');
              onClose();
            }}
            className="px-5 py-2.5"
          >
            بستن
          </ActionButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            autoFocus
            placeholder="جستجوی نام، شماره موبایل، کد ملی یا رشته..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={getFieldClass(false, 'pr-9 pl-3')}
          />
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {studentsError ? (
            <div role="alert" className="p-4 text-center text-xs font-medium text-rose-700 bg-rose-50">
              {studentsError}
            </div>
          ) : candidates.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {query
                ? 'شاگرد جدیدی مطابق جستجو یافت نشد'
                : 'تمام شاگردان فعال در جلسه‌ی امروز حضور دارند'}
            </div>
          ) : (
            candidates.map((student) => (
              <div
                key={student.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-800 truncate">{student.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {student.grade ? `پایه ${toPersianDigits(student.grade)} • ` : ''}
                    {student.field}
                  </div>
                </div>
                <ActionButton
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void onAddStudent(student.id)}
                  icon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                  className="px-3 py-1.5 text-xs shrink-0"
                >
                  افزودن
                </ActionButton>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};

export interface AddSessionClassroomModalProps {
  isOpen: boolean;
  defaultField: string;
  catalogClassrooms: readonly CatalogClassroom[];
  sessionClassrooms: readonly SessionClassroom[];
  classroomsError?: string | null;
  submitting: boolean;
  onClose: () => void;
  onAddClassroom: (classroomId: number, field: string) => Promise<void>;
}

export const AddSessionClassroomModal: React.FC<AddSessionClassroomModalProps> = ({
  isOpen,
  defaultField,
  catalogClassrooms,
  sessionClassrooms,
  classroomsError,
  submitting,
  onClose,
  onAddClassroom,
}) => {
  const [selectedField, setSelectedField] = useState(defaultField || 'تجربی');
  const [selectedClassroomId, setSelectedClassroomId] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setSelectedField(defaultField || 'تجربی');
      setSelectedClassroomId('');
    }
  }, [isOpen, defaultField]);

  const existingInField = useMemo(
    () =>
      new Set(
        sessionClassrooms
          .filter((c) => c.field === selectedField)
          .map((c) => c.classroom_id)
      ),
    [sessionClassrooms, selectedField]
  );

  const availableClassrooms = useMemo(
    () => catalogClassrooms.filter((c) => !existingInField.has(c.id)),
    [catalogClassrooms, existingInField]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Number(selectedClassroomId);
    if (!id || submitting) return;
    await onAddClassroom(id, selectedField);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="افزودن ستون کلاس به جلسه‌ی امروز"
      subtitle="فقط برای همین جلسه اضافه می‌شود؛ الگوی پایه تغییر نمی‌کند"
      icon={<DoorOpen className="w-5 h-5" />}
      size="md"
      footer={
        <div className="flex items-center gap-3">
          <ActionButton
            type="submit"
            form="addSessionClassroomForm"
            loading={submitting}
            loadingText="در حال افزودن..."
            disabled={!selectedClassroomId}
            className="flex-1 py-2.5 px-4"
          >
            افزودن ستون کلاس
          </ActionButton>
          <ActionButton
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
            className="py-2.5 px-5"
          >
            انصراف
          </ActionButton>
        </div>
      }
    >
      <form id="addSessionClassroomForm" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="add-classroom-field"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            رشته تحصیلی
          </label>
          <select
            id="add-classroom-field"
            value={selectedField}
            onChange={(e) => {
              setSelectedField(e.target.value);
              setSelectedClassroomId('');
            }}
            className={getFieldClass(false, 'bg-white')}
          >
            {ACADEMIC_FIELD_ORDER.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="add-classroom-select"
            className="block text-xs font-medium text-slate-600 mb-1"
          >
            کلاس رفع اشکال
          </label>
          <select
            id="add-classroom-select"
            value={selectedClassroomId}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
            className={getFieldClass(false, 'bg-white')}
          >
            <option value="">انتخاب کلاس فعال...</option>
            {availableClassrooms.map((cls) => (
              <option key={cls.id} value={String(cls.id)}>
                {cls.name}
                {cls.teacher_name ? ` — ${cls.teacher_name}` : ''}
              </option>
            ))}
          </select>
          {classroomsError ? (
            <p role="alert" className="text-xs font-medium text-rose-700 mt-1.5">
              {classroomsError}
            </p>
          ) : (
            availableClassrooms.length === 0 && (
              <p className="text-xs text-amber-700 mt-1.5">
                تمام کلاس‌های فعال در این رشته قبلاً به جلسه‌ی امروز اضافه شده‌اند.
              </p>
            )
          )}
        </div>
      </form>
    </Modal>
  );
};
