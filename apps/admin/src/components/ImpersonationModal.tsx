import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search, UserCog } from 'lucide-react';
import { ActionButton, Modal, toPersianDigits } from '@famo/ui';
import API from '../lib/api';
import { famoApiClient } from '../lib/api-client';
import { normalizeInternalManagersList } from '../lib/daily-session-admin';
import {
  IMPERSONATION_GROUPS,
  buildImpersonationOptions,
  filterImpersonationOptions,
  getImpersonationGroupMeta,
  type ImpersonationGroup,
  type ImpersonationOption,
  type ImpersonationPanelId,
} from '../lib/impersonation-targets';

interface ImpersonationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStart: (targetId: number, targetPanel: ImpersonationPanelId) => Promise<void>;
}

export const ImpersonationModal: React.FC<ImpersonationModalProps> = ({
  isOpen,
  onClose,
  onStart,
}) => {
  const [group, setGroup] = useState<ImpersonationGroup>('teacher');
  const [panel, setPanel] = useState<ImpersonationPanelId>('teacher');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedStudentSearch, setDebouncedStudentSearch] = useState('');

  const [options, setOptions] = useState<ImpersonationOption[]>([]);
  const [missingAccountCount, setMissingAccountCount] = useState(0);
  const [totalAvailable, setTotalAvailable] = useState<number | null>(null);
  const [selectedUserId, setSelectedUserId] = useState('');

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const groupMeta = useMemo(() => getImpersonationGroupMeta(group), [group]);

  useEffect(() => {
    if (!isOpen) return;
    setPanel(groupMeta.defaultPanel);
    setSearchQuery('');
    setDebouncedStudentSearch('');
  }, [groupMeta.defaultPanel, isOpen]);

  useEffect(() => {
    if (!isOpen || group !== 'student') return;
    const timer = window.setTimeout(() => {
      setDebouncedStudentSearch(searchQuery.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [group, isOpen, searchQuery]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const controller = new AbortController();

    const loadGroupUsers = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        let rows: Array<Record<string, unknown>> = [];
        let total: number | null = null;

        if (group === 'teacher') {
          const res = await API.getInstructors();
          rows = (res.data || []) as unknown as Array<Record<string, unknown>>;
        } else if (group === 'supporter') {
          const res = await API.getSupporters();
          rows = (res.data || []) as unknown as Array<Record<string, unknown>>;
        } else if (group === 'student') {
          const res = await API.getStudents(
            {
              page: 1,
              perPage: 100,
              status: 'active',
              search: debouncedStudentSearch || undefined,
              sort: 'name',
              order: 'asc',
            },
            controller.signal
          );
          rows = (res.data || []) as unknown as Array<Record<string, unknown>>;
          total = res.pagination?.total ?? null;
        } else {
          const res = await famoApiClient.admin.listInternalManagers({
            signal: controller.signal,
          });
          rows = normalizeInternalManagersList(res.data) as unknown as Array<Record<string, unknown>>;
        }

        if (!active) return;
        const parsed = buildImpersonationOptions(group, rows);
        setOptions(parsed.options);
        setMissingAccountCount(parsed.missingAccountCount);
        setTotalAvailable(total);
      } catch (err) {
        if (!active || (err as { name?: string })?.name === 'AbortError') return;
        setOptions([]);
        setMissingAccountCount(0);
        setTotalAvailable(null);
        setLoadError((err as Error)?.message || 'خطا در دریافت لیست کاربران این گروه');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadGroupUsers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedStudentSearch, group, isOpen, reloadNonce]);

  const filteredOptions = useMemo(() => {
    if (group === 'student') return options;
    return filterImpersonationOptions(options, searchQuery);
  }, [group, options, searchQuery]);

  useEffect(() => {
    if (filteredOptions.length === 0) {
      setSelectedUserId('');
      return;
    }
    const stillExists = filteredOptions.some((o) => String(o.userId) === selectedUserId);
    if (!stillExists) {
      setSelectedUserId(String(filteredOptions[0].userId));
    }
  }, [filteredOptions, selectedUserId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const userId = Number.parseInt(selectedUserId, 10);
    if (!Number.isInteger(userId) || userId <= 0) return;

    setSubmitting(true);
    try {
      await onStart(userId, panel);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="ورود موقت به پنل کاربر"
      subtitle="شما به‌مدت ۱۵ دقیقه با سطح دسترسی این کاربر وارد پنل او می‌شوید"
      icon={<UserCog className="w-5 h-5" />}
      iconColorClass="bg-amber-500 text-white"
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="impGroupSelect" className="block text-xs font-medium text-slate-600 mb-1">
            گروه کاربری
          </label>
          <select
            id="impGroupSelect"
            value={group}
            disabled={submitting}
            onChange={(e) => setGroup(e.target.value as ImpersonationGroup)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          >
            {IMPERSONATION_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        {groupMeta.panels.length > 1 && (
          <div>
            <label htmlFor="impPanelSelect" className="block text-xs font-medium text-slate-600 mb-1">
              پنل هدف
            </label>
            <select
              id="impPanelSelect"
              value={panel}
              disabled={submitting}
              onChange={(e) => setPanel(e.target.value as ImpersonationPanelId)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            >
              {groupMeta.panels.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="impUserSearch" className="block text-xs font-medium text-slate-600">
              انتخاب کاربر از لیست {groupMeta.label}
            </label>
            {!loading && totalAvailable !== null && totalAvailable > 100 && (
              <span className="text-[11px] text-amber-700">
                نمایش ۱۰۰ مورد اول از {toPersianDigits(totalAvailable)} — جستجو کنید
              </span>
            )}
          </div>

          <div className="relative mb-2">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="impUserSearch"
              type="text"
              value={searchQuery}
              disabled={submitting}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`جستجوی نام یا موبایل در ${groupMeta.label}...`}
              className="w-full pr-9 pl-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-amber-600" aria-hidden="true" />
              <span>در حال بارگذاری لیست {groupMeta.label}...</span>
            </div>
          ) : loadError ? (
            <div className="flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 font-medium underline cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>تلاش مجدد</span>
              </button>
            </div>
          ) : (
            <select
              id="impUserSelect"
              value={selectedUserId}
              disabled={submitting || filteredOptions.length === 0}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 disabled:bg-slate-50 disabled:text-slate-400"
            >
              {filteredOptions.length === 0 ? (
                <option value="">{groupMeta.emptyLabel}</option>
              ) : (
                filteredOptions.map((opt) => (
                  <option key={opt.userId} value={String(opt.userId)}>
                    {opt.name}
                    {opt.phone ? ` — ${opt.phone}` : ''}
                  </option>
                ))
              )}
            </select>
          )}

          {!loading && !loadError && missingAccountCount > 0 && (
            <p className="mt-1.5 text-[11px] text-amber-700 leading-relaxed">
              {toPersianDigits(missingAccountCount)} مورد در این لیست هنوز حساب کاربری فعال ندارند و قابل انتخاب نیستند.
            </p>
          )}
        </div>

        <ActionButton
          type="submit"
          loading={submitting}
          loadingText="در حال ورود..."
          disabled={loading || Boolean(loadError) || !selectedUserId}
          className="w-full py-2.5 bg-amber-600 hover:bg-amber-700"
        >
          ورود موقت به پنل کاربر
        </ActionButton>
      </form>
    </Modal>
  );
};
