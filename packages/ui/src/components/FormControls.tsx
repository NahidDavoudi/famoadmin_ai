import React, { useEffect, useRef, useState } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';

export type ActionButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'emerald'
  | 'success'
  | 'warning'
  | 'ghost'
  | 'outline';

export type ActionButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onClick'> {
  loading?: boolean;
  loadingText?: string;
  icon?: React.ReactNode;
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  fullWidth?: boolean;
  /** Optional click cooldown (ms) to guard against accidental rapid double clicks */
  cooldownMs?: number;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
  children?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary:
    'bg-primary text-white hover:bg-primary-dark active:bg-primary-900 shadow-xs',
  secondary:
    'bg-slate-100 text-slate-700 hover:bg-slate-200 active:bg-slate-300/70',
  danger:
    'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 shadow-xs',
  emerald:
    'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 shadow-xs',
  success:
    'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 shadow-xs',
  warning:
    'bg-amber-500 text-white hover:bg-amber-600 active:bg-amber-700 shadow-xs',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 active:bg-slate-200/70',
  outline:
    'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 active:bg-slate-100 shadow-2xs',
};

const SIZE_CLASSES: Record<ActionButtonSize, string> = {
  xs: 'px-2.5 py-1 text-[11px] rounded-lg gap-1',
  sm: 'px-3 py-1.5 text-xs rounded-xl gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-5 py-3 text-sm rounded-xl gap-2',
};

/**
 * Shared action button with built-in loading spinner, async double-click guard,
 * optional click cooldown, and unified Famo styling.
 */
export const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  (
    {
      loading = false,
      loadingText,
      icon,
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      cooldownMs = 0,
      disabled,
      className = '',
      type = 'button',
      onClick,
      children,
      ...rest
    },
    ref
  ) => {
    const [internalLoading, setInternalLoading] = useState(false);
    const [inCooldown, setInCooldown] = useState(false);
    const mountedRef = useRef(true);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        if (timerRef.current) clearTimeout(timerRef.current);
      };
    }, []);

    const isLoading = Boolean(loading || internalLoading);
    const isDisabled = Boolean(disabled || isLoading || inCooldown);

    const handleClick: React.MouseEventHandler<HTMLButtonElement> = (e) => {
      if (isDisabled) {
        e.preventDefault();
        return;
      }
      if (!onClick) return;
      const result = onClick(e);
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        setInternalLoading(true);
        Promise.resolve(result).finally(() => {
          if (mountedRef.current) setInternalLoading(false);
        });
      } else if (cooldownMs > 0) {
        setInCooldown(true);
        timerRef.current = setTimeout(() => {
          if (mountedRef.current) setInCooldown(false);
        }, cooldownMs);
      }
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        onClick={handleClick}
        className={`inline-flex items-center justify-center font-semibold transition-all select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1 disabled:opacity-55 disabled:cursor-not-allowed ${
          VARIANT_CLASSES[variant]
        } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
        {...rest}
      >
        {isLoading ? (
          <Loader2
            className={
              size === 'xs' ? 'w-3 h-3 animate-spin shrink-0' : 'w-4 h-4 animate-spin shrink-0'
            }
            aria-hidden="true"
          />
        ) : (
          icon && <span className="shrink-0 flex items-center">{icon}</span>
        )}
        {children !== undefined && children !== null && (
          <span>{isLoading && loadingText ? loadingText : children}</span>
        )}
      </button>
    );
  }
);

ActionButton.displayName = 'ActionButton';

export interface FieldErrorProps {
  message?: string | null;
  id?: string;
  className?: string;
}

/**
 * Inline validation error message displayed right underneath form inputs.
 */
export const FieldError: React.FC<FieldErrorProps> = ({
  message,
  id,
  className = '',
}) => {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={`mt-1.5 flex items-center gap-1 text-xs font-medium text-red-600 leading-relaxed ${className}`}
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
};

/**
 * Returns consistent input/select/textarea Tailwind classes with clear invalid
 * state (red border + soft tint) when `hasError` is true.
 */
export function getFieldClass(
  hasError?: boolean,
  extraClasses = ''
): string {
  const base =
    'w-full px-3.5 py-2.5 border-2 rounded-xl text-sm transition-colors focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';
  const state = hasError
    ? 'border-red-500 bg-red-50/40 text-slate-900 focus:border-red-600 focus:ring-2 focus:ring-red-200/70 input-error-shake'
    : 'border-slate-200 bg-white text-slate-800 focus:border-primary focus:ring-2 focus:ring-primary/15';
  return `${base} ${state} ${extraClasses}`.trim();
}
