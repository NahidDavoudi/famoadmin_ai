import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canAccessTuition,
  canBulkCreateTuitionTerms,
  canCancelTuitionTerm,
  canCreateOrEditStudent,
  canDeleteExamFiles,
  canDeleteExamResults,
  canDeleteStudent,
  canEditExamResults,
  canEditTuitionTerm,
  canExportTuition,
  canManageSessionTemplates,
  canManageStudentAccount,
  canManageStudentAssignment,
  canManageStudentCourses,
  canManageTuitionAdmin,
  canRecordTuitionPayment,
  canReverseTuitionPayment,
  canStandardizeExams,
  canToggleStudentStatus,
  canUploadExamFiles,
  canViewStudentCourses,
  canViewTuitionAuditLog,
  canViewTuitionSuggestions,
} from './permissions';

test('RBAC matrix: Tuition permissions (admin vs internal_manager vs supporter vs teacher)', () => {
  // internal_manager has full operational tuition control (view, payment, export, bulk create, edit, cancel, reverse)
  assert.equal(canAccessTuition('internal_manager'), true);
  assert.equal(canRecordTuitionPayment('internal_manager'), true);
  assert.equal(canExportTuition('internal_manager'), true);
  assert.equal(canManageTuitionAdmin('internal_manager'), true);
  assert.equal(canReverseTuitionPayment('internal_manager'), true);
  assert.equal(canEditTuitionTerm('internal_manager'), true);
  assert.equal(canCancelTuitionTerm('internal_manager'), true);
  assert.equal(canBulkCreateTuitionTerms('internal_manager'), true);
  assert.equal(canViewTuitionSuggestions('internal_manager'), true);

  // Tuition audit log remains strictly admin-only
  assert.equal(canViewTuitionAuditLog('internal_manager'), false);

  // Admin has all tuition permissions including audit log
  assert.equal(canAccessTuition('admin'), true);
  assert.equal(canManageTuitionAdmin('admin'), true);
  assert.equal(canReverseTuitionPayment('admin'), true);
  assert.equal(canEditTuitionTerm('admin'), true);
  assert.equal(canCancelTuitionTerm('admin'), true);
  assert.equal(canBulkCreateTuitionTerms('admin'), true);
  assert.equal(canViewTuitionSuggestions('admin'), true);
  assert.equal(canViewTuitionAuditLog('admin'), true);

  // Supporters have read/payment/export tuition access, but no elevated mutations.
  assert.equal(canAccessTuition('supporter'), true);
  assert.equal(canViewTuitionSuggestions('supporter'), false);
  assert.equal(canRecordTuitionPayment('supporter'), true);
  assert.equal(canExportTuition('supporter'), true);
  assert.equal(canManageTuitionAdmin('supporter'), false);
  assert.equal(canViewTuitionAuditLog('supporter'), false);

  // Teacher & student have no tuition access
  assert.equal(canAccessTuition('teacher'), false);
  assert.equal(canAccessTuition('student'), false);
  assert.equal(canAccessTuition(null), false);
});

test('RBAC matrix: Students & Courses permissions', () => {
  // internal_manager: create, edit, active/inactive, delete, full courses management (account create/reset remain admin-only)
  assert.equal(canCreateOrEditStudent('internal_manager'), true);
  assert.equal(canToggleStudentStatus('internal_manager'), true);
  assert.equal(canDeleteStudent('internal_manager'), true);
  assert.equal(canManageStudentAccount('internal_manager'), false);
  assert.equal(canViewStudentCourses('internal_manager'), true);
  assert.equal(canManageStudentCourses('internal_manager'), true);

  // Supporter assignment remains hidden for internal_manager
  assert.equal(canManageStudentAssignment('internal_manager'), false);

  // Admin has full student, course & assignment permissions
  assert.equal(canCreateOrEditStudent('admin'), true);
  assert.equal(canToggleStudentStatus('admin'), true);
  assert.equal(canDeleteStudent('admin'), true);
  assert.equal(canManageStudentAccount('admin'), true);
  assert.equal(canViewStudentCourses('admin'), true);
  assert.equal(canManageStudentCourses('admin'), true);
  assert.equal(canManageStudentAssignment('admin'), true);

  // Supporter retains assignment and course management
  assert.equal(canManageStudentCourses('supporter'), true);
  assert.equal(canManageStudentAssignment('supporter'), true);
  assert.equal(canDeleteStudent('supporter'), false);
  assert.equal(canManageStudentAccount('supporter'), false);
});

test('RBAC matrix: Exams, Exam Files & Session Templates permissions', () => {
  // internal_manager can enter/edit scores, standardize, delete whole exams, upload & delete exam files, and manage session templates
  assert.equal(canEditExamResults('internal_manager'), true);
  assert.equal(canStandardizeExams('internal_manager'), true);
  assert.equal(canDeleteExamResults('internal_manager'), true);
  assert.equal(canUploadExamFiles('internal_manager'), true);
  assert.equal(canDeleteExamFiles('internal_manager'), true);
  assert.equal(canManageSessionTemplates('internal_manager'), true);

  // Admin has full exam, file & template permissions
  assert.equal(canEditExamResults('admin'), true);
  assert.equal(canStandardizeExams('admin'), true);
  assert.equal(canDeleteExamResults('admin'), true);
  assert.equal(canUploadExamFiles('admin'), true);
  assert.equal(canDeleteExamFiles('admin'), true);
  assert.equal(canManageSessionTemplates('admin'), true);

  // Supporter owns the exam workflow, but does not manage remedial session templates.
  assert.equal(canEditExamResults('supporter'), true);
  assert.equal(canStandardizeExams('supporter'), true);
  assert.equal(canDeleteExamResults('supporter'), true);
  assert.equal(canUploadExamFiles('supporter'), true);
  assert.equal(canDeleteExamFiles('supporter'), true);
  assert.equal(canManageSessionTemplates('supporter'), false);

  // Teacher can edit exam scores, not standardize, delete whole exams, delete files, or manage session templates
  assert.equal(canEditExamResults('teacher'), true);
  assert.equal(canStandardizeExams('teacher'), false);
  assert.equal(canDeleteExamResults('teacher'), false);
  assert.equal(canDeleteExamFiles('teacher'), false);
  assert.equal(canManageSessionTemplates('teacher'), false);
});

