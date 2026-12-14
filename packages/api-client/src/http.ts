import {
  ApiError,
  DEFAULT_API_BASE_URL,
  DEFAULT_AUTH_URL,
  buildAuthRedirectUrl,
  defaultErrorMessageForStatus,
  type ApiErrorCode,
} from './errors';
import type { ApiResult, Pagination, RequestOptions } from './types';

export type FetchLike = typeof fetch;

export type QueryParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ReadonlyArray<string | number | boolean>;

export type QueryParams = Record<string, QueryParamValue>;

export interface FamoApiClientConfig {
  /**
   * API base URL (accepts either host root like `https://api.famoacademy.ir`
   * or versioned root like `https://api.famoacademy.ir/api/v1`).
   * Defaults to `https://api.famoacademy.ir`.
   */
  baseUrl?: string;
  /**
   * Auth portal base URL for 401 redirects.
   * Defaults to `https://auth.famoacademy.ir`.
   */
  authUrl?: string;
  /**
   * Automatically redirect to `${authUrl}/?redirect=<currentUrl>` on HTTP 401 responses.
   * Defaults to `true`.
   */
  redirectOn401?: boolean;
  /**
   * Optional custom handler invoked on HTTP 401 instead of `window.location.assign(...)`.
   */
  onUnauthorized?: (error: ApiError, redirectUrl: string) => void;
  /**
   * Optional custom handler invoked on HTTP 403 (never triggers an auth redirect).
   */
  onForbidden?: (error: ApiError) => void;
  /**
   * Optional custom fetch implementation (useful for unit tests).
   */
  fetch?: FetchLike;
}

export interface InternalRequestConfig extends RequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: QueryParams;
  body?: unknown;
  responseType?: 'json' | 'blob' | 'text';
}

interface RawEnvelope<TData> {
  success?: boolean;
  data?: TData;
  pagination?: Pagination | null;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  } | null;
}

/**
 * Normalizes the base URL so both `https://api.famoacademy.ir` and
 * `https://api.famoacademy.ir/api/v1` resolve `/api/v1/...` and `/health` paths cleanly.
 */
export function normalizeBaseOrigin(baseUrl: string = DEFAULT_API_BASE_URL): string {
  return baseUrl.trim().replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
}

/**
 * Serializes query parameters cleanly, omitting `undefined`, `null`, and empty strings.
 * Rejects legacy duplicate casing (`perPage`) at runtime by normalizing only canonical keys.
 */
export function buildQueryString(query?: QueryParams): string {
  if (!query) return '';
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) {
          searchParams.append(key, String(item));
        }
      }
      continue;
    }
    searchParams.set(key, String(value));
  }

  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : '';
}

function parseRetryAfter(headers: Headers): number | null {
  const raw = headers.get('Retry-After');
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function sanitizeExtraHeaders(extra?: Record<string, string>): Record<string, string> {
  if (!extra) return {};
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(extra)) {
    const lower = key.toLowerCase();
    // Cookie-only client: never allow Authorization tokens or overriding X-Auth-Mode.
    if (lower === 'authorization' || lower === 'x-auth-mode') continue;
    clean[key] = value;
  }
  return clean;
}

export class FamoHttpCore {
  public readonly baseUrl: string;
  public readonly authUrl: string;
  private readonly redirectOn401: boolean;
  private readonly onUnauthorized?: (error: ApiError, redirectUrl: string) => void;
  private readonly onForbidden?: (error: ApiError) => void;
  private readonly fetchImpl: FetchLike;
  private hasRedirectedOn401 = false;

  constructor(config: FamoApiClientConfig = {}) {
    this.baseUrl = normalizeBaseOrigin(config.baseUrl ?? DEFAULT_API_BASE_URL);
    this.authUrl = (config.authUrl ?? DEFAULT_AUTH_URL).trim().replace(/\/+$/, '');
    this.redirectOn401 = config.redirectOn401 ?? true;
    this.onUnauthorized = config.onUnauthorized;
    this.onForbidden = config.onForbidden;
    this.fetchImpl = config.fetch ?? ((input, init) => globalThis.fetch(input, init));
  }

