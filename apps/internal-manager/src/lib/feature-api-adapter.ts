import {
  buildStudentExamTrend,
  safeNumber,
  safeTrim,
  type ApiEnvelope,
  type AppointmentRecord,
  type AppointmentSmsLogItem,
  type AppointmentSmsPreviewData,
  type AppointmentSmsSendData,
  type AppointmentSmsSendResultItem,
  type AssignmentHistoryEntry,
  type Course,
  type CurriculumNode,
  type ExamComment,
  type ExamDateSummary,
  type ExamDetailsResponse,
  type ExamFile,
  type ExamListItem,
  type ExamSession,
  type ExamShareLinkItem,
  type ExamShareLinkResponse,
  type ExamStudentSummary,
  type FeatureApiAdapter,
  type LernitoShelf,
  type ParentContactRecord,
  type PublicSharedExamResult,
  type Student,
  type Subscription,
  type SupportAssignment,
  type Supporter,
  type TuitionAuditLogItem,
  type TuitionBulkCreateResult,
  type TuitionPayment,
  type TuitionPaymentReceipt,
  type TuitionStudentStatement,
  type TuitionSummary,
  type TuitionTerm,
  type TuitionTermDetails,
  type TuitionTermSuggestion,
} from '@famo/feature-core';
import {
  normalizeCurriculumNode,
  normalizeExamSession,
  normalizeLernitoShelf,
} from '@famo/feature-exams';
import {
  normalizeTuitionAuditLogItem,
  normalizeTuitionBulkResult,
  normalizeTuitionPayment,
  normalizeTuitionReceipt,
  normalizeTuitionStatement,
  normalizeTuitionSuggestion,
  normalizeTuitionSummary,
  normalizeTuitionTerm,
  normalizeTuitionTermDetails,
} from '@famo/feature-tuition';
import type { ApiResult, Pagination } from '@famo/api-client';
import { APP_CONFIG, apiClient } from '../auth';

type ExtendedPagination = Pagination & {
  has_more?: boolean;
  has_next?: boolean;
  has_prev?: boolean;
};

function toEnvelope<T>(res: ApiResult<unknown>, data: T): ApiEnvelope<T> {
  const p = res.pagination as ExtendedPagination | null | undefined;
  if (!p) {
    return { success: true, data, pagination: undefined };
  }
  const hasTotal = typeof p.total === 'number' && Number.isFinite(p.total);
  const hasTotalPages = typeof p.total_pages === 'number' && Number.isFinite(p.total_pages);
  return {
    success: true,
    data,
    pagination: {
      page: safeNumber(p.page, 1),
      per_page: safeNumber(p.per_page, 20),
      ...(hasTotal ? { total: p.total } : {}),
      ...(hasTotalPages ? { total_pages: p.total_pages } : {}),
      ...(typeof p.has_more === 'boolean' ? { has_more: p.has_more } : {}),
      ...(typeof p.has_next === 'boolean' ? { has_next: p.has_next } : {}),
      ...(typeof p.has_prev === 'boolean' ? { has_prev: p.has_prev } : {}),
    },
  };
}

// Shared TTL + in-flight dedup cache for the full student dropdown roster across tabs.
const STUDENTS_LIST_CACHE_TTL_MS = 5 * 60 * 1000;
let studentsListCache: { envelope: ApiEnvelope<Student[]>; fetchedAt: number } | null = null;
let studentsListInFlight: Promise<ApiEnvelope<Student[]>> | null = null;

