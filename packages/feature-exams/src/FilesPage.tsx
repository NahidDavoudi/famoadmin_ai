import React, { useCallback, useEffect, useState } from 'react';
import { Upload, FileText, Download, Trash2 } from 'lucide-react';
import { useFeatureApi, canUploadExamFiles, canDeleteExamFiles } from '@famo/feature-core';
import { formatGregorianToJalali, getTodayGregorianIso } from '@famo/ui';
import { validateFileUploadForm, type FieldErrors } from '@famo/feature-core';
import type { ExamFile, Student, ToastType } from '@famo/feature-core';
import { ConfirmModal, ActionButton, FieldError, getFieldClass, DataTable, RowActions, useHasOuterTabGroup, type Column, type RowActionItem, JalaliDatePicker } from '@famo/ui';

export interface FilesPageProps {
  showToast: (message: string, type?: ToastType) => void;
  userRole?: import('@famo/feature-core').UserRole | null;
}

export const FilesPage: React.FC<FilesPageProps> = ({ showToast, userRole = 'admin' }) => {
  const API = useFeatureApi();
  const hasOuterGroupHeader = useHasOuterTabGroup();
  const allowUpload = canUploadExamFiles(userRole);
  const allowDelete = canDeleteExamFiles(userRole);
  const [files, setFiles] = useState<ExamFile[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExamFile | null>(null);

  const [studentId, setStudentId] = useState<string>('');
  const [examDate, setExamDate] = useState<string>(() => getTodayGregorianIso());
  const [description, setDescription] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors<'studentId' | 'examDate' | 'file'>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [filesRes, studentsRes] = await Promise.allSettled([
        API.getFiles(),
        API.getStudentsList(),
      ]);

      if (filesRes.status === 'fulfilled') {
        setFiles(filesRes.value.data || []);
      } else {
        showToast((filesRes.reason as Error)?.message || 'خطا در بارگذاری فایل‌ها', 'error');
      }

      if (studentsRes.status === 'fulfilled') {
        setStudents(studentsRes.value.data || []);
      } else {
        showToast((studentsRes.reason as Error)?.message || 'خطا در بارگذاری لیست دانش‌آموزان', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [API, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;

    const validationErrors = validateFileUploadForm({
      studentId,
      examDate,
      hasFile: Boolean(selectedFile),
    });
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0 || !selectedFile) {
      showToast('لطفاً فیلدهای الزامی آپلود فایل را تکمیل کنید', 'error');
      return;
    }

    setUploading(true);
    try {
      await API.uploadFile({
        file: selectedFile,
        student_id: Number(studentId),
        description: description.trim() || selectedFile.name,
      });
      setStudentId('');
      setDescription('');
      setSelectedFile(null);
      setErrors({});
      await loadData();
      showToast('فایل با موفقیت آپلود شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در آپلود فایل', 'error');
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await API.deleteFile(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
      showToast('فایل حذف شد', 'success');
    } catch (err) {
      showToast((err as Error).message || 'خطا در حذف فایل', 'error');
    }
  };

  return (
    <div id="page-files" className="space-y-6">
      {!hasOuterGroupHeader && (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
          <h1 className="text-xl md:text-2xl font-bold text-primary">فایل‌های آزمون</h1>
        </div>
      )}

      {/* Upload Form */}
      {allowUpload && (
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-bold mb-4 flex items-center gap-2 text-primary">
            <Upload className="w-5 h-5" aria-hidden="true" />
            <span>آپلود فایل آزمون</span>
          </h2>

        <form id="uploadForm" noValidate onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
            <div>
              <label className="block mb-1.5 text-xs font-medium text-slate-600">
                دانش‌آموز <span className="text-red-500">*</span>
              </label>
              <select
                aria-label="انتخاب دانش‌آموز"
                aria-invalid={Boolean(errors.studentId)}
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                  if (errors.studentId) setErrors((prev) => ({ ...prev, studentId: undefined }));
                }}
                className={getFieldClass(Boolean(errors.studentId))}
              >
                <option value="">انتخاب دانش‌آموز...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} - پایه {s.grade} {s.field}
                  </option>
                ))}
              </select>
              <FieldError message={errors.studentId} />
            </div>
            <div>
              <label className="block mb-1.5 text-xs font-medium text-slate-600">
                تاریخ آزمون <span className="text-red-500">*</span>
              </label>
              <JalaliDatePicker
                value={examDate}
                onChange={(val) => {
                  setExamDate(val);
                  if (errors.examDate) setErrors((prev) => ({ ...prev, examDate: undefined }));
                }}
              />
              <FieldError message={errors.examDate} />
            </div>
            <div>
              <label className="block mb-1.5 text-xs font-medium text-slate-600">توضیحات</label>
              <input
                type="text"
                placeholder="مثال: آزمون جامع ریاضی"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block mb-1.5 text-xs font-medium text-slate-600">
                فایل <span className="text-red-500">*</span>
              </label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                aria-invalid={Boolean(errors.file)}
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setSelectedFile(file);
                  if (file && errors.file) setErrors((prev) => ({ ...prev, file: undefined }));
                }}
                className={getFieldClass(
                  Boolean(errors.file),
                  'px-3 py-2 text-xs file:ms-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold'
                )}
              />
              <FieldError message={errors.file} />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <ActionButton
              type="submit"
              loading={uploading}
              loadingText="در حال آپلود..."
              icon={<Upload className="w-4 h-4" />}
              className="w-full sm:w-auto px-6 py-2.5"
            >
              <span>آپلود فایل</span>
            </ActionButton>
            <span className="text-slate-400 text-xs">
              فرمت‌های مجاز: PDF, JPG, PNG, DOC | حداکثر حجم: ۱۰ مگابایت
            </span>
          </div>
        </form>
        </div>
      )}

      {/* Files Table */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-14 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : files.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
          <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
            <FileText className="w-10 h-10" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-bold text-slate-700 mb-2">هیچ فایلی آپلود نشده</h3>
          <p className="text-sm text-slate-500">
            از فرم بالا برای آپلود اولین فایل آزمون یا پاسخنامه استفاده کنید.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
          <DataTable<ExamFile>
            columns={[
              {
                key: 'file_name',
                header: 'نام فایل',
                priority: 'primary',
                isMobileTitle: true,
                cellClassName: 'min-w-0 font-semibold text-slate-800',
                cell: (f) => {
                  const fileTitle =
                    f.description || f.original_name || f.file_path || `فایل #${f.id}`;
                  return (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span className="whitespace-normal break-words line-clamp-2 max-w-prose">
                        {fileTitle}
                      </span>
                    </div>
                  );
                },
              },
              {
                key: 'student',
                header: 'دانش‌آموز',
                priority: 'secondary',
                mobileLabel: 'دانش‌آموز',
                headerClassName: 'w-40 xl:w-48',
                cellClassName: 'w-40 xl:w-48 text-slate-600 whitespace-normal break-words',
                cell: (f) => {
                  const studentObj = students.find((s) => s.id === Number(f.student_id));
                  return (
                    f.student_name ||
                    studentObj?.name || (
                      <span className="text-slate-400">#{f.student_id || 'عمومی'}</span>
                    )
                  );
                },
              },
              {
                key: 'size',
                header: 'حجم',
                priority: 'desktop-only',
                mobileVisible: false,
                headerClassName: 'w-20 xl:w-24',
                cellClassName: 'w-20 xl:w-24 tabular-nums text-slate-600',
                cell: (f) => {
                  const fileSize = f.size ?? f.file_size;
                  return (
                    <span dir="ltr">
                      {fileSize ? `${Math.round(fileSize / 1024)} KB` : '-'}
                    </span>
                  );
                },
              },
              {
                key: 'uploaded_at',
                header: 'تاریخ آپلود',
                priority: 'secondary',
                mobileLabel: 'تاریخ آپلود',
                headerClassName: 'w-28 xl:w-32',
                cellClassName: 'w-28 xl:w-32 tabular-nums text-slate-500',
                value: (f) => {
                  const uploadedDate = f.uploaded_at || f.created_at || f.exam_date;
                  return formatGregorianToJalali(uploadedDate);
                },
                cell: (f) => {
                  const uploadedDate = f.uploaded_at || f.created_at || f.exam_date;
                  return formatGregorianToJalali(uploadedDate);
                },
              },
            ]}
            data={files}
            rowKey={(f) => f.id}
            ariaLabel="جدول فایل‌های آزمون"
            actionsHeader="عملیات"
            actionsHeaderClassName="w-24 text-center"
            actionsCellClassName="w-24 text-center whitespace-nowrap"
            renderActions={(f) => {
              const fileTitle =
                f.description || f.original_name || f.file_path || `فایل #${f.id}`;
              const items: RowActionItem[] = allowDelete
                ? [
                    {
                      id: 'delete',
                      label: 'حذف فایل',
                      icon: Trash2,
                      group: 'danger',
                      onSelect: () => setDeleteTarget(f),
                    },
                  ]
                : [];
              return (
                <RowActions
                  primary={{
                    label: 'دانلود',
                    icon: Download,
                    onClick: () => {
                      window.open(API.getFileDownloadUrl(f), '_blank', 'noopener,noreferrer');
                    },
                  }}
                  items={items}
                  rowLabel={fileTitle}
                />
              );
            }}
          />
        </div>
      )}

      {allowDelete && (
        <ConfirmModal
          isOpen={Boolean(deleteTarget)}
          title="حذف فایل"
          message={`آیا از حذف فایل «${deleteTarget?.description || ''}» اطمینان دارید؟`}
          confirmText="حذف"
          variant="danger"
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};
