import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Trash2, HelpCircle, Loader2 } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  confirmLabel?: string;
  cancelText?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  loading?: boolean;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText,
  confirmLabel,
  cancelText,
  cancelLabel,
  variant = 'danger',
  loading = false,
  confirmDisabled = false,
  children,
  onConfirm,
  onCancel,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const isBusy = Boolean(loading || submitting);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  const isBusyRef = useRef(isBusy);
  onCancelRef.current = onCancel;
  isBusyRef.current = isBusy;

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (cancelBtnRef.current) {
      cancelBtnRef.current.focus();
    } else {
      dialogRef.current?.focus();
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusyRef.current) {
        onCancelRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const resolvedConfirm = confirmText || confirmLabel || 'تایید';
  const resolvedCancel = cancelText || cancelLabel || 'انصراف';

  const styles = {
    danger: {
      iconBg: 'bg-red-100 text-red-600',
      btn: 'bg-red-600 hover:bg-red-700 text-white focus-visible:ring-red-400',
      Icon: Trash2,
    },
    warning: {
      iconBg: 'bg-amber-100 text-amber-600',
      btn: 'bg-amber-600 hover:bg-amber-700 text-white focus-visible:ring-amber-400',
      Icon: AlertTriangle,
    },
    primary: {
      iconBg: 'bg-blue-100 text-blue-600',
      btn: 'bg-primary hover:bg-primary-dark text-white focus-visible:ring-primary/50',
      Icon: HelpCircle,
    },
  }[variant];

  const IconComponent = styles.Icon;

  const handleConfirm = async () => {
    if (isBusy || confirmDisabled) return;
    const res = onConfirm();
    if (res && typeof (res as Promise<unknown>).then === 'function') {
      setSubmitting(true);
      try {
        await res;
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto overscroll-contain shadow-2xl p-6 focus:outline-none"
      >
        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${styles.iconBg}`}>
            <IconComponent className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 id={titleId} className="text-base font-bold text-slate-800">{title}</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">{message}</p>
          </div>
        </div>
        {children && <div className="mt-4">{children}</div>}
        <div className="flex items-center gap-3 mt-6">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="min-h-[44px] py-2.5 px-5 rounded-xl bg-slate-100 text-slate-700 font-semibold text-sm hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            disabled={isBusy || confirmDisabled}
            onClick={handleConfirm}
            className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${styles.btn}`}
          >
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{resolvedConfirm}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
