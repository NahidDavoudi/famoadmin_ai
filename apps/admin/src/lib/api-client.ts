import { createFamoApiClient, normalizeBaseOrigin } from '@famo/api-client';
import API from './api';

const isProductionDomain =
  typeof window !== 'undefined' && window.location.hostname.endsWith('famoacademy.ir');

/**
 * Shared cookie-authenticated `@famo/api-client` instance used by new Daily Session
 * admin modules (instructor accounts, internal managers, session templates, check-ins).
 *
 * Uses `credentials: 'include'` and `X-Auth-Mode: cookie` with zero token persistence.
 */
export const famoApiClient = createFamoApiClient({
  baseUrl: normalizeBaseOrigin(API.base),
  authUrl: API.authUrl,
  redirectOn401: isProductionDomain,
  onImpersonationEnded: () => {
    API.clearImpersonationToken();
  },
});
