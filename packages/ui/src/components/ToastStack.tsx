import React from 'react';
import { Check, X, AlertTriangle, Info } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  const getStyle = (type: ToastItem['type']) => {
    switch (type) {
      case 'success':
        return {
          bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          Icon: Check,
        };
      case 'error':
        return {
          bg: 'bg-red-50 text-red-700 border-red-200',
          Icon: X,
        };
      case 'warning':
        return {
          bg: 'bg-amber-50 text-amber-800 border-amber-200',
          Icon: AlertTriangle,
        };
      default:
        return {
          bg: 'bg-blue-50 text-blue-700 border-blue-200',
          Icon: Info,
        };
    }
  };

  return (
    <div
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[100] flex flex-col gap-2.5 max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const { bg, Icon } = getStyle(toast.type);
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-lg border min-w-[260px] ${bg} transition-all duration-200`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="بستن اعلان"
              className="min-w-8 min-h-8 p-1.5 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
