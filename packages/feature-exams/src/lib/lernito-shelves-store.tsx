import { useCallback, useEffect, useState } from 'react';
import {
  useFeatureApi,
  type LernitoSyncStatus,
  type ToastType,
} from '@famo/feature-core';

const SHELVES_SYNC_CHANNEL = 'famo-lernito-shelves-sync';
const SHELVES_SYNC_STORAGE_KEY = 'famo_lernito_shelves_version';
const POLL_INTERVAL_MS = 2500;

type Listener = (version: number) => void;

let currentVersion = 1;
const listeners = new Set<Listener>();
let channel: BroadcastChannel | null = null;
let storageBound = false;

function ensureCrossTabListeners(): void {
  if (typeof window === 'undefined') return;

  if (!channel && typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SHELVES_SYNC_CHANNEL);
      channel.onmessage = (event) => {
        const nextVersion = Number(event?.data?.version);
        if (Number.isFinite(nextVersion) && nextVersion > currentVersion) {
          currentVersion = nextVersion;
          listeners.forEach((fn) => fn(currentVersion));
        } else {
          currentVersion += 1;
          listeners.forEach((fn) => fn(currentVersion));
        }
      };
    } catch {
      channel = null;
    }
  }

  if (!storageBound) {
    storageBound = true;
    window.addEventListener('storage', (event) => {
      if (event.key === SHELVES_SYNC_STORAGE_KEY && event.newValue) {
        currentVersion += 1;
        listeners.forEach((fn) => fn(currentVersion));
      }
    });
  }
}

/**
 * Invalidate all mounted shelf lists across the current tab AND other open browser tabs.
 */
export function broadcastShelvesUpdated(): void {
  currentVersion += 1;
  listeners.forEach((fn) => fn(currentVersion));

  if (typeof window !== 'undefined') {
    try {
      channel?.postMessage({ version: currentVersion, ts: Date.now() });
    } catch {
      // ignore broadcast errors
    }
    try {
      window.localStorage.setItem(SHELVES_SYNC_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }
}

export function getShelvesCacheVersion(): number {
  return currentVersion;
}

/**
 * Subscribe to the centralized shelf cache version so any sync, assignment,
 * or display-name edit immediately refreshes ExamEntryPage and ShelfPrintPage.
 */
export function useShelvesCacheVersion(): number {
  const [version, setVersion] = useState<number>(currentVersion);

  useEffect(() => {
    ensureCrossTabListeners();
    const onChange: Listener = (next) => setVersion(next);
    listeners.add(onChange);
    // Sync in case version bumped before effect ran
    if (version !== currentVersion) {
      setVersion(currentVersion);
    }
    return () => {
      listeners.delete(onChange);
    };
  }, [version]);

  return version;
}

/**
 * Centralized "دریافت از سرور" shelf-list sync controller shared by
 * ShelfPrintPage and ExamEntryPage.
 */
export function useLernitoShelfSync(
  showToast: (message: string, type?: ToastType) => void,
  account?: string | null
) {
  const API = useFeatureApi();
  const [syncStatus, setSyncStatus] = useState<LernitoSyncStatus | null>(null);
  const [triggering, setTriggering] = useState(false);

  const isRunning =
    Boolean(syncStatus?.is_running) ||
    syncStatus?.job?.status === 'queued' ||
    syncStatus?.job?.status === 'running';
  const isBusy = triggering || isRunning;

  const refreshStatus = useCallback(async () => {
    if (!API.getLernitoSyncStatus) return null;
    try {
      const res = await API.getLernitoSyncStatus();
      setSyncStatus(res.data);
      return res.data;
    } catch {
      return null;
    }
  }, [API]);

  // Poll only while a background sync job is active
  useEffect(() => {
    if (!isRunning || !API.getLernitoSyncStatus) return;

    const timer = window.setInterval(() => {
      void (async () => {
        const next = await refreshStatus();
        if (!next) return;
        const jobStatus = next.job?.status;
        if (!next.is_running && jobStatus !== 'queued' && jobStatus !== 'running') {
          if (jobStatus === 'succeeded' || jobStatus === 'success' || jobStatus === 'completed' || jobStatus === 'done') {
            broadcastShelvesUpdated();
            showToast('فهرست شلف‌ها از لرنیتو به‌روزرسانی شد', 'success');
          } else if (jobStatus === 'completed_with_errors') {
            broadcastShelvesUpdated();
            showToast('همگام‌سازی با خطای جزئی انجام شد', 'warning');
          } else if (jobStatus === 'failed') {
            showToast(
              `دریافت شلف‌ها ناموفق بود: ${next.job?.last_error || 'خطای نامشخص'}`,
              'error'
            );
          }
        }
      })();
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [API, isRunning, refreshStatus, showToast]);

  const triggerSync = useCallback(
    async (targetAccount?: string) => {
      if (!API.triggerLernitoSync) {
        broadcastShelvesUpdated();
        return;
      }
      setTriggering(true);
      try {
        const chosen = targetAccount ?? account ?? undefined;
        await API.triggerLernitoSync(chosen ? { account: chosen } : {});
        showToast('درخواست دریافت لیست شلف‌ها ثبت شد', 'info');
        await refreshStatus();
      } catch (err) {
        const msg = (err as Error)?.message || 'خطا در شروع همگام‌سازی';
        if ((err as { status?: number })?.status === 409) {
          showToast('یک همگام‌سازی هم‌اکنون در حال اجرا است', 'warning');
          await refreshStatus();
        } else {
          showToast(msg, 'error');
        }
      } finally {
        setTriggering(false);
      }
    },
    [API, account, refreshStatus, showToast]
  );

  return {
    syncStatus,
    isBusy,
    isRunning,
    triggering,
    triggerSync,
    refreshStatus,
  };
}
