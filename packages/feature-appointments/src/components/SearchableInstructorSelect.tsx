import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, UserCheck, X } from 'lucide-react';
import { FieldError, getFieldClass, toPersianDigits } from '@famo/ui';
import type { OfficialInstructorOption } from '../lib/classroom-teacher';

export interface SearchableInstructorSelectProps {
  id?: string;
  label?: string;
  instructors: readonly OfficialInstructorOption[];
  value: number | null;
  onChange: (instructorId: number | null) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  helperText?: string;
}

/**
 * Searchable official-instructor selector built strictly with existing `@famo/ui` field
 * classes and admin `#445D84` / `slate` styling.
 */
export const SearchableInstructorSelect: React.FC<SearchableInstructorSelectProps> = ({
  id,
  label,
  instructors,
  value,
  onChange,
  allowEmpty = true,
  emptyLabel = 'بدون مدرس (خالی)',
  placeholder = 'جست‌وجو و انتخاب مدرس رسمی...',
  disabled = false,
  loading = false,
  error,
  helperText,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedInstructor = useMemo(
    () => (value !== null ? instructors.find((inst) => inst.id === value) ?? null : null),
    [instructors, value]
  );

  const filteredInstructors = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return instructors;
    return instructors.filter((inst) => {
      const hay = `${inst.name} ${inst.title ?? ''} ${inst.phone ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [instructors, query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const handleSelect = (nextId: number | null) => {
    onChange(nextId);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label
          htmlFor={id}
          className="mb-1.5 block text-xs font-bold text-slate-600"
        >
          {label}
        </label>
      )}

      <div className="relative">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={`${getFieldClass(
            Boolean(error),
            'flex items-center justify-between gap-2 text-right'
          )} ${disabled ? 'cursor-not-allowed bg-slate-100 text-slate-400' : 'cursor-pointer'}`}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {selectedInstructor ? (
              <>
                <UserCheck className="h-4 w-4 shrink-0 text-[#445D84]" />
                <span className="truncate font-bold text-slate-800">
                  {selectedInstructor.name}
                </span>
                {selectedInstructor.title && (
                  <span className="truncate text-xs text-slate-500">
                    ({selectedInstructor.title})
                  </span>
                )}
              </>
            ) : value !== null ? (
              <span className="truncate font-medium text-slate-700">
                مدرس #{toPersianDigits(value)}
              </span>
            ) : (
              <span className="truncate text-slate-400">
                {loading ? 'در حال دریافت لیست مدرسین...' : placeholder}
              </span>
            )}
          </span>

          <span className="flex shrink-0 items-center gap-1">
            {allowEmpty && value !== null && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                title="پاک کردن انتخاب مدرس"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(null);
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {isOpen && !disabled && (
          <div
            role="listbox"
            className="absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <div className="border-b border-slate-100 bg-slate-50/70 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="جست‌وجوی نام، عنوان یا موبایل مدرس..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-2.5 text-xs text-slate-700 outline-none focus:border-[#445D84] focus:ring-2 focus:ring-[#445D84]/15"
                />
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
              {allowEmpty && (
                <button
                  type="button"
                  role="option"
                  aria-selected={value === null}
                  onClick={() => handleSelect(null)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-right text-xs transition-colors hover:bg-slate-50 ${
                    value === null ? 'bg-[#445D84]/5 font-bold text-[#445D84]' : 'text-slate-500'
                  }`}
                >
                  <span>{emptyLabel}</span>
                  {value === null && <Check className="h-3.5 w-3.5 shrink-0 text-[#445D84]" />}
                </button>
              )}

              {loading ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  در حال بارگذاری لیست مدرسین...
                </div>
              ) : filteredInstructors.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  مدرس رسمی مطابق جست‌وجو یافت نشد.
                </div>
              ) : (
                filteredInstructors.map((inst) => {
                  const isSelected = value === inst.id;
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(inst.id)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-right transition-colors hover:bg-slate-50 ${
                        isSelected ? 'bg-[#445D84]/5' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-xs font-bold ${
                              isSelected ? 'text-[#445D84]' : 'text-slate-800'
                            }`}
                          >
                            {inst.name}
                          </span>
                          {!inst.is_active && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              غیرفعال
                            </span>
                          )}
                        </div>
                        {(inst.title || inst.phone) && (
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {[inst.title, inst.phone ? toPersianDigits(inst.phone) : null]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[#445D84]" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      <FieldError message={error} />
      {helperText && !error && (
        <p className="mt-1 text-[11px] text-slate-500">{helperText}</p>
      )}
    </div>
  );
};
