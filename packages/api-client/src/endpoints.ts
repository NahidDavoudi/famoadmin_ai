import {
  FamoHttpCore,
  type FamoApiClientConfig,
  type ImpersonationMeta,
  type QueryParams,
} from './http';
import type {
  ApiResult,
  CanonicalAppointmentStatus,
  CanonicalAuthProfileUpdate,
  CanonicalDailySessionClassroomAdd,
  CanonicalDailySessionClassroomTeacherUpdate,
  CanonicalManualTeacherCheckin,
  CanonicalQuery,
  CanonicalSessionTemplateUpdate,
  CanonicalSubscriptionCreate,
  CanonicalSubscriptionStatusUpdate,
  CanonicalSubscriptionUpdate,
  CanonicalTutoringClassroomCreate,
  CanonicalTutoringClassroomUpdate,
  OperationData,
  OperationJsonBody,
  RequestOptions,
  operations,
} from './types';

function encodeId(value: string | number): string {
  return encodeURIComponent(String(value));
}

function asQuery<T>(params?: T): QueryParams | undefined {
  return params as QueryParams | undefined;
}

type OpData<K extends keyof operations> = OperationData<operations[K]>;
type OpBody<K extends keyof operations> = OperationJsonBody<operations[K]>;
type OpQuery<K extends keyof operations> = CanonicalQuery<operations[K]>;

export interface ImpersonationStartData {
  code: string;
  fragment: string;
  exchange_url: string;
  expires_in: number;
  target: { id: number; role: string; name?: string | null; panel: string };
}

export interface ImpersonationExchangeData {
  token: string;
  expires_in: number;
  target: { id: number; role: string; panel: string };
  impersonation: boolean;
}

export type ConsumeImpersonationResult =
  | { handled: false }
  | { handled: true; ok: true; data: ImpersonationExchangeData; meta: ImpersonationMeta }
  | { handled: true; ok: false; error: unknown };

/**
 * Creates a typed, cookie-authenticated Famo Academy API client.
 *
 * Design guarantees:
 * - Always sends `credentials: 'include'` and `X-Auth-Mode: cookie`.
 * - Never reads or writes tokens in `localStorage`, `sessionStorage`, or URL params.
 * - Redirects to `${authUrl}/?redirect=...` on HTTP 401 (unless disabled).
 * - Exposes a single canonical parameter name per concept (e.g. `per_page`, never `perPage`).
 */
