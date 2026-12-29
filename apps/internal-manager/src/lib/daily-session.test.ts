import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiError } from '@famo/api-client';
import { isAllowedRole } from '../auth';
import { ReferralMatrix } from '../components/ReferralMatrix';
import {
  AddSessionClassroomModal,
  AddSessionStudentModal,
} from '../components/SessionListModals';
import { TodaySessionStatsCards } from '../components/TodaySessionStatsCards';
import { DailyReportSection } from '../components/DailyReportSection';
import {
  buildTeacherRoster,
  computeCloseSessionSummary,
  computeTodaySessionStats,
  formatSessionDateWithWeekday,
  getExamCellView,
  getReferralCellView,
  getWeekdayFromIsoDate,
  mergeBoardIncrementalUpdate,
  normalizeCheckinQrResponse,
  normalizeFullBoardResponse,
  normalizeSessionHistoryResponse,
  resolveCatalogResourceError,
  resolveCellReferral,
  resolveMutationError,
  selectDefaultTemplateId,
  sortSessionStudents,
  summarizeCatalogErrors,
  type DailySessionBoardState,
  type SessionReferral,
  type SessionStudent,
} from './daily-session';

describe('Internal Manager role authorization', () => {
  it('allows supporter into the restricted internal-manager app, but denies teacher/student roles', () => {
    assert.equal(isAllowedRole('internal_manager'), true);
    assert.equal(isAllowedRole('admin'), true);
    assert.equal(isAllowedRole('ADMIN'), true);
    assert.equal(isAllowedRole('supporter'), true);
    assert.equal(isAllowedRole('teacher'), false);
    assert.equal(isAllowedRole('student'), false);
    assert.equal(isAllowedRole(null), false);
    assert.equal(isAllowedRole(''), false);
  });
});

describe('Incremental ?since= board merge', () => {
  const initialBoard: DailySessionBoardState = normalizeFullBoardResponse({
    session: {
      id: 42,
      session_date: '2026-04-09',
      status: 'open',
      template_id: 4,
      template_name: 'الگوی پنجشنبه',
    },
    students: [
      { student_id: 101, name: 'علی رضایی', grade: 12, field: 'تجربی', report_card_ready: true },
      { student_id: 102, name: 'مریم احمدی', grade: 12, field: 'تجربی', report_card_ready: false },
    ],
    classrooms: [
      // Same teacher (instructor_id: 7) teaches two distinct classrooms: ادبیات & عربی
      { classroom_id: 11, name: 'ادبیات', field: 'تجربی', sort_order: 1, instructor_id: 7, teacher_name: 'استاد کریمی' },
      { classroom_id: 12, name: 'عربی', field: 'تجربی', sort_order: 2, instructor_id: 7, teacher_name: 'استاد کریمی' },
      { classroom_id: 13, name: 'زیست', field: 'تجربی', sort_order: 3, instructor_id: 8, teacher_name: 'استاد محمدی' },
    ],
    referrals: [
      { id: 1, student_id: 101, classroom_id: 11, status: 'referred', updated_at: '2026-04-09T08:00:00Z' },
      { id: 2, student_id: 102, classroom_id: 13, status: 'referred', updated_at: '2026-04-09T08:01:00Z' },
    ],
    checkins: [
      { id: 501, instructor_id: 7, instructor_name: 'استاد کریمی', method: 'qr', checked_in_at: '2026-04-09T07:55:00Z' },
    ],
    server_time: '2026-04-09T08:02:00Z',
  })!;

  it('merges delta referrals and check-ins without overwriting unchanged records', () => {
    const merged = mergeBoardIncrementalUpdate(initialBoard, {
      referrals: [
        // Referral #1 transitioned to in_progress by teacher; referral #2 was not changed and omitted by server
        { id: 1, student_id: 101, classroom_id: 11, status: 'in_progress', updated_at: '2026-04-09T08:05:00Z' },
        // Brand-new referral #3 for same teacher's second classroom (عربی)
        { id: 3, student_id: 101, classroom_id: 12, status: 'referred', updated_at: '2026-04-09T08:06:00Z' },
      ],
      checkins: [
        // Instructor 8 arrived manually; instructor 7 was omitted by ?since= delta
        {
          id: 502,
          instructor_id: 8,
          instructor_name: 'استاد محمدی',
          method: 'manual',
          checked_in_at: '2026-04-09T08:04:00Z',
          reason: 'دوربین گوشی کار نکرد',
        },
      ],
      server_time: '2026-04-09T08:06:30Z',
    });

    // Unchanged referral #2 MUST remain intact
    assert.equal(merged.referralsById[2]?.status, 'referred');
    // Updated referral #1 transitioned to in_progress
    assert.equal(merged.referralsById[1]?.status, 'in_progress');
    // New referral #3 added cleanly
    assert.equal(merged.referralsById[3]?.status, 'referred');

    // Both check-ins present (old QR + new manual)
    assert.equal(merged.checkinsByInstructorId[7]?.method, 'qr');
    assert.equal(merged.checkinsByInstructorId[8]?.method, 'manual');
    assert.equal(merged.checkinsByInstructorId[8]?.reason, 'دوربین گوشی کار نکرد');

    // Cursor advanced to latest server_time
    assert.equal(merged.server_time, '2026-04-09T08:06:30Z');

    // Literature & Arabic remain two separate columns even though instructor_id === 7 for both
    assert.equal(merged.classrooms.filter((c) => c.instructor_id === 7).length, 2);
    const roster = buildTeacherRoster(merged.classrooms, merged.checkinsByInstructorId);
    const karimi = roster.find((t) => t.instructor_id === 7);
    assert.deepEqual(karimi?.classroom_names, ['ادبیات', 'عربی']);
  });

  it('returns cell to empty when an incremental update marks a referral cancelled', () => {
    const afterCancel = mergeBoardIncrementalUpdate(initialBoard, {
      referrals: [
        { id: 2, student_id: 102, classroom_id: 13, status: 'cancelled', updated_at: '2026-04-09T08:07:00Z' },
      ],
      checkins: [],
      server_time: '2026-04-09T08:07:05Z',
    });

    const cellRef = resolveCellReferral(afterCancel.referralsById, 102, 13);
    assert.equal(cellRef, null);
    assert.equal(getReferralCellView(cellRef).status, 'empty');
  });
});

