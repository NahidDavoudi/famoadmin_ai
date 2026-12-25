import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  getJalaliMonths,
  jalaliMonthDays,
  jalaliToGregorianIso,
  toGregorian,
  toJalali,
  toPersianDigits,
} from '@famo/ui';

export interface JalaliWeekCalendarModalProps {
  isOpen: boolean;
  /** Currently selected week's start or active day (Gregorian YYYY-MM-DD) */
  selectedIso: string;
  /** Highlighted start & end of the current Saturday–Friday week */
  weekStartIso: string;
  weekEndIso: string;
  todayIso: string;
  onSelectDate: (gregorianIso: string) => void;
  onClose: () => void;
}

const WEEKDAY_LETTERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

function parseIsoToJalali(iso: string): [number, number, number] {
  const clean = iso.split('T')[0].split(' ')[0];
  const parts = clean.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return toJalali(parts[0], parts[1], parts[2]);
  }
  const now = new Date();
  return toJalali(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
}

/**
 * Pure TypeScript Jalali monthly calendar modal for jumping directly to any week.
 * Uses only `@famo/ui` Jalali conversion utilities — no external calendar deps.
 */
export const JalaliWeekCalendarModal: React.FC<JalaliWeekCalendarModalProps> = ({
  isOpen,
  selectedIso,
  weekStartIso,
  weekEndIso,
  todayIso,
  onSelectDate,
  onClose,
}) => {
  const months = useMemo(() => getJalaliMonths(), []);
  const [viewYear, setViewYear] = useState<number>(() => parseIsoToJalali(selectedIso)[0]);
  const [viewMonth, setViewMonth] = useState<number>(() => parseIsoToJalali(selectedIso)[1]);

  useEffect(() => {
    if (!isOpen) return;
    const [jy, jm] = parseIsoToJalali(selectedIso);
    setViewYear(jy);
    setViewMonth(jm);
  }, [isOpen, selectedIso]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const calendarCells = useMemo(() => {
    const daysInMonth = jalaliMonthDays(viewMonth, viewYear);
    const [gy, gm, gd] = toGregorian(viewYear, viewMonth, 1);
    const firstDayUtc = new Date(Date.UTC(gy, gm - 1, gd));
    // 0 = Saturday, 1 = Sunday, ..., 6 = Friday
    const startOffset = (firstDayUtc.getUTCDay() + 1) % 7;

    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: jalaliToGregorianIso(viewYear, viewMonth, d),
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="انتخاب هفته از تقویم شمسی"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
    >
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-0">
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="ماه قبل"
              title="ماه قبل"
              className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-slate-600 hover:bg-white hover:text-primary transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold text-slate-800 whitespace-nowrap px-1 tabular-nums">
              {months[viewMonth - 1]} {toPersianDigits(viewYear)}
            </h3>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="ماه بعد"
              title="ماه بعد"
              className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-slate-600 hover:bg-white hover:text-primary transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تقویم"
            title="بستن"
            className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-slate-500 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="p-3">
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAY_LETTERS.map((letter) => (
              <div
                key={letter}
                className="text-center text-[11px] font-bold text-slate-400 py-1"
              >
                {letter}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="min-h-[44px]" />;
              }
              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;
              const isInCurrentWeek =
                cell.iso >= weekStartIso && cell.iso <= weekEndIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => onSelectDate(cell.iso)}
                  aria-label={`${toPersianDigits(cell.day)} ${months[viewMonth - 1]} ${toPersianDigits(viewYear)}`}
                  aria-pressed={isSelected}
                  className={`relative min-h-[44px] rounded-xl text-sm font-bold tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-primary text-white shadow-xs'
                      : isInCurrentWeek
                      ? 'bg-slate-200/80 text-slate-900 hover:bg-slate-300/80'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{toPersianDigits(cell.day)}</span>
                  {isToday && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        isSelected ? 'bg-white' : 'bg-primary'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-3 pb-3 pt-1 flex items-center gap-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => onSelectDate(todayIso)}
            className="flex-1 min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
          >
            رفتن به هفته امروز
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};
