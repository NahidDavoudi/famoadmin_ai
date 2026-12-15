import React from 'react';
import { ShieldAlert } from 'lucide-react';

export interface AccessDeniedCardProps {
  title?: string;
  description?: string;
  /** Optional action buttons rendered below the description (e.g. return to main site / logout). */
  actions?: React.ReactNode;
  /** Render centered in a full-viewport slate-50 container (for panel-level forbidden gates). */
  fullScreen?: boolean;
}

/**
 * Shared Persian access-denied screen for unauthorized roles or HTTP 403 responses.
 */
export const AccessDeniedCard: React.FC<AccessDeniedCardProps> = ({
  title = 'دسترسی ندارید',
  description = 'این بخش فقط برای مدیر سیستم (ادمین) قابل دسترسی است. در صورت نیاز با مدیریت سامانه تماس بگیرید.',
  actions,
  fullScreen = false,
}) => {
  const card = (
    <div
      role="alert"
      className={`bg-white rounded-2xl border border-rose-200/80 shadow-xs p-10 text-center max-w-xl w-full mx-auto ${
        fullScreen ? '' : 'my-8'
      }`}
    >
      <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="w-8 h-8" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-bold text-slate-800 mb-2">{title}</h2>
      <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
      {actions && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actions}
        </div>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen w-full bg-slate-50 flex items-center justify-center p-6">
        {card}
      </div>
    );
  }

  return card;
};
