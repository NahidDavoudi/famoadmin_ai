import React, { useEffect, useRef, useState } from 'react';
import {
  useFeatureApi,
  type ExamBuilderFacetItem,
  type ExamBuilderFacetLevel,
} from '@famo/feature-core';
import { toPersianDigits } from '@famo/ui';
import { ChevronDown, Loader2, Search, X } from 'lucide-react';

export interface BankTopicPickerProps {
  level: ExamBuilderFacetLevel;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string, item?: ExamBuilderFacetItem | null) => void;
  lesson?: string;
  chapter?: string;
  subject0?: string;
  studentId?: number | null;
  useStudentScope?: boolean;
  excludeBugReported?: boolean;
  requireAnswerKey?: boolean;
  disabled?: boolean;
}

export const BankTopicPicker: React.FC<BankTopicPickerProps> = ({
  level,
  label,
  placeholder,
  value,
  onChange,
  lesson,
  chapter,
  subject0,
  studentId,
  useStudentScope = true,
  excludeBugReported = true,
  requireAnswerKey = false,
  disabled = false,
}) => {
  const API = useFeatureApi();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [options, setOptions] = useState<ExamBuilderFacetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [value]);

  useEffect(() => {
    if (!open || disabled || !API.getExamBuilderFacets) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await API.getExamBuilderFacets(
          {
            level,
            q: query.trim() || undefined,
            lesson: lesson || undefined,
            chapter: chapter || undefined,
            subject0: subject0 || undefined,
            student_id: studentId || undefined,
            use_student_scope: useStudentScope,
            exclude_bug_reported: excludeBugReported,
            require_answer_key: requireAnswerKey,
            limit: 30,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setOptions(res.data?.items || []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setOptions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    API,
    open,
    disabled,
    level,
    query,
    lesson,
    chapter,
    subject0,
    studentId,
    useStudentScope,
    excludeBugReported,
    requireAnswerKey,
  ]);

  return (
    <div ref={containerRef} className="relative min-w-0">
      <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
        <input
          type="text"
          disabled={disabled}
          value={open ? query : value}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          className="w-full rounded-lg border border-slate-300 bg-white pr-8 pl-12 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:bg-slate-100 disabled:text-slate-400"
        />
        <div className="absolute left-1.5 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              aria-label={`پاک کردن ${label}`}
              onClick={() => {
                setQuery('');
                onChange('', null);
              }}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpen((prev) => !prev)}
            className="p-1 text-slate-400 hover:text-slate-700 rounded disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div className="absolute z-40 mt-1 w-full min-w-[260px] max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1">
          {loading && options.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              در حال جستجو در بانک سؤال...
            </div>
          )}
          {!loading && options.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-slate-400">
              موردی با سؤال فعال در بانک یافت نشد
            </div>
          )}
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value, opt);
                setQuery(opt.value);
                setOpen(false);
              }}
              className="w-full text-right px-3 py-2 hover:bg-slate-50 border-b border-slate-100 last:border-b-0 transition-colors"
            >
              <div className="text-xs font-medium text-slate-800 truncate">{opt.label}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] tabular-nums">
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                  کل: {toPersianDigits(String(opt.total))}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                  آسان: {toPersianDigits(String(opt.easy))}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                  متوسط: {toPersianDigits(String(opt.medium))}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700">
                  سخت: {toPersianDigits(String(opt.hard))}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                  کلیددار: {toPersianDigits(String(opt.keyed_total))}
                </span>
                {studentId ? (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                    جدید: {toPersianDigits(String(opt.unseen_total))}
                  </span>
                ) : null}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