describe('HTTP 409 conflict & mutation error handling', () => {
  it('surfaces Persian server message on 409 and requests full board refetch', () => {
    const conflictErr = new ApiError({
      status: 409,
      code: 'CONFLICT',
      message: 'این شاگرد در حال حاضر پیش مدرس دیگری در حال رفع اشکال است',
    });

    const resolved = resolveMutationError(conflictErr);
    assert.equal(resolved.status, 409);
    assert.equal(resolved.isConflict, true);
    assert.equal(resolved.shouldRefetchBoard, true);
    assert.equal(
      resolved.message,
      'این شاگرد در حال حاضر پیش مدرس دیگری در حال رفع اشکال است'
    );
  });

  it('distinguishes 403 forbidden and network offline failures', () => {
    const forbidden = resolveMutationError(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'دسترسی ندارید' })
    );
    assert.equal(forbidden.isForbidden, true);
    assert.equal(forbidden.shouldRefetchBoard, false);

    const offline = resolveMutationError(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Failed to fetch' })
    );
    assert.equal(offline.isNetworkError, true);
  });
});

describe('Accessible cell view models for every referral status', () => {
  const makeReferral = (status: SessionReferral['status']): SessionReferral => ({
    id: 10,
    student_id: 101,
    classroom_id: 11,
    status,
    created_at: null,
    updated_at: null,
    started_at: null,
    ended_at: null,
    cancelled_at: null,
  });

  it('produces distinct icon, label, styling, and interactivity for each status', () => {
    const empty = getReferralCellView(null);
    assert.equal(empty.status, 'empty');
    assert.equal(empty.iconName, 'plus');
    assert.equal(empty.label, 'ارجاع');
    assert.equal(empty.canRefer, true);
    assert.equal(empty.canCancel, false);

    const referred = getReferralCellView(makeReferral('referred'));
    assert.equal(referred.status, 'referred');
    assert.equal(referred.iconName, 'clock');
    assert.equal(referred.label, 'ارجاع‌شده');
    assert.equal(referred.canCancel, true);
    assert.equal(referred.canRefer, false);
    assert.ok(referred.containerClass.includes('slate'));

    const inProgress = getReferralCellView(makeReferral('in_progress'));
    assert.equal(inProgress.status, 'in_progress');
    assert.equal(inProgress.iconName, 'play');
    assert.equal(inProgress.label, 'در حال رفع اشکال');
    assert.equal(inProgress.interactive, false);
    assert.ok(inProgress.containerClass.includes('blue'));

    const completed = getReferralCellView(makeReferral('completed'));
    assert.equal(completed.status, 'completed');
    assert.equal(completed.iconName, 'check');
    assert.equal(completed.label, 'تمام‌شده');
    assert.equal(completed.interactive, false);
    assert.ok(completed.containerClass.includes('emerald'));

    const noShow = getReferralCellView(makeReferral('no_show'));
    assert.equal(noShow.status, 'no_show');
    assert.equal(noShow.iconName, 'x');
    assert.equal(noShow.label, 'غایب');
    assert.equal(noShow.interactive, false);
    assert.ok(noShow.containerClass.includes('rose'));

    // Every state uses a unique icon AND unique Persian text label (never color-only)
    const views = [empty, referred, inProgress, completed, noShow];
    assert.equal(new Set(views.map((v) => v.iconName)).size, 5);
    assert.equal(new Set(views.map((v) => v.label)).size, 5);
  });

  it('disables refer and cancel interactions when session is closed', () => {
    assert.equal(getReferralCellView(null, { isSessionClosed: true }).canRefer, false);
    assert.equal(
      getReferralCellView(makeReferral('referred'), { isSessionClosed: true }).canCancel,
      false
    );
  });
});

