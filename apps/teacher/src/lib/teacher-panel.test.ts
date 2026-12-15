import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '@famo/api-client';
import { getLoginRedirectUrl, isAllowedRole } from '../auth';
import {
  buildCheckinAuditEntry,
  classifyCheckinError,
  classifyCheckinResponse,
  extractAndScrubCheckinParams,
  getTeacherReferralStatusView,
  logCheckinAttempt,
  normalizeTeacherReferralsResponse,
  resolveReferralActionError,
  type CheckinAuditLogEntry,
} from './teacher-panel';

describe('Teacher Panel role authorization', () => {
  it('allows strictly the teacher role and denies admin, internal_manager, supporter, and student', () => {
    assert.equal(isAllowedRole('teacher'), true);
    assert.equal(isAllowedRole(' TEACHER '), true);

    assert.equal(isAllowedRole('admin'), false);
    assert.equal(isAllowedRole('internal_manager'), false);
    assert.equal(isAllowedRole('supporter'), false);
    assert.equal(isAllowedRole('student'), false);
    assert.equal(isAllowedRole(''), false);
    assert.equal(isAllowedRole(null), false);
    assert.equal(isAllowedRole(undefined), false);
  });
});

describe('QR check-in URL parsing & immediate history.replaceState scrubbing', () => {
  it('extracts session and token from /checkin and /teacher/checkin and immediately scrubs them from the URL', () => {
    const replaceCalls: Array<{ data: unknown; unused: string; url?: string | URL | null }> = [];
    const result = extractAndScrubCheckinParams(
      {
        pathname: '/teacher/checkin',
        search: '?session=42&token=hmac_secret_9f8e7d',
        hash: '',
      },
      (data, unused, url) => {
        replaceCalls.push({ data, unused, url });
      }
    );

    assert.equal(result.hasParams, true);
    assert.equal(result.valid, true);
    assert.equal(result.daily_session_id, 42);
    assert.equal(result.token, 'hmac_secret_9f8e7d');
    assert.equal(result.scrubbed, true);
    assert.equal(result.cleanUrl, '/teacher/checkin');
    assert.equal(replaceCalls.length, 1);
    assert.equal(replaceCalls[0].url, '/teacher/checkin');
    assert.equal(String(replaceCalls[0].url).includes('hmac_secret_9f8e7d'), false);
    assert.equal(String(replaceCalls[0].url).includes('session'), false);
  });

  it('preserves unrelated query parameters and hash while scrubbing sensitive QR params', () => {
    const replaceCalls: Array<string> = [];
    const result = extractAndScrubCheckinParams(
      {
        pathname: '/checkin',
        search: '?daily_session_id=15&token=secret123&source=camera',
        hash: '#status',
      },
      (_data, _unused, url) => {
        replaceCalls.push(String(url));
      }
    );

    assert.equal(result.valid, true);
    assert.equal(result.daily_session_id, 15);
    assert.equal(result.token, 'secret123');
    assert.equal(result.cleanUrl, '/checkin?source=camera#status');
    assert.deepEqual(replaceCalls, ['/checkin?source=camera#status']);
  });

  it('rejects missing or non-integer session/token while still scrubbing URL params', () => {
    const replaceCalls: Array<string> = [];
    const result = extractAndScrubCheckinParams(
      { pathname: '/checkin', search: '?session=abc&token=tok_only' },
      (_d, _u, url) => replaceCalls.push(String(url))
    );

    assert.equal(result.hasParams, true);
    assert.equal(result.valid, false);
    assert.equal(result.daily_session_id, null);
    assert.equal(result.scrubbed, true);
    assert.deepEqual(replaceCalls, ['/checkin']);
  });

  it('does not invoke replaceState on a clean /checkin visit with no query parameters', () => {
    let called = false;
    const result = extractAndScrubCheckinParams(
      { pathname: '/checkin', search: '' },
      () => {
        called = true;
      }
    );

    assert.equal(result.hasParams, false);
    assert.equal(result.valid, false);
    assert.equal(result.scrubbed, false);
    assert.equal(called, false);
  });

  it('preserves full /checkin?session=...&token=... URL in auth redirect when teacher is unauthenticated', () => {
    const checkinUrl = 'https://teacher.famoacademy.ir/checkin?session=7&token=abc123';
    const redirectUrl = getLoginRedirectUrl(checkinUrl);
    assert.ok(redirectUrl.startsWith('https://auth.famoacademy.ir/?redirect='));
    const parsed = new URL(redirectUrl);
    assert.equal(parsed.searchParams.get('redirect'), checkinUrl);
  });
});

