import React, { createContext, useContext } from 'react';
import type { SortOrder } from '@famo/ui';
import type {
  AppointmentRecord,
  AppointmentSmsLogItem,
  AppointmentSmsPreviewData,
  AppointmentSmsSendData,
  AppointmentSmsSendResultItem,
  AssignStudentRequest,
  AssignmentHistoryEntry,
  Course,
  CreateParentContactRequest,
  CreateTuitionPaymentRequest,
  CurriculumAutocompleteQuery,
  CurriculumNode,
  ExamComment,
  ExamDateSummary,
  ExamDetailsResponse,
  ExamEntrySubmitSubject,
  ExamFile,
  ExamListItem,
  ExamSession,
  ExamSessionTopicUpdateItem,
  ExamAnswerSheetPreview,
  ExamAnswerSheetSaveRequest,
  ExamAnswerSheetSaveResult,
  ExamShareLinkCreateRequest,
  ExamShareLinkItem,
  ExamShareLinkResponse,
  ExamStudentSummary,
  GetAppointmentSmsLogQuery,
  GetAppointmentsListQuery,
  GetExamStudentsQuery,
  GetExamsListQuery,
  GetLernitoShelvesQuery,
  GetStudentsQuery,
  GetTuitionAuditLogQuery,
  GetTuitionSummaryQuery,
  GetTuitionTermSuggestionsQuery,
  GetTuitionTermsQuery,
  LernitoAccountOption,
  LernitoGeneratedPdf,
  LernitoLinkResponse,
  LernitoLogoInfo,
  LernitoPrintRequest,
  LernitoPrintResponse,
  LernitoShelf,
  LernitoShelfContent,
  LernitoSyncStatus,
  UnlinkedShelfPdfReport,
  ParentContactRecord,
  PublicSharedExamResult,
  ReverseTuitionPaymentRequest,
  Student,
  SubjectResult,
  Subscription,
  SubscriptionCreateRequest,
  SubscriptionStatusUpdateRequest,
  SubscriptionUpdateRequest,
  SupportAssignment,
  Supporter,
  TuitionAuditLogItem,
  TuitionBulkCreateResult,
  TuitionBulkCreateTermItem,
  TuitionPayment,
  TuitionPaymentReceipt,
  TuitionStudentStatement,
  TuitionSummary,
  TuitionTerm,
  TuitionTermDetails,
  TuitionTermSuggestion,
  UpdateExamResultRequest,
  UpdateParentContactRequest,
  UpdateTuitionTermRequest,
  UpsertAppointmentRequest,
} from './types';
import type { StudentExamTrendPoint } from './lib/exam-math';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  pagination?: {
    total?: number;
    page: number;
    per_page: number;
    total_pages?: number;
    has_more?: boolean;
    has_next?: boolean;
    has_prev?: boolean;
    sort?: string;
    order?: SortOrder;
  } | null;
  error?: string | { code?: string; message?: string; details?: unknown } | null;
}

/**
 * Shared data-access adapter consumed by all `@famo/feature-*` packages.
 *
 * Security & architecture rule:
 * Implementations MUST NEVER read or write auth tokens in `localStorage`.
 * - `apps/admin` adapts its existing `FamoApiClient` (without touching `localStorage` in the adapter).
 * - `apps/internal-manager` adapts `@famo/api-client` (cookie-only, `credentials: 'include'`, `X-Auth-Mode: cookie`).
 */
export interface FeatureApiAdapter {
  readonly currentActorName?: string | null;
  readonly currentActorRole?: string | null;

