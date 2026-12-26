import React from 'react';
import { JalaliDatePicker } from '@famo/ui';

export interface DatePickerProps {
  value?: string | null; // ISO 8601 Gregorian string (YYYY-MM-DD)
  onChange: (isoString: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  required?: boolean;
}

/**
 * @deprecated Prefer importing `JalaliDatePicker` directly from `@famo/ui`.
 * Previously wrapped `react-datepicker` (Gregorian calendar) with a Jalali placeholder;
 * now delegates to `@famo/ui`'s real `JalaliDatePicker` and always emits Gregorian `YYYY-MM-DD`.
 */
export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  placeholder = 'انتخاب تاریخ (۱۴۰۵/۰۸/۲۷)',
  className = '',
  disabled = false,
  id,
  required = false,
}) => {
  return (
    <JalaliDatePicker
      id={id}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={className}
      disabled={disabled}
      clearable={!required}
    />
  );
};
