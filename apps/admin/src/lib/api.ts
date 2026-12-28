import type {
  Student,
  Course,
  Instructor,
  Supporter,
  PublicSupporter,
  BlogCategory,
  ExamDateSummary,
  ExamStudentSummary,
  ExamDetailsResponse,
  ExamListItem,
  GetStudentsQuery,
  GetExamsListQuery,
  GetExamStudentsQuery,
  GetBlogPostsQuery,
  SortOrder,
  UpdateExamResultRequest,
  ExamFile,
  BlogPost,
  ReportDayStat,
  DashboardStats,
  AcademicField,
  SubjectResult,
  AppointmentSmsPreviewData,
  AppointmentSmsPreviewItem,
  AppointmentSmsPreviewSummary,
  PostAppointmentSmsSendRequest,
  AppointmentSmsSendData,
  AppointmentSmsSendResultItem,
  GetAppointmentSmsLogQuery,
  AppointmentSmsLogItem,
  GetAppointmentsListQuery,
  AppointmentRecord,
  UpsertAppointmentRequest,
  AppointmentStatus,
  ParentContactRecord,
  CreateParentContactRequest,
  UpdateParentContactRequest,
  AttendanceDay,
  AttendanceEntry,
  UpsertAttendanceEntryRequest,
  PatchAttendanceTimeRequest,
  CreateAttendanceGuestRequest,
  TutoringClassroom,
  TutoringStatus,
  TutoringSession,
  TutoringBoardClass,
  TeacherTutoringStatus,
  Subscription,
  SubscriptionListQuery,
  SubscriptionCreateRequest,
  SubscriptionUpdateRequest,
  SubscriptionStatusUpdateRequest,
  SupportAssignment,
  AssignmentStudentRow,
  AssignmentStudentsQuery,
  AssignStudentRequest,
  AssignmentHistoryEntry,
  AssignmentInitialFillRequest,
  AssignmentInitialFillReport,
  AdmissionRecord,
  AdmissionStatus,
  AdmissionUpsertInput,
  GetAdmissionsQuery,
  TestimonialRecord,
  TestimonialCreateInput,
  TestimonialUpdateInput,
  TestimonialModerateInput,
  TestimonialBulkRejectInput,
  GetTestimonialsQuery,
  LernitoShelf,
  GetLernitoShelvesQuery,
  ExamSession,
  ExamSessionTopicUpdateItem,
  CurriculumNode,
  CurriculumAutocompleteQuery,
  ExamEntrySubmitSubject,
  TuitionTerm,
  TuitionPayment,
  TuitionTermDetails,
  TuitionTermSuggestion,
  GetTuitionTermSuggestionsQuery,
  TuitionBulkCreateTermItem,
  TuitionBulkCreateResult,
  GetTuitionTermsQuery,
  UpdateTuitionTermRequest,
  CreateTuitionPaymentRequest,
  ReverseTuitionPaymentRequest,
  TuitionStudentStatement,
  TuitionAuditLogItem,
  GetTuitionAuditLogQuery,
  GetTuitionSummaryQuery,
  TuitionSummary,
  TuitionPaymentReceipt,
} from '../types';
import {
  normalizeTuitionAuditLogItem,
  normalizeTuitionBulkResult,
  normalizeTuitionPayment,
  normalizeTuitionReceipt,
  normalizeTuitionStatement,
  normalizeTuitionSuggestion,
  normalizeTuitionSummary,
  normalizeTuitionTerm,
  normalizeTuitionTermDetails,
} from './tuition';
import {
  extractListFromEnvelope,
  normalizeCurriculumNode,
  normalizeExamSession,
  normalizeLernitoShelf,
} from './exam-curriculum';
import {
  buildAdmissionFormData,
  chunkBulkRejectIds,
  normalizeAdmission,
  normalizeTestimonial,
} from './admissions-testimonials';
import { normalizeIntegerInput } from './jalali';
import { normalizeSubscription } from './subscriptions';
import {
  normalizeAssignmentStudentRow,
  normalizeSupportAssignment,
  normalizeAssignmentHistoryEntry,
  normalizeInitialFillReport,
} from './assignments';
import {
  safeTrim,
  safeNumber,
  normalizeExamDetails,
  normalizeExamListItem,
  buildStudentExamTrend,
  type RawStudentExamHistoryRow,
  type StudentExamTrendPoint,
} from './exam-math';
import {
  recordClientActivityLog,
  getLocalActivityLogs,
  normalizeServerActivityLog,
  normalizeActivityLogsStats,
  filterActivityLogs,
  mergeActivityLogs,
  formatActivityJalaliDateTime,
  CATEGORY_LABELS,
  type ActivityLogItem,
  type ActivityLogQueryParams,
  type ActivityLogsStats,
} from './activity-log';
import {
  getAllLocalSupporterAvatars,
  saveLocalSupporterAvatar,
  removeLocalSupporterAvatar,
  getAllLocalSupporterDescriptions,
  saveLocalSupporterDescription,
  removeLocalSupporterDescription,
} from './image-upload';

export interface ApiErrorObject {
  code?: string;
  message?: string;
  details?: Record<string, string | string[]>;
  fields?: Record<string, string | string[]>;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly details: Record<string, string | string[]>;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string | null;
      details?: Record<string, string | string[]> | null;
    } = {}
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status ?? 0;
    this.code = options.code ?? null;
    this.details = options.details ?? {};
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  pagination?: {
    total: number;
    page: number;
    per_page: number;
    total_pages: number;
    sort?: string;
    order?: SortOrder;
  } | null;
  error?: string | ApiErrorObject | null;
}

const DEFAULT_API_BASE = 'https://api.famoacademy.ir/api/v1';
const DEFAULT_MAIN_SITE_URL = 'https://famoacademy.ir';
const DEFAULT_AUTH_URL = 'https://auth.famoacademy.ir';
const TOKEN_STORAGE_KEY = 'famo_jwt';
const IMPERSONATION_TOKEN_KEY = 'famo_imp_token';
const IMPERSONATION_META_KEY = 'famo_imp_meta';

export function extractErrorMessage(
  error: string | ApiErrorObject | null | undefined,
  fallback = 'خطا در ارتباط با سرور'
): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error.message) return error.message;
  return fallback;
}