  // ── Students & Courses ────────────────────────────────────────────────────
  getStudents(params: GetStudentsQuery, signal?: AbortSignal): Promise<ApiEnvelope<Student[]>>;
  getStudentsList(): Promise<ApiEnvelope<Student[]>>;
  addStudent(payload: {
    name: string;
    phone: string | number;
    nationalId: string | number;
    grade: number;
    field: string;
    major_id?: number;
    supporter_id?: number | null;
  }): Promise<ApiEnvelope<Student>>;
  updateStudent(
    id: number,
    payload: {
      name: string;
      phone: string | number;
      nationalId: string | number;
      grade: number;
      field: string;
      major_id?: number;
      supporter_id?: number | null;
    }
  ): Promise<ApiEnvelope<Student>>;
  deleteStudent(id: number): Promise<ApiEnvelope<null>>;
  toggleStudentStatus(id: number): Promise<ApiEnvelope<{ id: number; status: number }>>;
  createStudentAccount(id: number): Promise<ApiEnvelope<{ username?: string; password?: string; temporary_password?: string }>>;
  resetStudentPassword(
    id: number,
    payload?: { password?: string }
  ): Promise<
    ApiEnvelope<{
      id?: number;
      name?: string;
      phone?: string;
      username?: string | null;
      temporary_password?: string;
      new_password?: string;
      password?: string;
    }>
  >;

  getCourses(): Promise<ApiEnvelope<Course[]>>;
  getStudentSubscriptions(studentId: number, onlyActive?: boolean): Promise<ApiEnvelope<Subscription[]>>;
  createSubscription(payload: SubscriptionCreateRequest): Promise<ApiEnvelope<Subscription>>;
  updateSubscription(id: number, payload: SubscriptionUpdateRequest): Promise<ApiEnvelope<Subscription>>;
  updateSubscriptionStatus(
    id: number,
    payload: SubscriptionStatusUpdateRequest
  ): Promise<ApiEnvelope<Subscription>>;
  deleteSubscription(id: number): Promise<ApiEnvelope<null>>;

  getSupporters(): Promise<ApiEnvelope<Supporter[]>>;
  assignStudentToSupporter(payload: AssignStudentRequest): Promise<ApiEnvelope<SupportAssignment>>;
  unassignStudentSupporter(studentId: number): Promise<ApiEnvelope<SupportAssignment>>;
  getStudentAssignmentHistory(studentId: number): Promise<ApiEnvelope<AssignmentHistoryEntry[]>>;