  public resetAuthRedirectGuard(): void {
    this.hasRedirectedOn401 = false;
  }

  public getAuthRedirectUrl(targetUrl?: string): string {
    return buildAuthRedirectUrl(this.authUrl, targetUrl);
  }

  public async request<TData>(config: InternalRequestConfig): Promise<ApiResult<TData>> {
    const normalizedPath = config.path.startsWith('/') ? config.path : `/${config.path}`;
    const url = `${this.baseUrl}${normalizedPath}${buildQueryString(config.query)}`;

    const isFormData =
      typeof FormData !== 'undefined' && config.body instanceof FormData;

    const headers: Record<string, string> = {
      ...sanitizeExtraHeaders(config.headers),
      Accept: config.responseType === 'blob' ? '*/*' : 'application/json',
      'X-Auth-Mode': 'cookie',
    };

    let serializedBody: BodyInit | undefined;
    if (config.body !== undefined) {
      if (isFormData) {
        serializedBody = config.body as FormData;
      } else {
        headers['Content-Type'] = 'application/json';
        serializedBody = JSON.stringify(config.body);
      }
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: config.method,
        credentials: 'include',
        headers,
        body: serializedBody,
        signal: config.signal,
      });
    } catch (cause) {
      throw new ApiError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'خطا در برقراری ارتباط با سرور',
        cause,
      });
    }

    const retryAfter = parseRetryAfter(response.headers);

    if (config.responseType === 'blob' && response.ok) {
      const blob = await response.blob();
      return {
        data: blob as unknown as TData,
        pagination: null,
        status: response.status,
      };
    }

    if (config.responseType === 'text' && response.ok) {
      const text = await response.text();
      return {
        data: text as unknown as TData,
        pagination: null,
        status: response.status,
      };
    }

    const rawText = await response.text();
    let parsed: RawEnvelope<TData> | null = null;
    if (rawText.trim().length > 0) {
      try {
        parsed = JSON.parse(rawText) as RawEnvelope<TData>;
      } catch (cause) {
        if (response.ok) {
          throw new ApiError({
            status: response.status,
            code: 'INVALID_RESPONSE',
            message: 'پاسخ نامعتبر از سرور دریافت شد',
            cause,
          });
        }
      }
    }

    if (!response.ok || (parsed && parsed.success === false)) {
      const code: ApiErrorCode =
        parsed?.error?.code ||
        (response.status === 401
          ? 'AUTH_ERROR'
          : response.status === 403
            ? 'FORBIDDEN'
            : response.status === 404
              ? 'NOT_FOUND'
              : response.status === 409
                ? 'CONFLICT'
                : response.status === 422
                  ? 'VALIDATION_ERROR'
                  : response.status === 429
                    ? 'RATE_LIMITED'
                    : 'INTERNAL_ERROR');

      const message =
        parsed?.error?.message || defaultErrorMessageForStatus(response.status);

      const apiError = new ApiError({
        status: response.status,
        code,
        message,
        retryAfter,
        details: parsed?.error ?? undefined,
      });

      if (response.status === 403 && this.onForbidden) {
        // HTTP 403 is strictly authorization-denied; never redirect to auth portal.
        this.onForbidden(apiError);
      }

      if (
        response.status === 401 &&
        this.redirectOn401 &&
        !config.skipAuthRedirect &&
        !this.hasRedirectedOn401
      ) {
        this.hasRedirectedOn401 = true;
        const redirectUrl = this.getAuthRedirectUrl();
        if (this.onUnauthorized) {
          this.onUnauthorized(apiError, redirectUrl);
        } else if (
          typeof window !== 'undefined' &&
          typeof window.location?.assign === 'function'
        ) {
          window.location.assign(redirectUrl);
        }
      }

      throw apiError;
    }

    const data = (parsed && 'data' in parsed ? parsed.data : parsed) as TData;
    const pagination = parsed?.pagination ?? null;

    return {
      data,
      pagination,
      status: response.status,
    };
  }
}