function getCookieValue(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

class FamoApiClient {
  readonly base: string;
  readonly mainSiteUrl: string;
  readonly authUrl: string;
  currentActorName = 'کاربر سیستم';
  currentActorRole: string | null = null;

  constructor() {
    const winEnv =
      (typeof window !== 'undefined' &&
        (window as unknown as { FAMO_ENV?: Record<string, string> }).FAMO_ENV) ||
      {};
    const metaEnv = (import.meta as unknown as { env?: Record<string, string> }).env || {};

    this.base = (winEnv.API_BASE || metaEnv.VITE_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
    this.mainSiteUrl = (
      winEnv.MAIN_SITE_URL ||
      metaEnv.VITE_MAIN_SITE_URL ||
      DEFAULT_MAIN_SITE_URL
    ).replace(/\/+$/, '');
    this.authUrl = (
      winEnv.AUTH_URL ||
      metaEnv.VITE_AUTH_URL ||
      DEFAULT_AUTH_URL
    ).replace(/\/+$/, '');
  }

  get token(): string | null {
    try {
      const fromStorage = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (fromStorage) return fromStorage;
    } catch {
      // ignore storage errors
    }
    return (
      getCookieValue('famo_jwt') ||
      getCookieValue('token') ||
      getCookieValue('access_token') ||
      null
    );
  }

  setToken(token: string | null): void {
    try {
      if (token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  getLoginRedirectUrl(): string {
    if (typeof window === 'undefined') return this.authUrl;
    const currentUrl = encodeURIComponent(window.location.href);
    return `${this.authUrl}/?redirect=${currentUrl}`;
  }

  /** Get the base URL for impersonation exchange for a target panel. */
  getImpersonationExchangeBase(panel: string): string {
    const isLocalFamo =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'famo.localhost' ||
        window.location.hostname.endsWith('.famo.localhost'));
    const rootDomain = isLocalFamo ? 'famo.localhost' : 'famoacademy.ir';
    const bases: Record<string, string> = {
      dash: `https://dash.${rootDomain}`,
      teacher: `https://teacher.${rootDomain}`,
      manager: `https://manager.${rootDomain}`,
      admin: `https://admin.${rootDomain}`,
      plan: `https://plan.${rootDomain}`,
      shelf: `https://shelf.${rootDomain}`,
    };
    return bases[panel] ?? `https://${rootDomain}`;
  }

  consumeUrlToken(): void {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const urlToken = urlParams.get('token');
    if (urlToken) {
      this.setToken(urlToken);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  headers(isJson = true): Record<string, string> {
    const h: Record<string, string> = {};
    if (isJson) {
      h['Content-Type'] = 'application/json';
    }
    const t = this.token;
    if (t) {
      h['Authorization'] = `Bearer ${t}`;
    }
    return h;
  }

  private async requestJson<T>(
    endpoint: string,
    options: RequestInit = {},
    defaultErrorMsg = 'خطا در دریافت اطلاعات از سرور'
  ): Promise<ApiEnvelope<T>> {
    const res = await this.fetch(endpoint, options);
    let json: ApiEnvelope<T>;
    try {
      json = (await res.json()) as ApiEnvelope<T>;
    } catch {
      if (!res.ok) {
        throw new ApiRequestError(defaultErrorMsg, { status: res.status });
      }
      throw new Error(defaultErrorMsg);
    }

    if (!res.ok || json.success === false) {
      const errObj =
        json.error && typeof json.error === 'object' ? (json.error as ApiErrorObject) : null;
      throw new ApiRequestError(extractErrorMessage(json.error, defaultErrorMsg), {
        status: res.status,
        code: errObj?.code ?? null,
        details: errObj?.details ?? errObj?.fields ?? {},
      });
    }

    const method = (options.method || 'GET').toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      let bodyObj: Record<string, unknown> | null = null;
      if (typeof options.body === 'string') {
        try {
          bodyObj = JSON.parse(options.body) as Record<string, unknown>;
        } catch {
          bodyObj = null;
        }
      }
      recordClientActivityLog({
        actorName: this.currentActorName,
        actorRole: this.currentActorRole || 'unknown',
        method,
        path: endpoint,
        bodyObj,
      });
    }

    return json;
  }

  // System (/api/v1/health)
  async healthCheck(): Promise<
    ApiEnvelope<{ status: string; version: string; timestamp: string }>
  > {
    return this.requestJson<{ status: string; version: string; timestamp: string }>(
      '/health',
      {},
      'خطا در بررسی وضعیت سرور'
    );
  }

  // Auth (/api/v1/auth/*)
  async getMe(): Promise<{
    id: number;
    username: string;
    full_name?: string | null;
    role: string;
    student_id?: number | null;
    impersonation?: boolean;
    impersonation_admin_id?: number | null;
    impersonation_target_id?: number | null;
    impersonation_target_role?: string | null;
    impersonation_scope?: string | null;
    impersonation_panel?: string | null;
    token_exp?: number | null;
  } | null> {
    this.consumeUrlToken();
    const res = await this.fetch('/auth/me');
    if (!res.ok) return null;
    const json = (await res.json()) as ApiEnvelope<{
      id: number;
      username: string;
      full_name?: string | null;
      role: string;
      student_id?: number | null;
      impersonation?: boolean;
      impersonation_admin_id?: number | null;
      impersonation_target_id?: number | null;
      impersonation_target_role?: string | null;
      impersonation_scope?: string | null;
      impersonation_panel?: string | null;
      token_exp?: number | null;
    }>;
    if (!json.success || !json.data) return null;
    if (json.data.full_name || json.data.username) {
      this.currentActorName = safeTrim(json.data.full_name || json.data.username);
    }
    if (json.data.role) {
      this.currentActorRole = safeTrim(json.data.role).toLowerCase() || null;
    }
    return json.data;
  }

  async updateProfile(payload: {
    full_name?: string;
    name?: string;
    phone?: string;
    current_password?: string;
  }): Promise<ApiEnvelope<Record<string, unknown>>> {
    return this.requestJson<Record<string, unknown>>(
      '/auth/profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      'خطا در به‌روزرسانی پروفایل'
    );
  }

  async changePassword(payload: {
    current_password: string;
    new_password: string;
  }): Promise<ApiEnvelope<Record<string, unknown>>> {
    return this.requestJson<Record<string, unknown>>(
      '/auth/change-password',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      'خطا در تغییر رمز عبور'
    );
  }

  /**
   * GET /api/v1/admin/activity-logs (and fallback /api/v1/admin/stats/activity-logs)
   * Supports filtering by: role, actor_user_id, actor_linked_id, module, action, q, from, to, page, per_page
   */
  async getAdminActivityLogs(params: ActivityLogQueryParams = {}): Promise<{
    items: ActivityLogItem[];
    pagination: {
      page: number;
      per_page: number;
      total: number;
      total_pages: number;
    };
  }> {
    const page = Math.max(1, safeNumber(params.page, 1));
    const perPage = Math.max(1, safeNumber(params.per_page, 50));
    const query = new URLSearchParams({
      page: String(page),
      per_page: String(perPage),
    });

    if (safeTrim(params.role)) query.set('role', safeTrim(params.role));
    if (
      params.actor_user_id !== undefined &&
      params.actor_user_id !== null &&
      safeTrim(params.actor_user_id) !== ''
    ) {
      query.set('actor_user_id', safeTrim(params.actor_user_id));
    }
    if (
      params.actor_linked_id !== undefined &&
      params.actor_linked_id !== null &&
      safeTrim(params.actor_linked_id) !== ''
    ) {
      query.set('actor_linked_id', safeTrim(params.actor_linked_id));
    }
    if (safeTrim(params.module)) query.set('module', safeTrim(params.module));
    if (safeTrim(params.action)) query.set('action', safeTrim(params.action));
    if (safeTrim(params.q)) query.set('q', safeTrim(params.q));
    if (safeTrim(params.from)) query.set('from', safeTrim(params.from));
    if (safeTrim(params.to)) query.set('to', safeTrim(params.to));

    const qs = query.toString();
    const serverLogs: ActivityLogItem[] = [];
    let serverPagination: {
      page: number;
      per_page: number;
      total: number;
      total_pages: number;
    } | null = null;
    let fetchedFromServer = false;

    const candidateEndpoints = [
      `/admin/activity-logs?${qs}`,
      `/admin/stats/activity-logs?${qs}`,
    ];

    for (const ep of candidateEndpoints) {
      try {
        const res = await this.fetch(ep);
        if (res.ok) {
          const json = (await res.json()) as ApiEnvelope<
            | {
                items?: Record<string, unknown>[];
                logs?: Record<string, unknown>[];
                rows?: Record<string, unknown>[];
                pagination?: {
                  page?: number;
                  per_page?: number;
                  total?: number;
                  total_pages?: number;
                };
                total?: number;
                page?: number;
                per_page?: number;
                total_pages?: number;
              }
            | Record<string, unknown>[]
          >;
          if (json.success !== false && json.data) {
            fetchedFromServer = true;
            const rows = Array.isArray(json.data)
              ? json.data
              : json.data.items || json.data.logs || json.data.rows || [];
            for (const r of rows) {
              serverLogs.push(normalizeServerActivityLog(r));
            }
            const rawPag =
              json.pagination ||
              (!Array.isArray(json.data) ? json.data.pagination : undefined) ||
              (!Array.isArray(json.data) && json.data.total !== undefined
                ? {
                    page: json.data.page,
                    per_page: json.data.per_page,
                    total: json.data.total,
                    total_pages: json.data.total_pages,
                  }
                : undefined);
            if (rawPag) {
              const totalCount = safeNumber(rawPag.total, serverLogs.length);
              const perPageVal = Math.max(1, safeNumber(rawPag.per_page, perPage));
              serverPagination = {
                page: Math.max(1, safeNumber(rawPag.page, page)),
                per_page: perPageVal,
                total: totalCount,
                total_pages: Math.max(
                  1,
                  safeNumber(rawPag.total_pages, Math.ceil(totalCount / perPageVal))
                ),
              };
            }
            break;
          }
        }
      } catch {
        // Try next candidate endpoint or fallback
      }
    }

    if (fetchedFromServer) {
      return {
        items: serverLogs,
        pagination: serverPagination || {
          page,
          per_page: perPage,
          total: serverLogs.length,
          total_pages: 1,
        },
      };
    }

    // Fallback: merge local client logs + SMS dispatch logs when server is unreachable
    const smsActivityLogs: ActivityLogItem[] = [];
    try {
      const smsRes = await this.getAppointmentsSmsLog({ per_page: 25 });
      const items = smsRes.data?.items || [];
      for (const item of items) {
        const createdAt = safeTrim(item.sent_at || item.updated_at || item.created_at);
        if (!createdAt) continue;
        smsActivityLogs.push({
          id: `sms-log-${item.id || `${item.student_id}-${createdAt}`}`,
          actor_name: safeTrim(
            (item as unknown as { sent_by_name?: string }).sent_by_name || 'سیستم پیامک / ادمین'
          ),
          actor_role: 'admin',
          action_type: 'send_sms',
          category: 'appointments',
          category_label: CATEGORY_LABELS.appointments,
          title:
            item.status === 'sent'
              ? 'ارسال موفق پیامک نوبت هفتگی'
              : 'تلاش ارسال پیامک نوبت هفتگی',
          description: `پیامک یادآوری برای دانش‌آموز «${safeTrim(item.student_name)}» (${safeTrim(item.mobile_mask || item.mobile)})`,
          method: 'POST',
          endpoint: '/appointments/sms/send',
          created_at: createdAt,
          jalali_datetime: formatActivityJalaliDateTime(createdAt),
          source: 'server',
        });
      }
    } catch {
      // Ignore if SMS log is empty or inaccessible
    }

    const clientLogs = getLocalActivityLogs();
    const merged = mergeActivityLogs(serverLogs, smsActivityLogs, clientLogs);
    const filtered = filterActivityLogs(merged, {
      search: params.q,
      role: params.role,
      category: params.module,
      actionType: params.action,
      actorUserId: params.actor_user_id,
      actorLinkedId: params.actor_linked_id,
      from: params.from,
      to: params.to,
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const startIdx = (page - 1) * perPage;
    const pagedItems = filtered.slice(startIdx, startIdx + perPage);

    return {
      items: pagedItems,
      pagination: serverPagination || {
        page,
        per_page: perPage,
        total,
        total_pages: totalPages,
      },
    };
  }

  /**
   * GET /api/v1/admin/activity-logs/stats (and fallback /api/v1/admin/stats/activity-logs/stats)
   * Returns total_logs, today_logs, by_role, by_module, and active_actors.
   */
  async getAdminActivityLogsStats(
    params: {
      from?: string;
      to?: string;
      role?: string;
      module?: string;
    } = {},
    fallbackItems: ActivityLogItem[] = []
  ): Promise<ActivityLogsStats> {
    const query = new URLSearchParams();
    if (safeTrim(params.from)) query.set('from', safeTrim(params.from));
    if (safeTrim(params.to)) query.set('to', safeTrim(params.to));
    if (safeTrim(params.role)) query.set('role', safeTrim(params.role));
    if (safeTrim(params.module)) query.set('module', safeTrim(params.module));
    const qs = query.toString();

    const candidateEndpoints = [
      `/admin/activity-logs/stats${qs ? `?${qs}` : ''}`,
      `/admin/stats/activity-logs/stats${qs ? `?${qs}` : ''}`,
    ];

    for (const ep of candidateEndpoints) {
      try {
        const res = await this.fetch(ep);
        if (res.ok) {
          const json = (await res.json()) as ApiEnvelope<Record<string, unknown>> &
            Record<string, unknown>;
          if (json.success !== false) {
            const payload =
              json.data && typeof json.data === 'object' ? json.data : json;
            return normalizeActivityLogsStats(payload, fallbackItems);
          }
        }
      } catch {
        // Fallback to next endpoint or computed stats
      }
    }

    return normalizeActivityLogsStats(null, fallbackItems);
  }

  async getActivityLogs(params: ActivityLogQueryParams = {}): Promise<ActivityLogItem[]> {
    const res = await this.getAdminActivityLogs(params);
    return res.items;
  }

  async login(
    username: string,
    password: string
  ): Promise<{
    token?: string;
    requires_2fa?: boolean;
    user_id?: number;
    email_mask?: string | null;
    user?: {
      id: number;
      username: string;
      full_name?: string | null;
      role: string;
      student_id?: number | null;
    };
  }> {
    const json = await this.requestJson<{
      token?: string;
      requires_2fa?: boolean;
      user_id?: number;
      email_mask?: string | null;
      user?: {
        id: number;
        username: string;
        full_name?: string | null;
        role: string;
        student_id?: number | null;
      };
    }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({
          username: safeTrim(username),
          password,
        }),
      },
      'نام کاربری یا رمز عبور نادرست است'
    );
    if (json.data?.token) {
      this.setToken(json.data.token);
    }
    return json.data;
  }

  async verify2fa(
    userId: number,
    code: string
  ): Promise<{
    token: string;
    user: {
      id: number;
      username: string;
      full_name?: string | null;
      role: string;
      student_id?: number | null;
    };
  }> {
    const json = await this.requestJson<{
      token: string;
      user: {
        id: number;
        username: string;
        full_name?: string | null;
        role: string;
        student_id?: number | null;
      };
    }>(
      '/auth/verify-2fa',
      {
        method: 'POST',
        body: JSON.stringify({
          user_id: Number(userId),
          code: safeTrim(code),
        }),
      },
      'کد تایید نامعتبر یا منقضی شده است'
    );
    if (json.data?.token) {
      this.setToken(json.data.token);
    }
    return json.data;
  }

  async registerStudent(payload: {
    name: string;
    phone: string;
    nationalId: string;
    grade: number;
    field: AcademicField;
    password: string;
  }): Promise<{
    token: string;
    user: {
      id: number;
      username: string;
      full_name?: string | null;
      role: string;
      student_id?: number | null;
    };
  }> {
    const json = await this.requestJson<{
      token: string;
      user: {
        id: number;
        username: string;
        full_name?: string | null;
        role: string;
        student_id?: number | null;
      };
    }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({
          name: safeTrim(payload.name),
          phone: safeTrim(payload.phone),
          nationalId: safeTrim(payload.nationalId),
          grade: Number(payload.grade),
          field: payload.field,
          password: payload.password,
        }),
      },
      'خطا در ثبت‌نام دانش‌آموز'
    );
    if (json.data?.token) {
      this.setToken(json.data.token);
    }
    return json.data;
  }

  async logout(): Promise<void> {
    try {
      await this.fetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    this.setToken(null);
  }

  // ───────────────────── Impersonation ─────────────────────

  /** Check if currently in impersonation mode (has valid unexpired impersonation token in sessionStorage). */
  isImpersonationMode(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const token = sessionStorage.getItem(IMPERSONATION_TOKEN_KEY);
      const rawMeta = sessionStorage.getItem(IMPERSONATION_META_KEY);
      if (!token || !rawMeta) return false;
      const parsed = JSON.parse(rawMeta) as { expiresAt?: number };
      if (typeof parsed.expiresAt === 'number' && parsed.expiresAt <= Date.now()) {
        sessionStorage.removeItem(IMPERSONATION_TOKEN_KEY);
        sessionStorage.removeItem(IMPERSONATION_META_KEY);
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Get impersonation metadata (target info, expiry). */
  getImpersonationMeta(): {
    targetId: number;
    targetRole: string;
    panel: string;
    expiresIn: number;
    expiresAt?: number;
    targetName?: string | null;
  } | null {
    if (typeof window === 'undefined') return null;
    try {
      const meta = sessionStorage.getItem(IMPERSONATION_META_KEY);
      if (!meta) return null;
      const parsed = JSON.parse(meta) as {
        targetId: number;
        targetRole: string;
        panel: string;
        expiresIn: number;
        expiresAt?: number;
        targetName?: string | null;
      };
      if (typeof parsed.expiresAt === 'number' && parsed.expiresAt <= Date.now()) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  /** Set impersonation token and metadata in sessionStorage. */
  setImpersonationToken(
    token: string,
    meta: {
      targetId: number;
      targetRole: string;
      panel: string;
      expiresIn: number;
      expiresAt?: number;
      targetName?: string | null;
    }
  ): void {
    if (typeof window === 'undefined') return;
    const normalized = {
      ...meta,
      expiresAt:
        typeof meta.expiresAt === 'number' && Number.isFinite(meta.expiresAt)
          ? meta.expiresAt
          : Date.now() + Math.max(0, Number(meta.expiresIn || 0)) * 1000,
    };
    try {
      sessionStorage.setItem(IMPERSONATION_TOKEN_KEY, token);
      sessionStorage.setItem(IMPERSONATION_META_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage errors
    }
  }

  /** Clear impersonation token and metadata from sessionStorage. */
  clearImpersonationToken(): void {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.removeItem(IMPERSONATION_TOKEN_KEY);
      sessionStorage.removeItem(IMPERSONATION_META_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /** Start impersonation: generate one-time code for target user. */
  async impersonationStart(targetId: number, targetPanel: string): Promise<{
    code: string;
    fragment: string;
    exchange_url: string;
    expires_in: number;
    target: { id: number; role: string; name: string; panel: string };
  }> {
    const res = await this.fetch('/auth/impersonation/start', {
      method: 'POST',
      body: JSON.stringify({ target_id: targetId, target_panel: targetPanel }),
    });
    const json = (await res.json()) as ApiEnvelope<{
      code: string;
      fragment: string;
      exchange_url: string;
      expires_in: number;
      target: { id: number; role: string; name: string; panel: string };
    }>;
    if (!res.ok || json.success === false) {
      const code =
        json.error && typeof json.error === 'object' ? json.error.code ?? null : null;
      throw new ApiRequestError(extractErrorMessage(json.error, 'ورود موقت به پنل کاربر ناموفق بود'), {
        status: res.status,
        code,
      });
    }
    return json.data;
  }

  /** Exchange one-time code for impersonation token. */
  async impersonationExchange(code: string): Promise<{
    token: string;
    expires_in: number;
    target: { id: number; role: string; panel: string };
  }> {
    this.clearImpersonationToken();
    const res = await this.fetch('/auth/impersonation/exchange', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    const json = (await res.json()) as ApiEnvelope<{
      token: string;
      expires_in: number;
      target: { id: number; role: string; panel: string };
      impersonation: boolean;
    }>;
    if (!res.ok || json.success === false) {
      const errCode =
        json.error && typeof json.error === 'object' ? json.error.code ?? null : null;
      throw new ApiRequestError(extractErrorMessage(json.error, 'تایید نشست ورود موقت ناموفق بود'), {
        status: res.status,
        code: errCode,
      });
    }
    return json.data;
  }

  /** Exit impersonation: revoke the impersonation token. */
  async impersonationExit(): Promise<void> {
    try {
      await this.fetch('/auth/impersonation/exit', { method: 'POST' });
    } catch {
      // ignore network error on exit
    } finally {
      this.clearImpersonationToken();
    }
  }

  /** Fetch wrapper that switches to the impersonation Bearer token (no cookies) when active. */
  async fetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
    const isExchange = endpoint === '/auth/impersonation/exchange';
    const isImpersonation = !isExchange && this.isImpersonationMode();
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const defaultHeaders = this.headers(!isFormData);

    let headers: Record<string, string> = { ...defaultHeaders };
    let credentials: RequestCredentials = 'include';

    if (isImpersonation) {
      // Impersonation mode: use Bearer token from sessionStorage, no cookies
      try {
        const token = sessionStorage.getItem(IMPERSONATION_TOKEN_KEY);
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      } catch {
        // Ignore storage errors
      }
      // Never send cookies during impersonation
      credentials = 'omit';
    }

    const res = await window.fetch(`${this.base}${endpoint}`, {
      ...options,
      credentials,
      headers: {
        ...headers,
        ...((options.headers as Record<string, string>) || {}),
      },
    });

    if (isImpersonation && res.status === 401 && endpoint !== '/auth/impersonation/exit') {
      this.clearImpersonationToken();
    }

    return res;
  }

  // Public Catalog & Blog (/api/v1/public/*)
  async getPublicCourses(page = 1, perPage = 20): Promise<ApiEnvelope<Course[]>> {
    return this.requestJson<Course[]>(
      `/public/courses?page=${page}&per_page=${perPage}`,
      {},
      'خطا در بارگذاری دوره‌های عمومی'
    );
  }

  async getPublicInstructors(page = 1, perPage = 20): Promise<ApiEnvelope<Instructor[]>> {
    return this.requestJson<Instructor[]>(
      `/public/instructors?page=${page}&per_page=${perPage}`,
      {},
      'خطا در بارگذاری اساتید عمومی'
    );
  }

  async getPublicSupporters(page = 1, perPage = 20): Promise<ApiEnvelope<PublicSupporter[]>> {
    return this.requestJson<PublicSupporter[]>(
      `/public/supporters?page=${page}&per_page=${perPage}`,
      {},
      'خطا در بارگذاری پشتیبان‌های عمومی'
    );
  }

  async getPublicBlogCategories(): Promise<ApiEnvelope<{ categories: BlogCategory[] }>> {
    return this.requestJson<{ categories: BlogCategory[] }>(
      '/public/blog/categories',
      {},
      'خطا در بارگذاری دسته‌بندی‌های وبلاگ'
    );
  }

  async getPublicBlogPosts(params?: {
    search?: string;
    page?: number;
    perPage?: number;
  }): Promise<ApiEnvelope<{ posts: BlogPost[] }>> {
    const query = new URLSearchParams({
      page: String(params?.page || 1),
      per_page: String(params?.perPage || 12),
    });
    if (safeTrim(params?.search)) query.set('search', safeTrim(params?.search));
    return this.requestJson<{ posts: BlogPost[] }>(
      `/public/blog/posts?${query.toString()}`,
      {},
      'خطا در بارگذاری پست‌های عمومی وبلاگ'
    );
  }

  async getPublicBlogPostBySlug(
    slug: string
  ): Promise<ApiEnvelope<{ post: BlogPost; related: BlogPost[] }>> {
    return this.requestJson<{ post: BlogPost; related: BlogPost[] }>(
      `/public/blog/posts/${encodeURIComponent(safeTrim(slug))}`,
      {},
      'مقاله مورد نظر یافت نشد'
    );
  }

  async getPublicBlogPostsByCategory(
    categorySlug: string,
    page = 1,
    perPage = 12
  ): Promise<ApiEnvelope<{ posts: BlogPost[]; category_info: BlogCategory }>> {
    return this.requestJson<{ posts: BlogPost[]; category_info: BlogCategory }>(
      `/public/blog/categories/${encodeURIComponent(safeTrim(categorySlug))}/posts?page=${page}&per_page=${perPage}`,
      {},
      'خطا در بارگذاری مقالات دسته‌بندی'
    );
  }

  // Dashboard (/api/v1/dashboard/stats)
  async getDashboardStats(): Promise<ApiEnvelope<DashboardStats>> {
    const res = await this.requestJson<DashboardStats>(
      '/dashboard/stats',
      {},
      'خطا در بارگذاری آمار داشبورد'
    );
    const raw = res.data;
    const avgByField = Array.isArray(raw?.avg_by_field)
      ? raw.avg_by_field.map((item) => ({
          ...item,
          student_count: safeNumber(item.student_count),
          avg_percentage: safeNumber(item.avg_percentage),
        }))
      : [];
    return {
      ...res,
      data: {
        students_count: safeNumber(raw?.students_count),
        exams_this_week: safeNumber(raw?.exams_this_week),
        students_no_exam: safeNumber(raw?.students_no_exam),
        pending_reports: safeNumber(raw?.pending_reports),
        avg_by_field: avgByField,
      },
    };
  }

  // Students (/api/v1/students*)
  async getStudents(
    params: GetStudentsQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<Student[]>> {
    const perPageVal = Math.max(1, safeNumber(params.perPage, 20));
    const query = new URLSearchParams({
      page: String(Math.max(1, safeNumber(params.page, 1))),
      perPage: String(perPageVal),
      per_page: String(perPageVal),
    });
    const search = safeTrim(params.search);
    if (search) query.set('search', search);
    if (params.field) query.set('field', params.field);
    if (params.grade) query.set('grade', params.grade);
    if (params.status === 'active' || params.status === '1') {
      query.set('status', '1');
    } else if (params.status === 'inactive' || params.status === '0') {
      query.set('status', '0');
    }
    if (params.sort) query.set('sort', params.sort);
    if (params.order) query.set('order', params.order);

    return this.requestJson<Student[]>(
      `/students?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری دانش‌آموزان'
    );
  }

  async getStudentsList(): Promise<ApiEnvelope<Student[]>> {
    const res = await this.requestJson<Student[] | { students: Student[] }>(
      '/students/list',
      {},
      'خطا در بارگذاری لیست دانش‌آموزان'
    );
    const list = Array.isArray(res.data) ? res.data : res.data?.students || [];
    return { ...res, data: list };
  }

  async addStudent(payload: {
    name: string;
    phone: string | number;
    nationalId: string | number;
    grade: number;
    field: AcademicField;
  }): Promise<ApiEnvelope<Student>> {
    const nationalId = safeTrim(payload.nationalId);
    return this.requestJson<Student>(
      '/students',
      {
        method: 'POST',
        body: JSON.stringify({
          name: safeTrim(payload.name),
          phone: safeTrim(payload.phone),
          nationalId,
          national_id: nationalId,
          grade: Number(payload.grade),
          field: payload.field,
        }),
      },
      'خطا در افزودن دانش‌آموز'
    );
  }

  async updateStudent(
    id: number,
    payload: {
      name: string;
      phone: string | number;
      nationalId: string | number;
      grade: number;
      field: AcademicField;
    }
  ): Promise<ApiEnvelope<Student>> {
    const nationalId = safeTrim(payload.nationalId);
    return this.requestJson<Student>(
      `/students/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          name: safeTrim(payload.name),
          phone: safeTrim(payload.phone),
          nationalId,
          national_id: nationalId,
          grade: Number(payload.grade),
          field: payload.field,
        }),
      },
      'خطا در ویرایش دانش‌آموز'
    );
  }

  async deleteStudent(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/students/${id}`,
      { method: 'DELETE' },
      'خطا در حذف دانش‌آموز'
    );
  }

  async toggleStudentStatus(id: number): Promise<ApiEnvelope<{ id: number; status: number }>> {
    return this.requestJson<{ id: number; status: number }>(
      `/students/${id}/toggle-status`,
      { method: 'POST' },
      'خطا در تغییر وضعیت دانش‌آموز'
    );
  }

  async createStudentAccount(
    id: number
  ): Promise<ApiEnvelope<{ username: string; password: string }>> {
    return this.requestJson<{ username: string; password: string }>(
      `/students/${id}/create-account`,
      { method: 'POST' },
      'خطا در ایجاد حساب کاربری'
    );
  }

  async resetStudentPassword(
    id: number,
    payload?: { password?: string }
  ): Promise<
    ApiEnvelope<{
      id?: number;
      name?: string;
      phone?: string;
      username?: string | null;
      temporary_password?: string;
      new_password?: string;
      password?: string;
    }>
  > {
    const trimmedPassword = payload?.password?.trim();
    return this.requestJson(
      `/students/${id}/reset-password`,
      {
        method: 'POST',
        ...(trimmedPassword ? { body: JSON.stringify({ password: trimmedPassword }) } : {}),
      },
      'خطا در بازنشانی رمز عبور'
    );
  }

  // Courses (/api/v1/courses*)
  async getCourses(): Promise<ApiEnvelope<Course[]>> {
    return this.requestJson<Course[]>('/courses?per_page=100', {}, 'خطا در بارگذاری دوره‌ها');
  }

  async addCourse(
    payload: Omit<Course, 'id'> & { background_image_file?: File | null }
  ): Promise<ApiEnvelope<Course>> {
    const formData = new FormData();
    formData.append('name', safeTrim(payload.name));
    if (payload.icon) formData.append('icon', String(payload.icon));
    if (payload.gradient_color_from)
      formData.append('gradient_color_from', String(payload.gradient_color_from));
    if (payload.gradient_color_to)
      formData.append('gradient_color_to', String(payload.gradient_color_to));
    if (payload.description) formData.append('description', String(payload.description));
    const numericPrice = Number(String(payload.price ?? '').replace(/[^\d]/g, '')) || 0;
    formData.append('price', String(numericPrice));
    formData.append('display_order', String(payload.display_order || 0));
    if (payload.background_image_file) {
      formData.append('background_image', payload.background_image_file);
    }

    return this.requestJson<Course>(
      '/courses',
      {
        method: 'POST',
        body: formData,
      },
      'خطا در افزودن دوره'
    );
  }

  async updateCourse(
    id: number,
    payload: Partial<Omit<Course, 'id'>> & { background_image_file?: File | null }
  ): Promise<ApiEnvelope<Course>> {
    const formData = new FormData();
    if (payload.name !== undefined) formData.append('name', safeTrim(payload.name));
    if (payload.icon) formData.append('icon', String(payload.icon));
    if (payload.gradient_color_from)
      formData.append('gradient_color_from', String(payload.gradient_color_from));
    if (payload.gradient_color_to)
      formData.append('gradient_color_to', String(payload.gradient_color_to));
    if (payload.description !== undefined && payload.description !== null) {
      formData.append('description', String(payload.description));
    }
    if (payload.price !== undefined) {
      const numericPrice = Number(String(payload.price ?? '').replace(/[^\d]/g, '')) || 0;
      formData.append('price', String(numericPrice));
    }
    if (payload.display_order !== undefined) {
      formData.append('display_order', String(payload.display_order));
    }
    if (payload.background_image_file) {
      formData.append('background_image_url', payload.background_image_file);
    }

    return this.requestJson<Course>(
      `/courses/${id}`,
      {
        method: 'PUT',
        body: formData,
      },
      'خطا در ویرایش دوره'
    );
  }

  async deleteCourse(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(`/courses/${id}`, { method: 'DELETE' }, 'خطا در حذف دوره');
  }

  // Subscriptions (/api/v1/subscriptions* & /api/v1/students/{id}/subscriptions)
  async getSubscriptions(
    params?: SubscriptionListQuery
  ): Promise<ApiEnvelope<Subscription[]>> {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    query.set('per_page', String(params?.per_page || 50));
    if (params?.student_id !== undefined && params.student_id !== '') {
      query.set('student_id', String(params.student_id));
    }
    if (params?.course_id !== undefined && params.course_id !== '') {
      query.set('course_id', String(params.course_id));
    }
    if (safeTrim(params?.status)) {
      query.set('status', safeTrim(params?.status));
    }
    if (params?.is_active === 0 || params?.is_active === 1) {
      query.set('is_active', String(params.is_active));
    }
    if (safeTrim(params?.search)) {
      query.set('search', safeTrim(params?.search));
    }

    const qs = query.toString();
    const res = await this.requestJson<unknown>(
      `/subscriptions${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری لیست اشتراک‌های دوره'
    );

    const rawData = res.data;
    const rawList: Array<Record<string, unknown>> = Array.isArray(rawData)
      ? (rawData as Array<Record<string, unknown>>)
      : rawData &&
          typeof rawData === 'object' &&
          Array.isArray((rawData as Record<string, unknown>).items)
        ? ((rawData as Record<string, unknown>).items as Array<Record<string, unknown>>)
        : rawData &&
            typeof rawData === 'object' &&
            Array.isArray((rawData as Record<string, unknown>).subscriptions)
          ? ((rawData as Record<string, unknown>).subscriptions as Array<Record<string, unknown>>)
          : [];

    return {
      ...res,
      data: rawList.map((item) => normalizeSubscription(item)),
    };
  }

  async getStudentSubscriptions(
    studentId: number,
    onlyActive?: boolean
  ): Promise<ApiEnvelope<Subscription[]>> {
    const query = new URLSearchParams();
    if (onlyActive) {
      query.set('only_active', '1');
    }
    const qs = query.toString();
    const res = await this.requestJson<unknown>(
      `/students/${studentId}/subscriptions${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری دوره‌های دانش‌آموز'
    );

    const rawData = res.data;
    const rawList: Array<Record<string, unknown>> = Array.isArray(rawData)
      ? (rawData as Array<Record<string, unknown>>)
      : rawData &&
          typeof rawData === 'object' &&
          Array.isArray((rawData as Record<string, unknown>).items)
        ? ((rawData as Record<string, unknown>).items as Array<Record<string, unknown>>)
        : rawData &&
            typeof rawData === 'object' &&
            Array.isArray((rawData as Record<string, unknown>).subscriptions)
          ? ((rawData as Record<string, unknown>).subscriptions as Array<Record<string, unknown>>)
          : [];

    return {
      ...res,
      data: rawList.map((item) => normalizeSubscription(item)),
    };
  }

  async getSubscriptionById(id: number): Promise<ApiEnvelope<Subscription>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/subscriptions/${id}`,
      {},
      'خطا در دریافت اطلاعات اشتراک'
    );
    return {
      ...res,
      data: normalizeSubscription(res.data || {}),
    };
  }

  async createSubscription(
    payload: SubscriptionCreateRequest
  ): Promise<ApiEnvelope<Subscription>> {
    const body: Record<string, unknown> = {
      student_id: Number(payload.student_id),
      course_id: Number(payload.course_id),
    };
    if (payload.status) body.status = payload.status;
    if (payload.is_active === 0 || payload.is_active === 1) {
      body.is_active = payload.is_active;
    }
    if (
      payload.monthly_fee !== undefined &&
      payload.monthly_fee !== null &&
      Number.isFinite(payload.monthly_fee)
    ) {
      body.monthly_fee = Math.max(0, Math.trunc(Number(payload.monthly_fee)));
    }
    if (payload.note !== undefined) {
      body.note = safeTrim(payload.note) || null;
    }
    if (payload.started_at !== undefined) {
      body.started_at = safeTrim(payload.started_at) || null;
    }
    if (payload.end_at !== undefined) {
      body.end_at = safeTrim(payload.end_at) || null;
    }

    const res = await this.requestJson<Record<string, unknown>>(
      '/subscriptions',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ثبت اشتراک دوره برای دانش‌آموز'
    );

    return {
      ...res,
      data: normalizeSubscription(res.data || body),
    };
  }

  async updateSubscription(
    id: number,
    payload: SubscriptionUpdateRequest
  ): Promise<ApiEnvelope<Subscription>> {
    const body: Record<string, unknown> = {};
    if (payload.student_id !== undefined) body.student_id = Number(payload.student_id);
    if (payload.course_id !== undefined) body.course_id = Number(payload.course_id);
    if (payload.status !== undefined) body.status = payload.status;
    if (payload.is_active === 0 || payload.is_active === 1) {
      body.is_active = payload.is_active;
    }
    if (
      payload.monthly_fee !== undefined &&
      payload.monthly_fee !== null &&
      Number.isFinite(payload.monthly_fee)
    ) {
      body.monthly_fee = Math.max(0, Math.trunc(Number(payload.monthly_fee)));
    }
    if (payload.fee_change_reason !== undefined && safeTrim(payload.fee_change_reason)) {
      body.fee_change_reason = safeTrim(payload.fee_change_reason);
    }
    if (payload.note !== undefined) {
      body.note = safeTrim(payload.note) || null;
    }
    if (payload.started_at !== undefined) {
      body.started_at = safeTrim(payload.started_at) || null;
    }
    if (payload.end_at !== undefined) {
      body.end_at = safeTrim(payload.end_at) || null;
    }

    const res = await this.requestJson<Record<string, unknown>>(
      `/subscriptions/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
      'خطا در ویرایش اطلاعات اشتراک دوره'
    );

    return {
      ...res,
      data: normalizeSubscription(res.data || { id, ...body }),
    };
  }

  async updateSubscriptionStatus(
    id: number,
    payload: SubscriptionStatusUpdateRequest
  ): Promise<ApiEnvelope<Subscription>> {
    const body: Record<string, unknown> = {
      status: payload.status,
    };
    if (payload.note !== undefined) {
      body.note = safeTrim(payload.note) || null;
    }

    try {
      const res = await this.requestJson<Record<string, unknown>>(
        `/subscriptions/${id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(body),
        },
        'خطا در تغییر وضعیت اشتراک دوره'
      );
      return {
        ...res,
        data: normalizeSubscription(res.data || { id, ...body }),
      };
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status !== 404 && status !== 405) {
        throw err;
      }
      const res = await this.requestJson<Record<string, unknown>>(
        `/subscriptions/${id}/status`,
        {
          method: 'PUT',
          body: JSON.stringify(body),
        },
        'خطا در تغییر وضعیت اشتراک دوره'
      );
      return {
        ...res,
        data: normalizeSubscription(res.data || { id, ...body }),
      };
    }
  }

  async deleteSubscription(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/subscriptions/${id}`,
      { method: 'DELETE' },
      'خطا در حذف اشتراک دوره'
    );
  }

  // Instructors (/api/v1/instructors*)
  async getInstructors(): Promise<ApiEnvelope<Instructor[]>> {
    return this.requestJson<Instructor[]>(
      '/instructors?per_page=100&perPage=100',
      {},
      'خطا در بارگذاری اساتید'
    );
  }

  /**
   * POST /api/v1/instructors (multipart/form-data)
   * OpenAPI schema: { name (required), title, description, display_order, image (binary) }
   */
  async addInstructor(payload: {
    name: string;
    title?: string | null;
    phone?: string | null;
    description?: string | null;
    display_order?: number;
    image?: File | null;
  }): Promise<ApiEnvelope<Instructor>> {
    const formData = new FormData();
    formData.append('name', safeTrim(payload.name));
    if (payload.title !== undefined && payload.title !== null && safeTrim(payload.title) !== '') {
      formData.append('title', safeTrim(payload.title));
    }
    if (payload.phone !== undefined && payload.phone !== null && safeTrim(payload.phone) !== '') {
      formData.append('phone', safeTrim(payload.phone));
    }
    if (
      payload.description !== undefined &&
      payload.description !== null &&
      safeTrim(payload.description) !== ''
    ) {
      formData.append('description', safeTrim(payload.description));
    }
    formData.append('display_order', String(Number(payload.display_order) || 0));
    if (payload.image instanceof File) {
      formData.append('image', payload.image);
    }

    return this.requestJson<Instructor>(
      '/instructors',
      {
        method: 'POST',
        body: formData,
      },
      'خطا در افزودن استاد'
    );
  }

  /**
   * PUT /api/v1/instructors/{id} (multipart/form-data)
   * OpenAPI schema: { name, title, phone, description, display_order, image (binary) }
   */
  async updateInstructor(
    id: number,
    payload: {
      name?: string;
      title?: string | null;
      phone?: string | null;
      description?: string | null;
      display_order?: number;
      image?: File | null;
    }
  ): Promise<ApiEnvelope<Instructor>> {
    const formData = new FormData();
    if (payload.name !== undefined) {
      formData.append('name', safeTrim(payload.name));
    }
    if (payload.title !== undefined && payload.title !== null) {
      formData.append('title', safeTrim(payload.title));
    }
    if (payload.phone !== undefined && payload.phone !== null) {
      formData.append('phone', safeTrim(payload.phone));
    }
    if (payload.description !== undefined && payload.description !== null) {
      formData.append('description', safeTrim(payload.description));
    }
    if (payload.display_order !== undefined) {
      formData.append('display_order', String(Number(payload.display_order) || 0));
    }
    if (payload.image instanceof File) {
      formData.append('image', payload.image);
    }

    return this.requestJson<Instructor>(
      `/instructors/${id}`,
      {
        method: 'PUT',
        body: formData,
      },
      'خطا در ویرایش استاد'
    );
  }

  async deleteInstructor(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/instructors/${id}`,
      { method: 'DELETE' },
      'خطا در حذف استاد'
    );
  }

  // Supporters (/api/v1/supporters*)
  async getSupporters(): Promise<ApiEnvelope<Supporter[]>> {
    const [supportersRes, publicRes, perfRes] = await Promise.allSettled([
      this.requestJson<Supporter[]>('/supporters?per_page=100&perPage=100', {}, 'خطا در بارگذاری پشتیبان‌ها'),
      this.requestJson<PublicSupporter[]>('/public/supporters', {}, ''),
      this.requestJson<{
        items?: Array<{
          supporter_id: number;
          assigned_students?: number;
          threads_with_reply?: number;
          unanswered_threads?: number;
          avg_first_reply_seconds?: number | null;
        }>;
      }>('/admin/stats/supporters/performance', {}, ''),
    ]);

    if (supportersRes.status === 'rejected') {
      throw supportersRes.reason;
    }

    const baseList = supportersRes.value.data || [];
    const publicById = new Map<number, PublicSupporter>();
    if (publicRes.status === 'fulfilled' && Array.isArray(publicRes.value.data)) {
      for (const pub of publicRes.value.data) {
        publicById.set(Number(pub.id), pub);
      }
    }

    const perfById = new Map<
      number,
      {
        assigned_students?: number;
        threads_with_reply?: number;
        unanswered_threads?: number;
        avg_first_reply_seconds?: number | null;
      }
    >();
    if (perfRes.status === 'fulfilled' && Array.isArray(perfRes.value.data?.items)) {
      for (const p of perfRes.value.data.items) {
        perfById.set(Number(p.supporter_id), p);
      }
    }

    const localDescMap = getAllLocalSupporterDescriptions();
    const localAvatarMap = getAllLocalSupporterAvatars();

    const enriched: Supporter[] = baseList.map((sup) => {
      const pub = publicById.get(Number(sup.id));
      const perf = perfById.get(Number(sup.id));
      const avgHours =
        perf?.avg_first_reply_seconds !== undefined && perf?.avg_first_reply_seconds !== null
          ? Number(perf.avg_first_reply_seconds) / 3600
          : sup.avg_response_hours ?? null;
      const avatarVal = sup.avatar ?? pub?.avatar ?? localAvatarMap[String(sup.id)] ?? null;
      const avatarUrlVal =
        sup.avatar_url ?? pub?.avatar_url ?? localAvatarMap[String(sup.id)] ?? null;
      return {
        ...sup,
        description: sup.description ?? localDescMap[String(sup.id)] ?? null,
        avatar: avatarVal,
        avatar_url: avatarUrlVal,
        assigned_students: perf?.assigned_students ?? sup.assigned_students,
        replied_count: perf?.threads_with_reply ?? sup.replied_count ?? 0,
        pending_count: perf?.unanswered_threads ?? sup.pending_count ?? 0,
        avg_response_hours: avgHours,
      };
    });

    return {
      ...supportersRes.value,
      data: enriched,
    };
  }

  /**
   * POST /api/v1/supporters (multipart/form-data or application/json)
   * Supports image/avatar upload alongside name, grade, field, phone, description, and chat_id.
   */
  async addSupporter(payload: {
    name: string;
    phone: string | number;
    grade: number;
    field: AcademicField;
    description?: string | null;
    chat_id?: string | number | null;
    image?: File | null;
    image_url?: string | null;
    avatar?: File | string | null;
    avatar_url?: string | null;
  }): Promise<ApiEnvelope<Supporter>> {
    const nameStr = safeTrim(payload.name);
    const phoneStr = safeTrim(payload.phone);
    const gradeNum = Number(payload.grade);
    const fieldVal = payload.field;
    const descStr = safeTrim(payload.description);
    const chatIdStr = safeTrim(payload.chat_id);
    const imageFile =
      payload.image instanceof File
        ? payload.image
        : payload.avatar instanceof File
          ? payload.avatar
          : null;
    const imageUrl =
      safeTrim(payload.image_url) ||
      (typeof payload.avatar === 'string' ? safeTrim(payload.avatar) : '') ||
      safeTrim(payload.avatar_url);

    let res: ApiEnvelope<Supporter>;

    if (imageFile) {
      const formData = new FormData();
      formData.append('name', nameStr);
      formData.append('phone', phoneStr);
      formData.append('grade', String(gradeNum));
      formData.append('field', fieldVal);
      if (descStr) formData.append('description', descStr);
      if (chatIdStr) formData.append('chat_id', chatIdStr);
      formData.append('avatar', imageFile);
      formData.append('image', imageFile);

      try {
        res = await this.requestJson<Supporter>(
          '/supporters',
          {
            method: 'POST',
            body: formData,
          },
          'خطا در افزودن پشتیبان'
        );
      } catch {
        const jsonBody: Record<string, unknown> = {
          name: nameStr,
          phone: phoneStr,
          grade: gradeNum,
          field: fieldVal,
        };
        if (descStr) jsonBody.description = descStr;
        if (chatIdStr) jsonBody.chat_id = chatIdStr;
        if (imageUrl) {
          jsonBody.avatar = imageUrl;
          jsonBody.avatar_url = imageUrl;
          jsonBody.image = imageUrl;
        }
        res = await this.requestJson<Supporter>(
          '/supporters',
          {
            method: 'POST',
            body: JSON.stringify(jsonBody),
          },
          'خطا در افزودن پشتیبان'
        );
      }
    } else {
      const jsonBody: Record<string, unknown> = {
        name: nameStr,
        phone: phoneStr,
        grade: gradeNum,
        field: fieldVal,
      };
      if (descStr) jsonBody.description = descStr;
      if (chatIdStr) jsonBody.chat_id = chatIdStr;
      if (imageUrl) {
        jsonBody.avatar = imageUrl;
        jsonBody.avatar_url = imageUrl;
        jsonBody.image = imageUrl;
      }
      res = await this.requestJson<Supporter>(
        '/supporters',
        {
          method: 'POST',
          body: JSON.stringify(jsonBody),
        },
        'خطا در افزودن پشتیبان'
      );
    }

    if (res.data?.id) {
      const idKey = String(res.data.id);
      if (descStr) saveLocalSupporterDescription(idKey, descStr);
      if (imageUrl) saveLocalSupporterAvatar(idKey, imageUrl);
    }

    return res;
  }

  /**
   * PUT /api/v1/supporters/{id} (multipart/form-data or application/json)
   * Supports image/avatar upload alongside name, grade, field, phone, description, chat_id, is_active, and password.
   */
  async updateSupporter(
    id: number,
    payload: {
      name: string;
      grade: number;
      field: AcademicField;
      description?: string | null;
      phone?: string | number | null;
      is_active?: number | boolean;
      chat_id?: string | number | null;
      password?: string;
      image?: File | null;
      image_url?: string | null;
      avatar?: File | string | null;
      avatar_url?: string | null;
    }
  ): Promise<ApiEnvelope<Supporter>> {
    const nameStr = safeTrim(payload.name);
    const gradeNum = Number(payload.grade);
    const fieldVal = payload.field;
    const descStr = payload.description !== undefined ? safeTrim(payload.description) : undefined;
    const phoneStr = payload.phone !== undefined ? safeTrim(payload.phone) : undefined;
    const isActiveVal = payload.is_active !== undefined ? (payload.is_active ? 1 : 0) : undefined;
    const chatIdStr = payload.chat_id !== undefined ? safeTrim(payload.chat_id) : undefined;
    const imageFile =
      payload.image instanceof File
        ? payload.image
        : payload.avatar instanceof File
          ? payload.avatar
          : null;
    const imageUrl =
      safeTrim(payload.image_url) ||
      (typeof payload.avatar === 'string' ? safeTrim(payload.avatar) : '') ||
      safeTrim(payload.avatar_url);

    let res: ApiEnvelope<Supporter>;

    if (imageFile) {
      const formData = new FormData();
      formData.append('_method', 'PUT');
      formData.append('name', nameStr);
      formData.append('grade', String(gradeNum));
      formData.append('field', fieldVal);
      if (descStr !== undefined) formData.append('description', descStr);
      if (phoneStr !== undefined) formData.append('phone', phoneStr);
      if (isActiveVal !== undefined) formData.append('is_active', String(isActiveVal));
      if (chatIdStr !== undefined) formData.append('chat_id', chatIdStr);
      if (payload.password) formData.append('password', payload.password);
      formData.append('avatar', imageFile);
      formData.append('image', imageFile);

      try {
        res = await this.requestJson<Supporter>(
          `/supporters/${id}`,
          {
            method: 'POST',
            headers: { 'X-HTTP-Method-Override': 'PUT' },
            body: formData,
          },
          'خطا در ویرایش پشتیبان'
        );
      } catch {
        const jsonBody: Record<string, unknown> = {
          name: nameStr,
          grade: gradeNum,
          field: fieldVal,
        };
        if (descStr !== undefined) jsonBody.description = descStr;
        if (phoneStr !== undefined) jsonBody.phone = phoneStr || null;
        if (isActiveVal !== undefined) jsonBody.is_active = isActiveVal;
        if (chatIdStr !== undefined) jsonBody.chat_id = chatIdStr;
        if (payload.password) jsonBody.password = payload.password;
        if (imageUrl) {
          jsonBody.avatar = imageUrl;
          jsonBody.avatar_url = imageUrl;
          jsonBody.image = imageUrl;
        }

        res = await this.requestJson<Supporter>(
          `/supporters/${id}`,
          {
            method: 'PUT',
            body: JSON.stringify(jsonBody),
          },
          'خطا در ویرایش پشتیبان'
        );
      }
    } else {
      const jsonBody: Record<string, unknown> = {
        name: nameStr,
        grade: gradeNum,
        field: fieldVal,
      };
      if (descStr !== undefined) jsonBody.description = descStr;
      if (phoneStr !== undefined) jsonBody.phone = phoneStr || null;
      if (isActiveVal !== undefined) jsonBody.is_active = isActiveVal;
      if (chatIdStr !== undefined) jsonBody.chat_id = chatIdStr;
      if (payload.password) jsonBody.password = payload.password;
      if (
        payload.image_url !== undefined ||
        payload.avatar !== undefined ||
        payload.avatar_url !== undefined
      ) {
        jsonBody.avatar = imageUrl || null;
        jsonBody.avatar_url = imageUrl || null;
        jsonBody.image = imageUrl || null;
      }

      res = await this.requestJson<Supporter>(
        `/supporters/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(jsonBody),
        },
        'خطا در ویرایش پشتیبان'
      );
    }

    const idKey = String(id);
    if (descStr !== undefined) {
      if (descStr) saveLocalSupporterDescription(idKey, descStr);
      else removeLocalSupporterDescription(idKey);
    }
    if (
      payload.image_url !== undefined ||
      payload.avatar !== undefined ||
      payload.avatar_url !== undefined ||
      imageFile
    ) {
      if (imageUrl) saveLocalSupporterAvatar(idKey, imageUrl);
      else removeLocalSupporterAvatar(idKey);
    }

    return res;
  }

  async deleteSupporter(id: number): Promise<ApiEnvelope<null>> {
    removeLocalSupporterDescription(String(id));
    removeLocalSupporterAvatar(String(id));
    return this.requestJson<null>(
      `/supporters/${id}`,
      { method: 'DELETE' },
      'خطا در حذف پشتیبان'
    );
  }

  // Student → Supporter Assignments (/api/v1/assignments*)
  async getAssignmentStudents(
    params?: AssignmentStudentsQuery
  ): Promise<ApiEnvelope<AssignmentStudentRow[]>> {
    const query = new URLSearchParams();
    query.set('status', params?.status || 'all');
    if (params?.page) query.set('page', String(params.page));
    query.set('per_page', String(params?.per_page || 100));
    if (safeTrim(params?.search)) query.set('search', safeTrim(params?.search));
    if (safeTrim(params?.field)) query.set('field', safeTrim(params?.field));
    if (params?.grade !== undefined && params.grade !== '') {
      query.set('grade', String(params.grade));
    }
    if (params?.supporter_id !== undefined && params.supporter_id !== '') {
      query.set('supporter_id', String(params.supporter_id));
    }
    if (params?.include_inactive) {
      query.set('include_inactive', 'true');
    }

    const qs = query.toString();
    const res = await this.requestJson<unknown>(
      `/assignments/students${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری لیست وضعیت پشتیبان دانش‌آموزان'
    );

    const rawData = res.data;
    const rawList: Array<Record<string, unknown>> = Array.isArray(rawData)
      ? (rawData as Array<Record<string, unknown>>)
      : rawData &&
          typeof rawData === 'object' &&
          Array.isArray((rawData as Record<string, unknown>).items)
        ? ((rawData as Record<string, unknown>).items as Array<Record<string, unknown>>)
        : rawData &&
            typeof rawData === 'object' &&
            Array.isArray((rawData as Record<string, unknown>).students)
          ? ((rawData as Record<string, unknown>).students as Array<Record<string, unknown>>)
          : [];

    return {
      ...res,
      data: rawList.map((item) => normalizeAssignmentStudentRow(item)),
    };
  }

  async assignStudentToSupporter(
    payload: AssignStudentRequest
  ): Promise<ApiEnvelope<SupportAssignment>> {
    const body: Record<string, unknown> = {
      student_id: Number(payload.student_id),
      supporter_id: Number(payload.supporter_id),
    };
    if (payload.note !== undefined) {
      body.note = safeTrim(payload.note) || null;
    }

    const res = await this.requestJson<Record<string, unknown>>(
      '/assignments',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در تخصیص دانش‌آموز به پشتیبان'
    );

    return {
      ...res,
      data: normalizeSupportAssignment(res.data || body),
    };
  }

  async unassignStudentSupporter(
    studentId: number
  ): Promise<ApiEnvelope<SupportAssignment>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/assignments/${studentId}`,
      { method: 'DELETE' },
      'خطا در لغو تخصیص پشتیبان دانش‌آموز'
    );
    return {
      ...res,
      data: normalizeSupportAssignment(res.data || { student_id: studentId, supporter_id: null }),
    };
  }

  async getSupporterAssignedStudents(
    supporterId: number
  ): Promise<ApiEnvelope<AssignmentStudentRow[]>> {
    const res = await this.requestJson<unknown>(
      `/assignments/supporters/${supporterId}/students`,
      {},
      'خطا در بارگذاری لیست دانش‌آموزان پشتیبان'
    );

    const rawData = res.data;
    const rawList: Array<Record<string, unknown>> = Array.isArray(rawData)
      ? (rawData as Array<Record<string, unknown>>)
      : rawData &&
          typeof rawData === 'object' &&
          Array.isArray((rawData as Record<string, unknown>).items)
        ? ((rawData as Record<string, unknown>).items as Array<Record<string, unknown>>)
        : rawData &&
            typeof rawData === 'object' &&
            Array.isArray((rawData as Record<string, unknown>).students)
          ? ((rawData as Record<string, unknown>).students as Array<Record<string, unknown>>)
          : [];

    return {
      ...res,
      data: rawList.map((item) => normalizeAssignmentStudentRow(item)),
    };
  }

  async getStudentAssignmentHistory(
    studentId: number
  ): Promise<ApiEnvelope<AssignmentHistoryEntry[]>> {
    const res = await this.requestJson<unknown>(
      `/assignments/history/${studentId}`,
      {},
      'خطا در بارگذاری تاریخچه پشتیبان دانش‌آموز'
    );

    const rawData = res.data;
    const rawList: Array<Record<string, unknown>> = Array.isArray(rawData)
      ? (rawData as Array<Record<string, unknown>>)
      : rawData &&
          typeof rawData === 'object' &&
          Array.isArray((rawData as Record<string, unknown>).items)
        ? ((rawData as Record<string, unknown>).items as Array<Record<string, unknown>>)
        : rawData &&
            typeof rawData === 'object' &&
            Array.isArray((rawData as Record<string, unknown>).history)
          ? ((rawData as Record<string, unknown>).history as Array<Record<string, unknown>>)
          : [];

    return {
      ...res,
      data: rawList.map((item, idx) => normalizeAssignmentHistoryEntry(item, idx)),
    };
  }

  async runAssignmentInitialFill(
    payload?: AssignmentInitialFillRequest
  ): Promise<ApiEnvelope<AssignmentInitialFillReport>> {
    const dryRun = payload?.dry_run ?? true;
    const body: Record<string, unknown> = {
      dry_run: dryRun,
      only_unassigned: payload?.only_unassigned ?? true,
    };
    if (Array.isArray(payload?.student_ids) && payload.student_ids.length > 0) {
      body.student_ids = payload.student_ids.map((id) => Number(id));
    }

    const res = await this.requestJson<Record<string, unknown>>(
      '/assignments/initial-fill',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در اجرای تخصیص خودکار اولیه پشتیبان'
    );

    return {
      ...res,
      data: normalizeInitialFillReport(res.data || {}, dryRun),
    };
  }

  // Exams (/api/v1/exams*)
  async getExamDates(monthFilter?: string): Promise<ApiEnvelope<{ dates: ExamDateSummary[] }>> {
    const query = new URLSearchParams({ per_page: '100' });
    if (monthFilter) query.set('month', monthFilter);
    const res = await this.requestJson<{ dates: ExamDateSummary[] } | ExamDateSummary[]>(
      `/exams/dates?${query.toString()}`,
      {},
      'خطا در بارگذاری آزمون‌ها'
    );
    const rawDates = Array.isArray(res.data) ? res.data : res.data?.dates || [];
    let dates: ExamDateSummary[] = rawDates.map((d) => ({
      ...d,
      exam_date: safeTrim(d.exam_date),
      student_count: safeNumber(d.student_count),
      subject_count: safeNumber(d.subject_count),
      avg_percentage: safeNumber(d.avg_percentage),
    }));
    if (monthFilter) {
      dates = dates.filter((d) => d.exam_date?.startsWith(monthFilter));
    }
    return { ...res, data: { dates } };
  }

  async getExamStudents(
    examDate: string,
    params: GetExamStudentsQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ students: ExamStudentSummary[] }>> {
    const query = new URLSearchParams({
      exam_date: examDate,
      page: String(Math.max(1, safeNumber(params.page, 1))),
      per_page: String(Math.max(1, safeNumber(params.per_page, 20))),
    });
    if (params.sort) query.set('sort', params.sort);
    if (params.order) query.set('order', params.order);

    const res = await this.requestJson<{ students: ExamStudentSummary[] } | ExamStudentSummary[]>(
      `/exams/students?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری لیست شرکت‌کنندگان'
    );
    const rawStudents = Array.isArray(res.data) ? res.data : res.data?.students || [];
    const students: ExamStudentSummary[] = rawStudents.map((s) => ({
      ...s,
      student_id: safeNumber(s.student_id),
      name: safeTrim(s.name),
      grade: safeNumber(s.grade, 12),
      subject_count: safeNumber(s.subject_count),
      avg_percentage: safeNumber(s.avg_percentage),
    }));
    return { ...res, data: { students } };
  }

  async getExamDetails(
    examDate: string,
    studentId: number,
    examSessionId?: number | null
  ): Promise<ApiEnvelope<ExamDetailsResponse>> {
    const query = new URLSearchParams({
      exam_date: examDate,
      student_id: String(studentId),
    });
    if (examSessionId && examSessionId > 0) {
      query.set('exam_session_id', String(examSessionId));
    }
    const res = await this.requestJson<ExamDetailsResponse>(
      `/exams/details?${query.toString()}`,
      {},
      'خطا در بارگذاری جزئیات کارنامه'
    );
    const rawSessions = Array.isArray(res.data?.exam_sessions)
      ? res.data.exam_sessions.map((s) =>
          normalizeExamSession(s as unknown as Record<string, unknown>)
        )
      : [];
    return {
      ...res,
      data: {
        ...normalizeExamDetails(res.data),
        comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
        exam_sessions: rawSessions,
      },
    };
  }

  /**
   * GET /api/v1/exams?student_id={id}&date_from={YYYY-MM-DD}&date_to={YYYY-MM-DD}&page=1&per_page=20&sort=exam_date&order=desc
   * Accessible by `admin`, `teacher`, `supporter` (returns exam rows with `id` and `student_name`).
   */
  async getExamsList(
    params: GetExamsListQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ exams: ExamListItem[] }>> {
    const query = new URLSearchParams({
      page: String(Math.max(1, safeNumber(params.page, 1))),
      per_page: String(Math.max(1, safeNumber(params.per_page, 20))),
    });
    if (
      params.student_id !== undefined &&
      params.student_id !== null &&
      safeTrim(params.student_id) !== ''
    ) {
      query.set('student_id', safeTrim(params.student_id));
    }
    if (safeTrim(params.date_from)) {
      query.set('date_from', safeTrim(params.date_from));
    }
    if (safeTrim(params.date_to)) {
      query.set('date_to', safeTrim(params.date_to));
    }
    if (params.sort) query.set('sort', params.sort);
    if (params.order) query.set('order', params.order);

    const res = await this.requestJson<
      { exams?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>
    >(
      `/exams?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری لیست نتایج آزمون'
    );

    const rawExams = Array.isArray(res.data) ? res.data : res.data?.exams || [];
    return {
      ...res,
      data: {
        exams: rawExams.map((row) => normalizeExamListItem(row)),
      },
    };
  }

  /**
   * Loads all exam subject rows within a Gregorian date range (`dateFrom..dateTo`),
   * paginating automatically if the backend splits the week across multiple pages.
   */
  async getExamsForDateRange(
    dateFrom: string,
    dateTo: string,
    signal?: AbortSignal
  ): Promise<ExamListItem[]> {
    const firstPage = await this.getExamsList(
      {
        date_from: dateFrom,
        date_to: dateTo,
        page: 1,
        per_page: 200,
        sort: 'exam_date',
        order: 'desc',
      },
      signal
    );

    const allRows: ExamListItem[] = [...(firstPage.data?.exams || [])];
    const totalPages = Math.min(30, Math.max(1, safeNumber(firstPage.pagination?.total_pages, 1)));

    if (totalPages > 1) {
      const remainingPages = Array.from({ length: totalPages - 1 }, (_, idx) => idx + 2);
      const responses = await Promise.all(
        remainingPages.map((pageNum) =>
          this.getExamsList(
            {
              date_from: dateFrom,
              date_to: dateTo,
              page: pageNum,
              per_page: 200,
              sort: 'exam_date',
              order: 'desc',
            },
            signal
          )
        )
      );
      for (const pageRes of responses) {
        if (pageRes.data?.exams?.length) {
          allRows.push(...pageRes.data.exams);
        }
      }
    }

    return allRows;
  }

  /**
   * PATCH /api/v1/exams/{id} (with 405 fallback to PUT /api/v1/exams/{id})
   * Permitted for `admin` and `teacher` roles only.
   * Never sends `percentage` (computed server-side: ROUND((correct / total_q) * 100, 2)).
   */
  async updateExamResult(
    id: number,
    payload: UpdateExamResultRequest
  ): Promise<ApiEnvelope<{ exam: ExamListItem }>> {
    const body: Record<string, unknown> = {};
    if (payload.exam_date !== undefined) {
      body.exam_date = safeTrim(payload.exam_date);
    }
    if (payload.subject_id !== undefined) {
      body.subject_id =
        payload.subject_id !== null && Number(payload.subject_id) >= 1
          ? Number(payload.subject_id)
          : null;
    }
    if (payload.topic_ids !== undefined) {
      body.topic_ids = Array.isArray(payload.topic_ids)
        ? payload.topic_ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id >= 1)
        : null;
    }
    if (payload.subject !== undefined) {
      body.subject = safeTrim(payload.subject);
    }
    if (payload.chapter !== undefined) {
      const cleanChapter = safeTrim(payload.chapter);
      body.chapter = cleanChapter !== '' ? cleanChapter : null;
    }
    if (payload.total_q !== undefined) {
      body.total_q = Number(payload.total_q);
    }
    if (payload.correct !== undefined) {
      body.correct = Number(payload.correct);
    }
    if (payload.wrong !== undefined) {
      body.wrong = Number(payload.wrong);
    }
    if (payload.skipped !== undefined) {
      body.skipped = Number(payload.skipped);
    }
    if (payload.student_id !== undefined && Number(payload.student_id) >= 1) {
      body.student_id = Number(payload.student_id);
    }

    const endpoint = `/exams/${Number(id)}`;
    const bodyStr = JSON.stringify(body);

    let usedMethod: 'PATCH' | 'PUT' = 'PATCH';
    let res = await this.fetch(endpoint, {
      method: 'PATCH',
      body: bodyStr,
    });

    if (res.status === 405) {
      usedMethod = 'PUT';
      res = await this.fetch(endpoint, {
        method: 'PUT',
        body: bodyStr,
      });
    }

    let json: ApiEnvelope<{ exam?: Record<string, unknown> } | Record<string, unknown>>;
    try {
      json = (await res.json()) as ApiEnvelope<
        { exam?: Record<string, unknown> } | Record<string, unknown>
      >;
    } catch {
      const fallbackByStatus =
        res.status === 401
          ? 'نشست منقضی شده یا توکن نامعتبر است'
          : res.status === 403
            ? 'فقط مدرس و مدیر امکان ویرایش نتایج آزمون را دارند'
            : res.status === 404
              ? 'نتیجه آزمون مورد نظر یافت نشد'
              : 'خطا در ویرایش نتیجه آزمون';
      const err = new Error(fallbackByStatus) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    if (!res.ok || json.success === false) {
      const fallbackByStatus =
        res.status === 401
          ? 'نشست منقضی شده یا توکن نامعتبر است'
          : res.status === 403
            ? 'فقط مدرس و مدیر امکان ویرایش نتایج آزمون را دارند'
            : res.status === 404
              ? 'نتیجه آزمون مورد نظر یافت نشد'
              : 'خطا در ویرایش نتیجه آزمون';
      const msg = extractErrorMessage(json.error, fallbackByStatus);
      const err = new Error(msg) as Error & { status?: number; code?: string };
      err.status = res.status;
      if (json.error && typeof json.error === 'object' && json.error.code) {
        err.code = json.error.code;
      }
      throw err;
    }

    recordClientActivityLog({
      actorName: this.currentActorName,
      actorRole: this.currentActorRole || 'unknown',
      method: usedMethod,
      path: endpoint,
      bodyObj: body,
    });

    const rawData = json.data as { exam?: Record<string, unknown> } | Record<string, unknown> | null;
    const rawExamObj: Record<string, unknown> =
      rawData &&
      typeof rawData === 'object' &&
      'exam' in rawData &&
      rawData.exam &&
      typeof rawData.exam === 'object'
        ? (rawData.exam as Record<string, unknown>)
        : rawData && typeof rawData === 'object'
          ? (rawData as Record<string, unknown>)
          : {};

    return {
      success: true,
      data: {
        exam: normalizeExamListItem({ id, ...body, ...rawExamObj }),
      },
      pagination: json.pagination ?? null,
      error: null,
    };
  }

  /**
   * DELETE /api/v1/exams?student_id={id}&exam_date={YYYY-MM-DD}
   * Deletes an entire exam (all subject rows) for one student on one date,
   * including its comments and share links.
   * Permitted for `admin` and `internal_manager` roles only.
   */
  async deleteExam(params: {
    student_id: number;
    exam_date: string;
  }): Promise<ApiEnvelope<{ deleted: number; student_id: number; exam_date: string }>> {
    const studentId = Number(params.student_id);
    const examDate = safeTrim(params.exam_date);
    const query = new URLSearchParams({
      student_id: String(studentId),
      exam_date: examDate,
    });
    const endpoint = `/exams?${query.toString()}`;
    const fallbackByStatus = (status: number): string =>
      status === 401
        ? 'نشست منقضی شده یا توکن نامعتبر است'
        : status === 403
          ? 'فقط مدیر امکان حذف آزمون را دارد'
          : status === 404
            ? 'آزمونی برای حذف یافت نشد'
            : 'خطا در حذف آزمون';

    const res = await this.fetch(endpoint, { method: 'DELETE' });

    let json: ApiEnvelope<{ deleted?: number; student_id?: number; exam_date?: string }>;
    try {
      json = (await res.json()) as ApiEnvelope<{
        deleted?: number;
        student_id?: number;
        exam_date?: string;
      }>;
    } catch {
      const err = new Error(fallbackByStatus(res.status)) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    if (!res.ok || json.success === false) {
      const msg = extractErrorMessage(json.error, fallbackByStatus(res.status));
      const err = new Error(msg) as Error & { status?: number; code?: string };
      err.status = res.status;
      if (json.error && typeof json.error === 'object' && json.error.code) {
        err.code = json.error.code;
      }
      throw err;
    }

    recordClientActivityLog({
      actorName: this.currentActorName,
      actorRole: this.currentActorRole || 'unknown',
      method: 'DELETE',
      path: endpoint,
      bodyObj: { student_id: studentId, exam_date: examDate },
    });

    const data = json.data || {};
    return {
      success: true,
      data: {
        deleted: safeNumber(data.deleted, 0),
        student_id: safeNumber(data.student_id, studentId),
        exam_date: safeTrim(data.exam_date) || examDate,
      },
      pagination: json.pagination ?? null,
      error: null,
    };
  }

  /**
   * PUT /api/v1/exams/comments
   * OpenAPI schema: ExamCommentUpsertRequest { student_id, exam_date, body }
   */
  async upsertExamComment(payload: {
    student_id: number;
    exam_date: string;
    body: string;
  }): Promise<
    ApiEnvelope<{
      comment: import('../types').ExamComment;
      comments: import('../types').ExamComment[];
    }>
  > {
    return this.requestJson(
      '/exams/comments',
      {
        method: 'PUT',
        body: JSON.stringify({
          student_id: Number(payload.student_id),
          exam_date: safeTrim(payload.exam_date),
          body: safeTrim(payload.body),
        }),
      },
      'خطا در ثبت نظر روی کارنامه'
    );
  }

  /**
   * GET /api/v1/exams/share-links?student_id=...&exam_date=...
   * OpenAPI operationId: examListShareLinks
   */
  async getExamShareLinks(params?: {
    student_id?: number;
    exam_date?: string;
  }): Promise<ApiEnvelope<{ links: import('../types').ExamShareLinkItem[] }>> {
    const query = new URLSearchParams();
    if (params?.student_id && Number(params.student_id) > 0) {
      query.set('student_id', String(params.student_id));
    }
    if (params?.exam_date && safeTrim(params.exam_date)) {
      query.set('exam_date', safeTrim(params.exam_date));
    }
    const qs = query.toString();
    const res = await this.requestJson<
      { links?: import('../types').ExamShareLinkItem[] } | import('../types').ExamShareLinkItem[]
    >(
      `/exams/share-links${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری لینک‌های اشتراک کارنامه'
    );
    const rawLinks = Array.isArray(res.data) ? res.data : res.data?.links || [];
    const { normalizeExamShareLinkItem } = await import('./exam-math');
    const links = rawLinks.map((item) => normalizeExamShareLinkItem(item));
    return {
      ...res,
      data: { links },
    };
  }

  /**
   * POST /api/v1/exams/share-links
   * OpenAPI operationId: examCreateShareLink
   */
  async createExamShareLink(
    payload: import('../types').ExamShareLinkCreateRequest
  ): Promise<ApiEnvelope<import('../types').ExamShareLinkResponse>> {
    const body: Record<string, unknown> = {
      student_id: Number(payload.student_id),
      exam_date: safeTrim(payload.exam_date),
      send_sms: Boolean(payload.send_sms),
    };
    if (payload.parent_contact_id !== undefined && payload.parent_contact_id !== null) {
      body.parent_contact_id = Number(payload.parent_contact_id);
    }
    if (payload.phone && safeTrim(payload.phone)) {
      body.phone = safeTrim(payload.phone);
    }

    return this.requestJson<import('../types').ExamShareLinkResponse>(
      '/exams/share-links',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ساخت لینک اشتراک کارنامه'
    );
  }

  /**
   * POST /api/v1/exams/share-links/send-sms
   * OpenAPI operationId: examSendShareLinkSms
   */
  async sendExamShareLinkSms(
    payload: import('../types').ExamShareLinkCreateRequest
  ): Promise<ApiEnvelope<import('../types').ExamShareLinkResponse>> {
    const body: Record<string, unknown> = {
      student_id: Number(payload.student_id),
      exam_date: safeTrim(payload.exam_date),
      send_sms: true,
    };
    if (payload.parent_contact_id !== undefined && payload.parent_contact_id !== null) {
      body.parent_contact_id = Number(payload.parent_contact_id);
    }
    if (payload.phone && safeTrim(payload.phone)) {
      body.phone = safeTrim(payload.phone);
    }

    return this.requestJson<import('../types').ExamShareLinkResponse>(
      '/exams/share-links/send-sms',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ارسال پیامک لینک کارنامه به والد'
    );
  }

  /**
   * DELETE /api/v1/exams/share-links/{id} (with fallback to POST /api/v1/exams/share-links/{id}/revoke)
   * OpenAPI operationIds: examRevokeShareLink, examRevokeShareLinkPost
   */
  async revokeExamShareLink(
    id: number
  ): Promise<ApiEnvelope<{ link: import('../types').ExamShareLinkItem }>> {
    try {
      return await this.requestJson<{ link: import('../types').ExamShareLinkItem }>(
        `/exams/share-links/${Number(id)}`,
        { method: 'DELETE' },
        'خطا در ابطال لینک اشتراک کارنامه'
      );
    } catch {
      return this.requestJson<{ link: import('../types').ExamShareLinkItem }>(
        `/exams/share-links/${Number(id)}/revoke`,
        { method: 'POST' },
        'خطا در ابطال لینک اشتراک کارنامه'
      );
    }
  }

  /**
   * GET /api/v1/public/exam-results/{token}
   * OpenAPI operationId: publicGetSharedExamResult
   */
  async getPublicSharedExamResult(
    token: string
  ): Promise<ApiEnvelope<import('../types').PublicSharedExamResult>> {
    const res = await this.requestJson<import('../types').PublicSharedExamResult>(
      `/public/exam-results/${encodeURIComponent(safeTrim(token))}`,
      {},
      'لینک نتیجه آزمون معتبر نیست یا منقضی شده است'
    );
    const { normalizeExamSubject } = await import('./exam-math');
    const subjects = Array.isArray(res.data?.subjects)
      ? res.data.subjects.map((s) => normalizeExamSubject(s))
      : [];
    const avg_percentage =
      subjects.length > 0
        ? Math.round((subjects.reduce((sum, s) => sum + s.percentage, 0) / subjects.length) * 10) /
          10
        : safeNumber(res.data?.avg_percentage);

    return {
      ...res,
      data: {
        ...res.data,
        student_name: safeTrim(res.data?.student_name || res.data?.student?.name),
        student: {
          name: safeTrim(res.data?.student?.name || res.data?.student_name),
          grade: res.data?.student?.grade ?? null,
          field: res.data?.student?.field ?? null,
        },
        exam_date: safeTrim(res.data?.exam_date),
        subjects,
        avg_percentage,
        comments: Array.isArray(res.data?.comments) ? res.data.comments : [],
      },
    };
  }

  async getStudentExamTrend(
    studentId: number,
    currentExamDate?: string | null,
    currentDetails?: ExamDetailsResponse | null
  ): Promise<StudentExamTrendPoint[]> {
    const collectedRows: RawStudentExamHistoryRow[] = [];

    try {
      const query = new URLSearchParams({
        student_id: String(studentId),
        per_page: '200',
      });
      const res = await this.requestJson<
        { exams?: RawStudentExamHistoryRow[] } | RawStudentExamHistoryRow[]
      >(`/exams?${query.toString()}`, {}, 'خطا در بارگذاری روند آزمون‌های دانش‌آموز');
      const exams = Array.isArray(res.data) ? res.data : res.data?.exams || [];
      if (exams.length > 0) {
        collectedRows.push(...exams);
      }
    } catch {
      // Fallback to /exams/dates or /students/{id}/analytics/exam-trend below
    }

    if (collectedRows.length === 0) {
      try {
        const res = await this.requestJson<
          { dates?: RawStudentExamHistoryRow[] } | RawStudentExamHistoryRow[]
        >(
          `/exams/dates?student_id=${encodeURIComponent(String(studentId))}&per_page=50`,
          {},
          'خطا در بارگذاری تاریخ‌های آزمون دانش‌آموز'
        );
        const dates = Array.isArray(res.data) ? res.data : res.data?.dates || [];
        if (dates.length > 0) {
          collectedRows.push(...dates);
        }
      } catch {
        // Fallback to analytics/exam-trend
      }
    }

    if (collectedRows.length === 0) {
      try {
        const res = await this.requestJson<
          | { trend?: RawStudentExamHistoryRow[]; exams?: RawStudentExamHistoryRow[] }
          | RawStudentExamHistoryRow[]
        >(
          `/students/${encodeURIComponent(String(studentId))}/analytics/exam-trend`,
          {},
          'خطا در بارگذاری روند آزمون'
        );
        const trend = Array.isArray(res.data)
          ? res.data
          : res.data?.trend || res.data?.exams || [];
        if (trend.length > 0) {
          collectedRows.push(...trend);
        }
      } catch {
        // Use currentDetails if available
      }
    }

    return buildStudentExamTrend(collectedRows, {
      currentExamDate,
      currentDetails,
      limit: 5,
    });
  }

  async submitExamEntry(payload: {
    student_id: number;
    exam_date: string;
    exam_session_id?: number | null;
    subjects: Array<SubjectResult | ExamEntrySubmitSubject>;
  }): Promise<ApiEnvelope<{ inserted: number; exam_session_id?: number | null }>> {
    return this.requestJson<{ inserted: number; exam_session_id?: number | null }>(
      '/exams',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'خطا در ثبت نتایج آزمون'
    );
  }

  // Lernito Shelves, Exam Sessions & Curriculum Tree (/api/v1/admin/lernito/shelves, /exam-sessions, /curriculum)
  async getLernitoShelves(
    params: GetLernitoShelvesQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ shelves: LernitoShelf[] }>> {
    const query = new URLSearchParams({
      page: String(Math.max(1, safeNumber(params.page, 1))),
      per_page: String(Math.max(1, safeNumber(params.per_page, 30))),
    });
    if (safeTrim(params.account)) query.set('account', safeTrim(params.account));
    if (safeTrim(params.q)) query.set('q', safeTrim(params.q));
    if (params.student_id && params.student_id > 0) {
      query.set('student_id', String(params.student_id));
    }
    if (params.active_only !== undefined) {
      query.set('active_only', params.active_only ? 'true' : 'false');
    }

    const res = await this.requestJson<unknown>(
      `/admin/lernito/shelves?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری لیست شلف‌های لرنیتو'
    );

    const rawList = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'shelves',
      'items',
      'rows',
      'data',
    ]);
    return {
      ...res,
      data: {
        shelves: rawList.map((item) => normalizeLernitoShelf(item)),
      },
    };
  }

  async getStudentShelves(studentId: number): Promise<ApiEnvelope<{ shelves: LernitoShelf[] }>> {
    const res = await this.requestJson<unknown>(
      `/students/${Number(studentId)}/shelves`,
      {},
      'خطا در بارگذاری شلف‌های منتسب به دانش‌آموز'
    );
    const rawList = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'shelves',
      'items',
      'assignments',
    ]);
    return {
      ...res,
      data: {
        shelves: rawList.map((item) => ({
          ...normalizeLernitoShelf(item),
          is_assigned: true,
        })),
      },
    };
  }

  async assignStudentShelf(
    studentId: number,
    shelfId: number,
    notes?: string | null
  ): Promise<ApiEnvelope<Record<string, unknown>>> {
    return this.requestJson<Record<string, unknown>>(
      `/students/${Number(studentId)}/shelves`,
      {
        method: 'POST',
        body: JSON.stringify({
          shelf_id: Number(shelfId),
          ...(notes !== undefined ? { notes: safeTrim(notes) || null } : {}),
        }),
      },
      'خطا در انتساب شلف به دانش‌آموز'
    );
  }

  async unassignStudentShelf(
    studentId: number,
    shelfId: number
  ): Promise<ApiEnvelope<Record<string, unknown>>> {
    return this.requestJson<Record<string, unknown>>(
      `/students/${Number(studentId)}/shelves/${Number(shelfId)}`,
      { method: 'DELETE' },
      'خطا در حذف انتساب شلف از دانش‌آموز'
    );
  }

  async getExamSessions(params: {
    student_id?: number;
    exam_date?: string;
    shelf_id?: number;
    page?: number;
    per_page?: number;
  } = {}): Promise<ApiEnvelope<{ sessions: ExamSession[] }>> {
    const query = new URLSearchParams({
      page: String(Math.max(1, safeNumber(params.page, 1))),
      per_page: String(Math.max(1, safeNumber(params.per_page, 20))),
    });
    if (params.student_id && params.student_id > 0) {
      query.set('student_id', String(params.student_id));
    }
    if (safeTrim(params.exam_date)) {
      query.set('exam_date', safeTrim(params.exam_date));
    }
    if (params.shelf_id && params.shelf_id > 0) {
      query.set('shelf_id', String(params.shelf_id));
    }
    const res = await this.requestJson<unknown>(
      `/exam-sessions?${query.toString()}`,
      {},
      'خطا در بارگذاری جلسات آزمون'
    );
    const rawList = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'sessions',
      'exam_sessions',
      'items',
    ]);
    return {
      ...res,
      data: {
        sessions: rawList.map((item) => normalizeExamSession(item)),
      },
    };
  }

  async createExamSession(payload: {
    student_id: number;
    shelf_id: number;
    exam_date: string;
  }): Promise<ApiEnvelope<ExamSession>> {
    const res = await this.requestJson<Record<string, unknown>>(
      '/exam-sessions',
      {
        method: 'POST',
        body: JSON.stringify({
          student_id: Number(payload.student_id),
          shelf_id: Number(payload.shelf_id),
          exam_date: safeTrim(payload.exam_date),
        }),
      },
      'خطا در اتصال شلف لرنیتو به جلسه آزمون'
    );
    return {
      ...res,
      data: normalizeExamSession(res.data || {}),
    };
  }

  async getExamSession(id: number): Promise<ApiEnvelope<ExamSession>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/exam-sessions/${Number(id)}`,
      {},
      'خطا در دریافت جزئیات جلسه آزمون'
    );
    return {
      ...res,
      data: normalizeExamSession(res.data || {}),
    };
  }

  async updateExamSessionTopics(
    id: number,
    topics: ExamSessionTopicUpdateItem[]
  ): Promise<ApiEnvelope<ExamSession>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/exam-sessions/${Number(id)}/topics`,
      {
        method: 'PUT',
        body: JSON.stringify({ topics }),
      },
      'خطا در ذخیره ویرایش دروس و مباحث جلسه آزمون'
    );
    return {
      ...res,
      data: normalizeExamSession(res.data || { id }),
    };
  }

  async recalculateExamSessionTopics(id: number): Promise<ApiEnvelope<ExamSession>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/exam-sessions/${Number(id)}/recalculate`,
      { method: 'POST' },
      'خطا در بازمحاسبه پیشنهادهای خودکار جلسه آزمون'
    );
    return {
      ...res,
      data: normalizeExamSession(res.data || { id }),
    };
  }

  async autocompleteCurriculum(
    params: CurriculumAutocompleteQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ nodes: CurriculumNode[] }>> {
    const query = new URLSearchParams();
    if (safeTrim(params.q)) query.set('q', safeTrim(params.q));
    if (params.student_id && params.student_id > 0) {
      query.set('student_id', String(params.student_id));
    }
    if (params.subject_id && params.subject_id > 0) {
      query.set('subject_id', String(params.subject_id));
    }
    if (params.parent_id !== undefined && params.parent_id >= 0) {
      query.set('parent_id', String(params.parent_id));
    }
    if (safeTrim(params.node_types)) {
      query.set('node_types', safeTrim(params.node_types));
    }
    query.set('limit', String(Math.max(1, safeNumber(params.limit, 25))));

    const res = await this.requestJson<unknown>(
      `/curriculum/autocomplete?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در جستجوی درخت مباحث استاندارد'
    );
    const rawList = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'items',
      'nodes',
      'results',
      'topics',
    ]);
    return {
      ...res,
      data: {
        nodes: rawList.map((n) => normalizeCurriculumNode(n)),
      },
    };
  }

  async getCurriculumNodes(
    params: { parent_id?: number; student_id?: number; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ nodes: CurriculumNode[] }>> {
    const query = new URLSearchParams({
      parent_id: String(Math.max(0, safeNumber(params.parent_id, 0))),
      limit: String(Math.max(1, safeNumber(params.limit, 50))),
    });
    if (params.student_id && params.student_id > 0) {
      query.set('student_id', String(params.student_id));
    }
    const res = await this.requestJson<unknown>(
      `/curriculum/nodes?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری درخت مباحث'
    );
    const rawList = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'nodes',
      'items',
      'children',
    ]);
    return {
      ...res,
      data: {
        nodes: rawList.map((n) => normalizeCurriculumNode(n)),
      },
    };
  }

  async getCurriculumNodePath(id: number): Promise<ApiEnvelope<{ path: CurriculumNode[] }>> {
    const res = await this.requestJson<unknown>(
      `/curriculum/nodes/${Number(id)}/path`,
      {},
      'خطا در دریافت مسیر مبحث'
    );
    const rawList = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'path',
      'nodes',
      'items',
    ]);
    return {
      ...res,
      data: {
        path: rawList.map((n) => normalizeCurriculumNode(n)),
      },
    };
  }

  // Files (/api/v1/files*)
  async getFiles(): Promise<ApiEnvelope<ExamFile[]>> {
    return this.requestJson<ExamFile[]>('/files?per_page=100', {}, 'خطا در بارگذاری فایل‌ها');
  }

  async uploadFile(payload: {
    file: File;
    student_id: number;
    description: string;
  }): Promise<ApiEnvelope<ExamFile>> {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('student_id', String(payload.student_id));
    const desc = safeTrim(payload.description);
    if (desc) {
      formData.append('description', desc);
    }

    return this.requestJson<ExamFile>(
      '/files/upload',
      {
        method: 'POST',
        body: formData,
      },
      'خطا در آپلود فایل'
    );
  }

  getFileDownloadUrl(file: ExamFile): string {
    if (file.path && file.path.startsWith('http')) {
      return file.path;
    }
    return `${this.base}/files/${file.id}/download`;
  }

  async deleteFile(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(`/files/${id}`, { method: 'DELETE' }, 'خطا در حذف فایل');
  }

  // Blog (/api/v1/blog/*)
  async getBlogCategories(): Promise<ApiEnvelope<BlogCategory[]>> {
    const res = await this.requestJson<BlogCategory[] | { categories: BlogCategory[] }>(
      '/blog/categories',
      {},
      'خطا در بارگذاری دسته‌بندی‌های وبلاگ'
    );
    const categories = Array.isArray(res.data)
      ? res.data
      : Array.isArray((res.data as { categories?: BlogCategory[] })?.categories)
        ? (res.data as { categories: BlogCategory[] }).categories
        : [];
    return { ...res, data: categories };
  }

  async uploadBlogImage(file: File): Promise<ApiEnvelope<{ path: string; url: string }>> {
    const formData = new FormData();
    formData.append('image', file);
    return this.requestJson<{ path: string; url: string }>(
      '/blog/images',
      {
        method: 'POST',
        body: formData,
      },
      'خطا در آپلود تصویر'
    );
  }

  async getBlogPosts(
    params: GetBlogPostsQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ posts: BlogPost[] }>> {
    const query = new URLSearchParams({
      page: String(Math.max(1, safeNumber(params.page, 1))),
      per_page: String(Math.max(1, safeNumber(params.per_page, 20))),
    });
    if (params.sort) query.set('sort', params.sort);
    if (params.order) query.set('order', params.order);

    const res = await this.requestJson<{ posts: BlogPost[] } | BlogPost[]>(
      `/blog/posts?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری پست‌های وبلاگ'
    );
    const posts = Array.isArray(res.data) ? res.data : res.data?.posts || [];
    return { ...res, data: { posts } };
  }

  async getBlogPost(id: number): Promise<ApiEnvelope<{ post: BlogPost }>> {
    const res = await this.requestJson<{ post: BlogPost } | BlogPost>(
      `/blog/posts/${id}`,
      {},
      'خطا در دریافت اطلاعات پست'
    );
    const post =
      res.data && typeof res.data === 'object' && 'post' in res.data
        ? (res.data as { post: BlogPost }).post
        : (res.data as BlogPost);
    return { ...res, data: { post } };
  }

  async saveBlogPost(
    payload: {
      title: string;
      slug: string;
      category?: string;
      category_id?: number | null;
      author_name?: string | null;
      cover_image?: string | null;
      cover_image_file?: File | null;
      excerpt?: string;
      content: string;
      meta_description?: string;
      published: boolean;
      published_at?: string | null;
    },
    id?: number | null
  ): Promise<ApiEnvelope<BlogPost>> {
    const endpoint = id ? `/blog/posts/${id}` : '/blog/posts';
    const method = id ? 'PUT' : 'POST';

    if (payload.cover_image_file instanceof File) {
      const formData = new FormData();
      formData.append('title', payload.title);
      formData.append('slug', payload.slug);
      if (payload.category) formData.append('category', payload.category);
      if (payload.category_id !== undefined && payload.category_id !== null) {
        formData.append('category_id', String(payload.category_id));
      }
      formData.append('author_name', payload.author_name ?? '');
      formData.append('excerpt', payload.excerpt ?? '');
      formData.append('content', payload.content);
      formData.append('meta_description', payload.meta_description ?? '');
      formData.append('is_published', payload.published ? '1' : '0');
      if (payload.published_at !== undefined) {
        formData.append('published_at', payload.published_at ?? '');
      }
      formData.append('cover_image_file', payload.cover_image_file);
      return this.requestJson<BlogPost>(
        endpoint,
        {
          method,
          body: formData,
        },
        'خطا در ذخیره پست وبلاگ'
      );
    }

    const { cover_image_file: _ignored, ...jsonPayload } = payload;
    return this.requestJson<BlogPost>(
      endpoint,
      {
        method,
        body: JSON.stringify({
          ...jsonPayload,
          is_published: payload.published ? 1 : 0,
        }),
      },
      'خطا در ذخیره پست وبلاگ'
    );
  }

  async deleteBlogPost(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(`/blog/posts/${id}`, { method: 'DELETE' }, 'خطا در حذف پست وبلاگ');
  }

  // Reports (/api/v1/reports*)
  async getReportsStats(
    dateFrom?: string,
    dateTo?: string
  ): Promise<ApiEnvelope<{ stats: ReportDayStat[] }>> {
    const query = new URLSearchParams();
    if (dateFrom) query.set('date_from', dateFrom);
    if (dateTo) query.set('date_to', dateTo);
    const qs = query.toString();
    const res = await this.requestJson<{ stats: ReportDayStat[] } | ReportDayStat[]>(
      `/reports/stats${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری آمار گزارش‌ها'
    );
    const rawStats = Array.isArray(res.data) ? res.data : res.data?.stats || [];
    const stats: ReportDayStat[] = rawStats.map((r) => ({
      date: safeTrim(r.date),
      replied: safeNumber(r.replied),
      pending: safeNumber(r.pending),
    }));
    return { ...res, data: { stats } };
  }

  // ============================================================================
  // Weekly Appointments & SMS Reminders (/api/v1/appointments*)
  // ============================================================================

  /**
   * GET /api/v1/appointments/sms/preview?week_date=YYYY-MM-DD
   * Normalizes both PHP production backend (`items`, `summary.total`)
   * and `dev-server.mjs` (`students`, `summary.total_students`).
   */
  async getAppointmentsSmsPreview(
    weekDate: string
  ): Promise<
    ApiEnvelope<
      AppointmentSmsPreviewData & {
        items: AppointmentSmsPreviewItem[];
        summary: AppointmentSmsPreviewSummary & { total: number };
      }
    >
  > {
    const query = new URLSearchParams({ week_date: safeTrim(weekDate) });
    const res = await this.requestJson<
      AppointmentSmsPreviewData | AppointmentSmsPreviewItem[]
    >(
      `/appointments/sms/preview?${query.toString()}`,
      {},
      'خطا در دریافت لیست نوبت‌های هفتگی'
    );

    const rawData = res.data;
    const rawItems: AppointmentSmsPreviewItem[] = Array.isArray(rawData)
      ? rawData
      : rawData?.items || rawData?.students || [];

    const normalizedItems: AppointmentSmsPreviewItem[] = rawItems.map((item) => {
      const startTime = item.start_time ? String(item.start_time).slice(0, 5) : null;
      const endTime = item.end_time ? String(item.end_time).slice(0, 5) : null;
      return {
        ...item,
        start_time: startTime,
        end_time: endTime,
        mobile_mask: item.mobile_mask ?? item.mobile ?? null,
        mobile: item.mobile ?? item.mobile_mask ?? null,
        last_appointment_at:
          item.last_appointment_at ?? item.last_sent_appointment_at ?? null,
        active_appointments_count: Number(item.active_appointments_count ?? (item.appointment_id ? 1 : 0)),
        multiple_appointments: Boolean(
          item.multiple_appointments ?? Number(item.active_appointments_count ?? 0) > 1
        ),
        attempts: Number(item.attempts ?? 0),
      };
    });

    const rawSummary = !Array.isArray(rawData) ? rawData?.summary : undefined;
    const computedSummary: AppointmentSmsPreviewSummary & { total: number } = {
      total:
        rawSummary?.total ??
        rawSummary?.total_students ??
        normalizedItems.length,
      total_students:
        rawSummary?.total_students ??
        rawSummary?.total ??
        normalizedItems.length,
      will_send:
        rawSummary?.will_send ??
        normalizedItems.filter((i) => i.status === 'will_send').length,
      already_sent:
        rawSummary?.already_sent ??
        normalizedItems.filter((i) => i.status === 'already_sent').length,
      changed_since_sent:
        rawSummary?.changed_since_sent ??
        normalizedItems.filter((i) => i.status === 'changed_since_sent').length,
      failed:
        rawSummary?.failed ??
        normalizedItems.filter((i) => i.status === 'failed').length,
      no_phone:
        rawSummary?.no_phone ??
        normalizedItems.filter((i) => i.status === 'no_phone').length,
      no_appointment:
        rawSummary?.no_appointment ??
        normalizedItems.filter((i) => i.status === 'no_appointment').length,
      multiple_appointments:
        rawSummary?.multiple_appointments ??
        normalizedItems.filter((i) => i.multiple_appointments).length,
    };

    const weekStart =
      (!Array.isArray(rawData) && rawData?.week_start) || safeTrim(weekDate);
    const weekEnd =
      (!Array.isArray(rawData) && rawData?.week_end) || safeTrim(weekDate);

    return {
      ...res,
      data: {
        ...(Array.isArray(rawData) ? {} : rawData),
        week_start: weekStart,
        week_end: weekEnd,
        summary: computedSummary,
        items: normalizedItems,
      },
    };
  }

  /**
   * POST /api/v1/appointments/sms/send
   * Never sends an empty `student_ids: []` array (omits `student_ids` when empty/null).
   */
  async sendAppointmentsSms(
    payload: PostAppointmentSmsSendRequest
  ): Promise<
    ApiEnvelope<
      AppointmentSmsSendData & { items: AppointmentSmsSendResultItem[] }
    >
  > {
    const body: Record<string, unknown> = {
      week_date: safeTrim(payload.week_date),
      mode: payload.mode || 'unsent',
    };

    if (Array.isArray(payload.student_ids) && payload.student_ids.length > 0) {
      body.student_ids = payload.student_ids.map((id) => Number(id));
    }

    const opId = safeTrim(payload.operation_id);
    if (opId) {
      body.operation_id = opId;
    }

    const res = await this.requestJson<AppointmentSmsSendData>(
      '/appointments/sms/send',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ارسال پیامک نوبت‌ها'
    );

    const rawItems = res.data?.items || res.data?.details || [];
    return {
      ...res,
      data: {
        ...res.data,
        items: rawItems,
      },
    };
  }

  /**
   * GET /api/v1/appointments/sms/log
   * Normalizes `items` (PHP) and `logs` (`dev-server.mjs`).
   */
  async getAppointmentsSmsLog(
    params?: GetAppointmentSmsLogQuery | string
  ): Promise<ApiEnvelope<{ items: AppointmentSmsLogItem[] }>> {
    const query = new URLSearchParams();
    if (typeof params === 'string') {
      if (safeTrim(params)) query.set('week_date', safeTrim(params));
    } else if (params) {
      if (safeTrim(params.week_date)) query.set('week_date', safeTrim(params.week_date));
      if (params.student_id) query.set('student_id', String(params.student_id));
      if (params.status) query.set('status', params.status);
      if (params.page) query.set('page', String(params.page));
      if (params.per_page) {
        query.set('per_page', String(params.per_page));
        query.set('perPage', String(params.per_page));
      }
    }
    const qs = query.toString();
    const res = await this.requestJson<
      | { items?: AppointmentSmsLogItem[]; logs?: AppointmentSmsLogItem[] }
      | AppointmentSmsLogItem[]
    >(
      `/appointments/sms/log${qs ? `?${qs}` : ''}`,
      {},
      'خطا در دریافت تاریخچه پیامک‌ها'
    );

    const rawList = Array.isArray(res.data)
      ? res.data
      : res.data?.items || res.data?.logs || [];

    return {
      ...res,
      data: { items: rawList },
    };
  }

  /**
   * GET /api/v1/appointments
   * Sends both `per_page` and `perPage` for PHP and dev-server compatibility.
   */
  async getAppointmentsList(
    params?: GetAppointmentsListQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<AppointmentRecord[]>> {
    const query = new URLSearchParams();
    const perPageVal = params?.perPage ?? params?.per_page ?? 50;
    query.set('page', String(Math.max(1, safeNumber(params?.page, 1))));
    query.set('perPage', String(perPageVal));
    query.set('per_page', String(perPageVal));
    if (params?.student_id) query.set('student_id', String(params.student_id));
    if (params?.status) query.set('status', params.status);
    if (safeTrim(params?.from_date)) query.set('from_date', safeTrim(params?.from_date));
    if (safeTrim(params?.to_date)) query.set('to_date', safeTrim(params?.to_date));
    if (params?.sort) query.set('sort', params.sort);
    if (params?.order) query.set('order', params.order);

    const res = await this.requestJson<
      AppointmentRecord[] | { appointments?: AppointmentRecord[]; items?: AppointmentRecord[] }
    >(
      `/appointments?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری لیست نوبت‌ها'
    );

    const list = Array.isArray(res.data)
      ? res.data
      : res.data?.appointments || res.data?.items || [];

    return { ...res, data: list };
  }

  /**
   * POST /api/v1/appointments or PUT /api/v1/appointments/{id}
   */
  async upsertAppointment(
    payload: UpsertAppointmentRequest
  ): Promise<ApiEnvelope<AppointmentRecord>> {
    const endpoint = payload.id ? `/appointments/${payload.id}` : '/appointments';
    const method = payload.id ? 'PUT' : 'POST';
    const startTime = safeTrim(payload.start_time).slice(0, 5);
    const endTime = safeTrim(payload.end_time).slice(0, 5);

    const body: Record<string, unknown> = {
      student_id: Number(payload.student_id),
      appointment_date: safeTrim(payload.appointment_date),
      start_time: startTime,
      type: safeTrim(payload.type) || 'weekly_session',
      description: safeTrim(payload.description) || undefined,
      status: payload.status || 'scheduled',
    };

    if (endTime) {
      body.end_time = endTime;
    }

    return this.requestJson<AppointmentRecord>(
      endpoint,
      {
        method,
        body: JSON.stringify(body),
      },
      'خطا در ذخیره نوبت'
    );
  }

  /**
   * PUT /api/v1/appointments/{id}/status
   */
  async updateAppointmentStatus(
    id: number,
    status: AppointmentStatus
  ): Promise<ApiEnvelope<AppointmentRecord>> {
    return this.requestJson<AppointmentRecord>(
      `/appointments/${id}/status`,
      {
        method: 'PUT',
        body: JSON.stringify({ status }),
      },
      'خطا در تغییر وضعیت نوبت'
    );
  }

  /**
   * DELETE /api/v1/appointments/{id}
   */
  async deleteAppointment(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/appointments/${id}`,
      { method: 'DELETE' },
      'خطا در لغو و حذف نوبت'
    );
  }

  // ============================================================================
  // Parent Contacts (/api/v1/students/{studentId}/parent-contacts*)
  // ============================================================================

  async getParentContacts(
    studentId: number
  ): Promise<ApiEnvelope<ParentContactRecord[]>> {
    const res = await this.requestJson<
      ParentContactRecord[] | { contacts?: ParentContactRecord[]; items?: ParentContactRecord[] }
    >(
      `/students/${studentId}/parent-contacts`,
      {},
      'خطا در دریافت شماره‌های والدین'
    );
    const list = Array.isArray(res.data)
      ? res.data
      : res.data?.contacts || res.data?.items || [];
    return { ...res, data: list };
  }

  async createParentContact(
    studentId: number,
    payload: CreateParentContactRequest
  ): Promise<ApiEnvelope<ParentContactRecord>> {
    return this.requestJson<ParentContactRecord>(
      `/students/${studentId}/parent-contacts`,
      {
        method: 'POST',
        body: JSON.stringify({
          parent_name: safeTrim(payload.parent_name),
          relationship: payload.relationship,
          phone: safeTrim(payload.phone),
          is_primary: Boolean(payload.is_primary ?? true),
        }),
      },
      'خطا در ثبت شماره ولی'
    );
  }

  async updateParentContact(
    studentId: number,
    contactId: number,
    payload: UpdateParentContactRequest
  ): Promise<ApiEnvelope<ParentContactRecord>> {
    return this.requestJson<ParentContactRecord>(
      `/students/${studentId}/parent-contacts/${contactId}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          parent_name: payload.parent_name !== undefined ? safeTrim(payload.parent_name) : undefined,
          relationship: payload.relationship,
          phone: payload.phone !== undefined ? safeTrim(payload.phone) : undefined,
          is_primary: payload.is_primary,
        }),
      },
      'خطا در ویرایش شماره ولی'
    );
  }

  async deleteParentContact(
    studentId: number,
    contactId: number
  ): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/students/${studentId}/parent-contacts/${contactId}`,
      { method: 'DELETE' },
      'خطا در حذف شماره ولی'
    );
  }

  // ============================================================================
  // Daily Attendance (/api/v1/attendance*)
  // ============================================================================

  /**
   * GET /api/v1/attendance?date=YYYY-MM-DD&field=...
   */
  async getAttendanceBoard(params?: {
    date?: string;
    field?: string;
  }): Promise<ApiEnvelope<AttendanceDay>> {
    const query = new URLSearchParams();
    if (safeTrim(params?.date)) query.set('date', safeTrim(params?.date));
    if (safeTrim(params?.field) && params?.field !== 'all') {
      query.set('field', safeTrim(params?.field));
    }
    const qs = query.toString();
    const res = await this.requestJson<AttendanceDay | AttendanceEntry[]>(
      `/attendance${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری بورد حضور و غیاب روزانه'
    );
    const raw = res.data;
    const entries: AttendanceEntry[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.entries)
      ? raw.entries
      : [];
    return {
      ...res,
      data: {
        date: (!Array.isArray(raw) && raw?.date) || safeTrim(params?.date),
        date_jalali: (!Array.isArray(raw) && raw?.date_jalali) || '',
        field: (!Array.isArray(raw) && raw?.field) || params?.field || null,
        entries,
      },
    };
  }

  /**
   * PUT /api/v1/attendance/entries
   */
  async upsertAttendanceEntry(
    payload: UpsertAttendanceEntryRequest
  ): Promise<ApiEnvelope<AttendanceEntry>> {
    const body: Record<string, unknown> = {
      date: safeTrim(payload.date),
      student_id: Number(payload.student_id),
    };
    if (payload.status) body.status = payload.status;
    if (payload.removed !== undefined) body.removed = Boolean(payload.removed);
    if (safeTrim(payload.client_uuid)) body.client_uuid = safeTrim(payload.client_uuid);

    return this.requestJson<AttendanceEntry>(
      '/attendance/entries',
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
      'خطا در ثبت حضور و غیاب دانش‌آموز'
    );
  }

  /**
   * PATCH /api/v1/attendance/{id}/times
   */
  async patchAttendanceTime(
    id: number,
    payload: PatchAttendanceTimeRequest
  ): Promise<ApiEnvelope<AttendanceEntry>> {
    return this.requestJson<AttendanceEntry>(
      `/attendance/${id}/times`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          field: payload.field,
          value: payload.value ?? null,
        }),
      },
      'خطا در ثبت ساعت حضور یا آزمون'
    );
  }

  /**
   * POST /api/v1/attendance/guests
   */
  async addAttendanceGuest(
    payload: CreateAttendanceGuestRequest
  ): Promise<ApiEnvelope<AttendanceEntry>> {
    return this.requestJson<AttendanceEntry>(
      '/attendance/guests',
      {
        method: 'POST',
        body: JSON.stringify({
          date: safeTrim(payload.date),
          guest_name: safeTrim(payload.guest_name),
          field: safeTrim(payload.field),
        }),
      },
      'خطا در ثبت دانش‌آموز مهمان'
    );
  }

  /**
   * GET /api/v1/attendance/print
   */
  async getAttendancePrint(params?: {
    date?: string;
    field?: string;
  }): Promise<ApiEnvelope<AttendanceDay>> {
    const query = new URLSearchParams();
    if (safeTrim(params?.date)) query.set('date', safeTrim(params?.date));
    if (safeTrim(params?.field) && params?.field !== 'all') {
      query.set('field', safeTrim(params?.field));
    }
    const qs = query.toString();
    return this.requestJson<AttendanceDay>(
      `/attendance/print${qs ? `?${qs}` : ''}`,
      {},
      'خطا در دریافت لیست چاپی حضور و غیاب'
    );
  }

  // ============================================================================
  // Tutoring & Remedial Classrooms (/api/v1/tutoring*)
  // ============================================================================

  /**
   * GET /api/v1/tutoring/board
   */
  async getTutoringBoard(since?: string): Promise<ApiEnvelope<TutoringBoardClass[]>> {
    const query = new URLSearchParams();
    if (safeTrim(since)) query.set('since', safeTrim(since));
    const qs = query.toString();
    const res = await this.requestJson<
      | TutoringBoardClass[]
      | {
          items?: TutoringBoardClass[];
          classrooms?: TutoringBoardClass[];
          classes?: TutoringBoardClass[];
        }
    >(
      `/tutoring/board${qs ? `?${qs}` : ''}`,
      {},
      'خطا در بارگذاری وضعیت کلاس‌های رفع اشکال'
    );
    const list = Array.isArray(res.data)
      ? res.data
      : res.data?.items || res.data?.classrooms || res.data?.classes || [];
    return { ...res, data: list };
  }

  /**
   * GET /api/v1/tutoring/me
   */
  async getTutoringMe(): Promise<
    ApiEnvelope<{
      classroom: TutoringClassroom;
      status: {
        status: TeacherTutoringStatus;
        started_at: string;
        status_date: string;
      } | null;
      open_session: TutoringSession | null;
    }>
  > {
    return this.requestJson(
      '/tutoring/me',
      {},
      'خطا در دریافت وضعیت کلاس رفع اشکال مدرس'
    );
  }

  /**
   * PUT /api/v1/tutoring/status
   */
  async setTutoringStatus(
    status: TeacherTutoringStatus
  ): Promise<ApiEnvelope<TutoringStatus>> {
    return this.requestJson<TutoringStatus>(
      '/tutoring/status',
      {
        method: 'PUT',
        body: JSON.stringify({ status }),
      },
      'خطا در تغییر وضعیت حضور استاد'
    );
  }

  /**
   * GET /api/v1/tutoring/students?q=...
   */
  async searchTutoringStudents(q?: string): Promise<
    ApiEnvelope<
      Array<{
        id: number;
        name: string;
        grade: number | null;
        field: string;
      }>
    >
  > {
    const query = new URLSearchParams();
    if (safeTrim(q)) query.set('q', safeTrim(q));
    const qs = query.toString();
    return this.requestJson(
      `/tutoring/students${qs ? `?${qs}` : ''}`,
      {},
      'خطا در جستجوی دانش‌آموزان کلاس رفع اشکال'
    );
  }

  /**
   * POST /api/v1/tutoring/sessions
   */
  async startTutoringSession(payload: {
    student_id: number;
    classroom_id?: number;
    client_uuid?: string | null;
    entered_at?: string | null;
  }): Promise<ApiEnvelope<TutoringSession>> {
    const body: Record<string, unknown> = {
      student_id: Number(payload.student_id),
    };
    if (payload.classroom_id) body.classroom_id = Number(payload.classroom_id);
    if (safeTrim(payload.client_uuid)) body.client_uuid = safeTrim(payload.client_uuid);
    if (safeTrim(payload.entered_at)) body.entered_at = safeTrim(payload.entered_at);

    return this.requestJson<TutoringSession>(
      '/tutoring/sessions',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ثبت ورود دانش‌آموز به کلاس رفع اشکال'
    );
  }

  /**
   * POST /api/v1/tutoring/sessions/{id}/end
   */
  async endTutoringSession(
    sessionId: number,
    endedAt?: string | null
  ): Promise<ApiEnvelope<TutoringSession>> {
    const body: Record<string, unknown> = {};
    if (safeTrim(endedAt)) body.ended_at = safeTrim(endedAt);

    return this.requestJson<TutoringSession>(
      `/tutoring/sessions/${sessionId}/end`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ثبت خروج دانش‌آموز از کلاس رفع اشکال'
    );
  }

  /**
   * POST /api/v1/tutoring/classrooms
   */
  async createTutoringClassroom(payload: {
    name: string;
    class_name?: string;
    field?: string | null;
    teacher_name?: string | null;
    instructor_id?: number | null;
    sort_order?: number;
    is_active?: boolean;
  }): Promise<ApiEnvelope<TutoringClassroom>> {
    const name = safeTrim(payload.name || payload.class_name);
    const body: Record<string, unknown> = {
      name,
      class_name: name,
    };
    if (payload.field !== undefined) body.field = safeTrim(payload.field) || null;
    if (payload.teacher_name !== undefined) {
      body.teacher_name = safeTrim(payload.teacher_name) || null;
    }
    if (payload.instructor_id !== undefined) {
      body.instructor_id = payload.instructor_id === null ? null : Number(payload.instructor_id);
    }
    if (payload.sort_order !== undefined) body.sort_order = Number(payload.sort_order);
    if (payload.is_active !== undefined) body.is_active = Boolean(payload.is_active);

    return this.requestJson<TutoringClassroom>(
      '/tutoring/classrooms',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ایجاد ستون کلاس رفع اشکال در سرور'
    );
  }

  /**
   * PATCH /api/v1/tutoring/classrooms/{id}
   */
  async updateTutoringClassroom(
    id: number,
    payload: {
      name?: string;
      field?: string | null;
      teacher_name?: string | null;
      instructor_id?: number | null;
      sort_order?: number;
      is_active?: boolean;
    }
  ): Promise<ApiEnvelope<TutoringClassroom>> {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined) {
      const trimmed = safeTrim(payload.name);
      body.name = trimmed;
      body.class_name = trimmed;
    }
    if (payload.field !== undefined) body.field = safeTrim(payload.field) || null;
    if (payload.teacher_name !== undefined) {
      body.teacher_name = safeTrim(payload.teacher_name) || null;
    }
    if (payload.instructor_id !== undefined) {
      body.instructor_id = payload.instructor_id === null ? null : Number(payload.instructor_id);
    }
    if (payload.sort_order !== undefined) body.sort_order = Number(payload.sort_order);
    if (payload.is_active !== undefined) body.is_active = Boolean(payload.is_active);

    return this.requestJson<TutoringClassroom>(
      `/tutoring/classrooms/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
      'خطا در ویرایش کلاس رفع اشکال در سرور'
    );
  }

  /**
   * DELETE /api/v1/tutoring/classrooms/{id}
   */
  async deleteTutoringClassroom(id: number): Promise<ApiEnvelope<unknown>> {
    return this.requestJson(
      `/tutoring/classrooms/${id}`,
      {
        method: 'DELETE',
      },
      'خطا در حذف یا غیرفعال‌سازی کلاس رفع اشکال از سرور'
    );
  }

  // ==========================================================================
  // Admissions / قبولی‌ها (/api/v1/admissions*) — Admin only
  // ==========================================================================

  /**
   * GET /api/v1/admissions
   */
  async getAdmissions(
    query: GetAdmissionsQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<AdmissionRecord[]>> {
    const params = new URLSearchParams();
    params.set('page', String(query.page ?? 1));
    params.set('per_page', String(query.per_page ?? 20));
    if (query.year !== undefined && safeTrim(query.year) !== '') {
      const normalizedYear = normalizeIntegerInput(query.year, 4);
      if (normalizedYear) {
        params.set('year', normalizedYear);
      }
    }
    if (query.status) {
      params.set('status', query.status);
    }
    if (query.search && safeTrim(query.search) !== '') {
      params.set('q', safeTrim(query.search));
    }
    if (query.sort) {
      params.set('sort', query.sort);
    }
    if (query.order) {
      params.set('order', query.order);
    }

    const res = await this.requestJson<
      | AdmissionRecord[]
      | { admissions?: unknown[]; items?: unknown[] }
    >(
      `/admissions?${params.toString()}`,
      { signal },
      'خطا در بارگذاری لیست قبولی‌ها'
    );

    const rawData = res.data;
    const rawList: unknown[] = Array.isArray(rawData)
      ? rawData
      : Array.isArray((rawData as { admissions?: unknown[] })?.admissions)
        ? ((rawData as { admissions: unknown[] }).admissions)
        : Array.isArray((rawData as { items?: unknown[] })?.items)
          ? ((rawData as { items: unknown[] }).items)
          : [];

    const normalized = rawList.map((item) =>
      normalizeAdmission((item || {}) as Record<string, unknown>)
    );

    return {
      ...res,
      data: normalized,
    };
  }

  /**
   * GET /api/v1/admissions/{id}
   */
  async getAdmissionById(id: number): Promise<ApiEnvelope<AdmissionRecord>> {
    const res = await this.requestJson<
      Record<string, unknown> | { admission?: Record<string, unknown> }
    >(`/admissions/${id}`, {}, 'خطا در دریافت اطلاعات قبولی');
    const raw =
      (res.data as { admission?: Record<string, unknown> })?.admission ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeAdmission(raw),
    };
  }

  /**
   * POST /api/v1/admissions (multipart/form-data)
   */
  async createAdmission(
    input: AdmissionUpsertInput,
    options?: { idempotencyKey?: string; signal?: AbortSignal }
  ): Promise<ApiEnvelope<AdmissionRecord>> {
    const formData = buildAdmissionFormData(input);
    const extraHeaders: Record<string, string> = {};
    if (options?.idempotencyKey) {
      extraHeaders['Idempotency-Key'] = options.idempotencyKey;
    }
    const res = await this.requestJson<
      Record<string, unknown> | { admission?: Record<string, unknown> }
    >(
      '/admissions',
      {
        method: 'POST',
        body: formData,
        headers: Object.keys(extraHeaders).length > 0 ? extraHeaders : undefined,
        signal: options?.signal,
      },
      'خطا در ثبت قبولی جدید'
    );
    const raw =
      (res.data as { admission?: Record<string, unknown> })?.admission ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeAdmission(raw),
    };
  }

  /**
   * POST /api/v1/admissions/{id} (multipart/form-data — native PHP $_POST/$_FILES update)
   */
  async updateAdmission(
    id: number,
    input: AdmissionUpsertInput,
    options?: { idempotencyKey?: string; signal?: AbortSignal }
  ): Promise<ApiEnvelope<AdmissionRecord>> {
    const formData = buildAdmissionFormData(input);
    const extraHeaders: Record<string, string> = {};
    if (options?.idempotencyKey) {
      extraHeaders['Idempotency-Key'] = options.idempotencyKey;
    }
    const res = await this.requestJson<
      Record<string, unknown> | { admission?: Record<string, unknown> }
    >(
      `/admissions/${id}`,
      {
        method: 'POST',
        body: formData,
        headers: Object.keys(extraHeaders).length > 0 ? extraHeaders : undefined,
        signal: options?.signal,
      },
      'خطا در ویرایش اطلاعات قبولی'
    );
    const raw =
      (res.data as { admission?: Record<string, unknown> })?.admission ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeAdmission(raw),
    };
  }

  /**
   * PATCH /api/v1/admissions/{id}/status
   */
  async updateAdmissionStatus(
    id: number,
    status: AdmissionStatus
  ): Promise<ApiEnvelope<AdmissionRecord>> {
    const res = await this.requestJson<
      Record<string, unknown> | { admission?: Record<string, unknown> }
    >(
      `/admissions/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      'خطا در تغییر وضعیت انتشار قبولی'
    );
    const raw =
      (res.data as { admission?: Record<string, unknown> })?.admission ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeAdmission(raw),
    };
  }

  /**
   * DELETE /api/v1/admissions/{id}
   */
  async deleteAdmission(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/admissions/${id}`,
      { method: 'DELETE' },
      'خطا در حذف قبولی'
    );
  }

  // ==========================================================================
  // Testimonials / نظرات (/api/v1/testimonials*) — Admin only
  // ==========================================================================

  /**
   * GET /api/v1/testimonials
   */
  async getTestimonials(
    query: GetTestimonialsQuery = {},
    signal?: AbortSignal
  ): Promise<
    ApiEnvelope<{
      testimonials: TestimonialRecord[];
      counts?: { pending?: number; approved?: number; rejected?: number };
    }>
  > {
    const params = new URLSearchParams();
    params.set('page', String(query.page ?? 1));
    params.set('per_page', String(query.per_page ?? 20));
    if (query.status) {
      params.set('status', query.status);
    }
    if (query.source) {
      params.set('source', query.source);
    }
    if (query.search && safeTrim(query.search) !== '') {
      params.set('q', safeTrim(query.search));
    }
    if (query.sort) {
      params.set('sort', query.sort);
    }
    if (query.order) {
      params.set('order', query.order);
    }

    const res = await this.requestJson<
      | TestimonialRecord[]
      | {
          testimonials?: unknown[];
          items?: unknown[];
          counts?: { pending?: number; approved?: number; rejected?: number };
          pending_count?: number;
        }
    >(
      `/testimonials?${params.toString()}`,
      { signal },
      'خطا در بارگذاری لیست نظرات'
    );

    const rawData = res.data;
    const rawList: unknown[] = Array.isArray(rawData)
      ? rawData
      : Array.isArray((rawData as { testimonials?: unknown[] })?.testimonials)
        ? (rawData as { testimonials: unknown[] }).testimonials
        : Array.isArray((rawData as { items?: unknown[] })?.items)
          ? (rawData as { items: unknown[] }).items
          : [];

    const normalized = rawList.map((item) =>
      normalizeTestimonial((item || {}) as Record<string, unknown>)
    );

    const objData = !Array.isArray(rawData) && rawData && typeof rawData === 'object' ? rawData : null;
    const counts = objData?.counts
      ? objData.counts
      : objData?.pending_count !== undefined
        ? { pending: Number(objData.pending_count) || 0 }
        : undefined;

    return {
      ...res,
      data: {
        testimonials: normalized,
        counts,
      },
    };
  }

  /**
   * Lightweight count fetch for the "در انتظار" badge in Sidebar & TestimonialsPage tabs.
   */
  async getTestimonialsPendingCount(signal?: AbortSignal): Promise<number> {
    const res = await this.getTestimonials({ status: 'pending', page: 1, per_page: 1 }, signal);
    if (res.data.counts?.pending !== undefined) {
      return Number(res.data.counts.pending) || 0;
    }
    if (res.pagination?.total !== undefined) {
      return Number(res.pagination.total) || 0;
    }
    return res.data.testimonials.length;
  }

  /**
   * POST /api/v1/testimonials (admin direct entry, default status='approved', source='admin')
   */
  async createTestimonial(
    input: TestimonialCreateInput
  ): Promise<ApiEnvelope<TestimonialRecord>> {
    const roleVal = safeTrim(input.author_role) === 'alumni' ? 'graduate' : safeTrim(input.author_role);
    const body: Record<string, unknown> = {
      author_name: safeTrim(input.author_name),
      author_role: roleVal || 'student',
      author_meta: safeTrim(input.author_subtitle) || null,
      rating: Number(input.rating),
      content: safeTrim(input.content),
      status: input.status || 'approved',
      course_id: input.course_id ?? null,
      instructor_id: input.instructor_id ?? null,
    };

    const res = await this.requestJson<
      Record<string, unknown> | { testimonial?: Record<string, unknown> }
    >(
      '/testimonials',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      'خطا در ثبت نظر جدید'
    );
    const raw =
      (res.data as { testimonial?: Record<string, unknown> })?.testimonial ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeTestimonial(raw),
    };
  }

  /**
   * PATCH /api/v1/testimonials/{id}
   */
  async updateTestimonial(
    id: number,
    input: TestimonialUpdateInput
  ): Promise<ApiEnvelope<TestimonialRecord>> {
    const body: Record<string, unknown> = {};
    if (input.author_name !== undefined) {
      body.author_name = safeTrim(input.author_name);
    }
    if (input.author_role !== undefined) {
      const roleVal = safeTrim(input.author_role);
      body.author_role = roleVal === 'alumni' ? 'graduate' : roleVal;
    }
    if (input.author_subtitle !== undefined) {
      body.author_meta = safeTrim(input.author_subtitle) || null;
    }
    if (input.rating !== undefined) {
      body.rating = Number(input.rating);
    }
    if (input.content !== undefined) {
      body.content = safeTrim(input.content);
    }
    if (input.course_id !== undefined) {
      body.course_id = input.course_id;
    }
    if (input.instructor_id !== undefined) {
      body.instructor_id = input.instructor_id;
    }

    const res = await this.requestJson<
      Record<string, unknown> | { testimonial?: Record<string, unknown> }
    >(
      `/testimonials/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
      'خطا در ویرایش نظر'
    );
    const raw =
      (res.data as { testimonial?: Record<string, unknown> })?.testimonial ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeTestimonial(raw),
    };
  }

  /**
   * PATCH /api/v1/testimonials/{id}/moderate
   */
  async moderateTestimonial(
    id: number,
    input: TestimonialModerateInput
  ): Promise<ApiEnvelope<TestimonialRecord>> {
    const body: Record<string, unknown> = {
      status: input.status,
    };
    if (input.rejection_reason !== undefined) {
      body.rejection_reason = safeTrim(input.rejection_reason) || null;
    }

    const res = await this.requestJson<
      Record<string, unknown> | { testimonial?: Record<string, unknown> }
    >(
      `/testimonials/${id}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
      input.status === 'approved' ? 'خطا در تأیید نظر' : 'خطا در رد نظر'
    );
    const raw =
      (res.data as { testimonial?: Record<string, unknown> })?.testimonial ||
      (res.data as Record<string, unknown>) ||
      {};
    return {
      ...res,
      data: normalizeTestimonial(raw),
    };
  }

  /**
   * POST /api/v1/testimonials/bulk-reject
   * Automatically chunks IDs into batches of at most 100 items per request.
   */
  async bulkRejectTestimonials(
    input: TestimonialBulkRejectInput
  ): Promise<{ totalRejected: number; batches: number }> {
    const batches = chunkBulkRejectIds(input.ids, 100);
    if (batches.length === 0) {
      return { totalRejected: 0, batches: 0 };
    }

    const reason = safeTrim(input.rejection_reason) || null;
    let totalRejected = 0;

    for (const batchIds of batches) {
      const res = await this.requestJson<{
        rejected_count?: number;
        rejected?: number;
        affected?: number;
        count?: number;
      }>(
        '/testimonials/bulk-reject',
        {
          method: 'POST',
          body: JSON.stringify({
            ids: batchIds,
            ...(reason ? { rejection_reason: reason } : {}),
          }),
        },
        'خطا در رد دسته‌جمعی نظرات'
      );
      const count =
        Number(
          res.data?.rejected_count ??
            res.data?.rejected ??
            res.data?.affected ??
            res.data?.count ??
            batchIds.length
        ) || batchIds.length;
      totalRejected += count;
    }

    return { totalRejected, batches: batches.length };
  }

  /**
   * DELETE /api/v1/testimonials/{id}
   */
  async deleteTestimonial(id: number): Promise<ApiEnvelope<null>> {
    return this.requestJson<null>(
      `/testimonials/${id}`,
      { method: 'DELETE' },
      'خطا در حذف نظر'
    );
  }

  // ============================================================================
  // Tuition / مدیریت شهریه (/api/v1/tuition/*) — Contract v1
  // ============================================================================

  private buildTuitionTermsSearchParams(
    params: GetTuitionTermsQuery = {},
    includePagination = true,
    includeSorting = true
  ): URLSearchParams {
    const query = new URLSearchParams();
    if (includePagination) {
      query.set('page', String(Math.max(1, safeNumber(params.page, 1))));
      query.set('per_page', String(Math.max(1, safeNumber(params.per_page, 20))));
    }
    if (params.student_id !== undefined && params.student_id !== null && safeTrim(params.student_id) !== '') {
      query.set('student_id', safeTrim(params.student_id));
    }
    if (
      params.subscription_id !== undefined &&
      params.subscription_id !== null &&
      safeTrim(params.subscription_id) !== ''
    ) {
      query.set('subscription_id', safeTrim(params.subscription_id));
    }
    if (safeTrim(params.settlement)) {
      query.set('settlement', safeTrim(params.settlement));
    }
    if (params.overdue === true || params.overdue === 1 || params.overdue === '1') {
      query.set('overdue', '1');
    }
    if (safeTrim(params.due_from)) {
      query.set('due_from', safeTrim(params.due_from));
    }
    if (safeTrim(params.due_to)) {
      query.set('due_to', safeTrim(params.due_to));
    }
    if (safeTrim(params.status)) {
      query.set('status', safeTrim(params.status));
    }
    if (safeTrim(params.search)) {
      query.set('search', safeTrim(params.search));
    }
    if (includeSorting && params.sort) {
      query.set('sort', params.sort);
    }
    if (includeSorting && params.order) {
      query.set('order', params.order);
    }
    return query;
  }

  /**
   * 1) GET /api/v1/tuition/term-suggestions?within_days=7&search=&page=&per_page=
   */
  async getTuitionTermSuggestions(
    params: GetTuitionTermSuggestionsQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionTermSuggestion[]>> {
    const query = new URLSearchParams();
    if (params.within_days !== undefined && Number.isFinite(params.within_days)) {
      query.set('within_days', String(Math.max(0, Math.trunc(params.within_days))));
    }
    if (safeTrim(params.search)) {
      query.set('search', safeTrim(params.search));
    }
    query.set('page', String(Math.max(1, safeNumber(params.page, 1))));
    query.set('per_page', String(Math.max(1, safeNumber(params.per_page, 50))));

    const res = await this.requestJson<unknown>(
      `/tuition/term-suggestions?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری پیشنهادهای ترم جدید'
    );

    const list = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'suggestions',
      'items',
    ]);
    return {
      ...res,
      data: list.map((item) => normalizeTuitionSuggestion(item)),
    };
  }

  /**
   * 2) POST /api/v1/tuition/terms/bulk  [admin]
   */
  async bulkCreateTuitionTerms(
    items: TuitionBulkCreateTermItem[]
  ): Promise<ApiEnvelope<TuitionBulkCreateResult>> {
    const res = await this.requestJson<Record<string, unknown>>(
      '/tuition/terms/bulk',
      {
        method: 'POST',
        body: JSON.stringify({ items }),
      },
      'خطا در ساخت گروهی ترم‌های شهریه'
    );
    return {
      ...res,
      data: normalizeTuitionBulkResult(res.data),
    };
  }

  /**
   * 3) GET /api/v1/tuition/terms?...
   */
  async getTuitionTerms(
    params: GetTuitionTermsQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionTerm[]>> {
    const query = this.buildTuitionTermsSearchParams(params, true);
    const res = await this.requestJson<unknown>(
      `/tuition/terms?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری لیست ترم‌های شهریه'
    );

    const list = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'terms',
      'items',
    ]);
    return {
      ...res,
      data: list.map((item) => normalizeTuitionTerm(item)),
    };
  }

  /**
   * 3b) GET /api/v1/tuition/summary?... (same filters as /tuition/terms, no pagination/sort)
   */
  async getTuitionSummary(
    params: GetTuitionSummaryQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionSummary>> {
    const query = this.buildTuitionTermsSearchParams(params, false, false);
    const qs = query.toString();
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/summary${qs ? `?${qs}` : ''}`,
      signal ? { signal } : {},
      'خطا در بارگذاری خلاصه آماری شهریه'
    );
    return {
      ...res,
      data: normalizeTuitionSummary(res.data),
    };
  }

  /**
   * 4) GET /api/v1/tuition/terms/{id}
   */
  async getTuitionTermDetails(
    id: number,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionTermDetails>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/terms/${Number(id)}`,
      signal ? { signal } : {},
      'خطا در بارگذاری جزئیات ترم شهریه'
    );
    return {
      ...res,
      data: normalizeTuitionTermDetails(res.data),
    };
  }

  /**
   * 5) PATCH /api/v1/tuition/terms/{id}  [admin]
   */
  async updateTuitionTerm(
    id: number,
    payload: UpdateTuitionTermRequest
  ): Promise<ApiEnvelope<TuitionTerm>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/terms/${Number(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      'خطا در ویرایش ترم شهریه'
    );
    const rawTerm =
      res.data && typeof res.data === 'object' && 'term' in res.data && res.data.term
        ? (res.data.term as Record<string, unknown>)
        : res.data;
    return {
      ...res,
      data: normalizeTuitionTerm(rawTerm),
    };
  }

  /**
   * 6) POST /api/v1/tuition/terms/{id}/payments  [admin, supporter]
   */
  async recordTuitionPayment(
    termId: number,
    payload: CreateTuitionPaymentRequest
  ): Promise<ApiEnvelope<TuitionPayment>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/terms/${Number(termId)}/payments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'خطا در ثبت پرداخت شهریه'
    );
    const rawPayment =
      res.data && typeof res.data === 'object' && 'payment' in res.data && res.data.payment
        ? (res.data.payment as Record<string, unknown>)
        : res.data;
    return {
      ...res,
      data: normalizeTuitionPayment(rawPayment),
    };
  }

  /**
   * 7) POST /api/v1/tuition/payments/{id}/reverse  [admin]
   */
  async reverseTuitionPayment(
    paymentId: number,
    payload: ReverseTuitionPaymentRequest
  ): Promise<ApiEnvelope<TuitionPayment>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/payments/${Number(paymentId)}/reverse`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'خطا در ابطال پرداخت'
    );
    const rawPayment =
      res.data && typeof res.data === 'object' && 'payment' in res.data && res.data.payment
        ? (res.data.payment as Record<string, unknown>)
        : res.data && typeof res.data === 'object' && 'reversal' in res.data && res.data.reversal
          ? (res.data.reversal as Record<string, unknown>)
          : res.data;
    return {
      ...res,
      data: normalizeTuitionPayment(rawPayment),
    };
  }

  /**
   * 8) GET /api/v1/tuition/students/{student_id}/statement  [admin, supporter]
   */
  async getStudentTuitionStatement(
    studentId: number,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionStudentStatement>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/students/${Number(studentId)}/statement`,
      signal ? { signal } : {},
      'خطا در بارگذاری صورت‌حساب شهریه دانش‌آموز'
    );
    return {
      ...res,
      data: normalizeTuitionStatement(res.data),
    };
  }

  /**
   * 9) GET /api/v1/tuition/audit-log  [admin]
   */
  async getTuitionAuditLog(
    params: GetTuitionAuditLogQuery = {},
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionAuditLogItem[]>> {
    const query = new URLSearchParams();
    query.set('page', String(Math.max(1, safeNumber(params.page, 1))));
    query.set('per_page', String(Math.max(1, safeNumber(params.per_page, 25))));
    if (safeTrim(params.entity_type)) query.set('entity_type', safeTrim(params.entity_type));
    if (params.entity_id !== undefined && params.entity_id !== null && safeTrim(params.entity_id) !== '') {
      query.set('entity_id', safeTrim(params.entity_id));
    }
    if (
      params.actor_user_id !== undefined &&
      params.actor_user_id !== null &&
      safeTrim(params.actor_user_id) !== ''
    ) {
      query.set('actor_user_id', safeTrim(params.actor_user_id));
    }
    if (safeTrim(params.from)) query.set('from', safeTrim(params.from));
    if (safeTrim(params.to)) query.set('to', safeTrim(params.to));

    const res = await this.requestJson<unknown>(
      `/tuition/audit-log?${query.toString()}`,
      signal ? { signal } : {},
      'خطا در بارگذاری لاگ ممیزی شهریه'
    );
    const list = extractListFromEnvelope<Record<string, unknown>>(res.data, [
      'items',
      'logs',
      'audit_logs',
    ]);
    return {
      ...res,
      data: list.map((item) => normalizeTuitionAuditLogItem(item)),
    };
  }

  /**
   * 10) GET /api/v1/tuition/export?format=xlsx|csv&<same filters as /tuition/terms>
   */
  async exportTuitionTerms(
    format: 'xlsx' | 'csv',
    filters: GetTuitionTermsQuery = {}
  ): Promise<{ blob: Blob; filename: string }> {
    const query = this.buildTuitionTermsSearchParams(filters, false);
    query.set('format', format);

    const res = await this.fetch(`/tuition/export?${query.toString()}`, {
      method: 'GET',
      headers: {
        Accept:
          format === 'xlsx'
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream'
            : 'text/csv, text/plain',
      },
    });

    if (!res.ok) {
      let errMsg = 'خطا در تهیه خروجی فایل شهریه';
      let errCode: string | null = null;
      try {
        const errJson = (await res.json()) as ApiEnvelope<null>;
        errMsg = extractErrorMessage(errJson.error, errMsg);
        if (errJson.error && typeof errJson.error === 'object') {
          errCode = errJson.error.code ?? null;
        }
      } catch {
        // Non-JSON error body
      }
      throw new ApiRequestError(errMsg, { status: res.status, code: errCode });
    }

    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
    const fallbackName = `tuition-terms.${format}`;
    const filename = match?.[1] ? decodeURIComponent(match[1].replace(/"/g, '')) : fallbackName;

    return { blob, filename };
  }

  /**
   * 11) GET /api/v1/tuition/payments/{id}/receipt
   */
  async getTuitionPaymentReceipt(
    paymentId: number,
    fallbackTerm?: TuitionTerm | null,
    fallbackPayment?: TuitionPayment | null
  ): Promise<ApiEnvelope<TuitionPaymentReceipt>> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/tuition/payments/${Number(paymentId)}/receipt`,
      {},
      'خطا در دریافت داده‌های رسید پرداخت'
    );
    return {
      ...res,
      data: normalizeTuitionReceipt(res.data, fallbackTerm, fallbackPayment),
    };
  }
}

export const API = new FamoApiClient();
export default API;