function invalidateStudentsListCache(): void {
  studentsListCache = null;
  studentsListInFlight = null;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function extractArray<T>(raw: unknown, ...keys: string[]): T[] {
  if (Array.isArray(raw)) return raw as T[];
  const rec = asRecord(raw);
  for (const key of keys) {
    if (Array.isArray(rec[key])) return rec[key] as T[];
  }
  return [];
}

function normalizeFieldName(field?: string): string {
  const f = safeTrim(field);
  if (f === 'ریاضی فیزیک') return 'ریاضی';
  if (f === 'علوم تجربی') return 'تجربی';
  if (f === 'ادبیات و علوم انسانی' || f === 'علوم انسانی') return 'انسانی';
  return f;
}

/**
 * Cookie-only `FeatureApiAdapter` for `apps/internal-manager`, backed exclusively
 * by `@famo/api-client` (`credentials: 'include'`, `X-Auth-Mode: cookie`).
 * Zero `localStorage` token reads or writes.
 */
export const managerFeatureApiAdapter: FeatureApiAdapter = {
  // ── Students & Courses ────────────────────────────────────────────────────
  async getStudents(params, signal) {
    const perPage = Math.max(1, safeNumber(params.perPage, 20));
    const res = await apiClient.students.list(
      {
        page: Math.max(1, safeNumber(params.page, 1)),
        per_page: perPage,
        search: safeTrim(params.search) || undefined,
        field: normalizeFieldName(params.field) || undefined,
        grade: params.grade ? safeNumber(params.grade) : undefined,
        status: params.status || undefined,
        sort: safeTrim(params.sort) || undefined,
        order: params.order || undefined,
      } as never,
      { signal }
    );
    return toEnvelope(res, extractArray<Student>(res.data, 'students', 'items'));
  },

  async getStudentsList() {
    if (
      studentsListCache &&
      Date.now() - studentsListCache.fetchedAt <= STUDENTS_LIST_CACHE_TTL_MS
    ) {
      return studentsListCache.envelope;
    }
    if (studentsListInFlight) {
      return studentsListInFlight;
    }
    studentsListInFlight = apiClient.students
      .listAll()
      .then((res) => {
        const envelope = toEnvelope(res, extractArray<Student>(res.data, 'students', 'items'));
        studentsListCache = { envelope, fetchedAt: Date.now() };
        return envelope;
      })
      .finally(() => {
        studentsListInFlight = null;
      });
    return studentsListInFlight;
  },

  async addStudent(payload) {
    const res = await apiClient.students.create({
      name: payload.name,
      phone: String(payload.phone),
      national_id: String(payload.nationalId),
      grade: Number(payload.grade),
      field: normalizeFieldName(payload.field),
      ...(payload.major_id ? { major_id: payload.major_id } : {}),
      ...(payload.supporter_id !== undefined ? { supporter_id: payload.supporter_id } : {}),
    } as never);
    invalidateStudentsListCache();
    return toEnvelope(res, res.data as unknown as Student);
  },

  async updateStudent(id, payload) {
    const res = await apiClient.students.update(id, {
      name: payload.name,
      phone: String(payload.phone),
      national_id: String(payload.nationalId),
      grade: Number(payload.grade),
      field: normalizeFieldName(payload.field),
      ...(payload.major_id ? { major_id: payload.major_id } : {}),
      ...(payload.supporter_id !== undefined ? { supporter_id: payload.supporter_id } : {}),
    } as never);
    invalidateStudentsListCache();
    return toEnvelope(res, res.data as unknown as Student);
  },

  async deleteStudent(id) {
    const res = await apiClient.students.delete(id);
    invalidateStudentsListCache();
    return toEnvelope(res, null);
  },

  async toggleStudentStatus(id) {
    const res = await apiClient.students.toggleStatus(id);
    invalidateStudentsListCache();
    return toEnvelope(res, res.data as unknown as { id: number; status: number });
  },

  async createStudentAccount(id) {
    const res = await apiClient.students.createAccount(id);
    return toEnvelope(res, res.data as unknown as { username: string; password: string });
  },

  async resetStudentPassword(id, payload) {
    const trimmedPassword = payload?.password?.trim();
    const res = await apiClient.students.resetPassword(
      id,
      trimmedPassword ? { password: trimmedPassword } : undefined
    );
    return toEnvelope(
      res,
      res.data as unknown as {
        id?: number;
        name?: string;
        phone?: string;
        username?: string | null;
        temporary_password?: string;
        new_password?: string;
        password?: string;
      }
    );
  },

  async getCourses() {
    const res = await apiClient.courses.list({ per_page: 100 } as never);
    return toEnvelope(res, extractArray<Course>(res.data, 'courses', 'items'));
  },

  async getStudentSubscriptions(studentId, onlyActive) {
    const res = await apiClient.students.subscriptions(
      studentId,
      onlyActive ? ({ active: 'true' } as never) : undefined
    );
    return toEnvelope(res, extractArray<Subscription>(res.data, 'subscriptions', 'items'));
  },

  async createSubscription(payload) {
    const res = await apiClient.subscriptions.create(payload as never);
    return toEnvelope(res, res.data as unknown as Subscription);
  },

  async updateSubscription(id, payload) {
    const res = await apiClient.subscriptions.update(id, payload as never);
    return toEnvelope(res, res.data as unknown as Subscription);
  },

  async updateSubscriptionStatus(id, payload) {
    const res = await apiClient.subscriptions.updateStatus(id, payload as never);
    return toEnvelope(res, res.data as unknown as Subscription);
  },

  async deleteSubscription(id) {
    const res = await apiClient.subscriptions.delete(id);
    return toEnvelope(res, null);
  },

  async getSupporters() {
    const res = await apiClient.supporters.list({ per_page: 100 } as never);
    return toEnvelope(res, extractArray<Supporter>(res.data, 'supporters', 'items'));
  },

  async assignStudentToSupporter(payload) {
    const res = await apiClient.assignments.assign(payload as never);
    return toEnvelope(res, res.data as unknown as SupportAssignment);
  },

  async unassignStudentSupporter(studentId) {
    const res = await apiClient.assignments.unassign(studentId);
    return toEnvelope(res, res.data as unknown as SupportAssignment);
  },

  async getStudentAssignmentHistory(studentId) {
    const res = await apiClient.assignments.history(studentId);
    return toEnvelope(res, extractArray<AssignmentHistoryEntry>(res.data, 'history', 'items'));
  },

  // ── Tuition ───────────────────────────────────────────────────────────────
  async getTuitionTermSuggestions(params = {}, signal) {
    const res = await apiClient.tuition.termSuggestions(params as never, { signal });
    const rawList = extractArray<Record<string, unknown>>(res.data, 'suggestions', 'items');
    return toEnvelope<TuitionTermSuggestion[]>(
      res,
      rawList.map((item) => normalizeTuitionSuggestion(item))
    );
  },

  async bulkCreateTuitionTerms(items) {
    const res = await apiClient.tuition.createTermsBulk({ items } as never);
    return toEnvelope<TuitionBulkCreateResult>(
      res,
      normalizeTuitionBulkResult(asRecord(res.data))
    );
  },

  async getTuitionTerms(params = {}, signal) {
    const res = await apiClient.tuition.listTerms(params as never, { signal });
    const rawList = extractArray<Record<string, unknown>>(res.data, 'terms', 'items');
    return toEnvelope<TuitionTerm[]>(
      res,
      rawList.map((item) => normalizeTuitionTerm(item))
    );
  },

  async getTuitionSummary(params = {}, signal) {
    const res = await apiClient.tuition.summary(params as never, { signal });
    return toEnvelope<TuitionSummary>(res, normalizeTuitionSummary(asRecord(res.data)));
  },

  async getTuitionTermDetails(id, signal) {
    const res = await apiClient.tuition.getTerm(id, { signal });
    return toEnvelope<TuitionTermDetails>(res, normalizeTuitionTermDetails(asRecord(res.data)));
  },

  async updateTuitionTerm(id, payload) {
    const res = await apiClient.tuition.updateTerm(id, payload as never);
    return toEnvelope<TuitionTerm>(res, normalizeTuitionTerm(asRecord(res.data)));
  },

  async recordTuitionPayment(termId, payload) {
    const res = await apiClient.tuition.recordPayment(termId, payload as never);
    return toEnvelope<TuitionPayment>(res, normalizeTuitionPayment(asRecord(res.data)));
  },

  async reverseTuitionPayment(paymentId, payload) {
    const res = await apiClient.tuition.reversePayment(paymentId, payload as never);
    return toEnvelope<TuitionPayment>(res, normalizeTuitionPayment(asRecord(res.data)));
  },

  async getStudentTuitionStatement(studentId, signal) {
    const res = await apiClient.tuition.studentStatement(studentId, { signal });
    return toEnvelope<TuitionStudentStatement>(
      res,
      normalizeTuitionStatement(asRecord(res.data))
    );
  },

  async getTuitionAuditLog(params = {}, signal) {
    const res = await apiClient.tuition.auditLog(params as never, { signal });
    const rawList = extractArray<Record<string, unknown>>(res.data, 'items', 'logs');
    return toEnvelope<TuitionAuditLogItem[]>(
      res,
      rawList.map((item) => normalizeTuitionAuditLogItem(item))
    );
  },

  async exportTuitionTerms(format, filters = {}) {
    const res = await apiClient.tuition.exportFile({ ...filters, format } as never);
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    return {
      blob: res.data,
      filename: `tuition-terms.${ext}`,
    };
  },

  async getTuitionPaymentReceipt(paymentId, fallbackTerm, fallbackPayment) {
    const res = await apiClient.tuition.paymentReceipt(paymentId);
    return toEnvelope<TuitionPaymentReceipt>(
      res,
      normalizeTuitionReceipt(asRecord(res.data), fallbackTerm, fallbackPayment)
    );
  },

  // ── Exams & Exam Files ────────────────────────────────────────────────────
  async getExamDates(monthFilter) {
    const res = await apiClient.exams.dates({
      per_page: 100,
      ...(monthFilter ? { month: monthFilter } : {}),
    } as never);
    const dates = extractArray<ExamDateSummary>(res.data, 'dates', 'items');
    return toEnvelope(res, { dates });
  },

  async getExamStudents(examDate, params = {}, signal) {
    const rawParams = params as Record<string, unknown>;
    const res = await apiClient.exams.students(
      {
        exam_date: examDate,
        page: params.page ?? 1,
        per_page: params.per_page ?? 50,
        search: safeTrim(rawParams.search as string | undefined) || undefined,
        field: normalizeFieldName(rawParams.field as string | undefined) || undefined,
        grade: rawParams.grade ? safeNumber(rawParams.grade) : undefined,
        sort: safeTrim(params.sort) || undefined,
        order: params.order || undefined,
      } as never,
      { signal }
    );
    const students = extractArray<ExamStudentSummary>(res.data, 'students', 'items');
    return toEnvelope(res, { students });
  },

  async getExamDetails(examDate, studentId, examSessionId) {
    const res = await apiClient.exams.details({
      exam_date: examDate,
      student_id: studentId,
      ...(examSessionId ? { exam_session_id: examSessionId } : {}),
    } as never);
    return toEnvelope(res, res.data as unknown as ExamDetailsResponse);
  },

  async getExamsList(params = {}, signal) {
    const rawParams = params as Record<string, unknown>;
    const res = await apiClient.exams.list(
      {
        ...rawParams,
        page: params.page ?? 1,
        per_page: params.per_page ?? 100,
      } as never,
      { signal }
    );
    const exams = extractArray<ExamListItem>(res.data, 'exams', 'items');
    return toEnvelope(res, { exams });
  },

  async getExamsForDateRange(dateFrom, dateTo, signal) {
    const firstRes = await this.getExamsList(
      { date_from: dateFrom, date_to: dateTo, page: 1, per_page: 100 },
      signal
    );
    const collected: ExamListItem[] = [...(firstRes.data?.exams || [])];
    const totalPages = Math.min(10, Math.max(1, safeNumber(firstRes.pagination?.total_pages, 1)));
    if (totalPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, i) =>
          this.getExamsList(
            { date_from: dateFrom, date_to: dateTo, page: i + 2, per_page: 100 },
            signal
          )
        )
      );
      for (const res of rest) {
        collected.push(...(res.data?.exams || []));
      }
    }
    return collected;
  },

  async updateExamResult(id, payload) {
    const res = await apiClient.exams.update(id, payload as never);
    const rec = asRecord(res.data);
    const exam = (rec.exam ?? res.data) as ExamListItem;
    return toEnvelope(res, { exam });
  },

  async deleteExam(params) {
    const res = await apiClient.exams.delete({
      student_id: params.student_id,
      exam_date: params.exam_date,
    });
    const rec = asRecord(res.data);
    return toEnvelope(res, {
      deleted: safeNumber(rec.deleted, 0),
      student_id: safeNumber(rec.student_id, params.student_id),
      exam_date: safeTrim(rec.exam_date as string | undefined) || params.exam_date,
    });
  },

  async upsertExamComment(payload) {
    const res = await apiClient.exams.upsertComment(payload as never);
    const rec = asRecord(res.data);
    const comment = (rec.comment ?? res.data) as ExamComment;
    const comments = Array.isArray(rec.comments) ? (rec.comments as ExamComment[]) : undefined;
    return toEnvelope(res, { comment, comments });
  },

  async getExamShareLinks(params = {}) {
    const res = await apiClient.exams.listShareLinks(params as never);
    const links = extractArray<ExamShareLinkItem>(res.data, 'links', 'items');
    return toEnvelope(res, { links });
  },

  async createExamShareLink(payload) {
    const res = await apiClient.exams.createShareLink(payload as never);
    return toEnvelope(res, res.data as unknown as ExamShareLinkResponse);
  },

  async sendExamShareLinkSms(payload) {
    const res = await apiClient.exams.sendShareLinkSms({
      ...payload,
      send_sms: true,
    } as never);
    return toEnvelope(res, res.data as unknown as ExamShareLinkResponse);
  },

  async revokeExamShareLink(id) {
    const res = await apiClient.exams.revokeShareLink(id);
    return toEnvelope(res, null);
  },

  async getPublicSharedExamResult(token) {
    const res = await apiClient.request<PublicSharedExamResult>({
      method: 'GET',
      path: `/api/v1/public/exam-results/${encodeURIComponent(safeTrim(token))}`,
    });
    return toEnvelope(res, res.data);
  },

  async getStudentExamTrend(studentId, currentExamDate, currentDetails) {
    const res = await this.getExamsList({ student_id: studentId, per_page: 200 });
    return buildStudentExamTrend(res.data?.exams || [], {
      currentExamDate: currentExamDate ?? null,
      currentDetails: currentDetails ?? null,
    });
  },

  async submitExamEntry(payload) {
    const res = await apiClient.exams.save(payload as never);
    return toEnvelope(res, asRecord(res.data));
  },

  async getLernitoShelves(params = {}, signal) {
    const res = await apiClient.admin.lernitoShelves(params as never, { signal });
    const rawList = extractArray<Record<string, unknown>>(res.data, 'shelves', 'items');
    return toEnvelope(res, {
      shelves: rawList.map((item) => normalizeLernitoShelf(item)) as LernitoShelf[],
    });
  },

  async getLernitoAccounts() {
    const res = await apiClient.request<{ accounts: Array<{ id: string; label: string }>; default_account: string | null }>({
      method: 'GET',
      path: '/api/v1/admin/lernito/accounts',
    });
    return toEnvelope(res, res.data);
  },

  async triggerLernitoSync(body) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/admin/lernito/sync',
      body: (body || {}) as never,
    });
    return toEnvelope(res, asRecord(res.data));
  },

  async getLernitoSyncStatus() {
    const res = await apiClient.request<import('@famo/feature-core').LernitoSyncStatus>({
      method: 'GET',
      path: '/api/v1/admin/lernito/sync/status',
    });
    return toEnvelope(res, res.data);
  },

  async getLernitoShelfContent(shelfId, signal) {
    const res = await apiClient.request<import('@famo/feature-core').LernitoShelfContent>({
      method: 'GET',
      path: `/api/v1/admin/lernito/shelves/${encodeURIComponent(String(shelfId))}/content`,
      signal,
    });
    return toEnvelope(res, res.data);
  },

  async refreshLernitoShelfContent(shelfId) {
    const res = await apiClient.request<import('@famo/feature-core').LernitoShelfContent>({
      method: 'POST',
      path: `/api/v1/admin/lernito/shelves/${encodeURIComponent(String(shelfId))}/content/refresh`,
    });
    return toEnvelope(res, res.data);
  },

  async updateLernitoShelfDisplayName(shelfId, displayName) {
    const res = await apiClient.request<{ shelf_id: number; display_name: string | null; name: string; original_name?: string }>({
      method: 'PATCH',
      path: `/api/v1/admin/lernito/shelves/${encodeURIComponent(String(shelfId))}/display-name`,
      body: { display_name: displayName } as never,
    });
    return toEnvelope(res, res.data);
  },

  async assignLernitoShelfStudents(shelfId, payload) {
    const res = await apiClient.request<{
      shelf_id: number;
      name: string;
      original_name?: string;
      display_name: string | null;
      assigned_students: Array<{ id: number; name: string; grade: number | null; field: string | null }>;
    }>({
      method: 'POST',
      path: `/api/v1/admin/lernito/shelves/${encodeURIComponent(String(shelfId))}/assign-students`,
      body: payload as never,
    });
    return toEnvelope(res, res.data);
  },

  async generateLernitoShelfPdfs(payload) {
    const res = await apiClient.request<import('@famo/feature-core').LernitoPrintResponse>({
      method: 'POST',
      path: '/api/v1/admin/lernito/shelves/pdf',
      body: payload as never,
    });
    return toEnvelope(res, res.data);
  },

  async generateLernitoShelfLinks(payload) {
    const res = await apiClient.request<import('@famo/feature-core').LernitoLinkResponse>({
      method: 'POST',
      path: '/api/v1/admin/lernito/shelves/links',
      body: payload as never,
    });
    return toEnvelope(res, res.data);
  },

  async listLernitoGeneratedPdfs(params = {}) {
    const query = new URLSearchParams();
    if (params.shelf_id) query.set('shelf_id', String(params.shelf_id));
    if (params.kind) query.set('kind', params.kind);
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const qs = query.toString();
    const res = await apiClient.request<{ pdfs: import('@famo/feature-core').LernitoGeneratedPdf[] }>({
      method: 'GET',
      path: `/api/v1/admin/lernito/pdfs${qs ? `?${qs}` : ''}`,
    });
    return toEnvelope(res, { pdfs: Array.isArray(res.data?.pdfs) ? res.data.pdfs : [] });
  },

  getLernitoPdfDownloadUrl(artifactId) {
    return `${APP_CONFIG.apiBase}/admin/lernito/pdfs/${encodeURIComponent(artifactId)}/download`;
  },

  async getLernitoLogo() {
    const res = await apiClient.request<import('@famo/feature-core').LernitoLogoInfo>({
      method: 'GET',
      path: '/api/v1/admin/lernito/logo',
    });
    return toEnvelope(res, res.data);
  },

  async saveLernitoLogo(dataUri) {
    const res = await apiClient.request<import('@famo/feature-core').LernitoLogoInfo>({
      method: 'POST',
      path: '/api/v1/admin/lernito/logo',
      body: { data_uri: dataUri } as never,
    });
    return toEnvelope(res, res.data);
  },

  async deleteLernitoLogo() {
    const res = await apiClient.request<import('@famo/feature-core').LernitoLogoInfo>({
      method: 'DELETE',
      path: '/api/v1/admin/lernito/logo',
    });
    return toEnvelope(res, res.data);
  },

  async getUnlinkedLernitoArtifacts() {
    const res = await apiClient.request<import('@famo/feature-core').UnlinkedShelfPdfReport>({
      method: 'GET',
      path: '/api/v1/admin/lernito/artifacts/unlinked',
    });
    return toEnvelope(res, res.data);
  },

  async attachLegacyLernitoArtifact(payload) {
    const res = await apiClient.request<{ artifact_id: string; shelf_id: number; file_name: string; download_url: string }>({
      method: 'POST',
      path: '/api/v1/admin/lernito/artifacts/attach',
      body: payload as never,
    });
    return toEnvelope(res, res.data);
  },

  async assignStudentShelf(studentId, shelfId, notes) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/students/${encodeURIComponent(String(studentId))}/shelves`,
      body: { shelf_id: Number(shelfId), ...(notes ? { notes } : {}) },
    });
    return toEnvelope(res, asRecord(res.data));
  },

  async unassignStudentShelf(studentId, shelfId) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'DELETE',
      path: `/api/v1/students/${encodeURIComponent(String(studentId))}/shelves/${encodeURIComponent(String(shelfId))}`,
    });
    return toEnvelope(res, asRecord(res.data));
  },

  async getExamSessions(params = {}, signal) {
    const res = await apiClient.examSessions.list(params as never, { signal });
    const rawList = extractArray<Record<string, unknown>>(res.data, 'sessions', 'items');
    return toEnvelope(res, {
      sessions: rawList.map((item) => normalizeExamSession(item) as ExamSession),
    });
  },

  async createExamSession(payload) {
    const res = await apiClient.examSessions.create(payload as never);
    return toEnvelope(res, normalizeExamSession(asRecord(res.data)) as ExamSession);
  },

  async getExamSession(id) {
    const res = await apiClient.examSessions.get(id);
    return toEnvelope(res, normalizeExamSession(asRecord(res.data)) as ExamSession);
  },

  async getExamAnswerSheetPreview(sessionId, signal) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/exam-sessions/${encodeURIComponent(String(sessionId))}/answer-sheet`,
      signal,
    });
    return toEnvelope(res, asRecord(res.data) as never);
  },

  async saveExamAnswerSheet(sessionId, payload, signal) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'PUT',
      path: `/api/v1/exam-sessions/${encodeURIComponent(String(sessionId))}/answer-sheet`,
      body: payload as never,
      signal,
    });
    return toEnvelope(res, asRecord(res.data) as never);
  },

  async applyExamAnswerSheet(sessionId, payload, signal) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-sessions/${encodeURIComponent(String(sessionId))}/answer-sheet/apply`,
      body: payload as never,
      signal,
    });
    return toEnvelope(res, asRecord(res.data) as never);
  },

  async updateExamSessionTopics(id, topics) {
    const res = await apiClient.examSessions.updateTopics(id, { topics } as never);
    return toEnvelope(res, normalizeExamSession(asRecord(res.data)) as ExamSession);
  },

  async recalculateExamSessionTopics(id) {
    const res = await apiClient.examSessions.recalculate(id);
    return toEnvelope(res, normalizeExamSession(asRecord(res.data)) as ExamSession);
  },

  async autocompleteCurriculum(params = {}, signal) {
    const res = await apiClient.curriculum.autocomplete(params as never, { signal });
    const rawList = extractArray<Record<string, unknown>>(res.data, 'nodes', 'items');
    return toEnvelope(res, {
      nodes: rawList.map((item) => normalizeCurriculumNode(item)) as CurriculumNode[],
    });
  },

  async getCurriculumNodePath(id) {
    const res = await apiClient.curriculum.nodePath(id);
    const rawList = extractArray<Record<string, unknown>>(res.data, 'path', 'nodes', 'items');
    return toEnvelope(res, {
      path: rawList.map((item) => normalizeCurriculumNode(item)) as CurriculumNode[],
    });
  },

  async getFiles() {
    const res = await apiClient.files.list({ per_page: 100 } as never);
    return toEnvelope(res, extractArray<ExamFile>(res.data, 'files', 'items'));
  },

  async uploadFile(payload) {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('student_id', String(payload.student_id));
    formData.append('description', payload.description);
    const res = await apiClient.files.upload(formData);
    return toEnvelope(res, res.data as unknown as ExamFile);
  },

  getFileDownloadUrl(file) {
    if (file.path && file.path.startsWith('http')) {
      return file.path;
    }
    return `${APP_CONFIG.apiBase}/files/${file.id}/download`;
  },

  async deleteFile(id) {
    const res = await apiClient.files.delete(id);
    return toEnvelope(res, null);
  },

  // ── Appointments (Sheet & List ONLY) ──────────────────────────────────────
  async getAppointmentsSmsPreview(weekDate) {
    const res = await apiClient.appointments.smsPreview({ week_date: weekDate } as never);
    const rec = asRecord(res.data);
    const items = extractArray<AppointmentSmsPreviewData['items'][number]>(
      res.data,
      'items',
      'students'
    );
    return toEnvelope(res, {
      ...(rec as unknown as AppointmentSmsPreviewData),
      items,
    });
  },

  async sendAppointmentsSms(payload) {
    const res = await apiClient.appointments.smsSend(payload as never);
    const rec = asRecord(res.data);
    const items = extractArray<AppointmentSmsSendResultItem>(res.data, 'items', 'results');
    return toEnvelope(res, {
      ...(rec as unknown as AppointmentSmsSendData),
      items,
    });
  },

  async getAppointmentsSmsLog(params) {
    const query =
      typeof params === 'string'
        ? { week_date: params, per_page: 50 }
        : { ...(params || {}), per_page: params?.per_page ?? 50 };
    const res = await apiClient.appointments.smsLog(query as never);
    const items = extractArray<AppointmentSmsLogItem>(res.data, 'items', 'logs');
    return toEnvelope(res, { items });
  },

  async getAppointmentsList(params = {}, signal) {
    const res = await apiClient.appointments.list(params as never, { signal });
    return toEnvelope(res, extractArray<AppointmentRecord>(res.data, 'appointments', 'items'));
  },

  async upsertAppointment(payload) {
    const res = payload.id
      ? await apiClient.appointments.update(payload.id, payload as never)
      : await apiClient.appointments.create(payload as never);
    return toEnvelope(res, res.data as unknown as AppointmentRecord);
  },

  async deleteAppointment(id) {
    const res = await apiClient.appointments.delete(id);
    return toEnvelope(res, null);
  },

  async getParentContacts(studentId) {
    const res = await apiClient.students.listParentContacts(studentId);
    return toEnvelope(res, extractArray<ParentContactRecord>(res.data, 'contacts', 'items'));
  },

  async createParentContact(studentId, payload) {
    const res = await apiClient.students.createParentContact(studentId, payload as never);
    return toEnvelope(res, res.data as unknown as ParentContactRecord);
  },

  async updateParentContact(studentId, contactId, payload) {
    const res = await apiClient.students.updateParentContact(studentId, contactId, payload as never);
    return toEnvelope(res, res.data as unknown as ParentContactRecord);
  },

  async deleteParentContact(studentId, contactId) {
    const res = await apiClient.students.deleteParentContact(studentId, contactId);
    return toEnvelope(res, null);
  },

  // ── Session Templates (الگوهای حضور پنجشنبه و جمعه) ───────────────────────
  async getSessionTemplates() {
    const res = await apiClient.sessionTemplates.list();
    return toEnvelope(res, res.data);
  },

  async getSessionTemplate(id) {
    const res = await apiClient.sessionTemplates.get(id);
    return toEnvelope(res, res.data);
  },

  async createSessionTemplate(payload) {
    const res = await apiClient.sessionTemplates.create(payload);
    return toEnvelope(res, res.data);
  },

  async updateSessionTemplate(id, payload) {
    const res = await apiClient.sessionTemplates.update(id, payload);
    return toEnvelope(res, res.data);
  },

  async getSessionClassrooms() {
    const res = await apiClient.tutoring.listClassrooms();
    return toEnvelope(res, res.data);
  },

  async getStandardLessons() {
    const res = await apiClient.tutoring.standardLessons();
    return toEnvelope(res, Array.isArray(res.data) ? res.data : []);
  },

  async getInstructors() {
    const res = await apiClient.instructors.list();
    return toEnvelope(res, res.data);
  },

  async createSessionClassroom(payload) {
    const res = await apiClient.tutoring.createClassroom(payload);
    return toEnvelope(res, res.data);
  },

  async updateSessionClassroom(id, payload) {
    const res = await apiClient.tutoring.updateClassroom(id, payload);
    return toEnvelope(res, res.data);
  },

  async deleteSessionClassroom(id) {
    const res = await apiClient.tutoring.deleteClassroom(id);
    return toEnvelope(res, res.data);
  },

  // Online Exams (آزمون آنلاین)
  async listOnlineExams() {
    const res = await apiClient.request<{ exams: never[] }>({
      method: 'GET',
      path: '/api/v1/online-exams',
    });
    return toEnvelope(res, res.data as never);
  },

  async getOnlineExam(id) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/online-exams/${encodeURIComponent(String(id))}`,
    });
    return toEnvelope(res, res.data as never);
  },

  async createOnlineExam(payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/online-exams',
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async toggleOnlineExamRelease(id, answersReleased) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'PATCH',
      path: `/api/v1/online-exams/${encodeURIComponent(String(id))}/release`,
      body: { answers_released: answersReleased },
    });
    return toEnvelope(res, res.data as never);
  },

  async deleteOnlineExam(id) {
    const res = await apiClient.request<{ deleted: boolean }>({
      method: 'DELETE',
      path: `/api/v1/online-exams/${encodeURIComponent(String(id))}`,
    });
    return toEnvelope(res, res.data);
  },

  async assignOnlineExamStudents(id, studentIds) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/online-exams/${encodeURIComponent(String(id))}/students`,
      body: { student_ids: studentIds },
    });
    return toEnvelope(res, res.data as never);
  },

  // Exam Builder (موتور ساخت آزمون)
  async getExamBuilderFacets(params, signal) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/exam-builder/facets?${qs.toString()}`,
      signal,
    });
    return toEnvelope(res, res.data as never);
  },

  async previewGeneratedExam(payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/exam-builder/preview',
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async listGeneratedExams(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.request<{ exams: never[] }>({
      method: 'GET',
      path: `/api/v1/exam-builder/exams${suffix}`,
    });
    return toEnvelope(res, res.data as never);
  },

  async getGeneratedExam(id) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}`,
    });
    return toEnvelope(res, res.data as never);
  },

  async createGeneratedExam(payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/exam-builder/exams',
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async replaceGeneratedExamQuestion(id, payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/replace-question`,
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async finalizeGeneratedExam(id, payload = {}) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/finalize`,
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async syncGeneratedExamAnswers(id) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/sync-answers`,
    });
    return toEnvelope(res, res.data as never);
  },

  async renderGeneratedExamPdf(id, payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/pdf`,
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async archiveGeneratedExam(id) {
    const res = await apiClient.request<{ archived: boolean; id: number }>({
      method: 'DELETE',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}`,
    });
    return toEnvelope(res, res.data);
  },

  // Descriptive Exam Scores (نمرات تشریحی)
  async listDescriptiveExams(params = {}, signal) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.request<never[]>({
      method: 'GET',
      path: `/api/v1/descriptive-exams${suffix}`,
      signal,
    });
    return toEnvelope(res, Array.isArray(res.data) ? res.data : []);
  },

  async listDescriptiveExamSubjects() {
    const res = await apiClient.request<{ subjects: string[] }>({
      method: 'GET',
      path: '/api/v1/descriptive-exams/subjects',
    });
    return toEnvelope(res, res.data ?? { subjects: [] });
  },

  async createDescriptiveExam(payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/descriptive-exams',
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async createDescriptiveExamsBulk(payload) {
    const res = await apiClient.request<{ created_count: number; items: never[] }>({
      method: 'POST',
      path: '/api/v1/descriptive-exams/bulk',
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async updateDescriptiveExam(id, payload) {
    const res = await apiClient.request<Record<string, unknown>>({
      method: 'PUT',
      path: `/api/v1/descriptive-exams/${encodeURIComponent(String(id))}`,
      body: payload as never,
    });
    return toEnvelope(res, res.data as never);
  },

  async deleteDescriptiveExam(id) {
    const res = await apiClient.request<{ deleted: boolean; id: number }>({
      method: 'DELETE',
      path: `/api/v1/descriptive-exams/${encodeURIComponent(String(id))}`,
    });
    return toEnvelope(res, res.data);
  },
};
