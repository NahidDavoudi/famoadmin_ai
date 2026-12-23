import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Shuffle, Lock } from 'lucide-react';
import { ActionButton, FieldError, Modal, getFieldClass } from '@famo/ui';
import {
  RESET_PASSWORD_MAX_LENGTH,
  RESET_PASSWORD_MIN_LENGTH,
  validateResetPasswordInput,
  type ResetPasswordMode,
} from '../lib/one-time-password';

export interface ResetPasswordModalProps {
  isOpen: boolean;
  recipientName: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: { password?: string }) => Promise<void> | void;
}

/**
 * Shared modal for resetting a student, instructor, or internal manager password.
 * Supports server-generated random passwords or admin-supplied custom passwords (6..100 chars).
 * Clears the input immediately when closed or submitted.
 */
export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  recipientName,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [mode, setMode] = useState<ResetPasswordMode>('random');
  const [customPassword, setCustomPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!isOpen) {
      setMode('random');
      setCustomPassword('');
      setShowPassword(false);
      setError(undefined);
    }
  }, [isOpen]);

  const handleClose = () => {
    if (submitting) return;
    setCustomPassword('');
    setError(undefined);
    onClose();
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const result = validateResetPasswordInput(mode, customPassword);
    if (!result.valid) {
      setError(result.error);
      return;
    }

    setError(undefined);
    const payload = result.payload ?? {};
    setCustomPassword('');
    await onSubmit(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="بازنشانی رمز عبور"
      subtitle={`تعیین رمز جدید برای «${recipientName}»`}
      icon={<KeyRound className="w-5 h-5" />}
      size="md"
      footer={
        <div className="flex items-center gap-3">
          <ActionButton
            type="submit"
            form="resetPasswordModalForm"
            loading={submitting}
            loadingText="در حال بازنشانی..."
            className="flex-1 py-2.5 px-4"
          >
            بازنشانی رمز عبور
          </ActionButton>
          <ActionButton
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={handleClose}
            className="py-2.5 px-5"
          >
            انصراف
          </ActionButton>
        </div>
      }
    >
      <form id="resetPasswordModalForm" noValidate onSubmit={handleFormSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setMode('random');
              setError(undefined);
            }}
            className={`flex items-center gap-2.5 p-3 rounded-xl border-2 text-right transition-colors cursor-pointer ${
              mode === 'random'
                ? 'border-[#445D84] bg-[#445D84]/5 text-[#445D84]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Shuffle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-bold">رمز تصادفی</div>
              <div className="text-[11px] opacity-80">تولید خودکار توسط سرور</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('custom');
              setError(undefined);
            }}
            className={`flex items-center gap-2.5 p-3 rounded-xl border-2 text-right transition-colors cursor-pointer ${
              mode === 'custom'
                ? 'border-[#445D84] bg-[#445D84]/5 text-[#445D84]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-bold">رمز دلخواه</div>
              <div className="text-[11px] opacity-80">تعیین مستقیم توسط ادمین</div>
            </div>
          </button>
        </div>

        {mode === 'random' ? (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 leading-relaxed">
            یک رمز عبور تصادفی و امن توسط سرور ساخته می‌شود و پس از تایید، فقط یک بار به شما نمایش
            داده خواهد شد.
          </div>
        ) : (
          <div>
            <label
              htmlFor="custom-reset-password-input"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              رمز عبور دلخواه <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="custom-reset-password-input"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                minLength={RESET_PASSWORD_MIN_LENGTH}
                maxLength={RESET_PASSWORD_MAX_LENGTH}
                placeholder="حداقل ۶ کاراکتر"
                aria-invalid={Boolean(error)}
                value={customPassword}
                onChange={(e) => {
                  setCustomPassword(e.target.value);
                  if (error) setError(undefined);
                }}
                className={getFieldClass(Boolean(error), 'pl-11 font-mono')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <FieldError message={error} />
            <p className="text-[11px] text-slate-400 mt-1">
              بین ۶ تا ۱۰۰ کاراکتر. پس از بازنشانی، رمز جدید یک بار برای کپی نمایش داده می‌شود.
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
};
