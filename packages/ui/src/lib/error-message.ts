const PERSIAN_CHAR_RE = /[\u0600-\u06FF]/;
const TECHNICAL_NOISE_RE =
  /SQLSTATE|SyntaxError|TypeError|ReferenceError|Failed to fetch|NetworkError|ECONN|ETIMEDOUT|Internal Server Error|Unhandled|Stack|Exception|HTTP\s*\d{3}|<\?php|\bat\s+\S+:\d+/i;

/**
 * Converts raw exceptions or backend errors into honest, user-friendly Persian
 * messages without leaking internal stack traces, SQL, or technical jargon.
 */
export function getFriendlyErrorMessage(
  err: unknown,
  fallback = 'خطا در برقراری ارتباط با سرور؛ لطفاً دوباره تلاش کنید'
): string {
  const errObj = err as { status?: number; message?: unknown; code?: string | null } | null;
  const status = typeof errObj?.status === 'number' ? errObj.status : undefined;
  const rawMessage =
    typeof err === 'string'
      ? err.trim()
      : typeof errObj?.message === 'string'
        ? errObj.message.trim()
        : '';

  if (status === 401) {
    return 'نشست کاربری شما منقضی شده است؛ لطفاً دوباره وارد شوید';
  }
  if (status === 403) {
    return 'شما مجوز انجام این عملیات را ندارید';
  }
  if (status === 429) {
    return 'تعداد درخواست‌ها زیاد است؛ لطفاً چند لحظه بعد دوباره تلاش کنید';
  }

  if (rawMessage && PERSIAN_CHAR_RE.test(rawMessage) && !TECHNICAL_NOISE_RE.test(rawMessage)) {
    return rawMessage;
  }

  if (status === 404) {
    return 'مورد درخواستی یافت نشد';
  }
  if (status === 409) {
    return 'تداخل در اطلاعات رخ داده است؛ لطفاً صفحه را به‌روزرسانی کنید';
  }
  if (status === 422) {
    return 'اطلاعات واردشده معتبر نیست؛ لطفاً فیلدها را بررسی کنید';
  }
  if (typeof status === 'number' && status >= 500) {
    return 'خطای سرور رخ داد؛ لطفاً کمی بعد دوباره تلاش کنید';
  }
  if (status === 0 || /Failed to fetch|NetworkError|Load failed/i.test(rawMessage)) {
    return 'ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کنید';
  }

  return fallback;
}
