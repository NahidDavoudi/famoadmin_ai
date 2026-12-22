import React, { useEffect, useState } from 'react';
import { UserX, AlertCircle, Clock } from 'lucide-react';
import API from '../lib/api';
import type { ToastItem, ToastType } from '@famo/ui';

interface ImpersonationBannerProps {
  onExit: () => Promise<void>;
  showToast: (message: string, type: ToastType) => void;
}

export const ImpersonationBanner: React.FC<ImpersonationBannerProps> = ({
  onExit,
  showToast,
}) => {
  const [meta, setMeta] = useState<{
    targetId: number;
    targetRole: string;
    panel: string;
    expiresIn: number;
  } | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const loadMeta = () => {
      const m = API.getImpersonationMeta();
      setMeta(m);
      if (m) {
        setTimeLeft(m.expiresIn);
      }
    };
    loadMeta();

    // Listen for storage changes (e.g., from another tab)
    const handleStorage = () => loadMeta();
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (!meta) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          clearInterval(interval);
          handleExpiry();
        }
        return Math.max(0, next);
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [meta]);

  const handleExpiry = async () => {
    showToast('نشست ایمپرسونیشن منقضی شد', 'error');
    API.clearImpersonationToken();
    window.location.reload();
  };

  const handleExit = async () => {
    setExiting(true);
    try {
      await onExit();
      showToast('از حالت ایمپرسونیشن خارج شدید', 'info');
    } catch (err) {
      showToast('خطا در خروج از ایمپرسونیشن', 'error');
      setExiting(false);
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  if (!meta) return null;

  const roleLabels: Record<string, string> = {
    student: 'دانش‌آموز',
    supporter: 'پشتیبان',
    teacher: 'مدرس',
    internal_manager: 'مدیر داخلی',
  };

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 bg-amber-50 border-b border-amber-200 px-4 py-2.5"
      role="alert"
      aria-live="polite"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
            <AlertCircle className="w-5 h-5 text-amber-600" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-medium text-amber-800">
              حالت مشاهده به‌عنوان کاربر دیگر فعال است
            </p>
            <p className="text-xs text-amber-600 mt-0.5">
              {roleLabels[meta.targetRole] || meta.targetRole} ·
              <span className="font-mono font-medium">{meta.targetId}</span> ·
              پنل: <span className="font-mono font-medium">{meta.panel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-100 px-2.5 py-1 rounded-full">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-mono tabular-nums">{formatTime(timeLeft)}</span>
            <span className="text-amber-500">مانده</span>
          </div>

          <button
            onClick={handleExit}
            disabled={exiting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors"
            aria-label="خروج از ایمپرسونیشن"
          >
            <UserX className="w-3.5 h-3.5" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </div>
    </div>
  );
};