describe('QR check-in outcome classification & audit logging', () => {
  it('classifies HTTP 201 as fresh check-in success and HTTP 200 as already checked in', () => {
    const fresh = classifyCheckinResponse(201, {
      checked_in_at: '2026-12-13T08:15:00+03:30',
      method: 'qr',
    });
    assert.equal(fresh.kind, 'success');
    assert.equal(fresh.title, 'ورود ثبت شد ✓');
    assert.equal(fresh.method, 'qr');

    const duplicate = classifyCheckinResponse(200, {
      already_checked_in: true,
      checked_in_at: '2026-12-13T08:15:00+03:30',
      method: 'qr',
    });
    assert.equal(duplicate.kind, 'already_checked_in');
    assert.equal(duplicate.title, 'قبلاً ثبت شده');
  });

  it('classifies HTTP 422 expired token and distinct invalid token errors cleanly', () => {
    const expiredErr = new ApiError({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Invalid or expired QR token',
    });
    const expiredOutcome = classifyCheckinError(expiredErr);
    assert.equal(expiredOutcome.kind, 'expired');
    assert.equal(expiredOutcome.title, 'کد منقضی شده');

    const invalidErr = new ApiError({
      status: 422,
      code: 'INVALID_TOKEN',
      message: 'توکن نامعتبر است',
    });
    const invalidOutcome = classifyCheckinError(invalidErr);
    assert.equal(invalidOutcome.kind, 'invalid_token');
    assert.equal(invalidOutcome.title, 'کد نامعتبر است');
  });

  it('classifies HTTP 403 and 404 as session not found or not belonging to this teacher', () => {
    const forbidden = classifyCheckinError(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'این جلسه متعلق به شما نیست' })
    );
    assert.equal(forbidden.kind, 'not_found_or_forbidden');
    assert.equal(forbidden.title, 'جلسه یافت نشد یا متعلق به شما نیست');

    const notFound = classifyCheckinError(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: '' })
    );
    assert.equal(notFound.kind, 'not_found_or_forbidden');
    assert.equal(notFound.title, 'جلسه یافت نشد یا متعلق به شما نیست');
  });

  it('classifies HTTP 409 as closed daily session or duplicate check-in conflict', () => {
    const closed = classifyCheckinError(
      new ApiError({
        status: 409,
        code: 'CONFLICT',
        message: 'جلسه امروز بسته شده است',
      })
    );
    assert.equal(closed.kind, 'session_closed');
    assert.equal(closed.message, 'جلسه امروز بسته شده است');

    const dupConflict = classifyCheckinError(
      new ApiError({
        status: 409,
        code: 'ALREADY_CHECKED_IN',
        message: 'ورود شما قبلاً ثبت شده است',
      })
    );
    assert.equal(dupConflict.kind, 'already_checked_in');
    assert.equal(dupConflict.title, 'قبلاً ثبت شده');
  });

  it('logs both successful check-ins and rejected attempts with reason and zero raw token leakage', () => {
    const logs: Array<{ level: 'info' | 'warn'; payload: CheckinAuditLogEntry }> = [];
    const sink = (level: 'info' | 'warn', payload: CheckinAuditLogEntry) => {
      logs.push({ level, payload });
    };

    const okEntry = buildCheckinAuditEntry(
      classifyCheckinResponse(201, { checked_in_at: '2026-12-13T08:15:00+03:30', method: 'qr' }),
      12,
      201
    );
    logCheckinAttempt(okEntry, sink);

    const rejectedEntry = buildCheckinAuditEntry(
      classifyCheckinError(
        new ApiError({ status: 403, code: 'FORBIDDEN', message: 'جلسه متعلق به مدرس دیگر است' })
      ),
      19,
      403
    );
    logCheckinAttempt(rejectedEntry, sink);

    assert.equal(logs.length, 2);
    assert.equal(logs[0].level, 'info');
    assert.equal(logs[0].payload.event, 'teacher_checkin_succeeded');
    assert.equal(logs[0].payload.reason, 'checked_in');
    assert.equal(logs[0].payload.daily_session_id, 12);

    assert.equal(logs[1].level, 'warn');
    assert.equal(logs[1].payload.event, 'teacher_checkin_rejected');
    assert.equal(logs[1].payload.reason, 'not_found_or_forbidden');
    assert.equal(logs[1].payload.daily_session_id, 19);
    assert.equal(logs[1].payload.http_status, 403);

    // Ensure no secret/token key exists in serialized audit log entries
    assert.equal(JSON.stringify(logs).includes('token'), false);
  });
});