describe('Template default selection, QR parser, and close-session counts', () => {
  it('picks template matching today weekday and falls back cleanly', () => {
    const templates = [
      { id: 10, name: 'الگوی پنجشنبه', weekday: 4, is_active: true },
      { id: 20, name: 'الگوی جمعه', weekday: 5, is_active: true },
    ];
    assert.equal(selectDefaultTemplateId(templates, 4), 10);
    assert.equal(selectDefaultTemplateId(templates, 5), 20);
    assert.equal(selectDefaultTemplateId(templates, 2), 10);
  });

  it('counts pending no-show referrals and open sessions for close confirmation', () => {
    const summary = computeCloseSessionSummary({
      1: { id: 1, student_id: 1, classroom_id: 1, status: 'referred', created_at: null, updated_at: null, started_at: null, ended_at: null, cancelled_at: null },
      2: { id: 2, student_id: 2, classroom_id: 1, status: 'referred', created_at: null, updated_at: null, started_at: null, ended_at: null, cancelled_at: null },
      3: { id: 3, student_id: 3, classroom_id: 2, status: 'in_progress', created_at: null, updated_at: null, started_at: null, ended_at: null, cancelled_at: null },
      4: { id: 4, student_id: 4, classroom_id: 2, status: 'completed', created_at: null, updated_at: null, started_at: null, ended_at: null, cancelled_at: null },
      5: { id: 5, student_id: 5, classroom_id: 2, status: 'cancelled', created_at: null, updated_at: null, started_at: null, ended_at: null, cancelled_at: null },
    });
    assert.deepEqual(summary, {
      referredCount: 2,
      inProgressCount: 1,
      completedCount: 1,
      noShowCount: 0,
    });
  });

  it('generates a full teacher check-in URL instead of raw JSON', () => {
    const qr = normalizeCheckinQrResponse(
      { token: 'hmac-abc-123', expires_in: 24 },
      99,
      'https://teacher.famoacademy.ir'
    );
    assert.ok(qr);
    assert.equal(qr.daily_session_id, 99);
    assert.equal(qr.expires_in, 24);
    assert.equal(
      qr.qr_payload,
      'https://teacher.famoacademy.ir/checkin?session=99&token=hmac-abc-123'
    );
    assert.equal(qr.qr_payload.startsWith('{'), false);
  });

  it('converts legacy raw JSON qr_payload from API into a full config-driven check-in URL', () => {
    const qr = normalizeCheckinQrResponse(
      {
        qr_payload: JSON.stringify({ daily_session_id: 2, token: 'tok_raw_json' }),
        expires_in: 19,
      },
      2,
      'https://famoacademy.ir/teacher'
    );
    assert.ok(qr);
    assert.equal(qr.daily_session_id, 2);
    assert.equal(qr.token, 'tok_raw_json');
    assert.equal(
      qr.qr_payload,
      'https://famoacademy.ir/teacher/checkin?session=2&token=tok_raw_json'
    );
  });

  it('preserves valid https URL returned by backend and rejects unsafe protocols', () => {
    const serverUrl = normalizeCheckinQrResponse(
      {
        daily_session_id: 5,
        token: 'tok5',
        url: 'https://teacher.famoacademy.ir/checkin?session=5&token=tok5',
      },
      5
    );
    assert.ok(serverUrl);
    assert.equal(
      serverUrl.qr_payload,
      'https://teacher.famoacademy.ir/checkin?session=5&token=tok5'
    );

    const unsafeUrl = normalizeCheckinQrResponse(
      {
        daily_session_id: 5,
        token: 'tok5',
        url: 'javascript:alert(1)',
      },
      5,
      'javascript:alert(2)'
    );
    assert.ok(unsafeUrl);
    assert.equal(
      unsafeUrl.qr_payload,
      'https://teacher.famoacademy.ir/checkin?session=5&token=tok5'
    );
  });
});

