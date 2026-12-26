import React, { useEffect, useState } from 'react';
import {
  getTodayJalali,
  getTodayGregorianIso,
  getJalaliMonths,
  jalaliMonthDays,
  toJalali,
  jalaliToGregorianIso,
  toPersianDigits,
} from '../lib/jalali';
import { Calendar, X } from 'lucide-react';

export interface JalaliDatePickerProps {
  value?: string | null; // Gregorian YYYY-MM-DD
  onChange: (gregorianIso: string) => void;
  className?: string;
  id?: string;
  disabled?: boolean;
  /** When true and `value` is empty, automatically registers today's Gregorian ISO via onChange */
  defaultToToday?: boolean;
  /** Enables optional-date mode: shows unselected state when empty and a clear button when set */
  clearable?: boolean;
  placeholder?: string;
  hasError?: boolean;
}

export const JalaliDatePicker: React.FC<JalaliDatePickerProps> = ({
  value,
  onChange,
  className = '',
  id,
  disabled = false,
  defaultToToday = false,
  clearable = false,
  placeholder = 'انتخاب نشده',
  hasError = false,
}) => {
  const [todayJy, todayJm, todayJd] = getTodayJalali();

  const hasValue = Boolean(value && String(value).trim() !== '');

  const parseGregorianToJalali = (gIso?: string | null): [number, number, number] => {
    if (!gIso) return [todayJy, todayJm, todayJd];
    const clean = gIso.split(' ')[0].split('T')[0];
    const parts = clean.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return toJalali(parts[0], parts[1], parts[2]);
    }
    return [todayJy, todayJm, todayJd];
  };

  const [initialJy, initialJm, initialJd] = parseGregorianToJalali(value);
  const [jy, setJy] = useState<number>(initialJy);
  const [jm, setJm] = useState<number>(initialJm);
  const [jd, setJd] = useState<number>(initialJd);

  useEffect(() => {
    if (defaultToToday && !hasValue && !disabled) {
      onChange(getTodayGregorianIso());
    }
  }, [defaultToToday, hasValue, disabled, onChange]);

  useEffect(() => {
    if (value) {
      const [newJy, newJm, newJd] = parseGregorianToJalali(value);
      setJy(newJy);
      setJm(newJm);
      setJd(newJd);
    }
  }, [value]);

  const months = getJalaliMonths();
  const maxDays = jalaliMonthDays(jm, jy);

  useEffect(() => {
    if (jd > maxDays) {
      setJd(maxDays);
    }
  }, [jm, jy, maxDays, jd]);

  const handleDateChange = (newJy: number, newJm: number, newJd: number) => {
    const safeDay = Math.min(newJd, jalaliMonthDays(newJm, newJy));
    setJy(newJy);
    setJm(newJm);
    setJd(safeDay);
    const gIso = jalaliToGregorianIso(newJy, newJm, safeDay);
    onChange(gIso);
  };

  const handlePickToday = () => {
    const [ty, tm, td] = getTodayJalali();
    handleDateChange(ty, tm, td);
  };

  const handleClear = () => {
    onChange('');
  };

  const yearOptions = [
    todayJy - 3,
    todayJy - 2,
    todayJy - 1,
    todayJy,
    todayJy + 1,
    todayJy + 2,
    todayJy + 3,
  ];
  if (!yearOptions.includes(jy)) {
    yearOptions.push(jy);
    yearOptions.sort((a, b) => a - b);
  }

  const dayOptions = Array.from({ length: maxDays }, (_, i) => i + 1);
  const isUnselectedOptional = clearable && !hasValue;

  const selectBorderClass = hasError
    ? 'border-red-500 bg-red-50/40 focus:border-red-600'
    : 'border-slate-200 bg-white focus:border-primary';

  return (
    <div id={id} className={`inline-flex flex-wrap items-center gap-1.5 w-fit max-w-full min-w-0 ${className}`}>
      <div className="inline-flex flex-wrap items-center gap-1.5 min-w-0">
        {/* Year Select */}
        <select
          aria-label="سال شمسی"
          disabled={disabled}
          value={isUnselectedOptional ? '' : jy}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (!val) return;
            handleDateChange(val, isUnselectedOptional ? todayJm : jm, isUnselectedOptional ? todayJd : jd);
          }}
          className={`px-2 py-2 border-2 rounded-xl text-xs text-slate-700 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 tabular-nums cursor-pointer min-w-0 ${selectBorderClass}`}
        >
          {isUnselectedOptional && <option value="">سال</option>}
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {toPersianDigits(y)}
            </option>
          ))}
        </select>

        {/* Month Select */}
        <select
          aria-label="ماه شمسی"
          disabled={disabled}
          value={isUnselectedOptional ? '' : jm}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (!val) return;
            handleDateChange(isUnselectedOptional ? todayJy : jy, val, isUnselectedOptional ? todayJd : jd);
          }}
          className={`px-2 py-2 border-2 rounded-xl text-xs text-slate-700 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 cursor-pointer min-w-0 ${selectBorderClass}`}
        >
          {isUnselectedOptional && <option value="">ماه</option>}
          {months.map((mName, idx) => {
            const mNum = idx + 1;
            return (
              <option key={mNum} value={mNum}>
                {mName}
              </option>
            );
          })}
        </select>

        {/* Day Select */}
        <select
          aria-label="روز شمسی"
          disabled={disabled}
          value={isUnselectedOptional ? '' : jd}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (!val) return;
            handleDateChange(isUnselectedOptional ? todayJy : jy, isUnselectedOptional ? todayJm : jm, val);
          }}
          className={`px-2 py-2 border-2 rounded-xl text-xs text-slate-700 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-50 tabular-nums cursor-pointer min-w-0 ${selectBorderClass}`}
        >
          {isUnselectedOptional && <option value="">روز</option>}
          {dayOptions.map((d) => (
            <option key={d} value={d}>
              {toPersianDigits(d)}
            </option>
          ))}
        </select>
      </div>

      {isUnselectedOptional ? (
        <button
          type="button"
          disabled={disabled}
          onClick={handlePickToday}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium shrink-0 border border-slate-200/80 transition-colors cursor-pointer disabled:opacity-50"
          title="ثبت تاریخ امروز"
        >
          <Calendar className="w-3.5 h-3.5 text-primary" />
          <span>{placeholder} · امروز</span>
        </button>
      ) : (
        <div className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-medium tabular-nums shrink-0 border border-slate-200/80">
          <Calendar className="w-3.5 h-3.5 text-primary" />
          <span>{toPersianDigits(`${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`)}</span>
          {clearable && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="پاک کردن تاریخ"
              title="پاک کردن تاریخ"
              className="mr-0.5 p-0.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
