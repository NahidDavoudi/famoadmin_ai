import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createFamoApiClient, FamoHttpCore, isApiError } from '@famo/api-client';
import {
  FeatureApiProvider,
  OneTimePasswordModal,
  ResetPasswordModal,
  canManageStudentAccount,
  type FeatureApiAdapter,
  type TuitionTermDetails,
} from '@famo/feature-core';
import { TuitionPage, TuitionTermDetailsModal } from '@famo/feature-tuition';
import { StudentSubscriptionsModal } from '@famo/feature-students';
import { ExamsPage, FilesPage } from '@famo/feature-exams';
import { AppointmentsPage, SessionTemplatesPage } from '@famo/feature-appointments';
import {
  MANAGER_APPOINTMENT_TABS,
  MANAGER_EXAM_TABS,
  MANAGER_NAV_ITEMS,
  getManagerNavItems,
  buildManagerNavigationSearch,
  resolveManagerRouteFromSearch,
} from '../App';
import * as authModule from '../auth';

const noopToast = () => {};

const stubAdapter = new Proxy(
  {
    getFileDownloadUrl: (f: { id: number }) => `/api/v1/files/${f.id}/download`,
  },
  {
    get(target, prop) {
      if (prop in target) return target[prop as keyof typeof target];
      return async () => ({ success: true, data: [] });
    },
  }
) as unknown as FeatureApiAdapter;

function renderWithApi(element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(FeatureApiProvider, { adapter: stubAdapter, children: element })
  );
}

test('Internal-manager sidebar has 5 groups (no tuition), Daily Ops has 2 tabs, and Exams has 6 tabs', () => {
  assert.deepEqual(
    MANAGER_NAV_ITEMS.map((item) => item.id),
    ['today', 'appointments', 'exams', 'shelves', 'students']
  );
  assert.deepEqual(
    MANAGER_APPOINTMENT_TABS.map((tab) => tab.id),
    ['appointments', 'session_templates']
  );
  assert.deepEqual(
    MANAGER_EXAM_TABS.map((tab) => tab.id),
    ['exams', 'descriptive_exams', 'exam_entry', 'online_exams', 'exam_builder', 'files']
  );
});

test('Supporter gets only the internal-manager daily exam board and exam section', () => {
  assert.deepEqual(
    getManagerNavItems('supporter').map((item) => item.id),
    ['today', 'exams']
  );
  assert.deepEqual(getManagerNavItems('admin').map((item) => item.id), ['today', 'appointments', 'exams', 'shelves', 'students']);
});

test('Internal-manager URL route helpers resolve & build tab/section params cleanly', () => {
  assert.deepEqual(resolveManagerRouteFromSearch(''), {
    group: 'today',
    appointmentTab: 'appointments',
    examTab: 'exams',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=appointments&section=session_templates'), {
    group: 'appointments',
    appointmentTab: 'session_templates',
    examTab: 'exams',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=session_templates'), {
    group: 'appointments',
    appointmentTab: 'session_templates',
    examTab: 'exams',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=exams&section=files'), {
    group: 'exams',
    appointmentTab: 'appointments',
    examTab: 'files',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=exams&section=online_exams'), {
    group: 'exams',
    appointmentTab: 'appointments',
    examTab: 'online_exams',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=exams&section=exam_builder'), {
    group: 'exams',
    appointmentTab: 'appointments',
    examTab: 'exam_builder',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=shelves'), {
    group: 'shelves',
    appointmentTab: 'appointments',
    examTab: 'exams',
  });
  assert.deepEqual(resolveManagerRouteFromSearch('?tab=exams&section=shelves'), {
    group: 'shelves',
    appointmentTab: 'appointments',
    examTab: 'exams',
  });

  assert.equal(buildManagerNavigationSearch('today'), '');
  assert.equal(buildManagerNavigationSearch('appointments', 'appointments'), '?tab=appointments');
  assert.equal(
    buildManagerNavigationSearch('appointments', 'session_templates'),
    '?tab=appointments&section=session_templates'
  );
  assert.equal(buildManagerNavigationSearch('exams', 'exam_entry'), '?tab=exams&section=exam_entry');
});