describe('Per-session teacher overrides & guest teacher manual check-in', () => {
  it('resolves official substitute override and guest teacher in board and roster', () => {
    const board = normalizeFullBoardResponse({
      session: { id: 99, session_date: '2026-04-16', status: 'open' },
      students: [],
      classrooms: [
        // Default official teacher (id 7) overridden by official substitute (id 9)
        {
          classroom_id: 21,
          name: 'فیزیک',
          field: 'تجربی',
          sort_order: 1,
          default_instructor_id: 7,
          default_teacher_name: 'استاد کریمی',
          override_instructor_id: 9,
          override_teacher_name: 'استاد نادری',
          is_guest_teacher: false,
        },
        // Guest teacher override (no official account)
        {
          classroom_id: 22,
          name: 'شیمی',
          field: 'تجربی',
          sort_order: 2,
          default_instructor_id: 8,
          default_teacher_name: 'استاد محمدی',
          override_instructor_id: null,
          guest_teacher_name: 'دکتر مهمان',
          is_guest_teacher: true,
        },
      ],
      referrals: [],
      checkins: [
        // Official substitute checked in via QR
        {
          id: 701,
          instructor_id: 9,
          instructor_name: 'استاد نادری',
          method: 'qr',
          checked_in_at: '2026-04-16T08:10:00Z',
        },
        // Guest teacher manually checked in by internal manager
        {
          id: 702,
          instructor_id: null,
          is_guest: true,
          guest_teacher_name: 'دکتر مهمان',
          classroom_id: 22,
          method: 'manual',
          checked_in_at: '2026-04-16T08:15:00Z',
          recorded_by_name: 'مدیر داخلی سارا',
          reason: 'جایگزین مهمان جلسه امروز',
        },
      ],
      server_time: '2026-04-16T08:16:00Z',
    })!;

    const physics = board.classrooms.find((c) => c.classroom_id === 21)!;
    assert.equal(physics.teacher_mode, 'official_substitute');
    assert.equal(physics.instructor_id, 9);
    assert.equal(physics.teacher_name, 'استاد نادری');
    assert.equal(physics.is_guest_teacher, false);

    const chemistry = board.classrooms.find((c) => c.classroom_id === 22)!;
    assert.equal(chemistry.teacher_mode, 'guest');
    assert.equal(chemistry.instructor_id, null);
    assert.equal(chemistry.teacher_name, 'دکتر مهمان');
    assert.equal(chemistry.is_guest_teacher, true);

    const roster = buildTeacherRoster(
      board.classrooms,
      board.checkinsByInstructorId,
      [],
      board.guestCheckinsByKey
    );

    // Official substitute is connected to their QR check-in (not default instructor 7)
    const subRow = roster.find((r) => r.instructor_id === 9);
    assert.ok(subRow);
    assert.equal(subRow.is_substitute, true);
    assert.equal(subRow.is_guest, false);
    assert.equal(subRow.checkin?.method, 'qr');
    assert.equal(roster.find((r) => r.instructor_id === 7), undefined);

    // Guest teacher appears with is_guest = true and manual check-in recorded by internal manager
    const guestRow = roster.find((r) => r.is_guest);
    assert.ok(guestRow);
    assert.equal(guestRow.instructor_id, null);
    assert.equal(guestRow.name, 'دکتر مهمان');
    assert.equal(guestRow.checkin?.method, 'manual');
    assert.equal(guestRow.checkin?.recorded_by_name, 'مدیر داخلی سارا');
  });
});

