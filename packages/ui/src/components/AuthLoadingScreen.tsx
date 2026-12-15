import React from 'react';
import { LogIn } from 'lucide-react';
import { ActionButton } from './FormControls';

export interface AuthLoadingScreenProps {
  /** Optional subtle label below the spinner (omitted during pure loading if undesired). */
  message?: string;
  /** Optional login redirect URL displayed only when auth check fails on non-production hosts. */
  loginUrl?: string | null;
}

const LOADER_BARS = [
  'bar1',
  'bar2',
  'bar3',
  'bar4',
  'bar5',
  'bar6',
  'bar7',
  'bar8',
  'bar9',
  'bar10',
  'bar11',
  'bar12',
] as const;

/**
 * Full-screen authentication gate loader shown before user identity is confirmed.
 * Prevents the panel shell, sidebar, or dashboard skeleton from flashing to unauthenticated visitors.
 */
export const AuthLoadingScreen: React.FC<AuthLoadingScreenProps> = ({
  message,
  loginUrl,
}) => {
  return (
    <div
      className="min-h-screen w-full bg-slate-50 flex flex-col items-center justify-center p-6"
      role="status"
      aria-live="polite"
      aria-label="در حال بررسی احراز هویت"
    >
      <div className="flex flex-col items-center gap-5">
        <div className="famo-auth-loader" aria-hidden="true">
          {LOADER_BARS.map((barClass) => (
            <div key={barClass} className={`famo-auth-loader-bar ${barClass}`} />
          ))}
        </div>

        {message && (
          <p className="text-sm font-medium text-slate-500 text-center">{message}</p>
        )}

        {loginUrl && (
          <ActionButton
            type="button"
            variant="primary"
            icon={<LogIn className="w-4 h-4" aria-hidden="true" />}
            onClick={() => {
              window.location.href = loginUrl;
            }}
            className="mt-1 px-5 py-2.5"
          >
            ورود به حساب کاربری
          </ActionButton>
        )}
      </div>
    </div>
  );
};