describe('Strict classroom scoping (never showing students from other classrooms)', () => {
  it('separates multiple classrooms of the same teacher (Literature & Arabic) and excludes foreign classrooms/students', () => {
    const snapshot = normalizeTeacherReferralsResponse(
      {
        instructor_id: 7,
        daily_session: { id: 55, session_date: '2026-12-13', status: 'open' },
        checkin: { checked_in: true, method: 'qr', checked_in_at: '2026-12-13T08:05:00+03:30' },
        classrooms: [
          { classroom_id: 10, name: 'ادبیات', field: 'انسانی', sort_order: 1, instructor_id: 7 },
          { classroom_id: 11, name: 'عربی', field: 'انسانی', sort_order: 2, instructor_id: 7 },
          // Foreign instructor's classroom that should NEVER appear
          { classroom_id: 99, name: 'ریاضی', field: 'ریاضی', sort_order: 3, instructor_id: 88 },
        ],
        referrals: [
          {
            id: 101,
            student_id: 1,
            student_name: 'سارا محمدی',
            classroom_id: 10,
            status: 'referred',
            report_card_ready: true,
            referred_at: '2026-12-13T08:20:00+03:30',
          },
          {
            id: 102,
            student_id: 2,
            student_name: 'علی رضایی',
            classroom_id: 10,
            status: 'in_progress',
            report_card_ready: false,
            referred_at: '2026-12-13T08:10:00+03:30',
            started_at: '2026-12-13T08:12:00+03:30',
          },
          {
            id: 103,
            student_id: 3,
            student_name: 'نگار کریمی',
            classroom_id: 11,
            status: 'completed',
            report_card_ready: true,
            referred_at: '2026-12-13T08:00:00+03:30',
            started_at: '2026-12-13T08:05:00+03:30',
            ended_at: '2026-12-13T08:25:00+03:30',
          },
          // Student from another teacher's classroom (id=99) — MUST NOT appear
          {
            id: 201,
            student_id: 50,
            student_name: 'شاگرد کلاس دیگر',
            classroom_id: 99,
            instructor_id: 88,
            status: 'referred',
          },
          // Student from unlisted classroom (id=777) — MUST NOT appear
          {
            id: 202,
            student_id: 51,
            student_name: 'شاگرد کلاس نامربوط',
            classroom_id: 777,
            status: 'referred',
          },
          // Cancelled referral — MUST NOT appear
          {
            id: 104,
            student_id: 4,
            student_name: 'لغو شده',
            classroom_id: 10,
            status: 'cancelled',
          },
        ],
      },
      { currentInstructorId: 7 }
    );

    assert.equal(snapshot.sections.length, 2);
    assert.equal(snapshot.sections[0].classroom.name, 'ادبیات');
    assert.equal(snapshot.sections[1].classroom.name, 'عربی');

    // Check sorting: in_progress (علی رضایی) comes before referred (سارا محمدی)
    assert.deepEqual(
      snapshot.sections[0].referrals.map((r) => r.student_name),
      ['علی رضایی', 'سارا محمدی']
    );
    assert.deepEqual(
      snapshot.sections[1].referrals.map((r) => r.student_name),
      ['نگار کریمی']
    );

    // Ensure foreign students and cancelled referrals are completely absent
    const allStudentIds = snapshot.sections.flatMap((s) => s.referrals.map((r) => r.student_id));
    assert.equal(allStudentIds.includes(50), false);
    assert.equal(allStudentIds.includes(51), false);
    assert.equal(allStudentIds.includes(4), false);

    // Check today's check-in state was captured
    assert.equal(snapshot.checkin?.checked_in, true);
    assert.equal(snapshot.checkin?.method, 'qr');
  });
});

describe('HTTP 409 conflict handling & accessible status view models', () => {
  it('surfaces Persian server message on 409 conflict and requests refresh', () => {
    const err = new ApiError({
      status: 409,
      code: 'CONFLICT',
      message: 'این دانش‌آموز هم‌اکنون در کلاس فیزیک در حال رفع اشکال است.',
    });

    const resolved = resolveReferralActionError(err);
    assert.equal(resolved.isConflict, true);
    assert.equal(resolved.shouldRefresh, true);
    assert.equal(resolved.message, 'این دانش‌آموز هم‌اکنون در کلاس فیزیک در حال رفع اشکال است.');
  });

  it('produces distinct accessible icon and Persian label for every referral status', () => {
    const statuses = ['referred', 'in_progress', 'completed', 'no_show'] as const;
    const views = statuses.map((s) => getTeacherReferralStatusView(s));

    const icons = new Set(views.map((v) => v.icon));
    const labels = new Set(views.map((v) => v.label));
    assert.equal(icons.size, 4);
    assert.equal(labels.size, 4);
    assert.equal(getTeacherReferralStatusView('referred').label, 'ارجاع‌شده');
    assert.equal(getTeacherReferralStatusView('in_progress').label, 'در حال رفع اشکال');
    assert.equal(getTeacherReferralStatusView('completed').label, 'تمام‌شده');
    assert.equal(getTeacherReferralStatusView('no_show').label, 'غایب');
  });
});
