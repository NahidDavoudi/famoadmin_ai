import type { components, operations, paths } from './generated/schema.d.ts';

export type { components, operations, paths };

export type Schemas = components['schemas'];
export type Pagination = Schemas['Pagination'];
export type ErrorResponseBody = Schemas['ErrorResponse'];

/**
 * Standard unwrapped API response returned by `@famo/api-client` methods.
 */
export interface ApiResult<TData> {
  data: TData;
  pagination: Pagination | null;
  status: number;
}

/**
 * Per-request options supported by all endpoint wrapper methods.
 */
export interface RequestOptions {
  signal?: AbortSignal;
  /** Disable automatic 401 redirect to `auth.famoacademy.ir/?redirect=...` for this single call. */
  skipAuthRedirect?: boolean;
  /** Optional extra headers (cannot override `X-Auth-Mode` or inject token auth). */
  headers?: Record<string, string>;
}

/**
 * Extracts the JSON response body for a given HTTP status code from a generated OpenAPI operation.
 */
type JsonResponseOf<Op, Status extends number> = Op extends {
  responses: infer R;
}
  ? Status extends keyof R
    ? R[Status] extends { content: { 'application/json': infer C } }
      ? C
      : never
    : never
  : never;

type FirstSuccessJson<Op> = [JsonResponseOf<Op, 200>] extends [never]
  ? [JsonResponseOf<Op, 201>] extends [never]
    ? JsonResponseOf<Op, 202>
    : JsonResponseOf<Op, 201>
  : JsonResponseOf<Op, 200>;

/**
 * Extracts the `data` field type from a generated OpenAPI operation's success envelope.
 */
export type OperationData<Op> = [FirstSuccessJson<Op>] extends [never]
  ? unknown
  : FirstSuccessJson<Op> extends { data?: infer D }
    ? unknown extends D
      ? unknown
      : Exclude<D, undefined>
    : unknown;

/**
 * Extracts the JSON request body type from a generated OpenAPI operation.
 */
export type OperationJsonBody<Op> = Op extends {
  requestBody: { content: { 'application/json': infer B } };
}
  ? B
  : Op extends {
        requestBody?: { content: { 'application/json': infer B } };
      }
    ? B
    : never;

/**
 * Extracts the raw query parameter object from a generated OpenAPI operation.
 */
type RawOperationQuery<Op> = Op extends {
  parameters: { query?: infer Q };
}
  ? Exclude<Q, undefined>
  : never;

/**
 * Canonicalizes query parameters so backend parameter aliases (such as `perPage` vs `per_page`)
 * are NEVER leaked into `@famo/api-client`. Only `per_page` is exposed.
 */
export type CanonicalQuery<Op> = [RawOperationQuery<Op>] extends [never]
  ? never
  : Omit<RawOperationQuery<Op>, 'perPage'> &
      ('perPage' extends keyof RawOperationQuery<Op> ? { per_page?: number } : unknown);

/**
 * Canonical subscription status without the backend typo alias `'canceled'`.
 */
export type CanonicalSubscriptionStatus =
  | 'pending'
  | 'active'
  | 'expired'
  | 'cancelled'
  | 'rejected';

/**
 * Canonical appointment status without the backend typo alias `'canceled'`.
 */
export type CanonicalAppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'absent'
  | 'done'
  | 'scheduled';

/**
 * Canonical auth profile update payload (`full_name` only; omits duplicate `name` alias).
 */
export type CanonicalAuthProfileUpdate = Omit<Schemas['AuthProfileUpdateRequest'], 'name'>;

/**
 * Canonical subscription create payload (single `'cancelled'` spelling, no `'canceled'`).
 */
export type CanonicalSubscriptionCreate = Omit<Schemas['SubscriptionCreateRequest'], 'status'> & {
  status?: CanonicalSubscriptionStatus;
};

/**
 * Canonical subscription update payload (single `'cancelled'` spelling, no `'canceled'`).
 */
export type CanonicalSubscriptionUpdate = Omit<Schemas['SubscriptionUpdateRequest'], 'status'> & {
  status?: CanonicalSubscriptionStatus;
};

/**
 * Canonical subscription status patch payload (single `'cancelled'` spelling).
 */
export type CanonicalSubscriptionStatusUpdate = Omit<
  Schemas['SubscriptionStatusUpdateRequest'],
  'status'
> & {
  status: CanonicalSubscriptionStatus;
};

/**
 * Canonical tutoring classroom write payload (`name` only; omits duplicate `class_name` and `classroom_name`).
 */
export interface CanonicalTutoringClassroomCreate {
  name: string;
  teacher_name?: string | null;
  field?: string | null;
  instructor_id?: number | null;
  sort_order?: number;
  is_active?: boolean;
  lessons?: string[];
}

export interface CanonicalTutoringClassroomUpdate {
  name?: string;
  teacher_name?: string | null;
  field?: string | null;
  instructor_id?: number | null;
  sort_order?: number;
  is_active?: boolean;
  lessons?: string[];
}

/**
 * Canonical payload for adding a classroom column to a daily session (with optional teacher override).
 */
export interface CanonicalDailySessionClassroomAdd {
  classroom_id: number;
  field?: string;
  sort_order?: number;
  override_instructor_id?: number | null;
  guest_teacher_name?: string | null;
  is_guest_teacher?: boolean;
}

/**
 * Canonical payload for updating the per-session teacher override on a daily session classroom.
 * Mutually exclusive states:
 * 1) Default teacher: `{ override_instructor_id: null, guest_teacher_name: null, is_guest_teacher: false }`
 * 2) Official substitute: `{ override_instructor_id: <id>, guest_teacher_name: null, is_guest_teacher: false }`
 * 3) Guest teacher: `{ override_instructor_id: null, guest_teacher_name: <name>, is_guest_teacher: true }`
 */
export interface CanonicalDailySessionClassroomTeacherUpdate {
  override_instructor_id?: number | null;
  guest_teacher_name?: string | null;
  is_guest_teacher?: boolean;
}

/**
 * Canonical manual teacher check-in payload supporting both official teachers and guest teachers.
 */
export type CanonicalManualTeacherCheckin =
  | {
      instructor_id: number;
      reason?: string;
      is_guest?: false;
      guest_teacher_name?: null;
      classroom_id?: number;
    }
  | {
      is_guest: true;
      guest_teacher_name: string;
      classroom_id?: number;
      reason?: string;
      instructor_id?: null;
    };

/**
 * Canonical classroom column item for session templates (Phase C).
 */
export interface CanonicalSessionTemplateClassroom {
  field?: string;
  classroom_id: number;
  sort_order?: number;
}

/**
 * Canonical session template update payload (fixes generated Record<string, never>[] on classrooms).
 */
export interface CanonicalSessionTemplateUpdate {
  name?: string;
  weekday?: number;
  is_active?: boolean;
  student_ids?: number[];
  classrooms?: CanonicalSessionTemplateClassroom[];
}