  // ── Tuition ───────────────────────────────────────────────────────────────
  getTuitionTermSuggestions(
    params?: GetTuitionTermSuggestionsQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionTermSuggestion[]>>;
  bulkCreateTuitionTerms(
    items: TuitionBulkCreateTermItem[]
  ): Promise<ApiEnvelope<TuitionBulkCreateResult>>;
  getTuitionTerms(
    params?: GetTuitionTermsQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionTerm[]>>;
  getTuitionSummary(
    params?: GetTuitionSummaryQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionSummary>>;
  getTuitionTermDetails(
    id: number,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionTermDetails>>;
  updateTuitionTerm(
    id: number,
    payload: UpdateTuitionTermRequest
  ): Promise<ApiEnvelope<TuitionTerm>>;
  recordTuitionPayment(
    termId: number,
    payload: CreateTuitionPaymentRequest
  ): Promise<ApiEnvelope<TuitionPayment>>;
  reverseTuitionPayment(
    paymentId: number,
    payload: ReverseTuitionPaymentRequest
  ): Promise<ApiEnvelope<TuitionPayment>>;
  getStudentTuitionStatement(
    studentId: number,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionStudentStatement>>;
  getTuitionAuditLog(
    params?: GetTuitionAuditLogQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<TuitionAuditLogItem[]>>;
  exportTuitionTerms(
    format: 'xlsx' | 'csv',
    filters?: GetTuitionTermsQuery
  ): Promise<{ blob: Blob; filename: string }>;
  getTuitionPaymentReceipt(
    paymentId: number,
    fallbackTerm?: TuitionTerm | null,
    fallbackPayment?: TuitionPayment | null
  ): Promise<ApiEnvelope<TuitionPaymentReceipt>>;

  // ── Exams & Exam Files ────────────────────────────────────────────────────
  getExamDates(monthFilter?: string): Promise<ApiEnvelope<{ dates: ExamDateSummary[] }>>;
  getExamStudents(
    examDate: string,
    params?: GetExamStudentsQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ students: ExamStudentSummary[] }>>;
  getExamDetails(
    examDate: string,
    studentId: number,
    examSessionId?: number | null
  ): Promise<ApiEnvelope<ExamDetailsResponse>>;
  getExamsList(
    params?: GetExamsListQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ exams: ExamListItem[] }>>;
  getExamsForDateRange(
    dateFrom: string,
    dateTo: string,
    signal?: AbortSignal
  ): Promise<ExamListItem[]>;
  updateExamResult(
    id: number,
    payload: UpdateExamResultRequest
  ): Promise<ApiEnvelope<{ exam: ExamListItem }>>;
  /**
   * Delete an entire exam (all subject rows) for one student on one date,
   * including its comments and share links. Restricted to admin/internal_manager.
   */
  deleteExam(params: { student_id: number; exam_date: string }): Promise<
    ApiEnvelope<{ deleted: number; student_id: number; exam_date: string }>
  >;
  upsertExamComment(payload: {
    student_id: number;
    exam_date: string;
    body: string;
  }): Promise<ApiEnvelope<{ comment?: ExamComment; comments?: ExamComment[] }>>;
  getExamShareLinks(params?: {
    student_id?: number;
    exam_date?: string;
  }): Promise<ApiEnvelope<{ links: ExamShareLinkItem[] }>>;
  createExamShareLink(
    payload: ExamShareLinkCreateRequest
  ): Promise<ApiEnvelope<ExamShareLinkResponse>>;
  sendExamShareLinkSms(
    payload: ExamShareLinkCreateRequest
  ): Promise<ApiEnvelope<ExamShareLinkResponse>>;
  revokeExamShareLink(id: number): Promise<ApiEnvelope<{ link: ExamShareLinkItem } | null>>;
  getPublicSharedExamResult(token: string): Promise<ApiEnvelope<PublicSharedExamResult>>;
  getStudentExamTrend(
    studentId: number,
    currentExamDate?: string | null,
    currentDetails?: ExamDetailsResponse | null
  ): Promise<StudentExamTrendPoint[]>;
  submitExamEntry(payload: {
    student_id: number;
    exam_date: string;
    exam_session_id?: number | null;
    subjects: Array<SubjectResult | ExamEntrySubmitSubject>;
  }): Promise<ApiEnvelope<Record<string, unknown>>>;
  getLernitoShelves(
    params?: GetLernitoShelvesQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ shelves: LernitoShelf[] }>>;
  getLernitoAccounts?(): Promise<ApiEnvelope<{ accounts: LernitoAccountOption[]; default_account: string | null }>>;
  triggerLernitoSync?(body?: { account?: string }): Promise<ApiEnvelope<Record<string, unknown>>>;
  getLernitoSyncStatus?(): Promise<ApiEnvelope<LernitoSyncStatus>>;
  getLernitoShelfContent?(shelfId: number, signal?: AbortSignal): Promise<ApiEnvelope<LernitoShelfContent>>;
  refreshLernitoShelfContent?(shelfId: number): Promise<ApiEnvelope<LernitoShelfContent>>;
  updateLernitoShelfDisplayName?(
    shelfId: number,
    displayName: string | null
  ): Promise<ApiEnvelope<{ shelf_id: number; display_name: string | null; name: string; original_name?: string }>>;
  assignLernitoShelfStudents?(
    shelfId: number,
    payload: {
      student_ids: number[];
      display_name?: string | null;
      exam_date?: string | null;
    }
  ): Promise<
    ApiEnvelope<{
      shelf_id: number;
      name: string;
      original_name?: string;
      display_name: string | null;
      assigned_students: Array<{ id: number; name: string; grade: number | null; field: string | null }>;
    }>
  >;
  generateLernitoShelfPdfs?(payload: LernitoPrintRequest): Promise<ApiEnvelope<LernitoPrintResponse>>;
  generateLernitoShelfLinks?(payload: {
    shelf_ids: number[];
    types: Array<'question' | 'answersheet'>;
    duration?: string;
    exam_date?: string;
  }): Promise<ApiEnvelope<LernitoLinkResponse>>;
  listLernitoGeneratedPdfs?(params?: {
    shelf_id?: number;
    kind?: string;
    limit?: number;
    offset?: number;
  }): Promise<ApiEnvelope<{ pdfs: LernitoGeneratedPdf[] }>>;
  getLernitoPdfDownloadUrl?(artifactId: string): string;
  getLernitoLogo?(): Promise<ApiEnvelope<LernitoLogoInfo>>;
  saveLernitoLogo?(dataUri: string): Promise<ApiEnvelope<LernitoLogoInfo>>;
  deleteLernitoLogo?(): Promise<ApiEnvelope<LernitoLogoInfo>>;
  getUnlinkedLernitoArtifacts?(): Promise<ApiEnvelope<UnlinkedShelfPdfReport>>;
  attachLegacyLernitoArtifact?(payload: {
    shelf_id: number;
    file_name: string;
  }): Promise<ApiEnvelope<{ artifact_id: string; shelf_id: number; file_name: string; download_url: string }>>;
  assignStudentShelf(
    studentId: number,
    shelfId: number,
    notes?: string | null
  ): Promise<ApiEnvelope<Record<string, unknown>>>;
  unassignStudentShelf(
    studentId: number,
    shelfId: number
  ): Promise<ApiEnvelope<Record<string, unknown>>>;
  getExamSessions(
    params?: {
      student_id?: number;
      exam_date?: string;
      shelf_id?: number;
      page?: number;
      per_page?: number;
    },
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ sessions: ExamSession[] }>>;
  createExamSession(payload: {
    student_id: number;
    shelf_id: number;
    exam_date: string;
  }): Promise<ApiEnvelope<ExamSession>>;
  getExamSession(id: number): Promise<ApiEnvelope<ExamSession>>;
  updateExamSessionTopics(
    id: number,
    topics: ExamSessionTopicUpdateItem[]
  ): Promise<ApiEnvelope<ExamSession>>;
  recalculateExamSessionTopics(id: number): Promise<ApiEnvelope<ExamSession>>;
  getExamAnswerSheetPreview(
    sessionId: number,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<ExamAnswerSheetPreview>>;
  saveExamAnswerSheet(
    sessionId: number,
    payload: ExamAnswerSheetSaveRequest,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<ExamAnswerSheetSaveResult>>;
  applyExamAnswerSheet(
    sessionId: number,
    payload: ExamAnswerSheetSaveRequest,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<ExamAnswerSheetSaveResult>>;
  autocompleteCurriculum(
    params?: CurriculumAutocompleteQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<{ nodes: CurriculumNode[] }>>;
  getCurriculumNodePath(id: number): Promise<ApiEnvelope<{ path: CurriculumNode[] }>>;

  getFiles(): Promise<ApiEnvelope<ExamFile[]>>;
  uploadFile(payload: {
    file: File;
    student_id: number;
    description: string;
  }): Promise<ApiEnvelope<ExamFile>>;
  getFileDownloadUrl(file: ExamFile): string;
  deleteFile(id: number): Promise<ApiEnvelope<null>>;

  // ── Appointments (Sheet & List ONLY — no remedial/tutoring endpoints) ─────
  getAppointmentsSmsPreview(
    weekDate: string
  ): Promise<
    ApiEnvelope<
      AppointmentSmsPreviewData & {
        items: AppointmentSmsPreviewData['items'];
      }
    >
  >;
  sendAppointmentsSms(
    payload: import('./types').PostAppointmentSmsSendRequest
  ): Promise<
    ApiEnvelope<
      AppointmentSmsSendData & {
        items: AppointmentSmsSendResultItem[];
      }
    >
  >;
  getAppointmentsSmsLog(
    params?: GetAppointmentSmsLogQuery | string
  ): Promise<ApiEnvelope<{ items: AppointmentSmsLogItem[] }>>;
  getAppointmentsList(
    params?: GetAppointmentsListQuery,
    signal?: AbortSignal
  ): Promise<ApiEnvelope<AppointmentRecord[]>>;
  upsertAppointment(payload: UpsertAppointmentRequest): Promise<ApiEnvelope<AppointmentRecord>>;
  deleteAppointment(id: number): Promise<ApiEnvelope<null>>;
  getParentContacts(studentId: number): Promise<ApiEnvelope<ParentContactRecord[]>>;
  createParentContact(
    studentId: number,
    payload: CreateParentContactRequest
  ): Promise<ApiEnvelope<ParentContactRecord>>;
  updateParentContact(
    studentId: number,
    contactId: number,
    payload: UpdateParentContactRequest
  ): Promise<ApiEnvelope<ParentContactRecord>>;
  deleteParentContact(studentId: number, contactId: number): Promise<ApiEnvelope<null>>;

  // ── Session Templates (الگوهای حضور پنجشنبه و جمعه) ───────────────────────
  getSessionTemplates(): Promise<ApiEnvelope<unknown>>;
  getSessionTemplate(id: number): Promise<ApiEnvelope<unknown>>;
  createSessionTemplate(payload: {
    name: string;
    weekday: number;
    is_active: boolean;
    student_ids: number[];
    classrooms: Array<{ field: string; classroom_id: number; sort_order: number }>;
  }): Promise<ApiEnvelope<unknown>>;
  updateSessionTemplate(
    id: number,
    payload: {
      name: string;
      weekday: number;
      is_active: boolean;
      student_ids: number[];
      classrooms: Array<{ field: string; classroom_id: number; sort_order: number }>;
    }
  ): Promise<ApiEnvelope<unknown>>;
  getSessionClassrooms(): Promise<ApiEnvelope<unknown>>;
  getStandardLessons?(): Promise<ApiEnvelope<string[]>>;
  getInstructors(): Promise<ApiEnvelope<unknown>>;
  createSessionClassroom(payload: {
    name: string;
    field?: string | null;
    instructor_id?: number | null;
    teacher_name?: string | null;
    sort_order?: number;
    is_active?: boolean;
    lessons?: string[];
  }): Promise<ApiEnvelope<unknown>>;
  updateSessionClassroom(
    id: number,
    payload: {
      name?: string;
      field?: string | null;
      instructor_id?: number | null;
      teacher_name?: string | null;
      sort_order?: number;
      is_active?: boolean;
      lessons?: string[];
    }
  ): Promise<ApiEnvelope<unknown>>;
  deleteSessionClassroom(id: number): Promise<ApiEnvelope<unknown>>;

  // ── Online Exams (آزمون آنلاین: لرنیتو / PDF آپلودی) ──────────────────────
  listOnlineExams?(): Promise<ApiEnvelope<{ exams: OnlineExamAdminItem[] }>>;
  getOnlineExam?(id: number): Promise<ApiEnvelope<OnlineExamAdminItem>>;
  createOnlineExam?(payload: FormData | Record<string, unknown>): Promise<ApiEnvelope<OnlineExamAdminItem>>;
  toggleOnlineExamRelease?(id: number, answersReleased: boolean): Promise<ApiEnvelope<OnlineExamAdminItem>>;
  deleteOnlineExam?(id: number): Promise<ApiEnvelope<{ deleted: boolean }>>;
  assignOnlineExamStudents?(id: number, studentIds: number[]): Promise<ApiEnvelope<OnlineExamAdminItem>>;

  // ── Exam Builder (موتور ساخت آزمون) ──────────────────────────────────────
  getExamBuilderFacets?(params: ExamBuilderFacetQuery, signal?: AbortSignal): Promise<ApiEnvelope<ExamBuilderFacetResponse>>;
  previewGeneratedExam?(payload: ExamBuilderBlueprintPayload): Promise<ApiEnvelope<ExamBuilderPreviewResponse>>;
  listGeneratedExams?(params?: { status?: string; student_id?: number; limit?: number }): Promise<ApiEnvelope<{ exams: GeneratedExamListItem[] }>>;
  getGeneratedExam?(id: number): Promise<ApiEnvelope<GeneratedExamDetail>>;
  createGeneratedExam?(payload: ExamBuilderBlueprintPayload & {
    finalize?: boolean;
    assign_to_student?: boolean;
    create_exam_session?: boolean;
    create_online_exam?: boolean;
    online_exam_mode?: 'interactive' | 'answer_sheet' | 'both';
    duration_minutes?: number | null;
  }): Promise<ApiEnvelope<GeneratedExamDetail>>;
  replaceGeneratedExamQuestion?(id: number, payload: { position: number; preferred_difficulty?: string | null }): Promise<ApiEnvelope<GeneratedExamDetail>>;
  finalizeGeneratedExam?(id: number, payload?: {
    assign_to_student?: boolean;
    create_exam_session?: boolean;
    create_online_exam?: boolean;
    online_exam_mode?: 'interactive' | 'answer_sheet' | 'both';
    duration_minutes?: number | null;
    fetch_missing_keys?: boolean;
  }): Promise<ApiEnvelope<GeneratedExamDetail>>;
  syncGeneratedExamAnswers?(id: number): Promise<ApiEnvelope<ExamBuilderAnswerSyncReport>>;
  renderGeneratedExamPdf?(id: number, payload: { type: 'question' | 'answersheet'; duration?: string }): Promise<ApiEnvelope<Record<string, unknown>>>;
  archiveGeneratedExam?(id: number): Promise<ApiEnvelope<{ archived: boolean; id: number }>>;

  // ── Descriptive Exam Scores (آزمون تشریحی) ────────────────────────────────
  listDescriptiveExams?(params?: DescriptiveExamListQuery, signal?: AbortSignal): Promise<ApiEnvelope<DescriptiveExamScoreItem[]>>;
  listDescriptiveExamSubjects?(): Promise<ApiEnvelope<{ subjects: string[] }>>;
  createDescriptiveExam?(payload: DescriptiveExamCreateRequest): Promise<ApiEnvelope<DescriptiveExamScoreItem>>;
  createDescriptiveExamsBulk?(payload: DescriptiveExamBulkCreateRequest): Promise<ApiEnvelope<{ created_count: number; items: DescriptiveExamScoreItem[] }>>;
  updateDescriptiveExam?(id: number, payload: Partial<DescriptiveExamCreateRequest>): Promise<ApiEnvelope<DescriptiveExamScoreItem>>;
  deleteDescriptiveExam?(id: number): Promise<ApiEnvelope<{ deleted: boolean; id: number }>>;
}

export type ExamBuilderFacetLevel = 'lesson' | 'chapter' | 'subject0' | 'subject1';

export interface ExamBuilderFacetQuery {
  level: ExamBuilderFacetLevel;
  q?: string;
  lesson?: string;
  chapter?: string;
  subject0?: string;
  student_id?: number | null;
  grade?: number | string | null;
  group?: string | null;
  use_student_scope?: boolean;
  exclude_bug_reported?: boolean;
  require_answer_key?: boolean;
  limit?: number;
}

export interface ExamBuilderFacetItem {
  value: string;
  label: string;
  total: number;
  easy: number;
  medium: number;
  hard: number;
  unknown: number;
  keyed_total: number;
  unseen_total: number;
  has_children: boolean;
}

export interface ExamBuilderFacetResponse {
  level: ExamBuilderFacetLevel;
  scope: { grade_label: string | null; group_label: string | null; source: string };
  total_matched: number;
  items: ExamBuilderFacetItem[];
}

export interface ExamBuilderRowInput {
  lesson: string;
  chapter?: string | null;
  subject0?: string | null;
  subject1?: string | null;
  count: number;
  difficulty_mix?: { easy?: number; medium?: number; hard?: number } | null;
  shortage_strategy?: 'warn_only' | 'relax_difficulty' | null;
}

export interface ExamBuilderOptionsInput {
  require_answer_key?: boolean;
  fetch_missing_keys_on_finalize?: boolean;
  exclude_seen_by_student?: boolean;
  exclude_bug_reported?: boolean;
  use_student_scope?: boolean;
  shortage_strategy?: 'warn_only' | 'relax_difficulty';
  ref_groups?: string[];
  year_min?: number | null;
  seed?: number | null;
}

export interface ExamBuilderBlueprintPayload {
  title?: string;
  student_id?: number | null;
  exam_date?: string;
  options?: ExamBuilderOptionsInput;
  rows: ExamBuilderRowInput[];
}

export interface ExamBuilderWarning {
  code: string;
  row_index?: number;
  message: string;
  [k: string]: unknown;
}

export interface ExamBuilderSelectedUnit {
  position: number;
  row_index: number;
  question_lernito_id: string;
  sub_part_index: number | null;
  unit_key: string;
  is_multipart: boolean;
  lesson: string | null;
  chapter: string | null;
  subject0: string | null;
  subject1: string | null;
  difficulty: number | null;
  difficulty_bucket: 'easy' | 'medium' | 'hard' | 'unknown';
  requested_tier: string | null;
  borrowed_from: string | null;
  primary_ref_type: string | null;
  primary_ref_year: number | null;
  ref_group: string;
  has_bug_report: boolean;
  has_answer_key: boolean;
  snippet: string;
  question_html?: string | null;
  stem_html?: string | null;
  choices?: string[];
  correct_choice?: number | null;
}

export interface ExamBuilderRowReport {
  row_index: number;
  lesson: string;
  chapter: string | null;
  subject0: string | null;
  subject1: string | null;
  requested_count: number;
  selected_count: number;
  shortage_count: number;
  borrowed_count: number;
  available: { total: number; easy: number; medium: number; hard: number; unknown: number; keyed: number };
  selected_mix: { easy: number; medium: number; hard: number; unknown: number };
  warnings: ExamBuilderWarning[];
  can_relax: boolean;
  excluded_seen: number;
  excluded_bug: number;
}

export interface ExamBuilderPreviewResponse {
  title: string;
  student_id: number | null;
  exam_date: string;
  scope: { grade_label: string | null; group_label: string | null; source: string };
  options: ExamBuilderOptionsInput & { seed: number };
  rows_report: ExamBuilderRowReport[];
  selected_units: ExamBuilderSelectedUnit[];
  warnings: ExamBuilderWarning[];
  summary: {
    requested_total: number;
    selected_total: number;
    shortage_total: number;
    borrowed_total: number;
    keys_cached_count: number;
    keys_pending_fetch_count: number;
    difficulty_index: number | null;
    difficulty_label: string;
    difficulty_mix: { easy: number; medium: number; hard: number; unknown: number };
    has_warnings: boolean;
    can_relax_difficulty: boolean;
    seed: number;
  };
}

export interface ExamBuilderAnswerSyncReport {
  synced_at?: string;
  keys_already_cached: number;
  keys_fetched_now: number;
  shelves_fetched_count: number;
  keys_still_missing: number;
  errors: string[];
}

export interface GeneratedExamListItem {
  id: number;
  title: string;
  student_id: number | null;
  student_name: string | null;
  exam_date: string;
  exam_date_jalali: string | null;
  created_via: 'panel' | 'mcp';
  status: 'draft' | 'finalized' | 'archived';
  shelf_id: number | null;
  exam_session_id: number | null;
  online_exam_id: number | null;
  requested_count: number;
  actual_count: number;
  difficulty_index: number | null;
  difficulty_label: string;
  warnings_count: number;
  answer_sync: ExamBuilderAnswerSyncReport | null;
  created_at: string;
}

export interface GeneratedExamDetail extends GeneratedExamListItem {
  blueprint: ExamBuilderRowInput[];
  options: ExamBuilderOptionsInput;
  selected_units: ExamBuilderSelectedUnit[];
  warnings: ExamBuilderWarning[];
  updated_at: string;
}

export interface OnlineExamSection {
  subject: string;
  chapter?: string | null;
  start_position: number;
  end_position: number;
}

export interface OnlineExamKeyEntry {
  position: number;
  correct_choice: number | null;
}

export interface OnlineExamParticipant {
  student_id: number;
  student_name: string;
  grade: number | null;
  field: string | null;
  status: 'assigned' | 'in_progress' | 'submitted';
  selected_mode: 'interactive' | 'answer_sheet' | null;
  started_at: string | null;
  submitted_at: string | null;
  correct_count: number;
  wrong_count: number;
  blank_count: number;
  percentage: number | null;
}

export interface OnlineExamAdminItem {
  id: number;
  title: string;
  exam_date: string;
  source_type: 'lernito_shelf' | 'uploaded_pdf';
  allowed_mode: 'interactive' | 'answer_sheet' | 'both';
  shelf_id: number | null;
  shelf_name: string | null;
  question_count: number;
  choice_count: number;
  duration_minutes: number | null;
  has_question_pdf: boolean;
  question_pdf_name: string | null;
  question_pdf_size: number | null;
  has_answer_pdf: boolean;
  answer_pdf_name: string | null;
  answers_released: boolean;
  answers_released_at: string | null;
  answer_key: OnlineExamKeyEntry[];
  sections: OnlineExamSection[];
  assigned_count: number;
  submitted_count: number;
  in_progress_count: number;
  created_at: string | null;
  participants?: OnlineExamParticipant[];
}

export type DescriptiveExamTerm = 'first' | 'second';

export interface DescriptiveExamScoreItem {
  id: number;
  student_id: number;
  student_name?: string;
  grade?: number | null;
  field?: string | null;
  subject: string;
  term: DescriptiveExamTerm;
  term_label: string;
  score: number;
  max_score: number;
  normalized_score_20: number | null;
  exam_date: string;
  note: string | null;
  created_by_user_id?: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface DescriptiveExamListQuery {
  page?: number;
  per_page?: number;
  student_id?: number;
  subject?: string;
  term?: DescriptiveExamTerm | '';
  exam_date?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
}

export interface DescriptiveExamCreateRequest {
  student_id: number;
  subject: string;
  term: DescriptiveExamTerm;
  score: number;
  max_score: number;
  exam_date: string;
  note?: string | null;
}

export interface DescriptiveExamBulkCreateRequest {
  subject: string;
  term: DescriptiveExamTerm;
  max_score: number;
  exam_date: string;
  note?: string | null;
  entries: Array<{
    student_id: number;
    score: number;
    note?: string | null;
  }>;
}

const FeatureApiContext = createContext<FeatureApiAdapter | null>(null);

export interface FeatureApiProviderProps {
  adapter: FeatureApiAdapter;
  children: React.ReactNode;
}

export const FeatureApiProvider: React.FC<FeatureApiProviderProps> = ({ adapter, children }) => {
  return <FeatureApiContext.Provider value={adapter}>{children}</FeatureApiContext.Provider>;
};

export function useFeatureApi(): FeatureApiAdapter {
  const ctx = useContext(FeatureApiContext);
  if (!ctx) {
    throw new Error(
      'useFeatureApi must be called inside <FeatureApiProvider adapter={...}>'
    );
  }
  return ctx;
}
