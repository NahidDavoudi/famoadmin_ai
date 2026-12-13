export {
  ApiError,
  DEFAULT_API_BASE_URL,
  DEFAULT_AUTH_URL,
  buildAuthRedirectUrl,
  defaultErrorMessageForStatus,
  isApiError,
  type ApiErrorCode,
  type ApiErrorOptions,
} from './errors';

export {
  FamoHttpCore,
  buildQueryString,
  normalizeBaseOrigin,
  type FamoApiClientConfig,
  type FetchLike,
  type InternalRequestConfig,
  type QueryParamValue,
  type QueryParams,
} from './http';

export { createFamoApiClient, type FamoApiClient } from './endpoints';

export type {
  ApiResult,
  CanonicalAppointmentStatus,
  CanonicalAuthProfileUpdate,
  CanonicalQuery,
  CanonicalSessionTemplateClassroom,
  CanonicalSessionTemplateUpdate,
  CanonicalSubscriptionCreate,
  CanonicalSubscriptionStatus,
  CanonicalSubscriptionStatusUpdate,
  CanonicalSubscriptionUpdate,
  CanonicalTutoringClassroomCreate,
  CanonicalTutoringClassroomUpdate,
  ErrorResponseBody,
  OperationData,
  OperationJsonBody,
  Pagination,
  RequestOptions,
  Schemas,
  components,
  operations,
  paths,
} from './types';
