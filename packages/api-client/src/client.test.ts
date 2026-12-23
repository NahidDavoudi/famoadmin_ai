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

  it('exchanges URL fragment code, sends Bearer with omit credentials, and revokes on exit', async () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() { return store.size; },
    } as Storage;

    const prevWindow = (globalThis as { window?: unknown }).window;
    const prevDocument = (globalThis as { document?: unknown }).document;
    const prevStorage = (globalThis as { sessionStorage?: unknown }).sessionStorage;

    let replacedUrl = '';
    const calls: Array<{ url: string; method: string; credentials?: RequestCredentials; auth?: string; cookieMode?: string }> = [];

    (globalThis as { sessionStorage: Storage }).sessionStorage = mockStorage;
    (globalThis as { document: unknown }).document = { title: 'Famo Test' };
    (globalThis as { window: unknown }).window = {
      sessionStorage: mockStorage,
      location: {
        pathname: '/',
        search: '?tab=today',
        hash: '#/impersonation/exchange?code=abc123code',
      },
      history: {
        state: null,
        replaceState: (_s: unknown, _t: string, nextUrl: string) => {
          replacedUrl = nextUrl;
        },
      },
    };

    try {
      const mockFetch: FetchLike = async (input, init) => {
        const h = (init?.headers ?? {}) as Record<string, string>;
        calls.push({
          url: String(input),
          method: init?.method ?? 'GET',
          credentials: init?.credentials,
          auth: h['Authorization'],
          cookieMode: h['X-Auth-Mode'],
        });

        if (String(input).endsWith('/auth/impersonation/exchange')) {
          return jsonResponse({
            success: true,
            data: {
              token: 'imp.jwt.token',
              expires_in: 900,
              target: { id: 7, role: 'teacher', panel: 'teacher' },
              impersonation: true,
            },
            pagination: null,
            error: null,
          });
        }
        if (String(input).endsWith('/auth/me')) {
          return jsonResponse({
            success: true,
            data: { id: 7, username: 'teacher1', role: 'teacher', impersonation: true },
            pagination: null,
            error: null,
          });
        }
        if (String(input).endsWith('/auth/impersonation/exit')) {
          return jsonResponse({ success: true, data: { message: 'ended' }, pagination: null, error: null });
        }
        return jsonResponse({ success: true, data: null, pagination: null, error: null });
      };

      const client = createFamoApiClient({ fetch: mockFetch });
      const exchangeResult = await client.consumeImpersonationHash();

      assert.equal(replacedUrl, '/?tab=today');
      assert.equal(exchangeResult.handled, true);
      if (exchangeResult.handled) {
        assert.equal(exchangeResult.ok, true);
      }
      assert.equal(client.isImpersonationMode(), true);
      assert.equal(store.get('famo_imp_token'), 'imp.jwt.token');

      await client.auth.me();
      assert.equal(calls[1].url, 'https://api.famoacademy.ir/api/v1/auth/me');
      assert.equal(calls[1].credentials, 'omit');
      assert.equal(calls[1].auth, 'Bearer imp.jwt.token');
      assert.equal(calls[1].cookieMode, undefined);

      await client.exitImpersonation();
      assert.equal(calls[2].url, 'https://api.famoacademy.ir/api/v1/auth/impersonation/exit');
      assert.equal(calls[2].method, 'POST');
      assert.equal(calls[2].credentials, 'omit');
      assert.equal(calls[2].auth, 'Bearer imp.jwt.token');
      assert.equal(client.isImpersonationMode(), false);
      assert.equal(store.has('famo_imp_token'), false);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
      (globalThis as { document?: unknown }).document = prevDocument;
      (globalThis as { sessionStorage?: unknown }).sessionStorage = prevStorage;
    }
  });

  it('clears impersonation state on 401 without redirecting to auth portal', async () => {
    let endedCount = 0;
    let redirectCount = 0;
    const mockFetch: FetchLike = async () =>
      jsonResponse({ success: false, data: null, pagination: null, error: { code: 'UNAUTHORIZED', message: 'expired' } }, 401);

    const client = createFamoApiClient({
      fetch: mockFetch,
      redirectOn401: true,
      onUnauthorized: () => { redirectCount += 1; },
      onImpersonationEnded: () => { endedCount += 1; },
    });
    client.setImpersonationToken('expired.imp.jwt', {
      targetId: 9,
      targetRole: 'internal_manager',
      panel: 'manager',
      expiresIn: 600,
    });

    await assert.rejects(() => client.auth.me(), ApiError);
    assert.equal(endedCount, 1);
    assert.equal(redirectCount, 0);
    assert.equal(client.isImpersonationMode(), false);
  });
});
