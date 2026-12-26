import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Sparkles, X } from 'lucide-react';
import type { Student } from '@famo/feature-core';
import { toPersianDigits } from '@famo/ui';

export interface StudentMultiPickerProps {
  students: Student[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  shelfHintText?: string;
  inputId?: string;
  disabled?: boolean;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\s]+/g, ' ')
    .trim();
}

function findSuggestedStudents(
  students: Student[],
  shelfText: string,
  selectedSet: Set<number>
): Student[] {
  const cleanShelf = normalizeSearch(shelfText);
  if (cleanShelf.length < 3) return [];
  const matches: Student[] = [];
  for (const s of students) {
    if (selectedSet.has(s.id)) continue;
    const parts = normalizeSearch(s.name)
      .split(' ')
      .filter((p) => p.length >= 3);
    if (parts.length === 0) continue;
    const fullNorm = normalizeSearch(s.name);
    if (cleanShelf.includes(fullNorm) || (parts.length >= 2 && cleanShelf.includes(parts[parts.length - 1]))) {
      matches.push(s);
    }
    if (matches.length >= 2) break;
  }
  return matches;
}

export const StudentMultiPicker: React.FC<StudentMultiPickerProps> = ({
  students,
  selectedIds,
  onChange,
  shelfHintText = '',
  inputId,
  disabled = false,
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedStudents = useMemo(
    () =>
      selectedIds
        .map((id) => students.find((s) => s.id === id))
        .filter((s): s is Student => Boolean(s)),
    [selectedIds, students]
  );

  const suggestions = useMemo(
    () => findSuggestedStudents(students, shelfHintText, selectedSet),
    [students, shelfHintText, selectedSet]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeSearch(query);
    return students
      .filter((s) => !selectedSet.has(s.id))
      .filter((s) => {
        if (!q) return true;
        const hay = normalizeSearch(`${s.name} ${s.grade ?? ''} ${s.field ?? ''}`);
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [students, selectedSet, query]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const addStudent = (id: number) => {
    if (disabled || selectedSet.has(id)) return;
    onChange([...selectedIds, id]);
    setQuery('');
    setOpen(false);
  };

  const removeStudent = (id: number) => {
    if (disabled) return;
    onChange(selectedIds.filter((item) => item !== id));
  };

  return (
    <div ref={containerRef} className="space-y-2">
      {/* Selected single-line chips */}
      {selectedStudents.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="دانش‌آموزان انتخاب‌شده">
          {selectedStudents.map((st) => (
            <span
              key={st.id}
              className="inline-flex items-center gap-1.5 max-w-full rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary"
            >
              <span className="min-w-0 whitespace-nowrap truncate" title={`${st.name} · پایه ${st.grade ?? ''} ${st.field ?? ''}`}>
                {st.name}
                {st.grade ? (
                  <span className="text-slate-500 font-normal">
                    {' '}
                    · {toPersianDigits(String(st.grade))}
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeStudent(st.id)}
                aria-label={`حذف ${st.name}`}
                className="shrink-0 p-0.5 rounded hover:bg-primary/15 text-primary/80 hover:text-primary cursor-pointer disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Searchable combobox input */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          disabled={disabled}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            if (e.key === 'Enter' && open && filteredOptions.length > 0) {
              e.preventDefault();
              addStudent(filteredOptions[0].id);
            }
          }}
          placeholder="انتخاب یا جستجوی دانش‌آموز..."
          className="w-full pr-9 pl-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-colors"
        />

        {open && !disabled && (
          <ul
            role="listbox"
            className="absolute z-30 mt-1 w-full max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-slate-400 text-center">
                دانش‌آموزی با این مشخصات یافت نشد
              </li>
            ) : (
              filteredOptions.map((st) => (
                <li key={st.id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onClick={() => addStudent(st.id)}
                    className="w-full px-3 py-2 text-right text-xs flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="font-medium text-slate-800 truncate">{st.name}</span>
                    <span className="shrink-0 text-[11px] text-slate-500 whitespace-nowrap">
                      {st.grade ? `پایه ${toPersianDigits(String(st.grade))}` : ''}
                      {st.field ? ` ${st.field}` : ''}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      {/* Non-blocking fuzzy suggestion chips */}
      {suggestions.length > 0 && !disabled && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
          <span>پیشنهاد از روی نام شلف:</span>
          {suggestions.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => addStudent(st.id)}
              className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{st.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
