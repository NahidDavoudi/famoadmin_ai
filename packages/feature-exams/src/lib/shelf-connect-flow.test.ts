import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExamSession, LernitoShelf } from '@famo/feature-core';
import {
  checkShelfSessionCompleteness,
  executeAssignAndLoadShelf,
  isAlreadyAssignedError,
} from './shelf-connect-flow';

function makeShelf(overrides: Partial<LernitoShelf> = {}): LernitoShelf {
  return {
    id: 101,
    title: 'آزمون زیست هفته ۳',
    question_count: 55,
    is_active: true,
    is_assigned: false,
    ...overrides,
  };
}

function makeSession(overrides: Partial<ExamSession> = {}): ExamSession {
  return {
    id: 77,
    student_id: 12,
    shelf_id: 101,
    shelf_title: 'آزمون زیست هفته ۳',
    exam_date: '2026-12-15',
    question_count: 55,
    topics: [
      {
        id: 1,
        subject_id: 10,
        lesson: 'زیست‌شناسی',
        topic_ids: [100],
        topic: 'فصل ۱',
        topic_labels: ['فصل ۱'],
        auto_count: 55,
        final_count: 55,
        is_manual: false,
      },
    ],
    ...overrides,
  };
}

test('assigns unassigned shelf first, then loads questions in strict order', async () => {
  const calls: string[] = [];
  const stages: string[] = [];

  const result = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf: makeShelf({ is_assigned: false }),
    examDate: '2026-12-15',
    onStageChange: (stage) => stages.push(stage),
    api: {
      async assignStudentShelf(studentId, shelfId) {
        calls.push(`assign:${studentId}:${shelfId}`);
        return { success: true };
      },
      async createExamSession(payload) {
        calls.push(`session:${payload.student_id}:${payload.shelf_id}:${payload.exam_date}`);
        return { data: makeSession() };
      },
    },
  });

  assert.deepEqual(calls, ['assign:12:101', 'session:12:101:2026-12-15']);
  assert.deepEqual(stages, ['assigning', 'loading_questions']);
  assert.equal(result.stage, 'connected');
  assert.equal(result.assigned, true);
  assert.equal(result.didAssign, true);
  assert.equal(result.session?.id, 77);
});

test('partial failure: preserves assignment when load fails, and retry skips Step 1', async () => {
  let assignCount = 0;
  let sessionAttempts = 0;
  const shelf = makeShelf({ is_assigned: false });

  const api = {
    async assignStudentShelf() {
      assignCount += 1;
      return { success: true };
    },
    async createExamSession() {
      sessionAttempts += 1;
      if (sessionAttempts === 1) {
        throw new Error('اتصال به سرور لرنیتو برقرار نشد');
      }
      return { data: makeSession() };
    },
  };

  const firstAttempt = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf,
    examDate: '2026-12-15',
    api,
  });

  assert.equal(firstAttempt.stage, 'assigned_load_failed');
  assert.equal(firstAttempt.assigned, true);
  assert.equal(firstAttempt.session, null);
  assert.equal(firstAttempt.errorMessage, 'اتصال به سرور لرنیتو برقرار نشد');
  assert.equal(assignCount, 1);

  // Retry Step 2 only (skipAssign: true)
  const retryResult = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf: { ...shelf, is_assigned: true },
    examDate: '2026-12-15',
    skipAssign: true,
    api,
  });

  assert.equal(assignCount, 1);
  assert.equal(sessionAttempts, 2);
  assert.equal(retryResult.stage, 'connected');
  assert.equal(retryResult.assigned, true);
  assert.equal(retryResult.session?.id, 77);
});

test('already-assigned shelf skips assignStudentShelf and loads questions directly', async () => {
  let assignCalls = 0;

  const result = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf: makeShelf({ is_assigned: true }),
    examDate: '2026-12-15',
    api: {
      async assignStudentShelf() {
        assignCalls += 1;
      },
      async createExamSession() {
        return { data: makeSession() };
      },
    },
  });

  assert.equal(assignCalls, 0);
  assert.equal(result.stage, 'connected');
  assert.equal(result.assigned, true);
  assert.equal(result.didAssign, false);
});

test('treats 409/already-assigned errors from Step 1 as idempotent success', async () => {
  assert.equal(isAlreadyAssignedError({ status: 409, message: 'Conflict' }), true);
  assert.equal(isAlreadyAssignedError(new Error('این شلف قبلاً منتسب شده است')), true);

  const result = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf: makeShelf({ is_assigned: false }),
    examDate: '2026-12-15',
    api: {
      async assignStudentShelf() {
        const err = new Error('Already assigned') as Error & { status?: number };
        err.status = 409;
        throw err;
      },
      async createExamSession() {
        return { data: makeSession() };
      },
    },
  });

  assert.equal(result.stage, 'connected');
  assert.equal(result.assigned, true);
});

test('flags shelf with 0 synced questions or 0 topics as connected_incomplete instead of false success', async () => {
  const zeroQuestionShelf = makeShelf({ question_count: 0, is_assigned: false });
  const emptySession = makeSession({ question_count: 0, topics: [] });

  assert.equal(checkShelfSessionCompleteness(zeroQuestionShelf, emptySession).incomplete, true);

  const result = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf: zeroQuestionShelf,
    examDate: '2026-12-15',
    api: {
      async assignStudentShelf() {
        return { success: true };
      },
      async createExamSession() {
        return { data: emptySession };
      },
    },
  });

  assert.equal(result.stage, 'connected_incomplete');
  assert.equal(result.assigned, true);
  assert.ok(result.warningMessage && result.warningMessage.length > 0);
});

test('assign failure stops before creating an exam session', async () => {
  let sessionCalled = false;

  const result = await executeAssignAndLoadShelf({
    studentId: 12,
    shelf: makeShelf({ is_assigned: false }),
    examDate: '2026-12-15',
    api: {
      async assignStudentShelf() {
        throw new Error('دسترسی غیرمجاز برای انتساب');
      },
      async createExamSession() {
        sessionCalled = true;
        return { data: makeSession() };
      },
    },
  });

  assert.equal(sessionCalled, false);
  assert.equal(result.stage, 'assign_failed');
  assert.equal(result.assigned, false);
  assert.equal(result.session, null);
  assert.equal(result.errorMessage, 'دسترسی غیرمجاز برای انتساب');
});
