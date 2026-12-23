import {
  DEFAULT_API_BASE_URL,
  DEFAULT_AUTH_URL,
  buildAuthRedirectUrl,
  createFamoApiClient,
  isApiError,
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
const DEFAULT_APP_URL = 'https://teacher.famoacademy.ir';

interface RuntimeFamoEnv {
  API_BASE?: string;
  AUTH_URL?: string;
  MAIN_SITE_URL?: string;
  APP_URL?: string;
}

function readRuntimeEnv(key: keyof RuntimeFamoEnv): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const val = (window as unknown as { FAMO_ENV?: RuntimeFamoEnv }).FAMO_ENV?.[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

function readEnv(key: string): string | undefined {
  const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
  return meta?.env?.[key];
}

export const APP_CONFIG = {
  apiBase: (
    readRuntimeEnv('API_BASE') ||
    readEnv('VITE_API_BASE') ||
    `${DEFAULT_API_BASE_URL}/api/v1`
  ).replace(/\/+$/, ''),
  authUrl: (readRuntimeEnv('AUTH_URL') || readEnv('VITE_AUTH_URL') || DEFAULT_AUTH_URL).replace(
    /\/+$/,
    ''
  ),
  mainSiteUrl: (
    readRuntimeEnv('MAIN_SITE_URL') ||
    readEnv('VITE_MAIN_SITE_URL') ||
    DEFAULT_MAIN_SITE_URL
  ).replace(/\/+$/, ''),
  appUrl: (readRuntimeEnv('APP_URL') || readEnv('VITE_APP_URL') || DEFAULT_APP_URL).replace(
    /\/+$/,
    ''
  ),
} as const;

/** Strictly teacher-only panel: no other role (including admin or internal_manager) is allowed. */
export const ALLOWED_ROLES = ['teacher'] as const;

export const isProductionDomain =
  typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');

export const apiClient = createFamoApiClient({
  baseUrl: APP_CONFIG.apiBase,
  authUrl: APP_CONFIG.authUrl,
  redirectOn401: isProductionDomain,
});

export function getLoginRedirectUrl(targetUrl?: string): string {
  return buildAuthRedirectUrl(APP_CONFIG.authUrl, targetUrl);
}

export function isAllowedRole(role?: string | null): boolean {
  if (!role) return false;
  return (ALLOWED_ROLES as readonly string[]).includes(role.trim().toLowerCase());
}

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

export async function logoutSession(): Promise<void> {
  try {
    await apiClient.auth.logout();
  } catch {
    // ignore network errors during logout
  }
}
