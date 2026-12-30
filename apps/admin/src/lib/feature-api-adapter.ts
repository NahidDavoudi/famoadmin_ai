import type { FeatureApiAdapter } from '@famo/feature-core';
import API from './api';
import { famoApiClient } from './api-client';

/**
 * Adapter bridging `@famo/feature-*` packages to `apps/admin`'s legacy `FamoApiClient`.
 *
 * Notice: No `localStorage` token reads or writes exist in this adapter; all
 * auth handling stays encapsulated inside the host app's existing HTTP client.
 */
export const adminFeatureApiAdapter: FeatureApiAdapter = {
  get currentActorName() {
    return API.currentActorName;
  },
  get currentActorRole() {
    return API.currentActorRole;
  },

  // Students & Courses
  getStudents: (params, signal) => API.getStudents(params, signal),
  getStudentsList: () => API.getStudentsList(),
  addStudent: (payload) => API.addStudent(payload as never),
  updateStudent: (id, payload) => API.updateStudent(id, payload as never),
  deleteStudent: (id) => API.deleteStudent(id),
  toggleStudentStatus: (id) => API.toggleStudentStatus(id),
  createStudentAccount: (id) => API.createStudentAccount(id),
  resetStudentPassword: (id, payload) => API.resetStudentPassword(id, payload),
  getCourses: () => API.getCourses(),
  getStudentSubscriptions: (studentId, onlyActive) =>
    API.getStudentSubscriptions(studentId, onlyActive),
  createSubscription: (payload) => API.createSubscription(payload),
  updateSubscription: (id, payload) => API.updateSubscription(id, payload),
  updateSubscriptionStatus: (id, payload) => API.updateSubscriptionStatus(id, payload),
  deleteSubscription: (id) => API.deleteSubscription(id),
  getSupporters: () => API.getSupporters(),
  assignStudentToSupporter: (payload) => API.assignStudentToSupporter(payload),
  unassignStudentSupporter: (studentId) => API.unassignStudentSupporter(studentId),
  getStudentAssignmentHistory: (studentId) => API.getStudentAssignmentHistory(studentId),

  // Tuition
  getTuitionTermSuggestions: (params, signal) => API.getTuitionTermSuggestions(params, signal),
  bulkCreateTuitionTerms: (items) => API.bulkCreateTuitionTerms(items),
  getTuitionTerms: (params, signal) => API.getTuitionTerms(params, signal),
  getTuitionSummary: (params, signal) => API.getTuitionSummary(params, signal),
  getTuitionTermDetails: (id, signal) => API.getTuitionTermDetails(id, signal),
  updateTuitionTerm: (id, payload) => API.updateTuitionTerm(id, payload),
  recordTuitionPayment: (termId, payload) => API.recordTuitionPayment(termId, payload),
  reverseTuitionPayment: (paymentId, payload) => API.reverseTuitionPayment(paymentId, payload),
  getStudentTuitionStatement: (studentId, signal) => API.getStudentTuitionStatement(studentId, signal),
  getTuitionAuditLog: (params, signal) => API.getTuitionAuditLog(params, signal),
  exportTuitionTerms: (format, filters) => API.exportTuitionTerms(format, filters),
  getTuitionPaymentReceipt: (paymentId, fallbackTerm, fallbackPayment) =>
    API.getTuitionPaymentReceipt(paymentId, fallbackTerm, fallbackPayment),

  // Exams & Exam Files
  getExamDates: (monthFilter) => API.getExamDates(monthFilter),
  getExamStudents: (examDate, params, signal) => API.getExamStudents(examDate, params, signal),
  getExamDetails: (examDate, studentId, examSessionId) =>
    API.getExamDetails(examDate, studentId, examSessionId),
  getExamsList: (params, signal) => API.getExamsList(params, signal),
  getExamsForDateRange: (dateFrom, dateTo, signal) =>
    API.getExamsForDateRange(dateFrom, dateTo, signal),
  updateExamResult: (id, payload) => API.updateExamResult(id, payload),
  deleteExam: (params) => API.deleteExam(params),
  upsertExamComment: (payload) => API.upsertExamComment(payload),
  getExamShareLinks: (params) => API.getExamShareLinks(params),
  createExamShareLink: (payload) => API.createExamShareLink(payload),
  sendExamShareLinkSms: (payload) => API.sendExamShareLinkSms(payload),
  revokeExamShareLink: (id) => API.revokeExamShareLink(id),
  getPublicSharedExamResult: (token) => API.getPublicSharedExamResult(token),
  getStudentExamTrend: (studentId, currentExamDate, currentDetails) =>
    API.getStudentExamTrend(studentId, currentExamDate, currentDetails),
  submitExamEntry: (payload) => API.submitExamEntry(payload),
  getLernitoShelves: (params, signal) => API.getLernitoShelves(params, signal),
  assignStudentShelf: (studentId, shelfId, notes) => API.assignStudentShelf(studentId, shelfId, notes),
  unassignStudentShelf: (studentId, shelfId) => API.unassignStudentShelf(studentId, shelfId),
  getExamSessions: (params) => API.getExamSessions(params),
  createExamSession: (payload) => API.createExamSession(payload),
  getExamSession: (id) => API.getExamSession(id),
  updateExamSessionTopics: (id, topics) => API.updateExamSessionTopics(id, topics),
  recalculateExamSessionTopics: (id) => API.recalculateExamSessionTopics(id),
  getExamAnswerSheetPreview: async (sessionId, signal) => {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/exam-sessions/${encodeURIComponent(String(sessionId))}/answer-sheet`,
      signal,
    });
    return {
      success: true,
      data: res.data as never,
      pagination: res.pagination
        ? {
            total: res.pagination.total,
            page: res.pagination.page,
            per_page: res.pagination.per_page,
            total_pages: res.pagination.total_pages,
          }
        : undefined,
    };
  },
  saveExamAnswerSheet: async (sessionId, payload, signal) => {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'PUT',
      path: `/api/v1/exam-sessions/${encodeURIComponent(String(sessionId))}/answer-sheet`,
      body: payload as never,
      signal,
    });
    return {
      success: true,
      data: res.data as never,
      pagination: res.pagination
        ? {
            total: res.pagination.total,
            page: res.pagination.page,
            per_page: res.pagination.per_page,
            total_pages: res.pagination.total_pages,
          }
        : undefined,
    };
  },
  applyExamAnswerSheet: async (sessionId, payload, signal) => {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-sessions/${encodeURIComponent(String(sessionId))}/answer-sheet/apply`,
      body: payload as never,
      signal,
    });
    return {
      success: true,
      data: res.data as never,
      pagination: res.pagination
        ? {
            total: res.pagination.total,
            page: res.pagination.page,
            per_page: res.pagination.per_page,
            total_pages: res.pagination.total_pages,
          }
        : undefined,
    };
  },
  autocompleteCurriculum: (params, signal) => API.autocompleteCurriculum(params, signal),
  getCurriculumNodePath: (id) => API.getCurriculumNodePath(id),
  getFiles: () => API.getFiles(),
  uploadFile: (payload) => API.uploadFile(payload),
  getFileDownloadUrl: (file) => API.getFileDownloadUrl(file),
  deleteFile: (id) => API.deleteFile(id),

  // Appointments (sheet & list only)
  getAppointmentsSmsPreview: (weekDate) => API.getAppointmentsSmsPreview(weekDate),
  sendAppointmentsSms: (payload) => API.sendAppointmentsSms(payload),
  getAppointmentsSmsLog: (params) => API.getAppointmentsSmsLog(params),
  getAppointmentsList: (params, signal) => API.getAppointmentsList(params, signal),
  upsertAppointment: (payload) => API.upsertAppointment(payload),
  deleteAppointment: (id) => API.deleteAppointment(id),
  getParentContacts: (studentId) => API.getParentContacts(studentId),
  createParentContact: (studentId, payload) => API.createParentContact(studentId, payload),
  updateParentContact: (studentId, contactId, payload) =>
    API.updateParentContact(studentId, contactId, payload),
  deleteParentContact: (studentId, contactId) => API.deleteParentContact(studentId, contactId),

  // Session Templates (الگوهای حضور پنجشنبه و جمعه)
  async getSessionTemplates() {
    const res = await famoApiClient.sessionTemplates.list();
    return { success: true, data: res.data };
  },
  async getSessionTemplate(id) {
    const res = await famoApiClient.sessionTemplates.get(id);
    return { success: true, data: res.data };
  },
  async createSessionTemplate(payload) {
    const res = await famoApiClient.sessionTemplates.create(payload);
    return { success: true, data: res.data };
  },
  async updateSessionTemplate(id, payload) {
    const res = await famoApiClient.sessionTemplates.update(id, payload);
    return { success: true, data: res.data };
  },
  async getSessionClassrooms() {
    const res = await famoApiClient.tutoring.listClassrooms();
    return { success: true, data: res.data };
  },
  async getStandardLessons() {
    const res = await famoApiClient.tutoring.standardLessons();
    return { success: true, data: Array.isArray(res.data) ? res.data : [] };
  },
  async getInstructors() {
    const res = await famoApiClient.instructors.list();
    return { success: true, data: res.data };
  },
  async createSessionClassroom(payload) {
    const res = await famoApiClient.tutoring.createClassroom(payload);
    return { success: true, data: res.data };
  },
  async updateSessionClassroom(id, payload) {
    const res = await famoApiClient.tutoring.updateClassroom(id, payload);
    return { success: true, data: res.data };
  },
  async deleteSessionClassroom(id) {
    const res = await famoApiClient.tutoring.deleteClassroom(id);
    return { success: true, data: res.data };
  },

  // Exam Builder (موتور ساخت آزمون)
  async getExamBuilderFacets(params, signal) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/exam-builder/facets?${qs.toString()}`,
      signal,
    });
    return { success: true, data: res.data as never };
  },

  async previewGeneratedExam(payload) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/exam-builder/preview',
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async listGeneratedExams(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await famoApiClient.request<{ exams: never[] }>({
      method: 'GET',
      path: `/api/v1/exam-builder/exams${suffix}`,
    });
    return { success: true, data: res.data as never };
  },

  async getGeneratedExam(id) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'GET',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}`,
    });
    return { success: true, data: res.data as never };
  },

  async createGeneratedExam(payload) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/exam-builder/exams',
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async replaceGeneratedExamQuestion(id, payload) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/replace-question`,
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async finalizeGeneratedExam(id, payload = {}) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/finalize`,
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async syncGeneratedExamAnswers(id) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/sync-answers`,
    });
    return { success: true, data: res.data as never };
  },

  async renderGeneratedExamPdf(id, payload) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}/pdf`,
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async archiveGeneratedExam(id) {
    const res = await famoApiClient.request<{ archived: boolean; id: number }>({
      method: 'DELETE',
      path: `/api/v1/exam-builder/exams/${encodeURIComponent(String(id))}`,
    });
    return { success: true, data: res.data };
  },

  // Descriptive Exam Scores (نمرات تشریحی)
  async listDescriptiveExams(params = {}, signal) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await famoApiClient.request<never[]>({
      method: 'GET',
      path: `/api/v1/descriptive-exams${suffix}`,
      signal,
    });
    return {
      success: true,
      data: Array.isArray(res.data) ? res.data : [],
      pagination: res.pagination ?? null,
    };
  },

  async listDescriptiveExamSubjects() {
    const res = await famoApiClient.request<{ subjects: string[] }>({
      method: 'GET',
      path: '/api/v1/descriptive-exams/subjects',
    });
    return { success: true, data: res.data ?? { subjects: [] } };
  },

  async createDescriptiveExam(payload) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'POST',
      path: '/api/v1/descriptive-exams',
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async createDescriptiveExamsBulk(payload) {
    const res = await famoApiClient.request<{ created_count: number; items: never[] }>({
      method: 'POST',
      path: '/api/v1/descriptive-exams/bulk',
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async updateDescriptiveExam(id, payload) {
    const res = await famoApiClient.request<Record<string, unknown>>({
      method: 'PUT',
      path: `/api/v1/descriptive-exams/${encodeURIComponent(String(id))}`,
      body: payload as never,
    });
    return { success: true, data: res.data as never };
  },

  async deleteDescriptiveExam(id) {
    const res = await famoApiClient.request<{ deleted: boolean; id: number }>({
      method: 'DELETE',
      path: `/api/v1/descriptive-exams/${encodeURIComponent(String(id))}`,
    });
    return { success: true, data: res.data };
  },
};