describe('Student absence ordering, exam column states, and summary stats cards', () => {
  const makeStudent = (overrides: Partial<SessionStudent> & { student_id: number; name: string }): SessionStudent => ({
    grade: 12,
    field: 'تجربی',
    report_card_ready: true,
    attendance_status: 'present',
    absent_at: null,
    exam_started_at: null,
    exam_ended_at: null,
    ...overrides,
  });

  it('orders present students first and absent students at the very bottom', () => {
    const sorted = sortSessionStudents([
      makeStudent({ student_id: 1, name: 'آرش کریمی', attendance_status: 'absent', absent_at: '2026-12-23 07:00:00' }),
      makeStudent({ student_id: 2, name: 'بهرام رضایی', attendance_status: 'present' }),
      makeStudent({ student_id: 3, name: 'امیر محمدی', attendance_status: 'present' }),
      makeStudent({ student_id: 4, name: 'پویا حسینی', attendance_status: 'absent', absent_at: '2026-12-23 07:10:00' }),
    ]);

    assert.deepEqual(
      sorted.map((s) => s.student_id),
      [3, 2, 1, 4]
    );
  });

  it('computes ExamCellView states for absent, not_started, in_progress, completed, and closed sessions', () => {
    const absentView = getExamCellView(
      makeStudent({ student_id: 1, name: 'غایب', attendance_status: 'absent' })
    );
    assert.equal(absentView.status, 'absent');
    assert.equal(absentView.interactive, false);
    assert.equal(absentView.canStart, false);

    const notStarted = getExamCellView(makeStudent({ student_id: 2, name: 'حاضر' }));
    assert.equal(notStarted.status, 'not_started');
    assert.equal(notStarted.label, 'ورود به آزمون');
    assert.equal(notStarted.canStart, true);

    const inProgress = getExamCellView(
      makeStudent({ student_id: 3, name: 'در آزمون', exam_started_at: '2026-12-23 06:30:00' })
    );
    assert.equal(inProgress.status, 'in_progress');
    assert.equal(inProgress.label, 'در حال آزمون');
    assert.equal(inProgress.canFinish, true);
    assert.equal(inProgress.canResetToNotStarted, true);
    assert.ok(inProgress.timeLabel?.includes('ورود'));

    const completed = getExamCellView(
      makeStudent({
        student_id: 4,
        name: 'تمام‌شده',
        exam_started_at: '2026-12-23 06:30:00',
        exam_ended_at: '2026-12-23 08:00:00',
      })
    );
    assert.equal(completed.status, 'completed');
    assert.equal(completed.label, 'اتمام آزمون');
    assert.equal(completed.canResetToInProgress, true);
    assert.ok(completed.timeLabel?.includes('تا'));

    const closedCompleted = getExamCellView(
      makeStudent({
        student_id: 4,
        name: 'تمام‌شده',
        exam_started_at: '2026-12-23 06:30:00',
        exam_ended_at: '2026-12-23 08:00:00',
      }),
      { isSessionClosed: true }
    );
    assert.equal(closedCompleted.interactive, false);
    assert.equal(closedCompleted.canResetToInProgress, false);
  });

  it('computes today session stats with deduplicated classrooms across fields, counseling separate from subjects, and per-field filtering', () => {
    const board = normalizeFullBoardResponse({
      session: { id: 77, session_date: '2026-12-23', status: 'open' },
      students: [
        { student_id: 1, name: 'سارا', grade: 12, field: 'تجربی', attendance_status: 'present', exam_started_at: '2026-12-23 05:00:00', exam_ended_at: '2026-12-23 06:30:00' },
        { student_id: 2, name: 'رضا', grade: 12, field: 'ریاضی', attendance_status: 'present', exam_started_at: '2026-12-23 05:30:00', exam_ended_at: null },
        { student_id: 3, name: 'نگین', grade: 12, field: 'تجربی', attendance_status: 'absent', absent_at: '2026-12-23 05:10:00' },
      ],
      classrooms: [
        // Classroom 5 (فیزیک) and Classroom 8 (مشاوره) appear in BOTH تجربی and ریاضی
        { classroom_id: 5, name: 'فیزیک', field: 'تجربی', sort_order: 1, instructor_id: 20, teacher_name: 'استاد فیزیک' },
        { classroom_id: 6, name: 'شیمی', field: 'تجربی', sort_order: 2, instructor_id: 22, teacher_name: 'استاد شیمی' },
        { classroom_id: 8, name: 'مشاوره', field: 'تجربی', sort_order: 3, instructor_id: 24, teacher_name: 'مشاور فامو' },
        { classroom_id: 5, name: 'فیزیک', field: 'ریاضی', sort_order: 1, instructor_id: 20, teacher_name: 'استاد فیزیک' },
        { classroom_id: 8, name: 'مشاوره', field: 'ریاضی', sort_order: 2, instructor_id: 24, teacher_name: 'مشاور فامو' },
      ],
      referrals: [
        { id: 1, student_id: 1, classroom_id: 5, status: 'completed', updated_at: '2026-12-23 07:00:00' },
        { id: 2, student_id: 2, classroom_id: 5, status: 'in_progress', updated_at: '2026-12-23 07:10:00' },
        { id: 3, student_id: 1, classroom_id: 6, status: 'referred', updated_at: '2026-12-23 07:15:00' },
        { id: 4, student_id: 1, classroom_id: 8, status: 'completed', updated_at: '2026-12-23 07:20:00' },
        { id: 5, student_id: 2, classroom_id: 8, status: 'referred', updated_at: '2026-12-23 07:25:00' },
        { id: 6, student_id: 2, classroom_id: 6, status: 'cancelled', updated_at: '2026-12-23 07:30:00' },
      ],
      checkins: [
        { id: 91, instructor_id: 20, instructor_name: 'استاد فیزیک', method: 'qr', checked_in_at: '2026-12-23 05:00:00' },
      ],
      server_time: '2026-12-23 07:31:00',
    })!;

    const roster = buildTeacherRoster(board.classrooms, board.checkinsByInstructorId);

    const allStats = computeTodaySessionStats(board, roster, null);
    assert.deepEqual(allStats.students, { total: 3, present: 2, absent: 1 });
    assert.deepEqual(allStats.exam, { notStarted: 0, inProgress: 1, completed: 1, enteredTotal: 2 });
    assert.deepEqual(allStats.remedial, { total: 3, referred: 1, inProgress: 1, completed: 1, noShow: 0 });
    assert.deepEqual(allStats.counseling, { total: 2, referred: 1, inProgress: 0, completed: 1, noShow: 0 });
    assert.deepEqual(allStats.teachers, { total: 3, checkedIn: 1 });

    // Physics must be counted ONCE across both fields (1 completed + 1 in_progress = 2, NOT 4!)
    const physicsStat = allStats.subjects.find((s) => s.name === 'فیزیک');
    assert.ok(physicsStat);
    assert.equal(physicsStat.total, 2);
    assert.equal(physicsStat.completed, 1);
    assert.equal(physicsStat.inProgress, 1);
    // Counseling must NOT be duplicated inside subjects
    assert.equal(allStats.subjects.find((s) => s.name === 'مشاوره'), undefined);

    // Scoped to تجربی only: only student 1 & 3 (student 2 is ریاضی)
    const tajrobiStats = computeTodaySessionStats(board, roster, 'تجربی');
    assert.deepEqual(tajrobiStats.students, { total: 2, present: 1, absent: 1 });
    assert.deepEqual(tajrobiStats.counseling, { total: 1, referred: 0, inProgress: 0, completed: 1, noShow: 0 });
    assert.equal(tajrobiStats.subjects.find((s) => s.name === 'فیزیک')?.total, 1);

    // Render TodaySessionStatsCards cleanly
    const cardsHtml = renderToStaticMarkup(
      React.createElement(TodaySessionStatsCards, {
        board,
        roster,
        activeField: 'تجربی',
      })
    );
    assert.match(cardsHtml, /تعداد مشاوره‌ها/);
    assert.match(cardsHtml, /فیزیک/);
    assert.match(cardsHtml, /شیمی/);
    assert.match(cardsHtml, /بستن آمار/);
    assert.match(cardsHtml, /aria-controls="today-session-stats-body"/);
    assert.match(cardsHtml, /aria-expanded="true"/);
  });

  it('collapses inactive subject cards in TodaySessionStatsCards while showing all subjects in DailyReportSection', () => {
    const board: DailySessionBoardState = {
      session: {
        id: 1,
        session_date: '2026-12-26',
        status: 'open',
        template_id: 1,
        template_name: 'الگوی شنبه',
        opened_at: '2026-12-26 06:00:00',
        closed_at: null,
      },
      students: [makeStudent({ student_id: 1, name: 'زهرا', field: 'تجربی' })],
      classrooms: [
        {
          classroom_id: 1,
          name: 'فیزیک',
          field: 'تجربی',
          sort_order: 1,
          instructor_id: 10,
          teacher_name: 'استاد احمدی',
          default_instructor_id: 10,
          default_teacher_name: 'استاد احمدی',
          override_instructor_id: null,
          override_teacher_name: null,
          guest_teacher_name: null,
          is_guest_teacher: false,
          teacher_mode: 'default',
        },
        {
          classroom_id: 2,
          name: 'زمین‌شناسی',
          field: 'تجربی',
          sort_order: 2,
          instructor_id: 11,
          teacher_name: 'استاد کریمی',
          default_instructor_id: 11,
          default_teacher_name: 'استاد کریمی',
          override_instructor_id: null,
          override_teacher_name: null,
          guest_teacher_name: null,
          is_guest_teacher: false,
          teacher_mode: 'default',
        },
      ],
      referralsById: {
        100: {
          id: 100,
          student_id: 1,
          classroom_id: 1,
          status: 'completed',
          created_at: '2026-12-26 07:00:00',
          updated_at: '2026-12-26 07:20:00',
          started_at: '2026-12-26 07:05:00',
          ended_at: '2026-12-26 07:20:00',
          cancelled_at: null,
        },
      },
      checkinsByInstructorId: {},
      guestCheckinsByKey: {},
      server_time: '2026-12-26 07:20:00',
    };

    const roster = buildTeacherRoster(board.classrooms, {}, [], {});

    const cardsHtml = renderToStaticMarkup(
      React.createElement(TodaySessionStatsCards, {
        board,
        roster,
        activeField: 'تجربی',
      })
    );
    // Active subject card visible; inactive subject collapsed behind toggle
    assert.match(cardsHtml, /فیزیک/);
    assert.doesNotMatch(cardsHtml, /زمین‌شناسی/);
    assert.match(cardsHtml, /نمایش ۱ درس بدون فعالیت/);

    const reportHtml = renderToStaticMarkup(
      React.createElement(DailyReportSection, {
        board,
        roster,
        dateLabel: 'شنبه ۵ دی ۱۴۰۵',
        templateName: 'الگوی شنبه',
      })
    );
    assert.match(reportHtml, /گزارش روز/);
    assert.match(reportHtml, /شنبه ۵ دی ۱۴۰۵/);
    assert.match(reportHtml, /فیزیک/);
    assert.match(reportHtml, /زمین‌شناسی/);
    assert.match(reportHtml, /استاد احمدی/);
    assert.match(reportHtml, /استاد کریمی/);
    assert.match(reportHtml, /چاپ/);
    assert.match(reportHtml, /جمع کل/);
  });

  it('renders Exam as the first column before classrooms and places absent students grayed out at bottom', () => {
    const noopAsync = async () => {};
    const html = renderToStaticMarkup(
      React.createElement(ReferralMatrix, {
        students: [
          makeStudent({ student_id: 1, name: 'آرش غایب', attendance_status: 'absent', absent_at: '2026-12-23 06:00:00' }),
          makeStudent({ student_id: 2, name: 'بهرام حاضر', attendance_status: 'present', exam_started_at: '2026-12-23 06:15:00' }),
        ],
        classrooms: [
          {
            classroom_id: 5,
            name: 'فیزیک',
            field: 'تجربی',
            sort_order: 1,
            instructor_id: 20,
            teacher_name: 'استاد فیزیک',
            default_instructor_id: 20,
            default_teacher_name: 'استاد فیزیک',
            override_instructor_id: null,
            override_teacher_name: null,
            guest_teacher_name: null,
            is_guest_teacher: false,
            teacher_mode: 'default',
          },
        ],
        referralsById: {},
        isSessionClosed: false,
        busyCellKey: null,
        mutating: false,
        activeField: 'تجربی',
        onActiveFieldChange: () => {},
        onRefer: noopAsync,
        onCancelReferral: noopAsync,
        onMarkAbsent: noopAsync,
        onMarkPresent: noopAsync,
        onExamStart: noopAsync,
        onExamFinish: noopAsync,
        onExamReset: noopAsync,
        onRemoveStudent: noopAsync,
        onRemoveClassroom: noopAsync,
        onOpenAddStudent: () => {},
        onOpenAddClassroom: () => {},
      })
    );

    const examHeaderIdx = html.indexOf('کنترل ورود و خروج');
    const physicsHeaderIdx = html.indexOf('فیزیک');
    assert.ok(examHeaderIdx > -1 && physicsHeaderIdx > -1);
    assert.ok(examHeaderIdx < physicsHeaderIdx, 'Exam column header must precede classroom columns');

    const presentRowIdx = html.indexOf('بهرام حاضر');
    const absentRowIdx = html.indexOf('آرش غایب');
    assert.ok(presentRowIdx > -1 && absentRowIdx > -1);
    assert.ok(presentRowIdx < absentRowIdx, 'Absent student row must appear after present students');

    assert.match(html, /عملیات شاگرد بهرام حاضر/);
    assert.match(html, /عملیات شاگرد آرش غایب/);
    assert.match(html, /عملیات کلاس فیزیک/);
    assert.match(html, /کارنامه آماده است — مشاهده جزئیات بهرام حاضر/);
    assert.match(html, /غایب — مشاهده جزئیات آرش غایب/);
    assert.doesNotMatch(html, />استاد فیزیک</, 'Teacher name should be hidden from compact classroom header');
    assert.match(html, /در حال آزمون/);
    assert.match(html, /data-student-absent="true"/);
  });
});

