export const DEFAULT_API_BASE_URL = 'https://api.famoacademy.ir';
export const DEFAULT_AUTH_URL = 'https://auth.famoacademy.ir';

export type ApiErrorCode =
  | 'AUTH_ERROR'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'ALREADY_SUBSCRIBED'
  | 'ALREADY_REVERSED'
  | 'DUPLICATE_PHONE'
  | 'DUPLICATE_TESTIMONIAL'
  | 'TUITION_MANAGED_BY_TERMS'
  | 'AMOUNT_BELOW_PAID'
  | 'OVERPAYMENT'
  | 'TERM_CANCELLED'
  | 'CONSENT_REQUIRED'
  | 'INVALID_PASSWORD'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'
  | (string & {});

export interface ApiErrorOptions {
  status: number;
  code: ApiErrorCode;
  message: string;
  retryAfter?: number | null;
  details?: unknown;
  cause?: unknown;
}

/**
 * Typed error thrown for all non-2xx API responses, envelope errors (`success: false`),
 * and network/parse failures in `@famo/api-client`.
 */
export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly retryAfter: number | null;
  public readonly details?: unknown;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.retryAfter = options.retryAfter ?? null;
    this.details = options.details;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }

  public get isUnauthorized(): boolean {
    return this.status === 401;
  }

  public get isForbidden(): boolean {
    return this.status === 403;
  }

  public get isNotFound(): boolean {
    return this.status === 404;
  }

  public get isConflict(): boolean {
    return this.status === 409;
  }

  public get isValidationError(): boolean {
    return this.status === 422 || this.code === 'VALIDATION_ERROR';
  }

  public get isRateLimited(): boolean {
    return this.status === 429 || this.code === 'RATE_LIMITED';
  }

  public get isNetworkError(): boolean {
    return this.status === 0 && this.code === 'NETWORK_ERROR';
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function buildAuthRedirectUrl(
  authUrl: string = DEFAULT_AUTH_URL,
  targetUrl?: string,
): string {
  const cleanAuthUrl = authUrl.replace(/\/+$/, '');
  const redirectTarget =
    targetUrl ?? (typeof window !== 'undefined' ? window.location.href : '');
  if (!redirectTarget) {
    return `${cleanAuthUrl}/`;
  }
  return `${cleanAuthUrl}/?redirect=${encodeURIComponent(redirectTarget)}`;
}

export function defaultErrorMessageForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'درخواست ارسالی نامعتبر است';
    case 401:
      return 'نشست کاربری معتبر نیست یا منقضی شده است';
    case 403:
      return 'شما مجوز دسترسی به این بخش را ندارید';
    case 404:
      return 'مورد درخواستی یافت نشد';
    case 409:
      return 'تداخل در ثبت یا تغییر اطلاعات رخ داده است';
    case 422:
      return 'اطلاعات واردشده معتبر نیست';
    case 429:
      return 'تعداد درخواست‌ها بیش از حد مجاز است؛ لطفاً کمی بعد تلاش کنید';
    case 503:
      return 'سرویس موقتاً در دسترس نیست';
    default:
      return status >= 500 ? 'خطای داخلی سرور رخ داد' : 'خطا در برقراری ارتباط با سرور';
  }
}
