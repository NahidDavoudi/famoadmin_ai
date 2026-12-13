import {
  DEFAULT_API_BASE_URL,
  DEFAULT_AUTH_URL,
  buildAuthRedirectUrl,
  createFamoApiClient,
  isApiError,
  type Schemas,
} from '@famo/api-client';

export type AuthUser = Schemas['AuthUserProfile'];

const DEFAULT_MAIN_SITE_URL = 'https://famoacademy.ir';
const DEFAULT_APP_URL = 'https://manager.famoacademy.ir';

interface RuntimeFamoEnv {
  API_BASE?: string;
  AUTH_URL?: string;
  MAIN_SITE_URL?: string;
  APP_URL?: string;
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
} as const;

export const ALLOWED_ROLES = ['admin', 'internal_manager'] as const;

const isProductionDomain =
  typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');

export const apiClient = createFamoApiClient({
  baseUrl: APP_CONFIG.apiBase,
  authUrl: APP_CONFIG.authUrl,
  redirectOn401: isProductionDomain,
});

export function getLoginRedirectUrl(): string {
  return buildAuthRedirectUrl(APP_CONFIG.authUrl);
}

export function isAllowedRole(role?: string | null): boolean {
  if (!role) return false;
  return (ALLOWED_ROLES as readonly string[]).includes(role.trim().toLowerCase());
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const { data } = await apiClient.auth.me();
    return data ?? null;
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