test('TuitionPage: suggestions tab is visible for internal_manager & admin; audit tab is strictly admin-only', () => {
  const adminHtml = renderWithApi(
    React.createElement(TuitionPage, {
      showToast: noopToast,
      userRole: 'admin',
      authLoaded: true,
    })
  );
  const managerHtml = renderWithApi(
    React.createElement(TuitionPage, {
      showToast: noopToast,
      userRole: 'internal_manager',
      authLoaded: true,
    })
  );

  // Admin sees all 3 tabs: terms, suggestions (bulk create), audit log
  assert.match(adminHtml, /ترم‌های شهریه/);
  assert.match(adminHtml, /تخصیص ترم جدید/);
  assert.match(adminHtml, /لاگ ممیزی/);

  // Internal manager sees terms, export, AND bulk suggestions — but audit log tab remains HIDDEN
  assert.match(managerHtml, /ترم‌های شهریه/);
  assert.match(managerHtml, /تخصیص ترم جدید/);
  assert.match(managerHtml, /خروجی اکسل/);
  assert.doesNotMatch(managerHtml, /لاگ ممیزی/);
});

test('TuitionTermDetailsModal: edit/cancel/reverse visible for internal_manager & admin; audit log strictly admin-only', () => {
  const sampleDetails: TuitionTermDetails = {
    id: 10,
    subscription_id: 2,
    term_number: 1,
    start_date: '2026-04-01',
    end_date: '2026-05-01',
    due_date: '2026-04-15',
    amount: 5000000,
    paid_total: 2000000,
    remaining: 3000000,
    status: 'open',
    settlement: 'partial',
    is_overdue: false,
    adjustment_reason: null,
    created_at: '2026-04-01T00:00:00Z',
    student: {
      id: 1,
      name: 'علی رضایی',
      phone: '09121234567',
    },
    course: {
      id: 2,
      name: 'کنکور تجربی',
    },
    payments: [
      {
        id: 101,
        term_id: 10,
        kind: 'payment',
        amount: 2000000,
        paid_on: '2026-04-05',
        method: 'cash',
        reference: 'REF-101',
        note: 'قسط اول',
        is_reversed: false,
        reverses_payment_id: null,
        recorded_by: { id: 1, name: 'ادمین' },
        created_at: '2026-04-05T10:00:00Z',
      },
    ],
  };

  const unpaidDetails: TuitionTermDetails = {
    ...sampleDetails,
    paid_total: 0,
    remaining: 5000000,
    settlement: 'unpaid',
    payments: [],
  };

  const adminHtml = renderWithApi(
    React.createElement(TuitionTermDetailsModal, {
      isOpen: true,
      termId: 10,
      initialDetails: sampleDetails,
      userRole: 'admin',
      showToast: noopToast,
      onClose: () => {},
      onOpenRecordPayment: () => {},
      onPrintReceipt: () => {},
      onChanged: () => {},
    })
  );
  const managerHtml = renderWithApi(
    React.createElement(TuitionTermDetailsModal, {
      isOpen: true,
      termId: 10,
      initialDetails: sampleDetails,
      userRole: 'internal_manager',
      showToast: noopToast,
      onClose: () => {},
      onOpenRecordPayment: () => {},
      onPrintReceipt: () => {},
      onChanged: () => {},
    })
  );

  // Payment, receipt, edit term, and reverse payment are visible for BOTH admin and internal_manager
  assert.match(adminHtml, /ثبت پرداخت/);
  assert.match(managerHtml, /ثبت پرداخت/);
  assert.match(adminHtml, /رسید/);
  assert.match(managerHtml, /رسید/);
  assert.match(adminHtml, /ویرایش مبلغ \/ تاریخ/);
  assert.match(managerHtml, /ویرایش مبلغ \/ تاریخ/);
  assert.match(adminHtml, />ابطال</);
  assert.match(managerHtml, />ابطال</);

  // Term audit log section is visible for admin and HIDDEN for internal_manager
  assert.match(adminHtml, /تاریخچه تغییرات این ترم/);
  assert.doesNotMatch(managerHtml, /تاریخچه تغییرات این ترم/);

  // Cancel term (when paid_total === 0) is visible for BOTH admin and internal_manager
  const adminUnpaidHtml = renderWithApi(
    React.createElement(TuitionTermDetailsModal, {
      isOpen: true,
      termId: 10,
      initialDetails: unpaidDetails,
      userRole: 'admin',
      showToast: noopToast,
      onClose: () => {},
      onOpenRecordPayment: () => {},
      onPrintReceipt: () => {},
      onChanged: () => {},
    })
  );
  const managerUnpaidHtml = renderWithApi(
    React.createElement(TuitionTermDetailsModal, {
      isOpen: true,
      termId: 10,
      initialDetails: unpaidDetails,
      userRole: 'internal_manager',
      showToast: noopToast,
      onClose: () => {},
      onOpenRecordPayment: () => {},
      onPrintReceipt: () => {},
      onChanged: () => {},
    })
  );
  assert.match(adminUnpaidHtml, /لغو ترم/);
  assert.match(managerUnpaidHtml, /لغو ترم/);
});