test('Architecture invariants: zero localStorage token access in feature-* packages and adapters', () => {
  const repoRoot = path.resolve(import.meta.dirname, '../../..');
  const dirsToCheck = [
    'packages/feature-core/src',
    'packages/feature-tuition/src',
    'packages/feature-students/src',
    'packages/feature-exams/src',
    'packages/feature-appointments/src',
  ];

  const adapterFiles: string[] = [
    path.join(repoRoot, 'packages/feature-core/src/api-adapter.tsx'),
    path.join(repoRoot, 'apps/admin/src/lib/feature-api-adapter.ts'),
    path.join(repoRoot, 'apps/internal-manager/src/lib/feature-api-adapter.ts'),
  ];

  const featureFiles: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        featureFiles.push(full);
      }
    }
  }

  for (const rel of dirsToCheck) walk(path.join(repoRoot, rel));

  // Adapters must have ZERO localStorage calls of any kind
  for (const file of adapterFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const withoutComments = content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.equal(
      /\blocalStorage\b/.test(withoutComments),
      false,
      `Found forbidden localStorage reference in adapter ${path.relative(repoRoot, file)}`
    );
  }

  // Feature packages must NEVER read/write auth tokens (famo_jwt, jwt, bearer, auth_token)
  for (const file of featureFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const withoutComments = content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.equal(
      /famo_jwt|Authorization|Bearer\s|localStorage\.[a-zA-Z]+\([^)]*(token|jwt|auth)/i.test(
        withoutComments
      ),
      false,
      `Found forbidden auth token access in ${path.relative(repoRoot, file)}`
    );
  }
});

test('Architecture invariant: @famo/feature-appointments contains ZERO remedial/tutoring/attendance code', () => {
  const repoRoot = path.resolve(import.meta.dirname, '../../..');
  const apptsDir = path.join(repoRoot, 'packages/feature-appointments/src');
  const walkFiles: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) walkFiles.push(full);
    }
  }
  walk(apptsDir);

  for (const file of walkFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /\b(remedial|tutoring|attendance)\b/i.test(content),
      false,
      `Found forbidden remedial/tutoring/attendance token in ${path.relative(repoRoot, file)}`
    );
  }
});

test('Print & Tailwind source stylesheets: shared feature sources and print rules imported by both panels', () => {
  const repoRoot = path.resolve(import.meta.dirname, '../../..');
  const examsPrintCss = fs.readFileSync(
    path.join(repoRoot, 'packages/feature-exams/src/styles/print.css'),
    'utf8'
  );
  const tuitionPrintCss = fs.readFileSync(
    path.join(repoRoot, 'packages/feature-tuition/src/styles/print.css'),
    'utf8'
  );
  const featureSourcesCss = fs.readFileSync(
    path.join(repoRoot, 'packages/feature-core/src/styles/sources.css'),
    'utf8'
  );
  const adminCss = fs.readFileSync(path.join(repoRoot, 'apps/admin/src/index.css'), 'utf8');
  const managerCss = fs.readFileSync(
    path.join(repoRoot, 'apps/internal-manager/src/index.css'),
    'utf8'
  );
  const uiPrintCss = fs.readFileSync(
    path.join(repoRoot, 'packages/ui/src/styles/print.css'),
    'utf8'
  );

  assert.match(examsPrintCss, /#printable-report-card/);
  assert.match(examsPrintCss, /#printable-weekly-ranking/);
  assert.match(examsPrintCss, /@media print/);

  assert.match(tuitionPrintCss, /#printable-tuition-sheet/);
  assert.match(tuitionPrintCss, /@page tuition-portrait/);
  assert.match(tuitionPrintCss, /@page tuition-landscape/);
  assert.match(tuitionPrintCss, /@media print/);

  // Shared @source covers all 5 feature packages
  assert.match(featureSourcesCss, /feature-students\/src/);
  assert.match(featureSourcesCss, /feature-tuition\/src/);
  assert.match(featureSourcesCss, /feature-exams\/src/);
  assert.match(featureSourcesCss, /feature-appointments\/src/);

  // Both apps import shared feature @source and both feature print CSS files
  assert.match(adminCss, /packages\/feature-core\/src\/styles\/sources\.css/);
  assert.match(managerCss, /packages\/feature-core\/src\/styles\/sources\.css/);
  assert.match(adminCss, /packages\/feature-exams\/src\/styles\/print\.css/);
  assert.match(adminCss, /packages\/feature-tuition\/src\/styles\/print\.css/);
  assert.match(managerCss, /packages\/feature-exams\/src\/styles\/print\.css/);
  assert.match(managerCss, /packages\/feature-tuition\/src\/styles\/print\.css/);

  // Generic print CSS in @famo/ui stays free of #printable-* rules
  assert.doesNotMatch(uiPrintCss, /#printable-report-card\s*\{/);
  assert.doesNotMatch(uiPrintCss, /#printable-tuition-sheet\s*\{/);
});
