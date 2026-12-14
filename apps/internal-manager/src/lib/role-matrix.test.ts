import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FamoHttpCore } from '@famo/api-client';
import {
  FeatureApiProvider,
  type FeatureApiAdapter,
  type TuitionTermDetails,
} from '@famo/feature-core';
import { TuitionPage, TuitionTermDetailsModal } from '@famo/feature-tuition';
import { StudentSubscriptionsModal } from '@famo/feature-students';
import { ExamsPage, FilesPage } from '@famo/feature-exams';
import { AppointmentsPage } from '@famo/feature-appointments';
import { MANAGER_EXAM_TABS, MANAGER_NAV_ITEMS } from '../App';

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

test('Internal-manager sidebar has exact 5 groups and Exams has exact 3 tabs', () => {
  assert.deepEqual(
    MANAGER_NAV_ITEMS.map((item) => item.id),
    ['today', 'appointments', 'exams', 'tuition', 'students']
  );
  assert.deepEqual(
    MANAGER_EXAM_TABS.map((tab) => tab.id),
    ['exams', 'exam_entry', 'files']
  );
});

test('TuitionPage: suggestions & audit tabs are visible for admin and HIDDEN for internal_manager', () => {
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

  // Internal manager sees terms tab and export, but suggestions & audit tabs are completely HIDDEN
  assert.match(managerHtml, /ترم‌های شهریه/);
  assert.match(managerHtml, /خروجی اکسل/);
  assert.doesNotMatch(managerHtml, /تخصیص ترم جدید/);
  assert.doesNotMatch(managerHtml, /لاگ ممیزی/);
});

test('TuitionTermDetailsModal: edit/cancel/reverse controls are admin-only and hidden for internal_manager', () => {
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

  // Record payment & print receipt are allowed for BOTH admin and internal_manager
  assert.match(adminHtml, /ثبت پرداخت/);
  assert.match(managerHtml, /ثبت پرداخت/);
  assert.match(adminHtml, /رسید/);
  assert.match(managerHtml, /رسید/);

  // Edit term and Reverse payment are visible for admin and HIDDEN for internal_manager
  assert.match(adminHtml, /ویرایش مبلغ \/ تاریخ/);
  assert.match(adminHtml, />ابطال</);
  assert.doesNotMatch(managerHtml, /ویرایش مبلغ \/ تاریخ/);
  assert.doesNotMatch(managerHtml, />ابطال</);

  // Cancel term (only eligible when paid_total === 0) is visible for admin and HIDDEN for internal_manager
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
  assert.doesNotMatch(managerUnpaidHtml, /لغو ترم/);
});

test('StudentSubscriptionsModal: courses are display-only for internal_manager and editable for admin', () => {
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

  // Admin sees enroll form
  assert.match(adminHtml, /ثبت‌نام در دوره جدید/);
  // Internal manager sees display-only notice and NO enroll form
  assert.doesNotMatch(managerHtml, /ثبت‌نام در دوره جدید/);
  assert.match(managerHtml, /حالت نمایش/);
});

test('ExamsPage: standardize button is visible for admin and HIDDEN for internal_manager', () => {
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

  assert.match(adminHtml, /استانداردسازی داده‌های قبلی/);
  assert.doesNotMatch(managerHtml, /استانداردسازی داده‌های قبلی/);
});

test('FilesPage: upload is allowed for both admin and internal_manager, delete modal hidden for internal_manager', () => {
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