test('StudentSubscriptionsModal: courses are editable for both admin and internal_manager', () => {
  const sampleStudent = {
    id: 5,
    name: 'سارا محمدی',
    phone: '09121234567',
    national_id: '0012345678',
    grade: 12,
    field: 'تجربی' as const,
    status: 1,
  };

  const adminHtml = renderWithApi(
    React.createElement(StudentSubscriptionsModal, {
      isOpen: true,
      student: sampleStudent,
      userRole: 'admin',
      onClose: () => {},
      showToast: noopToast,
    })
  );
  const managerHtml = renderWithApi(
    React.createElement(StudentSubscriptionsModal, {
      isOpen: true,
      student: sampleStudent,
      userRole: 'internal_manager',
      onClose: () => {},
      showToast: noopToast,
    })
  );

  // Both admin and internal_manager see the enroll form (not display-only)
  assert.match(adminHtml, /ثبت‌نام در دوره جدید/);
  assert.match(managerHtml, /ثبت‌نام در دوره جدید/);
  assert.doesNotMatch(managerHtml, /حالت نمایش/);
});

test('ExamsPage: standardize button is visible for both admin and internal_manager', () => {
  const adminHtml = renderWithApi(
    React.createElement(ExamsPage, {
      showToast: noopToast,
      onNavigate: () => {},
      userRole: 'admin',
    })
  );
  const managerHtml = renderWithApi(
    React.createElement(ExamsPage, {
      showToast: noopToast,
      onNavigate: () => {},
      userRole: 'internal_manager',
    })
  );
  const supporterHtml = renderWithApi(
    React.createElement(ExamsPage, {
      showToast: noopToast,
      onNavigate: () => {},
      userRole: 'supporter',
    })
  );

  assert.match(adminHtml, /استانداردسازی داده‌های قبلی/);
  assert.match(managerHtml, /استانداردسازی داده‌های قبلی/);
  assert.match(supporterHtml, /استانداردسازی داده‌های قبلی/);
});

test('FilesPage: upload is allowed for both admin and internal_manager', () => {
  const adminHtml = renderWithApi(
    React.createElement(FilesPage, {
      showToast: noopToast,
      userRole: 'admin',
    })
  );
  const managerHtml = renderWithApi(
    React.createElement(FilesPage, {
      showToast: noopToast,
      userRole: 'internal_manager',
    })
  );

  assert.match(adminHtml, /آپلود فایل آزمون/);
  assert.match(managerHtml, /آپلود فایل آزمون/);
});

test('SessionTemplatesPage (shared): accessible for admin & internal_manager, denied for supporter', () => {
  const adminHtml = renderWithApi(
    React.createElement(SessionTemplatesPage, {
      showToast: noopToast,
      userRole: 'admin',
      authLoaded: true,
    })
  );
  const managerHtml = renderWithApi(
    React.createElement(SessionTemplatesPage, {
      showToast: noopToast,
      userRole: 'internal_manager',
      authLoaded: true,
    })
  );
  const supporterHtml = renderWithApi(
    React.createElement(SessionTemplatesPage, {
      showToast: noopToast,
      userRole: 'supporter',
      authLoaded: true,
    })
  );

  assert.match(adminHtml, /الگوهای حضور/);
  assert.match(adminHtml, /الگوی پنجشنبه/);
  assert.match(managerHtml, /الگوهای حضور/);
  assert.match(managerHtml, /الگوی پنجشنبه/);
  assert.match(supporterHtml, /دسترسی ندارید/);
});

test('AppointmentsPage (shared): renders ONLY sheet & list tabs and NEVER renders remedial tab', () => {
  const html = renderWithApi(
    React.createElement(AppointmentsPage, {
      showToast: noopToast,
    })
  );

  assert.match(html, /جدول نوبت‌دهی/);
  assert.match(html, /لیست نوبت‌ها/);
  assert.doesNotMatch(html, /رفع اشکال/);
});

