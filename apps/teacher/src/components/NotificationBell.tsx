import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, Volume2, VolumeX } from 'lucide-react';
import { toPersianDigits, type ToastType } from '@famo/ui';
import { apiClient } from '../auth';

const POLL_MS = 10_000;
const SOUND_PREF_KEY = 'famo_teacher_notif_sound_v1';

export interface TeacherNotificationItem {
  id: number;
  type: string;
  title: string;
  body: string | null;
  payload: Record<string, unknown> | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationBellProps {
  isOnline: boolean;
  showToast: (message: string, type?: ToastType) => void;
  onNotificationSelect?: (item: TeacherNotificationItem) => void;
}

function playGentleChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // ignore autoplay restriction errors
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  isOnline,
  showToast,
  onNotificationSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TeacherNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SOUND_PREF_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [markingAll, setMarkingAll] = useState(false);

  const lastSeenIdRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fetchingRef = useRef(false);

  const fetchNotifications = useCallback(async () => {
    if (!isOnline || fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const { data } = await apiClient.notifications.list({ limit: 25 });
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      const unread = typeof data?.unread_count === 'number' ? data.unread_count : 0;
      const latestId = typeof data?.latest_id === 'number' ? data.latest_id : 0;

      if (lastSeenIdRef.current !== null && latestId > lastSeenIdRef.current) {
        const fresh = list.filter((n) => n.id > (lastSeenIdRef.current ?? 0) && !n.is_read);
        if (fresh.length > 0) {
          const newest = fresh[0];
          const text = newest.body || newest.title;
          showToast(text, 'info');
          if (soundEnabled) {
            playGentleChime();
          }
        }
      }

      lastSeenIdRef.current = latestId;
      setItems(list);
      setUnreadCount(unread);
    } catch {
      // silent polling failure
    } finally {
      fetchingRef.current = false;
    }
  }, [isOnline, showToast, soundEnabled]);

  useEffect(() => {
    void fetchNotifications();
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void fetchNotifications();
    }, POLL_MS);
    const onVisibility = () => {
      if (!document.hidden) void fetchNotifications();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SOUND_PREF_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const handleItemClick = async (item: TeacherNotificationItem) => {
    if (!item.is_read) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await apiClient.notifications.markRead(item.id);
      } catch {
        // ignore
      }
    }
    setOpen(false);
    onNotificationSelect?.(item);
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await apiClient.notifications.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      showToast('خطا در علامت‌گذاری اعلان‌ها', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative" dir="rtl">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          void fetchNotifications();
        }}
        aria-label={`اعلان‌ها${unreadCount > 0 ? ` (${toPersianDigits(unreadCount)} خوانده‌نشده)` : ''}`}
        aria-expanded={open}
        className={`relative min-h-[40px] px-3 rounded-xl border inline-flex items-center gap-2 text-xs font-bold transition-colors cursor-pointer ${
          unreadCount > 0
            ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
        }`}
      >
        {unreadCount > 0 ? (
          <BellRing className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
        ) : (
          <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>اعلان‌ها</span>
        {unreadCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
            {toPersianDigits(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="فهرست اعلان‌ها"
          className="absolute left-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-100 bg-slate-50">
            <span className="text-xs font-extrabold text-slate-800">اعلان‌های من</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? 'قطع صدای اعلان' : 'فعال‌کردن صدای اعلان'}
                aria-label={soundEnabled ? 'قطع صدای اعلان' : 'فعال‌کردن صدای اعلان'}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-primary hover:bg-slate-200/70 cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>خواندن همه</span>
                </button>
              )}
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                هنوز اعلانی ثبت نشده است.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleItemClick(item)}
                  className={`w-full text-right px-3.5 py-3 transition-colors cursor-pointer space-y-1 ${
                    item.is_read
                      ? 'bg-white hover:bg-slate-50'
                      : 'bg-amber-50/60 hover:bg-amber-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{item.title}</span>
                    {!item.is_read && (
                      <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" aria-label="خوانده‌نشده" />
                    )}
                  </div>
                  {item.body && (
                    <p className="text-[11px] text-slate-600 leading-relaxed">{item.body}</p>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
