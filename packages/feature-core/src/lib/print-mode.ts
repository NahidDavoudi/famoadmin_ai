export type ScopedPrintMode =
  | 'report-card'
  | 'weekly-ranking'
  | 'tuition-receipt'
  | 'tuition-statement';

export type PrintOrientation = 'portrait' | 'landscape';

const ALL_PRINT_MODE_CLASSES = [
  'print-mode-report-card',
  'print-mode-weekly-ranking',
  'print-mode-tuition-receipt',
  'print-mode-tuition-statement',
  'print-orientation-landscape',
] as const;

export function clearScopedPrintClasses(): void {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.classList.remove(...ALL_PRINT_MODE_CLASSES);
}

/**
 * Applies a scoped print mode class to `document.body`, invokes `window.print()`,
 * and cleans up on `afterprint` so different printable modules (exam report card,
 * weekly ranking, tuition receipt, tuition statement) never clash.
 */
export function triggerScopedPrint(
  mode: ScopedPrintMode,
  orientation: PrintOrientation = 'portrait'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  clearScopedPrintClasses();
  document.body.classList.add(`print-mode-${mode}`);
  if (orientation === 'landscape') {
    document.body.classList.add('print-orientation-landscape');
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearScopedPrintClasses();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  // Allow React paint flush before invoking native print dialog
  requestAnimationFrame(() => {
    setTimeout(() => {
      try {
        window.print();
      } finally {
        // Fallback cleanup in environments where afterprint does not fire
        setTimeout(cleanup, 1000);
      }
    }, 60);
  });
}