test('HTTP 403 triggers onForbidden and NEVER redirects to auth; HTTP 401 redirects at most ONCE', async () => {
  let unauthorizedCalls = 0;
  let forbiddenCalls = 0;

  // 1. Verify HTTP 403 NEVER redirects and DOES call onForbidden
  const http403 = new FamoHttpCore({
    baseUrl: 'https://api.famoacademy.ir',
    authUrl: 'https://auth.famoacademy.ir',
    redirectOn401: true,
    onUnauthorized: () => {
      unauthorizedCalls += 1;
    },
    onForbidden: () => {
      forbiddenCalls += 1;
    },
    fetch: async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'FORBIDDEN', message: 'دسترسی ندارید' },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  await assert.rejects(() => http403.request({ method: 'GET', path: '/api/v1/tuition/audit-log' }));
  assert.equal(forbiddenCalls, 1, '403 must notify onForbidden');
  assert.equal(unauthorizedCalls, 0, '403 must NEVER trigger auth redirect');

  // 2. Verify multiple concurrent/sequential HTTP 401 responses redirect AT MOST ONCE
  let redirectCount = 0;
  let lastRedirectUrl = '';
  const http401 = new FamoHttpCore({
    baseUrl: 'https://api.famoacademy.ir',
    authUrl: 'https://auth.famoacademy.ir',
    redirectOn401: true,
    onUnauthorized: (_err, url) => {
      redirectCount += 1;
      lastRedirectUrl = url;
    },
    fetch: async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'AUTH_ERROR', message: 'نشست منقضی شد' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      ),
  });

  await Promise.allSettled([
    http401.request({ method: 'GET', path: '/api/v1/students' }),
    http401.request({ method: 'GET', path: '/api/v1/tuition/terms' }),
    http401.request({ method: 'GET', path: '/api/v1/exams/dates' }),
  ]);

  assert.equal(redirectCount, 1, 'Multiple 401 responses must redirect at most ONCE');
  assert.match(lastRedirectUrl, /^https:\/\/auth\.famoacademy\.ir/);
});

test('Shared ResetPasswordModal & OneTimePasswordModal render cleanly and student account management is admin-only', () => {
  assert.equal(canManageStudentAccount('admin'), true);
  assert.equal(canManageStudentAccount('internal_manager'), false);
  assert.equal(canManageStudentAccount('supporter'), false);

  const resetHtml = renderToStaticMarkup(
    React.createElement(ResetPasswordModal, {
      isOpen: true,
      recipientName: 'دانش‌آموز تستی',
      submitting: false,
      onClose: () => {},
      onSubmit: () => {},
    })
  );
  assert.match(resetHtml, /بازنشانی رمز عبور/);
  assert.match(resetHtml, /رمز تصادفی/);
  assert.match(resetHtml, /رمز دلخواه/);

  const otpHtml = renderToStaticMarkup(
    React.createElement(OneTimePasswordModal, {
      payload: {
        password: 'TempPass#10',
        username: '09121234567',
        recipientName: 'دانش‌آموز تستی',
        title: 'رمز عبور دانش‌آموز بازنشانی شد',
      },
      onClose: () => {},
    })
  );
  assert.match(otpHtml, /TempPass#10/);
  assert.match(otpHtml, /09121234567/);
  assert.match(otpHtml, /کپی رمز/);
});

test('Resource-level HTTP 403 rejects locally without global panel lock or auth redirect', async () => {
  assert.equal('subscribeForbidden' in authModule, false, 'internal-manager auth must not expose a global 403 lock');

  let unauthorizedCalls = 0;
  const client = createFamoApiClient({
    baseUrl: 'https://api.famoacademy.ir',
    authUrl: 'https://auth.famoacademy.ir',
    redirectOn401: true,
    onUnauthorized: () => {
      unauthorizedCalls += 1;
    },
    fetch: async (input) => {
      const url = String(input);
      if (url.endsWith('/api/v1/tutoring/classrooms')) {
        return new Response(
          JSON.stringify({
            success: false,
            data: null,
            pagination: null,
            error: { code: 'FORBIDDEN', message: 'دسترسی محدود به اساتید، پشتیبانان و مدیران' },
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { classrooms: [{ id: 1, name: 'کلاس ۱' }] },
          pagination: null,
          error: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  await assert.rejects(
    () => client.tutoring.listClassrooms(),
    (err: unknown) => {
      assert.ok(isApiError(err));
      assert.equal(err.status, 403);
      assert.equal(err.isForbidden, true);
      return true;
    }
  );
  assert.equal(unauthorizedCalls, 0, '403 must never trigger auth redirect');

  // Subsequent resource calls must continue normally after a single-resource 403
  const ok = await client.dailySessions.board(1);
  assert.equal(ok.status, 200);
});