export function createFamoApiClient(config: FamoApiClientConfig = {}) {
  const core = new FamoHttpCore(config);

  const get = <TData>(path: string, query?: QueryParams, options?: RequestOptions) =>
    core.request<TData>({ method: 'GET', path, query, ...options });

  const post = <TData>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
    query?: QueryParams,
  ) => core.request<TData>({ method: 'POST', path, query, body, ...options });

  const put = <TData>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
    query?: QueryParams,
  ) => core.request<TData>({ method: 'PUT', path, query, body, ...options });

  const patch = <TData>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
    query?: QueryParams,
  ) => core.request<TData>({ method: 'PATCH', path, query, body, ...options });

  const del = <TData>(path: string, query?: QueryParams, options?: RequestOptions) =>
    core.request<TData>({ method: 'DELETE', path, query, ...options });

  const exitImpersonation = async (): Promise<void> => {
    try {
      await post<OpData<'authImpersonationExit'>>('/api/v1/auth/impersonation/exit', undefined, {
        skipAuthRedirect: true,
      });
    } catch {
      // Ignore network errors while exiting; always drop local impersonation state
    } finally {
      core.clearImpersonationToken();
    }
  };

  const consumeImpersonationHash = async (): Promise<ConsumeImpersonationResult> => {
    if (typeof window === 'undefined') {
      return { handled: false };
    }
    const hash = window.location.hash || '';
    if (!hash.startsWith('#/impersonation/exchange')) {
      return { handled: false };
    }
    const queryIdx = hash.indexOf('?');
    const params = queryIdx >= 0 ? new URLSearchParams(hash.slice(queryIdx + 1)) : new URLSearchParams();
    const code = (params.get('code') || '').trim();
    try {
      window.history.replaceState(
        window.history.state,
        document.title,
        `${window.location.pathname}${window.location.search}`,
      );
    } catch {
      // Ignore history error in restricted environments
    }
    if (!code) {
      return { handled: false };
    }

    core.clearImpersonationToken();
    try {
      const res = await post<ImpersonationExchangeData>(
        '/api/v1/auth/impersonation/exchange',
        { code },
        { skipAuthRedirect: true },
      );
      const data = res.data;
      const meta: ImpersonationMeta = {
        targetId: data.target.id,
        targetRole: data.target.role,
        panel: data.target.panel,
        expiresIn: data.expires_in,
        expiresAt: Date.now() + Math.max(0, Number(data.expires_in || 0)) * 1000,
      };
      core.setImpersonationToken(data.token, meta);
      return { handled: true, ok: true, data, meta };
    } catch (error) {
      core.clearImpersonationToken();
      return { handled: true, ok: false, error };
    }
  };

  return {
    baseUrl: core.baseUrl,
    authUrl: core.authUrl,
    getAuthRedirectUrl: (targetUrl?: string) => core.getAuthRedirectUrl(targetUrl),
    resetAuthRedirectGuard: () => core.resetAuthRedirectGuard(),
    isImpersonationMode: () => core.isImpersonationMode(),
    getImpersonationMeta: () => core.getImpersonationMeta(),
    setImpersonationToken: (token: string, meta: ImpersonationMeta) =>
      core.setImpersonationToken(token, meta),
    clearImpersonationToken: () => core.clearImpersonationToken(),
    consumeImpersonationHash,
    exitImpersonation,
    request: <TData>(req: Parameters<FamoHttpCore['request']>[0]): Promise<ApiResult<TData>> =>
      core.request<TData>(req),

    // ───────────────────── Health ─────────────────────
    health: {
      root: (options?: RequestOptions) => get<OpData<'healthCheckRoot'>>('/health', undefined, options),
      check: (options?: RequestOptions) => get<OpData<'healthCheck'>>('/api/v1/health', undefined, options),
    },

    // ───────────────────── Auth ─────────────────────
    auth: {
      me: (options?: RequestOptions) => get<OpData<'authMe'>>('/api/v1/auth/me', undefined, options),
      login: (body: OpBody<'authLogin'>, options?: RequestOptions) =>
        post<OpData<'authLogin'>>('/api/v1/auth/login', body, { skipAuthRedirect: true, ...options }),
      verify2fa: (body: OpBody<'authVerify2fa'>, options?: RequestOptions) =>
        post<OpData<'authVerify2fa'>>('/api/v1/auth/verify-2fa', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      resend2fa: (body: OpBody<'authResend2fa'>, options?: RequestOptions) =>
        post<OpData<'authResend2fa'>>('/api/v1/auth/2fa/resend', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      switch2faChannel: (body: OpBody<'authSwitch2faChannel'>, options?: RequestOptions) =>
        post<OpData<'authSwitch2faChannel'>>('/api/v1/auth/2fa/switch-channel', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      forgotPassword: (body: OpBody<'authPasswordForgot'>, options?: RequestOptions) =>
        post<OpData<'authPasswordForgot'>>('/api/v1/auth/password/forgot', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      verifyPasswordReset: (body: OpBody<'authPasswordVerify'>, options?: RequestOptions) =>
        post<OpData<'authPasswordVerify'>>('/api/v1/auth/password/verify', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      resetPassword: (body: OpBody<'authPasswordReset'>, options?: RequestOptions) =>
        post<OpData<'authPasswordReset'>>('/api/v1/auth/password/reset', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      register: (body: OpBody<'authRegister'>, options?: RequestOptions) =>
        post<OpData<'authRegister'>>('/api/v1/auth/register', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      changePassword: (body: OpBody<'authChangePassword'>, options?: RequestOptions) =>
        post<OpData<'authChangePassword'>>('/api/v1/auth/change-password', body, options),
      updateProfile: (body: CanonicalAuthProfileUpdate, options?: RequestOptions) =>
        put<OpData<'authUpdateProfile'>>('/api/v1/auth/profile', body, options),
      logout: (options?: RequestOptions) =>
        post<OpData<'authLogout'>>('/api/v1/auth/logout', undefined, {
          skipAuthRedirect: true,
          ...options,
        }),

      // Impersonation
      impersonationStart: (body: { target_id: number; target_panel: string }, options?: RequestOptions) =>
        post<ImpersonationStartData>('/api/v1/auth/impersonation/start', body, options),
      impersonationExchange: (body: { code: string }, options?: RequestOptions) =>
        post<ImpersonationExchangeData>('/api/v1/auth/impersonation/exchange', body, {
          skipAuthRedirect: true,
          ...options,
        }),
      impersonationExit: (options?: RequestOptions) =>
        post<OpData<'authImpersonationExit'>>('/api/v1/auth/impersonation/exit', undefined, {
          skipAuthRedirect: true,
          ...options,
        }),
    },

    // ───────────────────── Public ─────────────────────
    public: {
      courses: (options?: RequestOptions) =>
        get<OpData<'publicGetCourses'>>('/api/v1/public/courses', undefined, options),
      instructors: (options?: RequestOptions) =>
        get<OpData<'publicGetInstructors'>>('/api/v1/public/instructors', undefined, options),
      supporters: (options?: RequestOptions) =>
        get<OpData<'publicGetSupporters'>>('/api/v1/public/supporters', undefined, options),
      blogPosts: (query?: OpQuery<'publicGetBlogPosts'>, options?: RequestOptions) =>
        get<OpData<'publicGetBlogPosts'>>('/api/v1/public/blog/posts', asQuery(query), options),
      blogPostBySlug: (slug: string, options?: RequestOptions) =>
        get<OpData<'publicGetBlogPostBySlug'>>(
          `/api/v1/public/blog/posts/${encodeId(slug)}`,
          undefined,
          options,
        ),
      blogCategories: (options?: RequestOptions) =>
        get<OpData<'publicGetBlogCategories'>>('/api/v1/public/blog/categories', undefined, options),
      blogPostsByCategory: (
        category: string,
        query?: OpQuery<'publicGetBlogPostsByCategory'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'publicGetBlogPostsByCategory'>>(
          `/api/v1/public/blog/categories/${encodeId(category)}/posts`,
          asQuery(query),
          options,
        ),
      sharedExamResult: (token: string, options?: RequestOptions) =>
        get<OpData<'publicGetSharedExamResult'>>(
          `/api/v1/public/exam-results/${encodeId(token)}`,
          undefined,
          options,
        ),
      admissions: (query?: OpQuery<'publicListAdmissions'>, options?: RequestOptions) =>
        get<OpData<'publicListAdmissions'>>('/api/v1/public/admissions', asQuery(query), options),
      testimonials: (query?: OpQuery<'publicListTestimonials'>, options?: RequestOptions) =>
        get<OpData<'publicListTestimonials'>>(
          '/api/v1/public/testimonials',
          asQuery(query),
          options,
        ),
      submitTestimonial: (body: OpBody<'publicSubmitTestimonial'>, options?: RequestOptions) =>
        post<OpData<'publicSubmitTestimonial'>>('/api/v1/public/testimonials', body, options),
    },

    // ───────────────────── Dashboard ─────────────────────
    dashboard: {
      stats: (options?: RequestOptions) =>
        get<OpData<'dashboardStats'>>('/api/v1/dashboard/stats', undefined, options),
    },

    // ───────────────────── Blog ─────────────────────
    blog: {
      categories: (options?: RequestOptions) =>
        get<OpData<'blogGetCategories'>>('/api/v1/blog/categories', undefined, options),
      listPosts: (query?: OpQuery<'blogGetAllPosts'>, options?: RequestOptions) =>
        get<OpData<'blogGetAllPosts'>>('/api/v1/blog/posts', asQuery(query), options),
      getPost: (id: number, options?: RequestOptions) =>
        get<OpData<'blogGetPostById'>>(`/api/v1/blog/posts/${encodeId(id)}`, undefined, options),
      createPost: (body: OpBody<'blogCreatePost'>, options?: RequestOptions) =>
        post<OpData<'blogCreatePost'>>('/api/v1/blog/posts', body, options),
      updatePost: (id: number, body: OpBody<'blogUpdatePost'>, options?: RequestOptions) =>
        put<OpData<'blogUpdatePost'>>(`/api/v1/blog/posts/${encodeId(id)}`, body, options),
      deletePost: (id: number, options?: RequestOptions) =>
        del<OpData<'blogDeletePost'>>(`/api/v1/blog/posts/${encodeId(id)}`, undefined, options),
    },

    // ───────────────────── Students ─────────────────────
    students: {
      list: (query?: OpQuery<'studentList'>, options?: RequestOptions) =>
        get<OpData<'studentList'>>('/api/v1/students', asQuery(query), options),
      listAll: (options?: RequestOptions) =>
        get<OpData<'studentGetList'>>('/api/v1/students/list', undefined, options),
      overview: (options?: RequestOptions) =>
        get<OpData<'studentOverview'>>('/api/v1/students/overview', undefined, options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'studentGet'>>(`/api/v1/students/${encodeId(id)}`, undefined, options),
      create: (body: OpBody<'studentCreate'>, options?: RequestOptions) =>
        post<OpData<'studentCreate'>>('/api/v1/students', body, options),
      update: (id: number, body: OpBody<'studentUpdate'>, options?: RequestOptions) =>
        put<OpData<'studentUpdate'>>(`/api/v1/students/${encodeId(id)}`, body, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'studentDelete'>>(`/api/v1/students/${encodeId(id)}`, undefined, options),
      createAccount: (id: number, options?: RequestOptions) =>
        post<OpData<'studentCreateAccount'>>(
          `/api/v1/students/${encodeId(id)}/create-account`,
          undefined,
          options,
        ),
      resetPassword: (
        id: number,
        body?: OpBody<'studentResetPassword'>,
        options?: RequestOptions,
      ) =>
        post<OpData<'studentResetPassword'>>(
          `/api/v1/students/${encodeId(id)}/reset-password`,
          body,
          options,
        ),
      toggleStatus: (id: number, options?: RequestOptions) =>
        post<OpData<'studentToggleStatus'>>(
          `/api/v1/students/${encodeId(id)}/toggle-status`,
          undefined,
          options,
        ),
      subscriptions: (
        id: number,
        query?: OpQuery<'studentGetSubscriptions'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'studentGetSubscriptions'>>(
          `/api/v1/students/${encodeId(id)}/subscriptions`,
          asQuery(query),
          options,
        ),
      analyticsSummary: (id: number, options?: RequestOptions) =>
        get<OpData<'studentAnalyticsSummary'>>(
          `/api/v1/students/${encodeId(id)}/analytics/summary`,
          undefined,
          options,
        ),
      analyticsWeekDetail: (id: number, options?: RequestOptions) =>
        get<OpData<'studentAnalyticsWeekDetail'>>(
          `/api/v1/students/${encodeId(id)}/analytics/week-detail`,
          undefined,
          options,
        ),
      analyticsSubjectStats: (id: number, options?: RequestOptions) =>
        get<OpData<'studentAnalyticsSubjectStats'>>(
          `/api/v1/students/${encodeId(id)}/analytics/subject-stats`,
          undefined,
          options,
        ),
      analyticsExamTrend: (id: number, options?: RequestOptions) =>
        get<OpData<'studentAnalyticsExamTrend'>>(
          `/api/v1/students/${encodeId(id)}/analytics/exam-trend`,
          undefined,
          options,
        ),
      listParentContacts: (studentId: number, options?: RequestOptions) =>
        get<OpData<'parentContactList'>>(
          `/api/v1/students/${encodeId(studentId)}/parent-contacts`,
          undefined,
          options,
        ),
      createParentContact: (
        studentId: number,
        body: OpBody<'parentContactCreate'>,
        options?: RequestOptions,
      ) =>
        post<OpData<'parentContactCreate'>>(
          `/api/v1/students/${encodeId(studentId)}/parent-contacts`,
          body,
          options,
        ),
      updateParentContact: (
        studentId: number,
        contactId: number,
        body: OpBody<'parentContactUpdate'>,
        options?: RequestOptions,
      ) =>
        put<OpData<'parentContactUpdate'>>(
          `/api/v1/students/${encodeId(studentId)}/parent-contacts/${encodeId(contactId)}`,
          body,
          options,
        ),
      deleteParentContact: (studentId: number, contactId: number, options?: RequestOptions) =>
        del<OpData<'parentContactDelete'>>(
          `/api/v1/students/${encodeId(studentId)}/parent-contacts/${encodeId(contactId)}`,
          undefined,
          options,
        ),
      listShelves: (id: number, options?: RequestOptions) =>
        get<OpData<'listStudentShelves'>>(
          `/api/v1/students/${encodeId(id)}/shelves`,
          undefined,
          options,
        ),
      assignShelf: (id: number, body: OpBody<'assignStudentShelf'>, options?: RequestOptions) =>
        post<OpData<'assignStudentShelf'>>(
          `/api/v1/students/${encodeId(id)}/shelves`,
          body,
          options,
        ),
      unassignShelf: (id: number, shelfId: number, options?: RequestOptions) =>
        del<OpData<'unassignStudentShelf'>>(
          `/api/v1/students/${encodeId(id)}/shelves/${encodeId(shelfId)}`,
          undefined,
          options,
        ),
    },

    // ───────────────────── Courses ─────────────────────
    courses: {
      list: (query?: OpQuery<'courseList'>, options?: RequestOptions) =>
        get<OpData<'courseList'>>('/api/v1/courses', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'courseGet'>>(`/api/v1/courses/${encodeId(id)}`, undefined, options),
      create: (formData: FormData, options?: RequestOptions) =>
        post<OpData<'courseCreate'>>('/api/v1/courses', formData, options),
      update: (id: number, formData: FormData, options?: RequestOptions) =>
        put<OpData<'courseUpdate'>>(`/api/v1/courses/${encodeId(id)}`, formData, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'courseDelete'>>(`/api/v1/courses/${encodeId(id)}`, undefined, options),
      enroll: (id: number, body?: OpBody<'courseEnrollStudent'>, options?: RequestOptions) =>
        post<OpData<'courseEnrollStudent'>>(
          `/api/v1/courses/${encodeId(id)}/enroll`,
          body,
          options,
        ),
    },

    // ───────────────────── Subscriptions ─────────────────────
    subscriptions: {
      list: (query?: OpQuery<'subscriptionList'>, options?: RequestOptions) =>
        get<OpData<'subscriptionList'>>('/api/v1/subscriptions', asQuery(query), options),
      me: (query?: OpQuery<'subscriptionGetMine'>, options?: RequestOptions) =>
        get<OpData<'subscriptionGetMine'>>('/api/v1/subscriptions/me', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'subscriptionGetById'>>(`/api/v1/subscriptions/${encodeId(id)}`, undefined, options),
      create: (body: CanonicalSubscriptionCreate, options?: RequestOptions) =>
        post<OpData<'subscriptionCreate'>>('/api/v1/subscriptions', body, options),
      update: (id: number, body: CanonicalSubscriptionUpdate, options?: RequestOptions) =>
        put<OpData<'subscriptionUpdate'>>(`/api/v1/subscriptions/${encodeId(id)}`, body, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'subscriptionDelete'>>(`/api/v1/subscriptions/${encodeId(id)}`, undefined, options),
      updateStatus: (
        id: number,
        body: CanonicalSubscriptionStatusUpdate,
        options?: RequestOptions,
      ) =>
        patch<OpData<'subscriptionPatchStatus'>>(
          `/api/v1/subscriptions/${encodeId(id)}/status`,
          body,
          options,
        ),
      updateTuition: (
        id: number,
        body: OpBody<'subscriptionUpdateTuition'>,
        options?: RequestOptions,
      ) =>
        patch<OpData<'subscriptionUpdateTuition'>>(
          `/api/v1/subscriptions/${encodeId(id)}/tuition`,
          body,
          options,
        ),
    },

    // ───────────────────── Instructors ─────────────────────
    instructors: {
      list: (query?: OpQuery<'instructorList'>, options?: RequestOptions) =>
        get<OpData<'instructorList'>>('/api/v1/instructors', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'instructorGet'>>(`/api/v1/instructors/${encodeId(id)}`, undefined, options),
      create: (formData: FormData, options?: RequestOptions) =>
        post<OpData<'instructorCreate'>>('/api/v1/instructors', formData, options),
      update: (id: number, formData: FormData, options?: RequestOptions) =>
        put<OpData<'instructorUpdate'>>(`/api/v1/instructors/${encodeId(id)}`, formData, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'instructorDelete'>>(`/api/v1/instructors/${encodeId(id)}`, undefined, options),
      createAccount: (id: number, options?: RequestOptions) =>
        post<OpData<'createInstructorAccount'>>(
          `/api/v1/instructors/${encodeId(id)}/account`,
          undefined,
          options,
        ),
      resetAccountPassword: (
        id: number,
        body?: OpBody<'resetInstructorAccountPassword'>,
        options?: RequestOptions,
      ) =>
        post<OpData<'resetInstructorAccountPassword'>>(
          `/api/v1/instructors/${encodeId(id)}/account/reset-password`,
          body,
          options,
        ),
    },

    // ───────────────────── Supporters ─────────────────────
    supporters: {
      list: (query?: OpQuery<'supporterList'>, options?: RequestOptions) =>
        get<OpData<'supporterList'>>('/api/v1/supporters', asQuery(query), options),
      missingPhone: (query?: OpQuery<'listSupportersMissingPhone'>, options?: RequestOptions) =>
        get<OpData<'listSupportersMissingPhone'>>(
          '/api/v1/supporters/missing-phone',
          asQuery(query),
          options,
        ),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'supporterGet'>>(`/api/v1/supporters/${encodeId(id)}`, undefined, options),
      create: (body: OpBody<'supporterCreate'> | FormData, options?: RequestOptions) =>
        post<OpData<'supporterCreate'>>('/api/v1/supporters', body, options),
      update: (
        id: number,
        body: OpBody<'supporterUpdate'> | FormData,
        options?: RequestOptions,
      ) => put<OpData<'supporterUpdate'>>(`/api/v1/supporters/${encodeId(id)}`, body, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'supporterDelete'>>(`/api/v1/supporters/${encodeId(id)}`, undefined, options),
    },

    // ───────────────────── Exams ─────────────────────
    exams: {
      list: (query?: OpQuery<'examGetAll'>, options?: RequestOptions) =>
        get<OpData<'examGetAll'>>('/api/v1/exams', asQuery(query), options),
      save: (body: OpBody<'examSave'>, options?: RequestOptions) =>
        post<OpData<'examSave'>>('/api/v1/exams', body, options),
      update: (id: number, body: OpBody<'examPatch'>, options?: RequestOptions) =>
        patch<OpData<'examPatch'>>(`/api/v1/exams/${encodeId(id)}`, body, options),
      delete: (query: OpQuery<'examDelete'>, options?: RequestOptions) =>
        del<OpData<'examDelete'>>('/api/v1/exams', asQuery(query), options),
      dates: (query?: OpQuery<'examGetDates'>, options?: RequestOptions) =>
        get<OpData<'examGetDates'>>('/api/v1/exams/dates', asQuery(query), options),
      students: (query: OpQuery<'examGetStudents'>, options?: RequestOptions) =>
        get<OpData<'examGetStudents'>>('/api/v1/exams/students', asQuery(query), options),
      details: (query: OpQuery<'examGetDetails'>, options?: RequestOptions) =>
        get<OpData<'examGetDetails'>>('/api/v1/exams/details', asQuery(query), options),
      upsertComment: (body: OpBody<'examUpsertComment'>, options?: RequestOptions) =>
        put<OpData<'examUpsertComment'>>('/api/v1/exams/comments', body, options),
      listShareLinks: (query?: OpQuery<'examListShareLinks'>, options?: RequestOptions) =>
        get<OpData<'examListShareLinks'>>('/api/v1/exams/share-links', asQuery(query), options),
      createShareLink: (body: OpBody<'examCreateShareLink'>, options?: RequestOptions) =>
        post<OpData<'examCreateShareLink'>>('/api/v1/exams/share-links', body, options),
      sendShareLinkSms: (body: OpBody<'examSendShareLinkSms'>, options?: RequestOptions) =>
        post<OpData<'examSendShareLinkSms'>>(
          '/api/v1/exams/share-links/send-sms',
          body,
          options,
        ),
      revokeShareLink: (id: number, options?: RequestOptions) =>
        del<OpData<'examRevokeShareLink'>>(
          `/api/v1/exams/share-links/${encodeId(id)}`,
          undefined,
          options,
        ),
    },

    // ───────────────────── Exam Sessions & Curriculum ─────────────────────
    examSessions: {
      list: (query?: OpQuery<'listExamSessions'>, options?: RequestOptions) =>
        get<OpData<'listExamSessions'>>('/api/v1/exam-sessions', asQuery(query), options),
      create: (body: OpBody<'createExamSession'>, options?: RequestOptions) =>
        post<OpData<'createExamSession'>>('/api/v1/exam-sessions', body, options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'getExamSession'>>(`/api/v1/exam-sessions/${encodeId(id)}`, undefined, options),
      updateTopics: (
        id: number,
        body: OpBody<'updateExamSessionTopics'>,
        options?: RequestOptions,
      ) =>
        put<OpData<'updateExamSessionTopics'>>(
          `/api/v1/exam-sessions/${encodeId(id)}/topics`,
          body,
          options,
        ),
      recalculate: (id: number, options?: RequestOptions) =>
        post<OpData<'recalculateExamSessionTopics'>>(
          `/api/v1/exam-sessions/${encodeId(id)}/recalculate`,
          undefined,
          options,
        ),
    },

    curriculum: {
      autocomplete: (query?: OpQuery<'curriculumAutocomplete'>, options?: RequestOptions) =>
        get<OpData<'curriculumAutocomplete'>>(
          '/api/v1/curriculum/autocomplete',
          asQuery(query),
          options,
        ),
      nodes: (query?: OpQuery<'listCurriculumNodes'>, options?: RequestOptions) =>
        get<OpData<'listCurriculumNodes'>>('/api/v1/curriculum/nodes', asQuery(query), options),
      nodePath: (id: number, options?: RequestOptions) =>
        get<OpData<'getCurriculumNodePath'>>(
          `/api/v1/curriculum/nodes/${encodeId(id)}/path`,
          undefined,
          options,
        ),
    },

    // ───────────────────── Weekly Plans ─────────────────────
    plans: {
      list: (query: OpQuery<'planList'>, options?: RequestOptions) =>
        get<OpData<'planList'>>('/api/v1/plans', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'planGet'>>(`/api/v1/plans/${encodeId(id)}`, undefined, options),
      save: (body: OpBody<'planSave'>, options?: RequestOptions) =>
        post<OpData<'planSave'>>('/api/v1/plans', body, options),
      update: (id: number, body: OpBody<'planUpdate'>, options?: RequestOptions) =>
        put<OpData<'planUpdate'>>(`/api/v1/plans/${encodeId(id)}`, body, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'planDelete'>>(`/api/v1/plans/${encodeId(id)}`, undefined, options),
      clear: (query: OpQuery<'planClear'>, options?: RequestOptions) =>
        del<OpData<'planClear'>>('/api/v1/plans', asQuery(query), options),
      listTemplates: (options?: RequestOptions) =>
        get<OpData<'planGetTemplates'>>('/api/v1/plans/templates', undefined, options),
      getTemplate: (id: number, options?: RequestOptions) =>
        get<OpData<'planGetTemplate'>>(
          `/api/v1/plans/templates/${encodeId(id)}`,
          undefined,
          options,
        ),
      saveTemplate: (body: OpBody<'planSaveTemplate'>, options?: RequestOptions) =>
        post<OpData<'planSaveTemplate'>>('/api/v1/plans/templates', body, options),
      deleteTemplate: (id: number, options?: RequestOptions) =>
        del<OpData<'planDeleteTemplate'>>(
          `/api/v1/plans/templates/${encodeId(id)}`,
          undefined,
          options,
        ),
      applyTemplate: (id: number, body: OpBody<'planApplyTemplate'>, options?: RequestOptions) =>
        post<OpData<'planApplyTemplate'>>(
          `/api/v1/plans/templates/${encodeId(id)}/apply`,
          body,
          options,
        ),
    },

    // ───────────────────── Reports ─────────────────────
    reports: {
      list: (query?: OpQuery<'reportList'>, options?: RequestOptions) =>
        get<OpData<'reportList'>>('/api/v1/reports', asQuery(query), options),
      stats: (options?: RequestOptions) =>
        get<OpData<'reportStats'>>('/api/v1/reports/stats', undefined, options),
    },

    // ───────────────────── Files ─────────────────────
    files: {
      list: (query?: OpQuery<'fileList'>, options?: RequestOptions) =>
        get<OpData<'fileList'>>('/api/v1/files', asQuery(query), options),
      upload: (formData: FormData, options?: RequestOptions) =>
        post<OpData<'fileUpload'>>('/api/v1/files/upload', formData, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'fileDelete'>>(`/api/v1/files/${encodeId(id)}`, undefined, options),
    },

    // ───────────────────── Topics ─────────────────────
    topics: {
      root: (options?: RequestOptions) =>
        get<OpData<'topicGetRoot'>>('/api/v1/topics', undefined, options),
      search: (query: OpQuery<'topicSearch'>, options?: RequestOptions) =>
        get<OpData<'topicSearch'>>('/api/v1/topics/search', asQuery(query), options),
      children: (parentId: number, options?: RequestOptions) =>
        get<OpData<'topicGetChildren'>>(`/api/v1/topics/${encodeId(parentId)}`, undefined, options),
      path: (id: number, options?: RequestOptions) =>
        get<OpData<'topicGetPath'>>(`/api/v1/topics/${encodeId(id)}/path`, undefined, options),
      subjectsForGrade: (
        grade: number,
        query?: OpQuery<'topicGetSubjectsForGrade'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'topicGetSubjectsForGrade'>>(
          `/api/v1/subjects/${encodeId(grade)}`,
          asQuery(query),
          options,
        ),
    },

    // ───────────────────── Appointments ─────────────────────
    appointments: {
      list: (query?: OpQuery<'appointmentList'>, options?: RequestOptions) =>
        get<OpData<'appointmentList'>>('/api/v1/appointments', asQuery(query), options),
      create: (body: OpBody<'appointmentCreate'>, options?: RequestOptions) =>
        post<OpData<'appointmentCreate'>>('/api/v1/appointments', body, options),
      update: (
        id: number,
        body: Omit<OpBody<'appointmentUpdate'>, 'status'> & {
          status?: CanonicalAppointmentStatus;
        },
        options?: RequestOptions,
      ) => put<OpData<'appointmentUpdate'>>(`/api/v1/appointments/${encodeId(id)}`, body, options),
      updateStatus: (
        id: number,
        body: OpBody<'appointmentUpdateStatus'>,
        options?: RequestOptions,
      ) =>
        put<OpData<'appointmentUpdateStatus'>>(
          `/api/v1/appointments/${encodeId(id)}/status`,
          body,
          options,
        ),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'appointmentDelete'>>(`/api/v1/appointments/${encodeId(id)}`, undefined, options),
      smsPreview: (query: OpQuery<'appointmentSmsPreview'>, options?: RequestOptions) =>
        get<OpData<'appointmentSmsPreview'>>(
          '/api/v1/appointments/sms/preview',
          asQuery(query),
          options,
        ),
      smsSend: (body: OpBody<'appointmentSmsSend'>, options?: RequestOptions) =>
        post<OpData<'appointmentSmsSend'>>('/api/v1/appointments/sms/send', body, options),
      smsLog: (query?: OpQuery<'appointmentSmsLog'>, options?: RequestOptions) =>
        get<OpData<'appointmentSmsLog'>>('/api/v1/appointments/sms/log', asQuery(query), options),
    },

    // ───────────────────── Daily Attendance ─────────────────────
    attendance: {
      list: (query?: OpQuery<'attendanceList'>, options?: RequestOptions) =>
        get<OpData<'attendanceList'>>('/api/v1/attendance', asQuery(query), options),
      upsertEntry: (body: OpBody<'attendanceUpsertEntry'>, options?: RequestOptions) =>
        put<OpData<'attendanceUpsertEntry'>>('/api/v1/attendance/entries', body, options),
      setTime: (id: number, body: OpBody<'attendanceSetTime'>, options?: RequestOptions) =>
        patch<OpData<'attendanceSetTime'>>(
          `/api/v1/attendance/${encodeId(id)}/times`,
          body,
          options,
        ),
      addGuest: (body: OpBody<'attendanceAddGuest'>, options?: RequestOptions) =>
        post<OpData<'attendanceAddGuest'>>('/api/v1/attendance/guests', body, options),
      print: (query?: OpQuery<'attendancePrint'>, options?: RequestOptions) =>
        get<OpData<'attendancePrint'>>('/api/v1/attendance/print', asQuery(query), options),
    },

    // ───────────────────── Tutoring ─────────────────────
    tutoring: {
      me: (options?: RequestOptions) =>
        get<OpData<'tutoringMe'>>('/api/v1/tutoring/me', undefined, options),
      setStatus: (body: OpBody<'tutoringSetStatus'>, options?: RequestOptions) =>
        put<OpData<'tutoringSetStatus'>>('/api/v1/tutoring/status', body, options),
      students: (query?: OpQuery<'tutoringStudents'>, options?: RequestOptions) =>
        get<OpData<'tutoringStudents'>>('/api/v1/tutoring/students', asQuery(query), options),
      startSession: (body: OpBody<'tutoringStartSession'>, options?: RequestOptions) =>
        post<OpData<'tutoringStartSession'>>('/api/v1/tutoring/sessions', body, options),
      endSession: (id: number, body?: OpBody<'tutoringEndSession'>, options?: RequestOptions) =>
        post<OpData<'tutoringEndSession'>>(
          `/api/v1/tutoring/sessions/${encodeId(id)}/end`,
          body,
          options,
        ),
      board: (query?: OpQuery<'tutoringBoard'>, options?: RequestOptions) =>
        get<OpData<'tutoringBoard'>>('/api/v1/tutoring/board', asQuery(query), options),
      listClassrooms: (options?: RequestOptions) =>
        get<OpData<'tutoringListClassrooms'>>('/api/v1/tutoring/classrooms', undefined, options),
      standardLessons: (options?: RequestOptions) =>
        get<string[]>('/api/v1/tutoring/standard-lessons', undefined, options),
      createClassroom: (body: CanonicalTutoringClassroomCreate, options?: RequestOptions) =>
        post<OpData<'tutoringCreateClassroom'>>('/api/v1/tutoring/classrooms', body, options),
      updateClassroom: (
        id: number,
        body: CanonicalTutoringClassroomUpdate,
        options?: RequestOptions,
      ) =>
        patch<OpData<'tutoringPatchClassroom'>>(
          `/api/v1/tutoring/classrooms/${encodeId(id)}`,
          body,
          options,
        ),
      deleteClassroom: (id: number, options?: RequestOptions) =>
        del<OpData<'tutoringDeleteClassroom'>>(
          `/api/v1/tutoring/classrooms/${encodeId(id)}`,
          undefined,
          options,
        ),
      listClassroomAuditLogs: (
        query?: OpQuery<'tutoringListClassroomAuditLogs'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'tutoringListClassroomAuditLogs'>>(
          '/api/v1/tutoring/classrooms/audit-logs',
          asQuery(query),
          options,
        ),
      listClassroomAuditLogsById: (
        id: number,
        query?: OpQuery<'tutoringListClassroomAuditLogsById'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'tutoringListClassroomAuditLogsById'>>(
          `/api/v1/tutoring/classrooms/${encodeId(id)}/audit-logs`,
          asQuery(query),
          options,
        ),
    },

    // ───────────────────── Assignments ─────────────────────
    assignments: {
      students: (query?: OpQuery<'listAssignmentStudents'>, options?: RequestOptions) =>
        get<OpData<'listAssignmentStudents'>>(
          '/api/v1/assignments/students',
          asQuery(query),
          options,
        ),
      assign: (body: OpBody<'assignStudent'>, options?: RequestOptions) =>
        post<OpData<'assignStudent'>>('/api/v1/assignments', body, options),
      unassign: (studentId: number, options?: RequestOptions) =>
        del<OpData<'unassignStudent'>>(
          `/api/v1/assignments/${encodeId(studentId)}`,
          undefined,
          options,
        ),
      supporterStudents: (supporterId: number, options?: RequestOptions) =>
        get<OpData<'listSupporterStudents'>>(
          `/api/v1/assignments/supporters/${encodeId(supporterId)}/students`,
          undefined,
          options,
        ),
      history: (studentId: number, options?: RequestOptions) =>
        get<OpData<'assignmentHistory'>>(
          `/api/v1/assignments/history/${encodeId(studentId)}`,
          undefined,
          options,
        ),
      initialFill: (body?: OpBody<'assignmentInitialFill'>, options?: RequestOptions) =>
        post<OpData<'assignmentInitialFill'>>('/api/v1/assignments/initial-fill', body, options),
    },

    // ───────────────────── Admin Stats, Logs, SMS, Lernito & Internal Managers ─────────────────────
    admin: {
      reportsOverview: (query?: OpQuery<'adminStatsOverview'>, options?: RequestOptions) =>
        get<OpData<'adminStatsOverview'>>(
          '/api/v1/admin/stats/reports/overview',
          asQuery(query),
          options,
        ),
      reportsByMajor: (query?: OpQuery<'adminStatsByMajor'>, options?: RequestOptions) =>
        get<OpData<'adminStatsByMajor'>>(
          '/api/v1/admin/stats/reports/by-major',
          asQuery(query),
          options,
        ),
      reportsBySupporter: (query?: OpQuery<'adminStatsBySupporter'>, options?: RequestOptions) =>
        get<OpData<'adminStatsBySupporter'>>(
          '/api/v1/admin/stats/reports/by-supporter',
          asQuery(query),
          options,
        ),
      studentsNoReport: (query?: OpQuery<'adminStatsNoReport'>, options?: RequestOptions) =>
        get<OpData<'adminStatsNoReport'>>(
          '/api/v1/admin/stats/students/no-report',
          asQuery(query),
          options,
        ),
      supportersPerformance: (
        query?: OpQuery<'adminStatsSupporterPerformance'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'adminStatsSupporterPerformance'>>(
          '/api/v1/admin/stats/supporters/performance',
          asQuery(query),
          options,
        ),
      studentHistory: (
        id: number,
        query?: OpQuery<'adminStatsStudentHistory'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'adminStatsStudentHistory'>>(
          `/api/v1/admin/stats/students/${encodeId(id)}/history`,
          asQuery(query),
          options,
        ),
      studentThread: (
        id: number,
        query?: OpQuery<'adminStatsStudentThread'>,
        options?: RequestOptions,
      ) =>
        get<OpData<'adminStatsStudentThread'>>(
          `/api/v1/admin/stats/students/${encodeId(id)}/thread`,
          asQuery(query),
          options,
        ),
      activityLogs: (query?: OpQuery<'listStaffActivityLogs'>, options?: RequestOptions) =>
        get<OpData<'listStaffActivityLogs'>>('/api/v1/admin/activity-logs', asQuery(query), options),
      activityLogStats: (options?: RequestOptions) =>
        get<OpData<'getStaffActivityLogStats'>>(
          '/api/v1/admin/activity-logs/stats',
          undefined,
          options,
        ),
      getSmsPatterns: (options?: RequestOptions) =>
        get<OpData<'getAdminSmsPatterns'>>('/api/v1/admin/sms/patterns', undefined, options),
      updateSmsPatterns: (body: OpBody<'patchAdminSmsPatterns'>, options?: RequestOptions) =>
        patch<OpData<'patchAdminSmsPatterns'>>('/api/v1/admin/sms/patterns', body, options),
      triggerLernitoSync: (body?: OpBody<'triggerAdminLernitoSync'>, options?: RequestOptions) =>
        post<OpData<'triggerAdminLernitoSync'>>('/api/v1/admin/lernito/sync', body, options),
      lernitoSyncStatus: (options?: RequestOptions) =>
        get<OpData<'getAdminLernitoSyncStatus'>>(
          '/api/v1/admin/lernito/sync/status',
          undefined,
          options,
        ),
      retryLernitoMissing: (body: OpBody<'retryAdminLernitoMissing'>, options?: RequestOptions) =>
        post<OpData<'retryAdminLernitoMissing'>>(
          '/api/v1/admin/lernito/missing/retry',
          body,
          options,
        ),
      lernitoShelves: (query?: OpQuery<'listAdminLernitoShelves'>, options?: RequestOptions) =>
        get<OpData<'listAdminLernitoShelves'>>(
          '/api/v1/admin/lernito/shelves',
          asQuery(query),
          options,
        ),
      lernitoShelfContent: (id: string | number, options?: RequestOptions) =>
        get<OpData<'getAdminLernitoShelfContent'>>(
          `/api/v1/admin/lernito/shelves/${encodeId(id)}/content`,
          undefined,
          options,
        ),
      refreshLernitoShelfContent: (id: string | number, options?: RequestOptions) =>
        post<OpData<'refreshAdminLernitoShelfContent'>>(
          `/api/v1/admin/lernito/shelves/${encodeId(id)}/content/refresh`,
          undefined,
          options,
        ),
      listInternalManagers: (options?: RequestOptions) =>
        get<OpData<'listInternalManagers'>>(
          '/api/v1/admin/internal-managers',
          undefined,
          options,
        ),
      createInternalManager: (body: OpBody<'createInternalManager'>, options?: RequestOptions) =>
        post<OpData<'createInternalManager'>>('/api/v1/admin/internal-managers', body, options),
      updateInternalManager: (
        id: number,
        body: OpBody<'updateInternalManager'>,
        options?: RequestOptions,
      ) =>
        patch<OpData<'updateInternalManager'>>(
          `/api/v1/admin/internal-managers/${encodeId(id)}`,
          body,
          options,
        ),
      resetInternalManagerPassword: (
        id: number,
        body?: OpBody<'resetInternalManagerPassword'>,
        options?: RequestOptions,
      ) =>
        post<OpData<'resetInternalManagerPassword'>>(
          `/api/v1/admin/internal-managers/${encodeId(id)}/reset-password`,
          body,
          options,
        ),
    },

    // ───────────────────── Admissions ─────────────────────
    admissions: {
      list: (query?: OpQuery<'adminListAdmissions'>, options?: RequestOptions) =>
        get<OpData<'adminListAdmissions'>>('/api/v1/admissions', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'adminGetAdmission'>>(`/api/v1/admissions/${encodeId(id)}`, undefined, options),
      create: (body: OpBody<'adminCreateAdmission'> | FormData, options?: RequestOptions) =>
        post<OpData<'adminCreateAdmission'>>('/api/v1/admissions', body, options),
      update: (
        id: number,
        body: OpBody<'adminPatchAdmission'> | FormData,
        options?: RequestOptions,
      ) => patch<OpData<'adminPatchAdmission'>>(`/api/v1/admissions/${encodeId(id)}`, body, options),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'adminDeleteAdmission'>>(`/api/v1/admissions/${encodeId(id)}`, undefined, options),
      updateStatus: (
        id: number,
        body: OpBody<'adminPatchAdmissionStatus'>,
        options?: RequestOptions,
      ) =>
        patch<OpData<'adminPatchAdmissionStatus'>>(
          `/api/v1/admissions/${encodeId(id)}/status`,
          body,
          options,
        ),
    },

    // ───────────────────── Testimonials ─────────────────────
    testimonials: {
      list: (query?: OpQuery<'adminListTestimonials'>, options?: RequestOptions) =>
        get<OpData<'adminListTestimonials'>>('/api/v1/testimonials', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'adminGetTestimonial'>>(
          `/api/v1/testimonials/${encodeId(id)}`,
          undefined,
          options,
        ),
      create: (body: OpBody<'adminCreateTestimonial'>, options?: RequestOptions) =>
        post<OpData<'adminCreateTestimonial'>>('/api/v1/testimonials', body, options),
      update: (id: number, body: OpBody<'adminPatchTestimonial'>, options?: RequestOptions) =>
        patch<OpData<'adminPatchTestimonial'>>(
          `/api/v1/testimonials/${encodeId(id)}`,
          body,
          options,
        ),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'adminDeleteTestimonial'>>(
          `/api/v1/testimonials/${encodeId(id)}`,
          undefined,
          options,
        ),
      moderate: (id: number, body: OpBody<'adminPatchModerateTestimonial'>, options?: RequestOptions) =>
        patch<OpData<'adminPatchModerateTestimonial'>>(
          `/api/v1/testimonials/${encodeId(id)}/moderate`,
          body,
          options,
        ),
      bulkReject: (body: OpBody<'adminBulkRejectTestimonials'>, options?: RequestOptions) =>
        post<OpData<'adminBulkRejectTestimonials'>>(
          '/api/v1/testimonials/bulk-reject',
          body,
          options,
        ),
    },

    // ───────────────────── Tuition ─────────────────────
    tuition: {
      termSuggestions: (query?: OpQuery<'tuitionTermSuggestions'>, options?: RequestOptions) =>
        get<OpData<'tuitionTermSuggestions'>>(
          '/api/v1/tuition/term-suggestions',
          asQuery(query),
          options,
        ),
      createTermsBulk: (body: OpBody<'tuitionCreateTermsBulk'>, options?: RequestOptions) =>
        post<OpData<'tuitionCreateTermsBulk'>>('/api/v1/tuition/terms/bulk', body, options),
      listTerms: (query?: OpQuery<'tuitionListTerms'>, options?: RequestOptions) =>
        get<OpData<'tuitionListTerms'>>('/api/v1/tuition/terms', asQuery(query), options),
      summary: (query?: OpQuery<'tuitionSummary'>, options?: RequestOptions) =>
        get<OpData<'tuitionSummary'>>('/api/v1/tuition/summary', asQuery(query), options),
      getTerm: (id: number, options?: RequestOptions) =>
        get<OpData<'tuitionGetTerm'>>(`/api/v1/tuition/terms/${encodeId(id)}`, undefined, options),
      updateTerm: (id: number, body: OpBody<'tuitionUpdateTerm'>, options?: RequestOptions) =>
        patch<OpData<'tuitionUpdateTerm'>>(
          `/api/v1/tuition/terms/${encodeId(id)}`,
          body,
          options,
        ),
      recordPayment: (id: number, body: OpBody<'tuitionRecordPayment'>, options?: RequestOptions) =>
        post<OpData<'tuitionRecordPayment'>>(
          `/api/v1/tuition/terms/${encodeId(id)}/payments`,
          body,
          options,
        ),
      reversePayment: (
        id: number,
        body: OpBody<'tuitionReversePayment'>,
        options?: RequestOptions,
      ) =>
        post<OpData<'tuitionReversePayment'>>(
          `/api/v1/tuition/payments/${encodeId(id)}/reverse`,
          body,
          options,
        ),
      studentStatement: (studentId: number, options?: RequestOptions) =>
        get<OpData<'tuitionStudentStatement'>>(
          `/api/v1/tuition/students/${encodeId(studentId)}/statement`,
          undefined,
          options,
        ),
      auditLog: (query?: OpQuery<'tuitionAuditLog'>, options?: RequestOptions) =>
        get<OpData<'tuitionAuditLog'>>('/api/v1/tuition/audit-log', asQuery(query), options),
      exportFile: (query?: OpQuery<'tuitionExport'>, options?: RequestOptions) =>
        core.request<Blob>({
          method: 'GET',
          path: '/api/v1/tuition/export',
          query: asQuery(query),
          responseType: 'blob',
          ...options,
        }),
      paymentReceipt: (id: number, options?: RequestOptions) =>
        get<OpData<'tuitionPaymentReceipt'>>(
          `/api/v1/tuition/payments/${encodeId(id)}/receipt`,
          undefined,
          options,
        ),
    },

    // ───────────────────── Session Templates (Phase C) ─────────────────────
    sessionTemplates: {
      list: (query?: OpQuery<'listSessionTemplates'>, options?: RequestOptions) =>
        get<OpData<'listSessionTemplates'>>('/api/v1/session-templates', asQuery(query), options),
      get: (id: number, options?: RequestOptions) =>
        get<OpData<'getSessionTemplate'>>(
          `/api/v1/session-templates/${encodeId(id)}`,
          undefined,
          options,
        ),
      create: (body: OpBody<'createSessionTemplate'>, options?: RequestOptions) =>
        post<OpData<'createSessionTemplate'>>('/api/v1/session-templates', body, options),
      update: (
        id: number,
        body: CanonicalSessionTemplateUpdate,
        options?: RequestOptions,
      ) =>
        put<OpData<'updateSessionTemplate'>>(
          `/api/v1/session-templates/${encodeId(id)}`,
          body,
          options,
        ),
      delete: (id: number, options?: RequestOptions) =>
        del<OpData<'deleteSessionTemplate'>>(
          `/api/v1/session-templates/${encodeId(id)}`,
          undefined,
          options,
        ),
    },

    // ───────────────────── Daily Sessions (Phase C) ─────────────────────
    dailySessions: {
      list: (
        query?: {
          page?: number;
          per_page?: number;
          status?: 'open' | 'closed';
          from?: string;
          to?: string;
        },
        options?: RequestOptions,
      ) =>
        get<Array<Record<string, unknown>>>(
          '/api/v1/daily-sessions',
          asQuery(query),
          options,
        ),
      current: (date?: string, options?: RequestOptions) =>
        get<OpData<'openDailySession'> | null>(
          '/api/v1/daily-sessions/current',
          date ? { date } : undefined,
          options,
        ),
      open: (body?: OpBody<'openDailySession'>, options?: RequestOptions) =>
        post<OpData<'openDailySession'>>('/api/v1/daily-sessions', body, options),
      board: (id: number, query?: OpQuery<'getDailySessionBoard'>, options?: RequestOptions) =>
        get<OpData<'getDailySessionBoard'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/board`,
          asQuery(query),
          options,
        ),
      addStudent: (id: number, body: OpBody<'addDailySessionStudent'>, options?: RequestOptions) =>
        post<OpData<'addDailySessionStudent'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/students`,
          body,
          options,
        ),
      removeStudent: (id: number, studentId: number, options?: RequestOptions) =>
        del<OpData<'removeDailySessionStudent'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/students/${encodeId(studentId)}`,
          undefined,
          options,
        ),
      markStudentAbsent: (id: number, studentId: number, options?: RequestOptions) =>
        post<unknown>(
          `/api/v1/daily-sessions/${encodeId(id)}/students/${encodeId(studentId)}/absent`,
          undefined,
          options,
        ),
      markStudentPresent: (id: number, studentId: number, options?: RequestOptions) =>
        post<unknown>(
          `/api/v1/daily-sessions/${encodeId(id)}/students/${encodeId(studentId)}/present`,
          undefined,
          options,
        ),
      startStudentExam: (id: number, studentId: number, options?: RequestOptions) =>
        post<unknown>(
          `/api/v1/daily-sessions/${encodeId(id)}/students/${encodeId(studentId)}/exam/start`,
          undefined,
          options,
        ),
      finishStudentExam: (id: number, studentId: number, options?: RequestOptions) =>
        post<unknown>(
          `/api/v1/daily-sessions/${encodeId(id)}/students/${encodeId(studentId)}/exam/finish`,
          undefined,
          options,
        ),
      resetStudentExam: (
        id: number,
        studentId: number,
        body?: { target?: 'not_started' | 'in_progress' },
        options?: RequestOptions,
      ) =>
        post<unknown>(
          `/api/v1/daily-sessions/${encodeId(id)}/students/${encodeId(studentId)}/exam/reset`,
          body,
          options,
        ),
      addClassroom: (
        id: number,
        body: CanonicalDailySessionClassroomAdd,
        options?: RequestOptions,
      ) =>
        post<OpData<'addDailySessionClassroom'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/classrooms`,
          body,
          options,
        ),
      updateClassroomTeacher: (
        id: number,
        classroomId: number,
        body: CanonicalDailySessionClassroomTeacherUpdate,
        options?: RequestOptions,
      ) =>
        patch<unknown>(
          `/api/v1/daily-sessions/${encodeId(id)}/classrooms/${encodeId(classroomId)}`,
          body,
          options,
        ),
      removeClassroom: (
        id: number,
        classroomId: number,
        query?: OpQuery<'removeDailySessionClassroom'>,
        options?: RequestOptions,
      ) =>
        del<OpData<'removeDailySessionClassroom'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/classrooms/${encodeId(classroomId)}`,
          asQuery(query),
          options,
        ),
      createReferral: (
        id: number,
        body: OpBody<'createRemedialReferral'>,
        options?: RequestOptions,
      ) =>
        post<OpData<'createRemedialReferral'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/referrals`,
          body,
          options,
        ),
      close: (id: number, options?: RequestOptions) =>
        post<OpData<'closeDailySession'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/close`,
          undefined,
          options,
        ),
      checkinQr: (id: number, options?: RequestOptions) =>
        get<OpData<'getDailySessionCheckinQr'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/checkin-qr`,
          undefined,
          options,
        ),
      manualCheckin: (
        id: number,
        body: CanonicalManualTeacherCheckin,
        options?: RequestOptions,
      ) =>
        post<OpData<'manualTeacherCheckin'>>(
          `/api/v1/daily-sessions/${encodeId(id)}/checkins/manual`,
          body,
          options,
        ),
    },

    // ───────────────────── Referrals (Phase C) ─────────────────────
    referrals: {
      teacherList: (options?: RequestOptions) =>
        get<OpData<'listTeacherReferrals'>>('/api/v1/teacher/referrals', undefined, options),
      start: (id: number, options?: RequestOptions) =>
        post<OpData<'startRemedialReferral'>>(
          `/api/v1/referrals/${encodeId(id)}/start`,
          undefined,
          options,
        ),
      end: (id: number, body?: { teacher_comment?: string | null }, options?: RequestOptions) =>
        post<OpData<'endRemedialReferral'>>(
          `/api/v1/referrals/${encodeId(id)}/end`,
          body,
          options,
        ),
      saveComment: (id: number, teacher_comment: string | null, options?: RequestOptions) =>
        put<Record<string, unknown>>(
          `/api/v1/referrals/${encodeId(id)}/comment`,
          { teacher_comment },
          options,
        ),
      cancel: (id: number, options?: RequestOptions) =>
        post<OpData<'cancelRemedialReferral'>>(
          `/api/v1/referrals/${encodeId(id)}/cancel`,
          undefined,
          options,
        ),
    },

    // ───────────────────── In-App Notifications ─────────────────────
    notifications: {
      list: (
        query?: { unread_only?: boolean | number; since_id?: number; limit?: number },
        options?: RequestOptions,
      ) =>
        get<{
          notifications: Array<{
            id: number;
            type: string;
            title: string;
            body: string | null;
            payload: Record<string, unknown> | null;
            is_read: boolean;
            read_at: string | null;
            created_at: string;
          }>;
          unread_count: number;
          latest_id: number;
        }>(
          '/api/v1/notifications',
          asQuery(
            query
              ? {
                  ...query,
                  unread_only: query.unread_only ? 1 : undefined,
                }
              : undefined,
          ),
          options,
        ),
      markRead: (id: number, options?: RequestOptions) =>
        post<{ id: number; marked: boolean }>(
          `/api/v1/notifications/${encodeId(id)}/read`,
          undefined,
          options,
        ),
      markAllRead: (options?: RequestOptions) =>
        post<{ marked_count: number }>('/api/v1/notifications/read-all', undefined, options),
    },

    // ───────────────────── Check-ins (Phase C) ─────────────────────
    checkins: {
      qrCheckin: (body: OpBody<'teacherQrCheckin'>, options?: RequestOptions) =>
        post<OpData<'teacherQrCheckin'>>('/api/v1/checkin', body, options),
      list: (query?: OpQuery<'listTeacherCheckins'>, options?: RequestOptions) =>
        get<OpData<'listTeacherCheckins'>>('/api/v1/checkins', asQuery(query), options),
    },

    // ───────────────────── Teacher Question Marking ─────────────────────
    teacherQuestions: {
      listTags: (options?: RequestOptions) =>
        get<Array<{ id: number; slug: string; label: string; sort_order: number }>>(
          '/api/v1/teacher/question-mark-tags',
          undefined,
          options,
        ),
      listStudentExams: (
        studentId: number,
        query?: { referral_id?: number; instructor_id?: number },
        options?: RequestOptions,
      ) =>
        get<Record<string, unknown>>(
          `/api/v1/teacher/students/${encodeId(studentId)}/exams`,
          asQuery(query),
          options,
        ),
      getExamQuestions: (
        examSessionId: number,
        query?: { referral_id?: number; instructor_id?: number },
        options?: RequestOptions,
      ) =>
        get<Record<string, unknown>>(
          `/api/v1/teacher/exam-sessions/${encodeId(examSessionId)}/questions`,
          asQuery(query),
          options,
        ),
      upsertMark: (
        examSessionId: number,
        body: {
          lernito_question_id: string;
          sub_part_index?: number | null;
          referral_id?: number | null;
          tag_ids?: number[];
          instructor_id?: number;
        },
        options?: RequestOptions,
      ) =>
        put<Record<string, unknown>>(
          `/api/v1/teacher/exam-sessions/${encodeId(examSessionId)}/question-marks`,
          body,
          options,
        ),
      deleteMark: (
        examSessionId: number,
        query: {
          lernito_question_id: string;
          sub_part_index?: number | null;
          referral_id?: number | null;
          instructor_id?: number;
        },
        options?: RequestOptions,
      ) => {
        const cleanQuery: QueryParams = {
          lernito_question_id: query.lernito_question_id,
        };
        if (query.sub_part_index !== undefined && query.sub_part_index !== null) {
          cleanQuery.sub_part_index = query.sub_part_index;
        }
        if (query.referral_id !== undefined && query.referral_id !== null) {
          cleanQuery.referral_id = query.referral_id;
        }
        if (query.instructor_id !== undefined && query.instructor_id !== null) {
          cleanQuery.instructor_id = query.instructor_id;
        }
        return del<{
          removed: boolean;
          lernito_question_id: string;
          sub_part_index: number | null;
          unit_key: string;
        }>(
          `/api/v1/teacher/exam-sessions/${encodeId(examSessionId)}/question-marks`,
          cleanQuery,
          options,
        );
      },
    },

    // ───────────────────── Impersonation Helpers ─────────────────────
    impersonation: {
      /** Check if currently in impersonation mode. */
      isActive: () => core.isImpersonationMode(),
      /** Get impersonation metadata (target info, expiry). */
      getMeta: () => core.getImpersonationMeta(),
      /** Set impersonation token and metadata after successful exchange. */
      setToken: (token: string, meta: { targetId: number; targetRole: string; panel: string; expiresIn: number }) =>
        core.setImpersonationToken(token, meta),
      /** Clear impersonation token and metadata (on exit or expiry). */
      clearToken: () => core.clearImpersonationToken(),
    },
  };
}

export type FamoApiClient = ReturnType<typeof createFamoApiClient>;
