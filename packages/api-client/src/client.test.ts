import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  buildAuthRedirectUrl,
  buildQueryString,
  createFamoApiClient,
  isApiError,
  normalizeBaseOrigin,
  type FetchLike,
} from './index';

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

describe('@famo/api-client core behavior', () => {
  it('always sends credentials: include and X-Auth-Mode: cookie, never Authorization', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    const mockFetch: FetchLike = async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return jsonResponse({
        success: true,
        data: { id: 7, username: 'mgr', role: 'admin', full_name: 'مدیر تست' },
        pagination: null,
        error: null,
      });
    };

    const client = createFamoApiClient({
      baseUrl: 'https://api.famoacademy.ir/api/v1',
      fetch: mockFetch,
    });

    const result = await client.auth.me({
      headers: {
        Authorization: 'Bearer should-be-stripped',
        'X-Auth-Mode': 'token',
        'X-Custom-Trace': 'trace-1',
      },
    });

    assert.equal(capturedUrl, 'https://api.famoacademy.ir/api/v1/auth/me');
    assert.equal(capturedInit?.credentials, 'include');

    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers['X-Auth-Mode'], 'cookie');
    assert.equal(headers['Authorization'], undefined);
    assert.equal(headers['X-Custom-Trace'], 'trace-1');
    assert.equal(result.data.id, 7);
    assert.equal(result.pagination, null);
    assert.equal(result.status, 200);
  });

  it('redirects to auth.famoacademy.ir/?redirect=... on 401 and throws typed ApiError', async () => {
    const redirected: Array<{ url: string; status: number; code: string }> = [];

    const mockFetch: FetchLike = async () =>
      jsonResponse(
        {
          success: false,
          data: null,
          pagination: null,
          error: { code: 'AUTH_ERROR', message: 'توکن نامعتبر است' },
        },
        401,
      );

    const client = createFamoApiClient({
      baseUrl: 'https://api.famoacademy.ir',
      authUrl: 'https://auth.famoacademy.ir',
      fetch: mockFetch,
      onUnauthorized: (error, redirectUrl) => {
        redirected.push({ url: redirectUrl, status: error.status, code: error.code });
      },
    });

    await assert.rejects(
      () => client.dashboard.stats(),
      (err: unknown) => {
        assert.ok(isApiError(err));
        assert.equal(err.status, 401);
        assert.equal(err.code, 'AUTH_ERROR');
        assert.equal(err.isUnauthorized, true);
        assert.equal(err.message, 'توکن نامعتبر است');
        return true;
      },
    );

    assert.equal(redirected.length, 1);
    assert.equal(redirected[0].url, 'https://auth.famoacademy.ir/');
    assert.equal(redirected[0].status, 401);
  });

  it('encodes redirect URL properly in buildAuthRedirectUrl', () => {
    const url = buildAuthRedirectUrl(
      'https://auth.famoacademy.ir/',
      'https://teacher.famoacademy.ir/sessions?day=1405-01-10',
    );
    assert.equal(
      url,
      'https://auth.famoacademy.ir/?redirect=https%3A%2F%2Fteacher.famoacademy.ir%2Fsessions%3Fday%3D1405-01-10',
    );
  });

  it('respects skipAuthRedirect per request and parses 429 Retry-After', async () => {
    let calledUnauthorized = false;

    const mockFetch: FetchLike = async () =>
      jsonResponse(
        {
          success: false,
          data: null,
          pagination: null,
          error: { code: 'RATE_LIMITED', message: 'محدودیت نرخ درخواست' },
        },
        429,
        { 'Retry-After': '45' },
      );

    const client = createFamoApiClient({
      fetch: mockFetch,
      onUnauthorized: () => {
        calledUnauthorized = true;
      },
    });

    await assert.rejects(
      () => client.students.list({ page: 1, per_page: 20 }, { skipAuthRedirect: true }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 429);
        assert.equal(err.code, 'RATE_LIMITED');
        assert.equal(err.isRateLimited, true);
        assert.equal(err.retryAfter, 45);
        return true;
      },
    );
    assert.equal(calledUnauthorized, false);
  });

  it('uses canonical per_page query parameter (never perPage) across endpoints including PerPageAlt routes', async () => {
    const urls: string[] = [];

    const mockFetch: FetchLike = async (input) => {
      urls.push(String(input));
      return jsonResponse({
        success: true,
        data: [],
        pagination: { page: 2, per_page: 25, total: 100, total_pages: 4 },
        error: null,
      });
    };

    const client = createFamoApiClient({
      baseUrl: 'https://api.famoacademy.ir',
      fetch: mockFetch,
    });

    const res = await client.supporters.missingPhone({ page: 2, per_page: 25 });
    assert.equal(urls[0], 'https://api.famoacademy.ir/api/v1/supporters/missing-phone?page=2&per_page=25');
    assert.equal(res.pagination?.per_page, 25);

    await client.assignments.students({ status: 'unassigned', page: 1, per_page: 50 });
    assert.equal(
      urls[1],
      'https://api.famoacademy.ir/api/v1/assignments/students?status=unassigned&page=1&per_page=50',
    );
  });

  it('preserves FormData bodies without forcing application/json Content-Type', async () => {
    let capturedHeaders: Record<string, string> | undefined;
    let capturedBody: BodyInit | null | undefined;

    const mockFetch: FetchLike = async (_input, init) => {
      capturedHeaders = init?.headers as Record<string, string>;
      capturedBody = init?.body;
      return jsonResponse({ success: true, data: { id: 1 }, pagination: null, error: null }, 201);
    };

    const client = createFamoApiClient({ fetch: mockFetch });
    const formData = new FormData();
    formData.append('student_id', '12');

    await client.files.upload(formData);
    assert.equal(capturedHeaders?.['X-Auth-Mode'], 'cookie');
    assert.equal(capturedHeaders?.['Content-Type'], undefined);
    assert.ok(capturedBody instanceof FormData);
  });

  it('normalizes base origin and query strings cleanly', () => {
    assert.equal(normalizeBaseOrigin('https://api.famoacademy.ir/api/v1/'), 'https://api.famoacademy.ir');
    assert.equal(normalizeBaseOrigin('https://api.famoacademy.ir/'), 'https://api.famoacademy.ir');
    assert.equal(
      buildQueryString({ page: 1, per_page: 20, search: '', grade: undefined, active: false }),
      '?page=1&per_page=20&active=false',
    );
  });
});
