import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, KeyRound } from 'lucide-react';
import { ActionButton, Modal } from '@famo/ui';
import {
  ONE_TIME_PASSWORD_WARNING,
  type OneTimePasswordPayload,
} from '../lib/one-time-password';

export interface OneTimePasswordModalProps {
  payload: OneTimePasswordPayload | null;
  onClose: () => void;
}

/**
 * Displays a one-time generated or reset password strictly inside transient React state.
 * Never persists the password to storage or logs; parent must clear `payload` to `null` on close.
 */
export const OneTimePasswordModal: React.FC<OneTimePasswordModalProps> = ({
  payload,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [payload]);

  const handleCopy = async () => {
    if (!payload?.password) return;
    try {
      await navigator.clipboard.writeText(payload.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback: let the user manually copy the selectable password box
      setCopied(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(payload)}
      onClose={onClose}
      title={payload?.title || 'رمز عبور یک‌بارمصرف'}
      subtitle={payload?.subtitle || payload?.recipientName}
      icon={<KeyRound className="w-5 h-5" />}
      size="md"
      footer={
        <div className="flex items-center justify-end">
          <ActionButton type="button" onClick={onClose} className="w-full sm:w-auto px-6 py-2.5">
            یادداشت کردم، بستن
          </ActionButton>
        </div>
      }
    >
      {payload && (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900"
          >
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs sm:text-sm leading-relaxed">
              <div className="font-bold">{ONE_TIME_PASSWORD_WARNING}</div>
              <p className="text-amber-800/90 mt-0.5">
                پس از بستن این پنجره امکان مشاهده مجدد این رمز وجود ندارد و در صورت فراموشی باید رمز
                جدیدی تولید کنید.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">کاربر:</span>
              <span className="font-bold text-slate-800">{payload.recipientName}</span>
            </div>

            {payload.username && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">نام کاربری / موبایل:</span>
                <span className="font-mono font-semibold text-slate-800" dir="ltr">
                  {payload.username}
                </span>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200/80">
              <div className="text-xs font-semibold text-slate-600 mb-2">رمز عبور جدید:</div>
              <div className="flex items-center gap-2">
                <div
                  dir="ltr"
                  data-testid="one-time-password-value"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 font-mono text-base font-bold tracking-wider text-slate-900 select-all text-center break-all"
                >
                  {payload.password}
                </div>
                <ActionButton
                  type="button"
                  variant={copied ? 'secondary' : 'primary'}
                  onClick={handleCopy}
                  icon={
                    copied ? (
                      <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    )
                  }
                  className="shrink-0 px-3.5 py-2.5"
                >
                  {copied ? 'کپی شد' : 'کپی رمز'}
                </ActionButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
