import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconColorClass?: string;
  size?: ModalSize;
  maxWidthClass?: string;
  headerBgClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const SIZE_MAX_WIDTH: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  iconColorClass = 'bg-primary text-white',
  size = 'md',
  maxWidthClass,
  headerBgClass,
  children,
  footer,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedMaxWidth = maxWidthClass || SIZE_MAX_WIDTH[size];
  const isCustomDarkHeader = Boolean(headerBgClass);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`bg-white rounded-2xl w-full ${resolvedMaxWidth} shadow-2xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        {/* Header */}
        <div
          className={
            isCustomDarkHeader
              ? `${headerBgClass} text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0`
              : 'bg-white border-b border-slate-100 px-6 py-4 flex items-center justify-between gap-3 shrink-0'
          }
        >
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isCustomDarkHeader ? 'bg-white/15 text-white' : iconColorClass
                }`}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h3
                className={`text-base md:text-lg font-bold truncate ${
                  isCustomDarkHeader ? 'text-white' : 'text-slate-800'
                }`}
              >
                {title}
              </h3>
              {subtitle && (
                <p
                  className={`text-xs truncate mt-0.5 ${
                    isCustomDarkHeader ? 'text-white/75' : 'text-slate-500'
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              isCustomDarkHeader
                ? 'bg-white/10 hover:bg-white/25 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">{children}</div>

        {/* Optional Footer */}
        {footer && (
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
