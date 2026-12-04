import React, { useEffect, useState } from 'react';
import { FieldError, getFieldClass } from './FormControls';
import { formatMoneyInputDisplay, parseMoneyInput } from '../lib/money';

export interface MoneyInputProps {
  id?: string;
  name?: string;
  label?: string;
  required?: boolean;
  value: number | null;
  onChange: (value: number | null) => void;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  showUnit?: boolean;
  allowZero?: boolean;
}

export const MoneyInput: React.FC<MoneyInputProps> = ({
  id,
  name,
  label,
  required = false,
  value,
  onChange,
  error,
  placeholder = 'مثلاً ۱٬۵۰۰٬۰۰۰',
  disabled = false,
  className = '',
  inputClassName = '',
  ariaLabel,
  showUnit = true,
  allowZero = true,
}) => {
  const [text, setText] = useState<string>(() => formatMoneyInputDisplay(value));

  // Keep formatted display synced when controlled numeric value changes externally
  useEffect(() => {
    const parsedLocal = parseMoneyInput(text);
    if (value === null) {
      if (text !== '') setText('');
      return;
    }
    if (parsedLocal !== value) {
      setText(formatMoneyInputDisplay(value));
    }
  }, [value, text]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw.trim() === '') {
      setText('');
      onChange(null);
      return;
    }

    const parsed = parseMoneyInput(raw);
    if (parsed === null) {
      // Ignore invalid non-numeric keystrokes without breaking cursor/value
      return;
    }
    if (!allowZero && parsed === 0) {
      setText(formatMoneyInputDisplay(0));
      onChange(0);
      return;
    }

    setText(formatMoneyInputDisplay(parsed));
    onChange(parsed);
  };

  const errorId = id && error ? `${id}-error` : undefined;

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-bold text-slate-700 mb-1.5"
        >
          {label}
          {required && <span className="text-red-500 mr-0.5">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          dir="ltr"
          disabled={disabled}
          aria-label={ariaLabel || label || 'مبلغ به تومان'}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId}
          value={text}
          onChange={handleChange}
          placeholder={placeholder}
          className={getFieldClass(
            Boolean(error),
            `text-left tabular-nums font-bold ${showUnit ? 'pl-14' : ''} ${inputClassName}`
          )}
        />
        {showUnit && (
          <span
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 select-none"
            aria-hidden="true"
          >
            تومان
          </span>
        )}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
};