describe('Local catalog 403 error surfacing (without locking panel)', () => {
  it('formats per-resource 403 errors and summarizes them cleanly', () => {
    const classrooms403 = resolveCatalogResourceError(
      'classrooms',
      new ApiError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'دسترسی محدود به اساتید، پشتیبانان و مدیران',
      })
    );
    assert.match(classrooms403, /عدم دسترسی به فهرست کلاس‌ها/);
    assert.match(classrooms403, /دسترسی محدود/);

    assert.equal(summarizeCatalogErrors({}), null);
    assert.equal(
      summarizeCatalogErrors({
        classrooms: classrooms403,
        instructors: undefined,
      }),
      classrooms403
    );
  });

  it('renders local inline alerts in add-student and add-classroom modals instead of misleading empty state', () => {
    const noopAsync = async () => {};
    const classroomHtml = renderToStaticMarkup(
      React.createElement(AddSessionClassroomModal, {
        isOpen: true,
        defaultField: 'تجربی',
        catalogClassrooms: [],
        sessionClassrooms: [],
        classroomsError: 'عدم دسترسی به فهرست کلاس‌ها: دسترسی محدود',
        submitting: false,
        onClose: () => {},
        onAddClassroom: noopAsync,
      })
    );
    assert.match(classroomHtml, /role="alert"/);
    assert.match(classroomHtml, /عدم دسترسی به فهرست کلاس‌ها/);
    assert.doesNotMatch(classroomHtml, /قبلاً به جلسه‌ی امروز اضافه شده‌اند/);

    const studentHtml = renderToStaticMarkup(
      React.createElement(AddSessionStudentModal, {
        isOpen: true,
        catalogStudents: [],
        sessionStudents: [],
        studentsError: 'عدم دسترسی به فهرست دانش‌آموزان',
        submitting: false,
        onClose: () => {},
        onAddStudent: noopAsync,
      })
    );
    assert.match(studentHtml, /role="alert"/);
    assert.match(studentHtml, /عدم دسترسی به فهرست دانش‌آموزان/);
    assert.doesNotMatch(studentHtml, /تمام شاگردان فعال در جلسه‌ی امروز حضور دارند/);
  });
});

