import React from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'neutral-subtle'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'danger-solid'
  | 'info'
  | 'rose'
  | 'purple';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  strike?: boolean;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  'neutral-subtle': 'bg-slate-50 text-slate-700 border-slate-200',
  primary: 'bg-primary-100 text-primary-800 border-primary-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  'danger-solid': 'bg-red-600 text-white border-red-700 font-extrabold',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 rounded-lg text-[11px] font-bold',
  md: 'px-2.5 py-0.5 rounded-lg text-xs font-semibold',
};

/**
 * Shared inline status badge matching the repeated Famo status pill pattern.
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'sm',
  strike = false,
  className = '',
  children,
  ...rest
}) => {
  return (
    <span
      className={`inline-flex items-center border ${SIZE_CLASSES[size]} ${
        VARIANT_CLASSES[variant]
      } ${strike ? 'line-through' : ''} ${className}`.trim()}
      {...rest}
    >
      {children}
    </span>
  );
};
