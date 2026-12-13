import React from 'react';
import { ShieldAlert } from 'lucide-react';

export interface AdminOnlyGuardProps {
  title?: string;
  description?: string;
}

/**
 * Displays a clear Persian access-denied screen for non-admin users or HTTP 403 responses.
 */
export const AdminOnlyGuard: React.FC<AdminOnlyGuardProps> = ({
  title = 'دسترسی ندارید',
  description = 'این بخش فقط برای مدیر سیستم (ادمین) قابل دسترسی است. در صورت نیاز با مدیریت سامانه تماس بگیرید.',
}) => {
  return (
    <div
      role="alert"
      className="bg-white rounded-2xl border border-rose-200/80 shadow-xs p-10 text-center max-w-xl mx-auto my-8"
    >
      <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="w-8 h-8" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-bold text-slate-800 mb-2">{title}</h2>
      <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
    </div>
  );
};