describe('Daily session history helpers and historical labels', () => {
  it('normalizes session history rows and computes Tehran weekdays for arbitrary dates', () => {
    const items = normalizeSessionHistoryResponse([
      {
        id: 12,
        session_date: '2026-12-24',
        status: 'closed',
        template_id: 4,
        template_name: 'الگوی پنجشنبه',
        opened_at: '2026-12-24 05:00:00',
        closed_at: '2026-12-24 12:30:00',
        student_count: 18,
        present_count: 16,
        absent_count: 2,
        exam_entered_count: 15,
        classroom_count: 6,
        referral_count: 10,
        completed_referral_count: 9,
        no_show_count: 1,
        teacher_checkin_count: 5,
      },
      { id: 0, session_date: '2026-12-17' },
    ]);

    assert.equal(items.length, 1);
    assert.equal(items[0].id, 12);
    assert.equal(items[0].template_name, 'الگوی پنجشنبه');
    assert.equal(items[0].status, 'closed');
    assert.equal(items[0].present_count, 16);
    assert.equal(items[0].absent_count, 2);
    assert.equal(items[0].exam_entered_count, 15);
    assert.equal(items[0].completed_referral_count, 9);
    assert.equal(items[0].no_show_count, 1);
    assert.equal(items[0].teacher_checkin_count, 5);

    // 2026-12-24 is Thursday (JS weekday 4)
    assert.equal(getWeekdayFromIsoDate('2026-12-24'), 4);
    const label = formatSessionDateWithWeekday('2026-12-24');
    assert.match(label, /^پنجشنبه /);
    assert.equal(getWeekdayFromIsoDate(''), null);
  });

  it('renders historical copy in TodaySessionStatsCards and DailyReportSection when isHistorical=true', () => {
    const sampleBoard: DailySessionBoardState = normalizeFullBoardResponse({
      session: {
        id: 12,
        session_date: '2026-12-24',
        status: 'closed',
        template_id: 4,
        template_name: 'الگوی پنجشنبه',
      },
      students: [],
      classrooms: [],
      referrals: [],
      checkins: [],
    })!;

    const statsHtml = renderToStaticMarkup(
      React.createElement(TodaySessionStatsCards, {
        board: sampleBoard,
        roster: [],
        activeField: 'تجربی',
        isHistorical: true,
      })
    );
    assert.match(statsHtml, /خلاصه‌ی آمار جلسه/);
    assert.doesNotMatch(statsHtml, /خلاصه‌ی آمار جلسه‌ی امروز/);
    assert.doesNotMatch(statsHtml, /آزمون امروز/);

    const reportHtml = renderToStaticMarkup(
      React.createElement(DailyReportSection, {
        board: sampleBoard,
        roster: [],
        dateLabel: 'پنجشنبه ۱۴۰۵/۱۰/۰۳',
        templateName: 'الگوی پنجشنبه',
        isHistorical: true,
      })
    );
    assert.match(reportHtml, /درسی در این جلسه ثبت نشده است/);
    assert.doesNotMatch(reportHtml, /آزمون امروز/);
  });
});


