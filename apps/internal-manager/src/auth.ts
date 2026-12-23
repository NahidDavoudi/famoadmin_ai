import {
  DEFAULT_API_BASE_URL,
  DEFAULT_AUTH_URL,
  buildAuthRedirectUrl,
  createFamoApiClient,
  isApiError,
  type ApiError,
  type Schemas,
} from '@famo/api-client';

export type AuthUser = Schemas['AuthUserProfile'];
export type AuthUserWithImpersonation = AuthUser & {
  impersonation?: boolean;
  impersonation_admin_id?: number | null;
  impersonation_target_id?: number | null;
  impersonation_target_role?: string | null;
  impersonation_scope?: string | null;
  impersonation_panel?: string | null;
  token_exp?: number | null;
};

const DEFAULT_MAIN_SITE_URL = 'https://famoacademy.ir';
const DEFAULT_APP_URL = 'https://manager.famoacademy.ir';
const DEFAULT_TEACHER_URL = 'https://teacher.famoacademy.ir';

interface RuntimeFamoEnv {
  API_BASE?: string;
  AUTH_URL?: string;
  MAIN_SITE_URL?: string;
  APP_URL?: string;
  TEACHER_URL?: string;
}

const winEnv: RuntimeFamoEnv =
  (typeof window !== 'undefined' &&
    (window as unknown as { FAMO_ENV?: RuntimeFamoEnv }).FAMO_ENV) ||
  {};

const metaEnv =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const APP_CONFIG = {
  apiBase: (winEnv.API_BASE || metaEnv.VITE_API_BASE || `${DEFAULT_API_BASE_URL}/api/v1`).replace(
    /\/+$/,
    ''
  ),
  authUrl: (winEnv.AUTH_URL || metaEnv.VITE_AUTH_URL || DEFAULT_AUTH_URL).replace(/\/+$/, ''),
  mainSiteUrl: (winEnv.MAIN_SITE_URL || metaEnv.VITE_MAIN_SITE_URL || DEFAULT_MAIN_SITE_URL).replace(
    /\/+$/,
    ''
  ),
  appUrl: (winEnv.APP_URL || metaEnv.VITE_APP_URL || DEFAULT_APP_URL).replace(/\/+$/, ''),
  teacherUrl: (winEnv.TEACHER_URL || metaEnv.VITE_TEACHER_URL || DEFAULT_TEACHER_URL).replace(
    /\/+$/,
    ''
  ),
} as const;

// Supporters are admitted to the internal-manager shell, where App.tsx gates
// every section down to the exam workflow. The global admin app has its own
// role gate and remains unavailable to supporters.
export const ALLOWED_ROLES = ['admin', 'internal_manager', 'supporter'] as const;

const isProductionDomain =
  typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');

const forbiddenListeners = new Set<(error: ApiError) => void>();
let hasRedirectedToAuth = false;

/**
 * Subscribe to global HTTP 403 responses so the app immediately shows the
 * "دسترسی ندارید" view without ever redirecting to auth.
 */
export function subscribeForbidden(listener: (error: ApiError) => void): () => void {
  forbiddenListeners.add(listener);
  return () => {
    forbiddenListeners.delete(listener);
  };
}

function notifyForbidden(error: ApiError): void {
  for (const listener of forbiddenListeners) {
    listener(error);
  }
}

/**
 * Redirects to auth portal at most ONCE per page load to prevent 401 redirect loops.
 */
export function redirectOnceToAuth(targetUrl?: string): boolean {
  if (hasRedirectedToAuth) return false;
  hasRedirectedToAuth = true;
  const redirectUrl = buildAuthRedirectUrl(APP_CONFIG.authUrl, targetUrl);
  if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
    window.location.assign(redirectUrl);
  }
  return true;
}

export function resetAuthRedirectState(): void {
  hasRedirectedToAuth = false;
  apiClient.resetAuthRedirectGuard();
}

export const apiClient = createFamoApiClient({
  baseUrl: APP_CONFIG.apiBase,
  authUrl: APP_CONFIG.authUrl,
  redirectOn401: isProductionDomain,
  onUnauthorized: (_err, redirectUrl) => {
    if (hasRedirectedToAuth) return;
    hasRedirectedToAuth = true;
    if (typeof window !== 'undefined' && typeof window.location?.assign === 'function') {
      window.location.assign(redirectUrl);
    }
  },
  onForbidden: (error) => {
    // 403 ALWAYS displays "دسترسی ندارید" and NEVER triggers auth redirect.
    // During read-only impersonation, mutating requests return 403 from AuthMiddleware.
    // Keep the impersonation view mounted so toast/inline error shows without locking the screen.
    if (apiClient.isImpersonationMode()) {
      return;
    }
    notifyForbidden(error);
  },
});

export function getLoginRedirectUrl(): string {
  return buildAuthRedirectUrl(APP_CONFIG.authUrl);
}

export function isAllowedRole(role?: string | null): boolean {
  if (!role) return false;
  return (ALLOWED_ROLES as readonly string[]).includes(role.trim().toLowerCase());
}

export type AuthBootstrapResult =
  | { status: 'authenticated'; user: AuthUserWithImpersonation }
  | { status: 'forbidden'; user: AuthUserWithImpersonation | null }
  | { status: 'unauthenticated'; user: null };

export async function fetchCurrentUser(): Promise<AuthUserWithImpersonation | null> {
  try {
    const { data } = await apiClient.auth.me({ skipAuthRedirect: true });
    return (data as AuthUserWithImpersonation) ?? null;
  } catch (err) {
    if (isApiError(err) && (err.isUnauthorized || err.isNotFound)) {
      return null;
    }
    throw err;
  }
}

export async function resolveInitialAuth(): Promise<AuthBootstrapResult> {
  try {
    const { data } = await apiClient.auth.me({ skipAuthRedirect: true });
    if (!data) {
      return { status: 'unauthenticated', user: null };
    }
    if (!isAllowedRole(data.role)) {
      return { status: 'forbidden', user: data as AuthUserWithImpersonation };
    }
    return { status: 'authenticated', user: data as AuthUserWithImpersonation };
  } catch (err) {
    if (isApiError(err) && err.isForbidden) {
      return { status: 'forbidden', user: null };
    }
    return { status: 'unauthenticated', user: null };
  }
}

export async function logoutSession(): Promise<void> {
  try {
    await apiClient.auth.logout();
  } catch {
    // ignore network errors during logout
  }
}
