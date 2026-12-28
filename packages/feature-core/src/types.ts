export type NavGroupId =
  | 'overview'
  | 'people'
  | 'courses-tuition'
  | 'exams'
  | 'daily-ops'
  | 'site-content'
  | 'monitoring';

export type PageId =
  | 'overview'
  | 'students'
  | 'supporters'
  | 'instructors'
  | 'internal_managers'
  | 'courses'
  | 'tuition'
  | 'exams'
  | 'exam_entry'
  | 'files'
  | 'appointments'
  | 'session_templates'
  | 'admissions'
  | 'testimonials'
  | 'blog'
  | 'activity_logs'
  | 'teacher_checkins'
  | 'lernito_sync'
  | 'reports';

export type AcademicField =
  | 'ریاضی'
  | 'تجربی'
  | 'انسانی'
  | 'زبان'
  | 'هنر'
  | 'عمومی'
  | 'راهنمایی';

export interface Student {
  id: number;
  name: string;
  phone: string;
  national_id: string;
  grade: number;
  field: AcademicField;
  status?: number; // 1 = active, 0 = inactive (per openapi.yaml)
  is_active?: number; // legacy alias
  user_id?: number | null;
  parent_contacts_count?: number | null;
  has_parent_contact?: boolean | number | null;
  primary_parent_name?: string | null;
  primary_parent_phone?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Course {
  id: number;
  name: string;
  icon?: string | null;
  gradient_color_from?: string | null;
  gradient_color_to?: string | null;
  background_image_url?: string | null;
  description?: string | null;
  full_description?: string | null;
  target_grades?: string | null;
  format?: string | null;
  badge_label?: string | null;
  features?: string[];
  price: number | string;
  display_order: number;
  created_at?: string;
}

export interface InstructorSocialLink {
  platform: string;
  url: string;
}

export interface Instructor {
  id: number;
  name: string;
  title?: string | null;
  phone?: string | null;
  description?: string | null;
  full_bio?: string | null;
  initial_letter?: string | null;
  image_url?: string | null;
  social_links?: InstructorSocialLink[];
  display_order: number;
  has_account?: boolean | number;
  user_id?: number | null;
  username?: string | null;
  account_username?: string | null;
  created_at?: string;
}

export interface Supporter {
  id: number;
  name: string;
  phone?: string | number | null;
  grade: number;
  field: AcademicField;
  description?: string | null;
  is_active?: boolean | number;
  chat_id: string | number | null;
  created_at?: string;
  /** Enriched from GET /api/v1/public/supporters if available */
  avatar?: string | null;
  avatar_url?: string | null;
  /** Enriched from GET /api/v1/admin/stats/supporters/performance if available */
  assigned_students?: number;
  replied_count?: number;
  pending_count?: number;
  avg_response_hours?: number | null;
}

export interface PublicSupporter {
  id: number;
  name: string;
  grade: number | null;
  field: AcademicField | null;
  avatar?: string | null;
  avatar_url: string | null;
}

export interface AdminSupporterPerformance {
  supporter_id: number;
  supporter_name: string | null;
  assigned_students: number;
  report_count: number;
  threads_with_reports: number;
  threads_with_reply: number;
  reply_rate: number;
  unanswered_threads: number;
  oldest_unanswered_day: string | null;
  avg_first_reply_seconds: number | null;
  median_first_reply_seconds: number | null;
  messages_sent: number;
  broadcasts_sent: number;
  unread_backlog: number;
}

export interface BlogCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  color?: string;
  description?: string | null;
  sort_order?: number;
  post_count?: number;
}

export interface SubjectResult {
  id?: number;
  student_id?: number;
  file_id?: number | null;
  exam_date?: string;
  exam_session_id?: number | null;
  exam_session_topic_id?: number | null;
  subject_id?: number | null;
  topic_ids?: number[];
  subject: string;
  chapter?: string | null;
  total_q: number;
  correct: number;
  wrong: number;
  skipped: number;
  percentage: number;
  result_source?: 'manual' | 'electronic';
  created_at?: string;
}

export interface ExamListItem {
  id: number;
  student_id: number;
  file_id?: number | null;
  exam_date: string; // YYYY-MM-DD (Gregorian ISO)
  exam_session_id?: number | null;
  exam_session_topic_id?: number | null;
  subject_id?: number | null;
  topic_ids?: number[];
  subject: string;
  chapter?: string | null;
  total_q: number;
  correct: number;
  wrong: number;
  skipped: number;
  percentage: number;
  result_source?: 'manual' | 'electronic';
  student_name?: string;
  grade?: number | null;
  field?: AcademicField | string | null;
  created_at?: string;
}

import type { SortOrder } from '@famo/ui';
export type { SortOrder };

export type StudentSortKey = 'created_at' | 'name' | 'grade' | 'field' | 'status';
export type ExamsListSortKey = 'exam_date' | 'student_name' | 'percentage';
export type ExamStudentsSortKey = 'name' | 'avg_percentage';
export type BlogSortKey = 'published_at' | 'title' | 'views' | 'status';
export type AppointmentSortKey = 'appointment_date' | 'time' | 'student' | 'status';
export type AdmissionSortKey =
  | 'jalali_year'
  | 'student_name'
  | 'display_order'
  | 'status'
  | 'created_at'
  | 'published_at';
export type TestimonialSortKey =
  | 'created_at'
  | 'rating'
  | 'display_order'
  | 'status'
  | 'author_name';

export interface GetStudentsQuery {
  search?: string;
  field?: string;
  grade?: string;
  status?: '' | 'active' | 'inactive' | '1' | '0';
  page?: number;
  perPage?: number;
  sort?: StudentSortKey;
  order?: SortOrder;
}

export interface GetExamsListQuery {
  student_id?: number | string;
  date_from?: string;
  date_to?: string;
  page?: number;
  per_page?: number;
  sort?: ExamsListSortKey;
  order?: SortOrder;
}

export interface GetExamStudentsQuery {
  page?: number;
  per_page?: number;
  sort?: ExamStudentsSortKey;
  order?: SortOrder;
}

export interface GetBlogPostsQuery {
  page?: number;
  per_page?: number;
  sort?: BlogSortKey;
  order?: SortOrder;
}

export interface UpdateExamResultRequest {
  exam_date?: string;
  subject_id?: number | null;
  topic_ids?: number[] | null;
  subject?: string;
  chapter?: string | null;
  total_q?: number;
  correct?: number;
  wrong?: number;
  skipped?: number;
  student_id?: number;
}

export interface ExamRecord {
  id: number;
  student_id: number;
  exam_date: string; // YYYY-MM-DD (Gregorian ISO)
  subjects: SubjectResult[];
}

export interface ExamDateSummary {
  exam_date: string;
  student_count: number;
  subject_count: number;
  avg_percentage: number;
}

export interface ExamStudentSummary {
  student_id: number;
  name: string;
  grade: number;
  field: AcademicField;
  subject_count: number;
  avg_percentage: number;
}

export interface ExamComment {
  id: number;
  student_id: number;
  exam_date: string;
  teacher_user_id: number;
  author_name?: string;
  author_role?: 'teacher' | 'supporter' | 'admin';
  body: string;
  created_at: string;
  updated_at: string;
}

export interface LernitoShelfAssignedStudent {
  id: number;
  name: string;
  grade?: number | null;
  field?: string | null;
}

export interface LernitoShelf {
  id: number;
  account?: string | null;
  lernito_id?: string | null;
  title: string;
  original_title?: string | null;
  display_name?: string | null;
  color?: string | null;
  question_count: number;
  effective_question_count?: number | null;
  is_active: boolean;
  is_assigned?: boolean;
  assigned_students?: LernitoShelfAssignedStudent[];
  has_remote_changes?: boolean;
  has_question_pdf?: boolean;
  missing_since?: string | null;
  notes?: string | null;
  lernito_created_at?: string | null;
  lernito_modified_at?: string | null;
  last_synced_at?: string | null;
  updated_at?: string | null;
}

export interface GetLernitoShelvesQuery {
  account?: string;
  q?: string;
  student_id?: number;
  active_only?: boolean;
  unassigned_only?: boolean;
  has_changes?: boolean;
  page?: number;
  per_page?: number;
}

export interface LernitoAccountOption {
  id: string;
  label: string;
}

export interface LernitoSyncStatus {
  is_running: boolean;
  sync_scope?: string;
  lock_ttl_seconds?: number;
  configured_accounts?: string[];
  job?: {
    job_id?: string;
    status?: string;
    accounts?: string[];
    started_at?: string;
    updated_at?: string;
    finished_at?: string | null;
    progress?: {
      phase?: string;
      current_account?: string | null;
      accounts_total?: number;
      accounts_done?: number;
      shelves_fetched?: number;
      shelves_changed?: number;
      shelves_deactivated?: number;
    };
    last_error?: string | null;
  } | null;
}

export interface LernitoShelfContent {
  shelf?: {
    id?: number;
    lernito_id?: string;
    account?: string;
    name?: string;
    record_count?: number;
    has_remote_changes?: boolean;
  };
  effective_units?: Array<{
    position: number;
    display_number: number;
    parent_position: number;
    sub_part_index: number | null;
    question_lernito_id: string;
    question_html: string;
    parent_question_html: string;
    answer_key: number | null;
    gradeable: boolean;
    choice_count: number;
    warning_code?: string | null;
  }>;
  record_count?: number;
  question_count?: number;
  effective_question_count?: number | null;
  answer_key_count?: number;
  missing_count?: number;
  questions_ready_at?: string | null;
  answers_synced_at?: string | null;
  last_error?: string | null;
  fetched_this_call?: { questions?: number; answers?: boolean };
}

export interface LernitoGeneratedPdf {
  artifact_id: string;
  shelf_id?: number | null;
  shelf_name?: string | null;
  shelf_display_name?: string | null;
  shelf_account?: string | null;
  kind: 'question' | 'answersheet' | 'zip';
  student_id?: number | null;
  student_name?: string | null;
  display_title?: string | null;
  file_name: string;
  download_file_name?: string | null;
  size_bytes: number;
  duration_label?: string | null;
  exam_date_label?: string | null;
  published_to_students: boolean;
  linked_students?: Array<{ id: number; name: string }>;
  generated_at: string;
  download_url: string;
}

export interface LernitoPrintItemRequest {
  shelf_id: number;
  student_ids?: number[];
  name_mode?: 'generic' | 'per_student';
  display_name?: string | null;
}

export interface LernitoPrintRequest {
  items: LernitoPrintItemRequest[];
  types: Array<'question' | 'answersheet'>;
  duration?: string;
  exam_date?: string;
  assign_to_students?: boolean;
  publish_to_students?: boolean;
  zip?: boolean;
  force?: boolean;
}

export interface LernitoPrintResultItem {
  ok: boolean;
  shelf_id: number;
  shelf_title?: string;
  type?: 'question' | 'answersheet';
  student_id?: number | null;
  student_name?: string | null;
  artifact_id?: string;
  file_name?: string;
  download_file_name?: string;
  size_bytes?: number;
  from_cache?: boolean;
  published_to_students?: boolean;
  assigned_student_ids?: number[];
  download_url?: string;
  error?: string;
}

export interface LernitoPrintResponse {
  results: LernitoPrintResultItem[];
  success_count: number;
  total_count: number;
  zip?: { artifact_id: string; file_name: string; download_url: string } | null;
}

export interface LernitoLinkResponse {
  results: Array<{
    ok: boolean;
    shelf_id: number;
    shelf_title?: string;
    type?: 'question' | 'answersheet';
    link?: string;
    error?: string;
  }>;
  success_count: number;
  total_count: number;
}

export interface LernitoLogoInfo {
  hasLogo: boolean;
  fileName: string | null;
  dataUri: string | null;
  logoHash?: string;
}

export interface UnlinkedShelfPdfReport {
  files: Array<{
    fileName: string;
    sizeBytes: number;
    modifiedAt: string;
  }>;
  linkedCount: number;
  totalCount: number;
}

export type CurriculumNodeType =
  | 'grade'
  | 'field'
  | 'lesson'
  | 'book'
  | 'chapter'
  | 'subtopic'
  | 'detail'
  | string;

export interface CurriculumNode {
  id: number;
  parent_id: number | null;
  title: string;
  node_type: CurriculumNodeType;
  path_label: string;
  subject_id?: number | null;
  grade?: number | null;
  field?: string | null;
  has_children?: boolean;
}

export interface CurriculumAutocompleteQuery {
  q?: string;
  student_id?: number;
  subject_id?: number;
  parent_id?: number;
  node_types?: string;
  limit?: number;
}

export interface ExamSessionTopicMergedSource {
  subject_id: number | null;
  lesson: string;
  count: number;
}

export interface ExamSessionTopic {
  id: number | null;
  subject_id: number | null;
  lesson: string;
  topic_ids: number[];
  topic: string | null;
  topic_labels: string[];
  auto_count: number;
  final_count: number;
  is_manual: boolean;
  sort_order?: number;
  merged_sources?: ExamSessionTopicMergedSource[];
}

export interface ExamSessionTopicUpdateItem {
  subject_id?: number | null;
  lesson?: string;
  topic_ids?: number[];
  topic?: string | null;
  auto_count?: number;
  final_count: number;
  is_manual?: boolean;
  /** Absorbed lesson buckets, kept so merged rows survive a reload. */
  merged_sources?: ExamSessionTopicMergedSource[];
}

export interface ExamSession {
  id: number;
  student_id: number;
  shelf_id: number;
  shelf_title?: string;
  shelf_account?: string | null;
  exam_date: string;
  question_count?: number;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  topics: ExamSessionTopic[];
  results?: SubjectResult[];
}

/** Electronic answer sheet (beta) — question key metadata for one exam session. */
export interface ExamAnswerSheetQuestion {
  /** Sequential 1-based position across effective question units. */
  position: number;
  /** Original 0-based parent record position in the immutable exam snapshot. */
  parent_position: number;
  /** Original 0-based sub-question index, or null for a single-part question. */
  sub_part_index: number | null;
  question_id: string;
  gradeable: boolean;
  correct: number | null;
  choice_count: number;
  lesson: string | null;
  chapter: string | null;
  warning_code: string | null;
}

export type ExamAnswerSheetExclusionReason = 'out_of_scope' | 'flawed_question' | 'other';

/** A stable effective-unit identity; `position` is intentionally not persisted. */
export interface ExamAnswerSheetExcludedUnit {
  question_id: string;
  parent_position: number;
  sub_part_index: number | null;
  reason: ExamAnswerSheetExclusionReason;
  note?: string;
}

/**
 * One graded `(lesson, chapter)` bucket produced by the server-side answer-sheet
 * grading. Used to pre-fill the manual results form so rows can be merged
 * before the final submission.
 */
export interface ExamAnswerSheetGradedSubject {
  subject: string;
  chapter: string | null;
  total_q: number;
  correct: number;
  wrong: number;
  skipped: number;
  subject_id: number | null;
  exam_session_topic_id: number | null;
  topic_ids: number[];
}

/** Stored raw sheet (persisted even after manual submission, for audit). */
export interface ExamAnswerSheet {
  exam_session_id: number;
  student_id: number;
  raw_answers: Array<{ position: number; choice: number }> | null;
  answer_key_snapshot: Record<string, {
    question_id: string;
    correct: number;
    parent_position?: number;
    sub_part_index?: number | null;
  }> | null;
  grading: {
    position_encoding?: 'effective_units_v1';
    per_question?: Array<{
      position: number;
      parent_position?: number;
      sub_part_index?: number | null;
      question_id?: string;
      choice: number | null;
      correct: number | null;
      outcome: 'correct' | 'wrong' | 'blank' | 'no_key' | 'excluded';
      lesson?: string | null;
      chapter?: string | null;
      exclusion_reason?: ExamAnswerSheetExclusionReason | null;
      exclusion_note?: string | null;
    }>;
    subjects?: ExamAnswerSheetGradedSubject[];
    flags?: Array<Record<string, unknown>>;
  } | null;
  excluded_units?: ExamAnswerSheetExcludedUnit[] | null;
  warnings: Array<{ code: string; position: number; question_id: string }> | null;
  question_count: number;
  total_unit_count?: number;
  excluded_count?: number;
  correct_count: number;
  wrong_count: number;
  blank_count: number;
  no_key_count: number;
  status: 'draft' | 'applied';
  created_at?: string;
  updated_at?: string;
}

export interface ExamAnswerSheetPreview {
  exam_session_id: number;
  student_id: number;
  shelf_name: string;
  questions: ExamAnswerSheetQuestion[];
  question_count: number;
  gradeable_count: number;
  sheet: ExamAnswerSheet | null;
}

export interface ExamAnswerSheetSaveRequest {
  answers: Array<{ position: number; choice: number }>;
  excluded_units?: ExamAnswerSheetExcludedUnit[];
  /** Final reviewed/merged form rows, required by apply after answer-sheet transfer. */
  subjects?: ExamEntrySubmitSubject[];
  triggered_by?: string;
}

export interface ExamAnswerSheetSaveResult {
  sheet: ExamAnswerSheet | null;
  report: {
    position_encoding?: 'effective_units_v1';
    per_question?: Array<{
      position: number;
      parent_position?: number;
      sub_part_index?: number | null;
      question_id?: string;
      choice: number | null;
      correct: number | null;
      outcome: 'correct' | 'wrong' | 'blank' | 'no_key' | 'excluded';
      lesson?: string | null;
      chapter?: string | null;
      exclusion_reason?: ExamAnswerSheetExclusionReason | null;
      exclusion_note?: string | null;
    }>;
    subjects?: ExamAnswerSheetGradedSubject[];
    flags?: Array<Record<string, unknown>>;
    excluded_count?: number;
    total_unit_count?: number;
  };
  warnings: Array<{ code: string; position: number; question_id: string }>;
  excluded_units?: ExamAnswerSheetExcludedUnit[];
  total_unit_count?: number;
  excluded_count?: number;
  invalid: Array<{ position: number; error: string }>;
  applied: boolean;
  triggered_by: string;
  result: { subjects_written: number } | null;
}

export interface ExamEntrySubmitSubject {
  subject_id?: number | null;
  topic_ids?: number[];
  exam_session_topic_id?: number | null;
  subject?: string;
  chapter?: string | null;
  total_q: number;
  correct: number;
  wrong: number;
  skipped: number;
  percentage?: number;
}

export interface AnswerSheetPrintQuestion {
  position: number;
  choice: number | null;
  correct: number | null;
  outcome: 'correct' | 'wrong' | 'blank' | 'no_key' | 'excluded' | string;
  choice_count: number;
  lesson?: string;
  excluded?: boolean;
}

export interface AnswerSheetPrintData {
  exam_session_id: number;
  question_count: number;
  correct_count: number;
  wrong_count: number;
  blank_count: number;
  no_key_count: number;
  excluded_count: number;
  questions: AnswerSheetPrintQuestion[];
}

export type ReportCardStage = 'draft' | 'preliminary' | 'final';

export interface RemedialMarkedQuestion {
  position: number | null;
  standard_lesson: string | null;
  chapter: string | null;
  tags: string[];
}

export interface RemedialFeedbackItem {
  referral_id: number;
  exam_session_id: number | null;
  classroom_id: number;
  classroom_name: string;
  instructor_name: string;
  lessons: string[];
  status: string;
  teacher_comment: string | null;
  comment_updated_at: string | null;
  marked_questions: RemedialMarkedQuestion[];
}

export interface ExamDetailsResponse {
  student: {
    id: number;
    name: string;
    grade: number;
    field: AcademicField;
  };
  exam_date?: string;
  avg_percentage: number;
  subjects: SubjectResult[];
  comments?: ExamComment[];
  exam_sessions?: ExamSession[];
  remedial_feedbacks?: RemedialFeedbackItem[];
  report_card_stage?: ReportCardStage;
  /** Staff-only persisted per-question grading data for printing the A4 answer sheet back page. */
  answer_sheet_print?: AnswerSheetPrintData | null;
}

export type ExamShareLinkStatus = 'active' | 'expired' | 'revoked';

export interface ExamShareLinkCreateRequest {
  student_id: number;
  exam_date: string;
  send_sms?: boolean;
  parent_contact_id?: number | null;
  phone?: string | null;
}

export interface ExamShareLinkResponse {
  id: number;
  token: string;
  url: string;
  share_path?: string;
  share_url: string;
  student_id: number;
  exam_date: string;
  expires_at: string;
  sms_sent?: boolean;
  sms_sent_at?: string | null;
  recipient_phone_mask?: string | null;
}

export interface ExamShareLinkItem {
  id: number;
  student_id: number;
  student_name?: string;
  exam_date: string;
  status: ExamShareLinkStatus;
  expires_at: string;
  revoked_at?: string | null;
  sms_sent_at?: string | null;
  last_viewed_at?: string | null;
  created_by?: number | null;
  created_at?: string;
}

export interface PublicSharedExamResult {
  student_name: string;
  student: {
    name: string;
    grade?: number | null;
    field?: string | null;
  };
  exam_date: string;
  subjects: SubjectResult[];
  avg_percentage: number;
  comments: Array<{
    author_name?: string;
    author_role?: 'teacher' | 'supporter' | 'admin';
    body: string;
    created_at?: string;
    updated_at?: string;
  }>;
}

export interface ExamFile {
  id: number;
  student_id: number | null;
  student_name?: string | null;
  original_name?: string;
  stored_name?: string;
  path?: string;
  file_path?: string;
  mime_type?: string;
  size?: number;
  file_size?: number;
  exam_date?: string;
  description?: string | null;
  uploaded_at?: string;
  created_at?: string;
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  category?: string | null;
  category_id?: number | null;
  cover_image?: string | null;
  excerpt?: string | null;
  content: string;
  meta_description?: string | null;
  published?: boolean;
  is_published?: number | boolean;
  views: number;
  published_at?: string | null;
}

export interface ReportDayStat {
  date: string;
  replied: number;
  pending: number;
}

export interface DashboardFieldAvg {
  field: AcademicField;
  student_count: number;
  avg_percentage: number;
}

export type FieldAvgStat = DashboardFieldAvg;

export interface DashboardStats {
  students_count: number;
  exams_this_week: number;
  students_no_exam: number;
  pending_reports: number;
  avg_by_field: DashboardFieldAvg[];
}

export type { ToastType, ToastItem } from '@famo/ui';

// ============================================================================
// Weekly Appointment SMS Reminders & Related Endpoints (/api/v1/appointments*)
// ============================================================================

export type UserRole = 'admin' | 'supporter' | 'student' | 'teacher' | 'internal_manager';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'AUTH_ERROR'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONSENT_REQUIRED'
  | 'CONCURRENT_SEND_LOCKED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | (string & {});

export interface ApiErrorDetail {
  code: ApiErrorCode;
  message: string;
  details?: Record<string, string | string[]>;
}

export interface ApiPagination {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  sort?: string;
  order?: SortOrder;
}

export interface ApiSuccessEnvelope<TData, TPagination = ApiPagination | null> {
  success: true;
  data: TData;
  pagination: TPagination;
  error: null;
}

export interface ApiErrorEnvelope {
  success: false;
  data: null;
  pagination: null;
  error: ApiErrorDetail;
  /** Returned at top-level on HTTP 429 RATE_LIMITED responses */
  retry_after?: number;
}

export type ApiResponse<TData, TPagination = ApiPagination | null> =
  | ApiSuccessEnvelope<TData, TPagination>
  | ApiErrorEnvelope;

/**
 * Per-student SMS status in `GET /api/v1/appointments/sms/preview`
 * Evaluation priority:
 * 1. no_appointment -> 2. no_phone -> 3. already_sent / changed_since_sent -> 4. failed -> 5. will_send
 */
export type AppointmentSmsPreviewStatus =
  | 'will_send'
  | 'already_sent'
  | 'changed_since_sent'
  | 'failed'
  | 'no_phone'
  | 'no_appointment';

/**
 * Dispatch mode in `POST /api/v1/appointments/sms/send`
 * - `unsent`: targets `will_send` (students with no log or `skipped_no_phone`)
 * - `failed`: targets `failed` (retries failed SMS dispatches for the week)
 * - `changed`: targets `changed_since_sent` (sends updated time when `appointment_at` changed after `sent`)
 */
export type AppointmentSmsSendMode = 'unsent' | 'failed' | 'changed';

/**
 * Stored status in `appointment_sms_log` table and `GET /api/v1/appointments/sms/log`
 */
export type AppointmentSmsLogStatus = 'sent' | 'failed' | 'skipped_no_phone';

/**
 * Per-student result status returned by `POST /api/v1/appointments/sms/send`
 */
export type AppointmentSmsSendItemStatus =
  | 'sent'
  | 'failed'
  | 'skipped_no_phone'
  | 'already_sent'
  | 'changed_since_sent'
  | 'no_appointment'
  | 'skipped';

/**
 * Action code returned in `dev-server.mjs` `details[i].action`
 */
export type AppointmentSmsSendAction =
  | 'sent'
  | 'failed'
  | 'skipped_no_phone'
  | 'skipped_already_sent'
  | 'skipped_no_appointment'
  | 'skipped_mode_mismatch'
  | 'skipped_changed_requires_changed_mode'
  | 'skipped_failed_requires_failed_mode';

/**
 * All appointment statuses accepted by `PUT /api/v1/appointments/{id}/status`
 */
export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'scheduled'
  | 'completed'
  | 'cancelled'
  | 'canceled'
  | 'absent'
  | 'done';

/**
 * Subset of `AppointmentStatus` treated as "active" for weekly SMS reminders
 */
export type ActiveAppointmentStatus = 'pending' | 'confirmed' | 'scheduled';

/**
 * Parent/guardian relationship values in `parent_contacts`
 */
export type ParentRelationship = 'father' | 'mother' | 'guardian' | 'other';

export interface GetAppointmentSmsPreviewQuery {
  /** Any Gregorian date inside the target Saturday–Friday week (`YYYY-MM-DD`) */
  week_date: string;
}

export interface AppointmentSmsPreviewSummary {
  /** Total students evaluated (PHP backend & OpenAPI key) */
  total?: number;
  /** Total students evaluated (`dev-server.mjs` key) */
  total_students?: number;
  will_send: number;
  already_sent: number;
  changed_since_sent: number;
  failed: number;
  no_phone: number;
  no_appointment: number;
  multiple_appointments: number;
}

export interface AppointmentSmsPreviewItem {
  student_id: number;
  student_name: string;
  grade: number | null;
  field: string | null;
  status: AppointmentSmsPreviewStatus;
  recipient_type: 'parent';
  parent_name: string | null;

  /** Masked primary parent phone in PHP backend (e.g. `"0912***22"`) */
  mobile_mask?: string | null;
  /** Normalized primary parent phone in `dev-server.mjs` (e.g. `"09120001122"`) */
  mobile?: string | null;
  /** Present in `dev-server.mjs` (`true` when `mobile !== null`) */
  has_valid_phone?: boolean;

  appointment_id: number | null;
  /** Gregorian date (`YYYY-MM-DD`) of nearest active appointment in the week */
  appointment_date: string | null;

  /** Jalali date (`YYYY/MM/DD`) in PHP backend (e.g. `"1405/08/02"`) */
  appointment_jalali?: string | null;
  /** Persian weekday name in PHP backend (e.g. `"شنبه"`) */
  weekday?: string | null;
  /** Combined Persian weekday + Jalali date in `dev-server.mjs` (e.g. `"شنبه 1405/08/02"`) */
  day_and_date_fa?: string | null;

  /** `HH:MM` in PHP backend, `HH:MM:SS` in `dev-server.mjs` */
  start_time: string | null;
  /** `HH:MM` in PHP backend, `HH:MM:SS` in `dev-server.mjs` */
  end_time: string | null;
  /** Formatted time (`HH:MM`) in `dev-server.mjs` */
  time_fa?: string | null;

  /** Combined `YYYY-MM-DD HH:MM:SS` of current appointment */
  appointment_at: string | null;

  /** Number of active appointments in the week */
  active_appointments_count: number;
  /** `true` when `active_appointments_count > 1` */
  multiple_appointments: boolean;

  /** Stored log status if a log entry exists for `(student_id, week_start)` */
  last_log_status?: AppointmentSmsLogStatus | null;
  /** Snapshot `appointment_at` at the time of last SMS dispatch (PHP backend) */
  last_appointment_at?: string | null;
  /** Snapshot `appointment_at` at the time of last SMS dispatch (`dev-server.mjs`) */
  last_sent_appointment_at?: string | null;

  /** Last failure message if status is `failed` */
  last_error: string | null;
  /** Timestamp of last successful send (`YYYY-MM-DD HH:MM:SS` or ISO) */
  last_sent_at: string | null;
  /** Number of dispatch attempts recorded for this week */
  attempts: number;

  /** Optional operational times & supporter metadata for admin UI */
  supporter_name?: string | null;
  appointment_status?: AppointmentStatus;
  arrival_time?: string | null;
  exam_start_time?: string | null;
  exam_end_time?: string | null;
  description?: string | null;
}

export interface AppointmentSmsPreviewData {
  week_start: string;
  week_end: string;
  week_start_jalali?: string;
  week_end_jalali?: string;
  summary: AppointmentSmsPreviewSummary;
  /** Present in PHP backend & OpenAPI */
  items?: AppointmentSmsPreviewItem[];
  /** Present in `dev-server.mjs` */
  students?: AppointmentSmsPreviewItem[];
}

export interface PostAppointmentSmsSendRequest {
  /** Any Gregorian date inside the target Saturday–Friday week (`YYYY-MM-DD`) */
  week_date: string;
  /** Dispatch mode (`unsent` default) */
  mode?: AppointmentSmsSendMode;
  /**
   * Optional subset of student IDs to target.
   * IMPORTANT: Omit or pass `null` to target all eligible students for `mode`.
   * Do NOT pass an empty array `[]` (rejected with 422 VALIDATION_ERROR in PHP).
   */
  student_ids?: number[] | null;
  /** Optional client-generated idempotency/correlation key */
  operation_id?: string | null;
}

export interface AppointmentSmsSendSummary {
  total_targeted?: number;
  targeted?: number;
  sent: number;
  failed: number;
  skipped_no_phone: number;
  skipped_already_sent?: number;
  skipped_no_appointment?: number;
  skipped_other?: number;
  skipped?: number;
}

export interface AppointmentSmsSendResultItem {
  student_id: number;
  student_name?: string;
  appointment_id?: number | null;
  status?: AppointmentSmsSendItemStatus;
  action?: AppointmentSmsSendAction;
  mobile_mask?: string | null;
  mobile?: string | null;
  provider_message_id?: string | null;
  error?: string | null;
  attempts?: number;
}

export interface AppointmentSmsSendData {
  operation_id?: string;
  week_start: string;
  week_end: string;
  mode: AppointmentSmsSendMode;
  summary: AppointmentSmsSendSummary;
  /** Present in PHP backend */
  items?: AppointmentSmsSendResultItem[];
  /** Present in `dev-server.mjs` */
  details?: AppointmentSmsSendResultItem[];
}

export interface GetAppointmentSmsLogQuery {
  week_date?: string;
  student_id?: number;
  status?: AppointmentSmsLogStatus;
  page?: number;
  per_page?: number;
}

export interface AppointmentSmsLogItem {
  id: number;
  student_id: number;
  student_name?: string;
  field?: AcademicField | string | null;
  appointment_id: number | null;
  week_start: string;
  recipient_type: 'parent';
  mobile_mask?: string | null;
  mobile?: string | null;
  appointment_at: string | null;
  appointment_jalali?: string | null;
  status: AppointmentSmsLogStatus;
  provider_message_id: string | null;
  last_error: string | null;
  attempts: number;
  sent_at: string | null;
  sent_by: number | null;
  sent_by_name?: string | null;
  operation_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AppointmentSmsLogData {
  items?: AppointmentSmsLogItem[];
  logs?: AppointmentSmsLogItem[];
}

export interface GetAppointmentsListQuery {
  student_id?: number;
  status?: AppointmentStatus;
  from_date?: string;
  to_date?: string;
  page?: number;
  per_page?: number;
  perPage?: number;
  sort?: AppointmentSortKey;
  order?: SortOrder;
}

export interface AppointmentRecord {
  id: number;
  student_id: number;
  student_name?: string;
  supporter_id?: number | null;
  supporter_name?: string | null;
  appointment_date: string;
  start_time: string;
  end_time?: string | null;
  type?: string | null;
  status: AppointmentStatus;
  description?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface UpsertAppointmentRequest {
  id?: number | null;
  student_id: number;
  appointment_date: string;
  start_time: string;
  end_time?: string | null;
  type?: string | null;
  description?: string | null;
  status?: AppointmentStatus;
}

export interface UpdateAppointmentStatusRequest {
  status: AppointmentStatus;
}

export interface ParentContactRecord {
  id: number;
  student_id: number;
  parent_name: string;
  relationship: ParentRelationship;
  phone: string;
  secondary_phone?: string | null;
  notes?: string | null;
  is_primary: boolean | number;
  created_at?: string;
  updated_at?: string;
}

export interface CreateParentContactRequest {
  parent_name: string;
  relationship: ParentRelationship;
  phone: string;
  secondary_phone?: string | null;
  notes?: string | null;
  is_primary?: boolean;
}

export interface UpdateParentContactRequest {
  parent_name?: string;
  relationship?: ParentRelationship;
  phone?: string;
  secondary_phone?: string | null;
  notes?: string | null;
  is_primary?: boolean;
}

export type RemedialAttendanceState = 'none' | 'in_class' | 'left_class';

export interface RemedialStudentAttendance {
  status: RemedialAttendanceState;
  entered_at?: string;
  exited_at?: string;
  session_id?: number | null;
  attendance_id?: number | null;
}

export interface RemedialClassColumn {
  id: number;
  field: AcademicField;
  class_name: string;
  teacher_name?: string;
  instructor_id?: number;
  teacher_status?: 'absent' | 'ready' | 'break' | null;
  attendees: number[]; // student_ids
  student_states?: Record<number, RemedialStudentAttendance>;
}

export interface WeeklySessionInfo {
  id: number;
  title: string;
  week_date: string; // Gregorian ISO start of week (Saturday)
  start_date_jalali: string;
  end_date_jalali: string;
}

// ============================================================================
// Daily Attendance (/api/v1/attendance*) & Tutoring (/api/v1/tutoring*)
// ============================================================================

export type DailyAttendanceStatus = 'present' | 'absent' | 'excused';

export type AttendanceTimestampField =
  | 'arrived_at'
  | 'exam_started_at'
  | 'exam_ended_at'
  | 'departed_at';

export interface AttendanceEntry {
  id: number | null;
  student_id: number | null;
  name: string | null;
  guest_name: string | null;
  is_guest: boolean;
  field: string | null;
  status: DailyAttendanceStatus | null;
  arrived_at: string | null;
  exam_started_at: string | null;
  exam_ended_at: string | null;
  departed_at: string | null;
  created_at: string | null;
}

export interface AttendanceDay {
  date: string;
  date_jalali: string;
  field: string | null;
  entries: AttendanceEntry[];
}

export interface UpsertAttendanceEntryRequest {
  date: string;
  student_id: number;
  status?: DailyAttendanceStatus;
  removed?: boolean;
  client_uuid?: string | null;
}

export interface PatchAttendanceTimeRequest {
  field: AttendanceTimestampField;
  value?: string | null;
}

export interface CreateAttendanceGuestRequest {
  date: string;
  guest_name: string;
  field: string;
}

export type TeacherTutoringStatus = 'absent' | 'ready' | 'break';

export interface TutoringClassroom {
  id: number;
  name: string;
  sort_order: number;
  is_active: boolean;
}

export interface TutoringStatus {
  id: number;
  instructor_id: number;
  status: TeacherTutoringStatus;
  status_date: string;
  started_at: string;
  ended_at: string | null;
}

export interface TutoringSession {
  id: number;
  session_date: string;
  classroom_id: number;
  student_id: number;
  attendance_id: number | null;
  entered_at: string;
  ended_at: string | null;
  client_entered_at: string | null;
  entry_source: string;
  needs_review: boolean;
  created_by: number | null;
  client_uuid: string | null;
  created_at: string;
  updated_at: string;
}

export interface TutoringBoardClass {
  classroom_id: number;
  classroom_name: string;
  instructor_id: number;
  teacher_name: string;
  status: TeacherTutoringStatus | null;
  status_since: string | null;
  student: {
    id: number;
    name: string;
    grade: number | null;
    field: string;
  } | null;
  entered_at: string | null;
  open_session_id?: number | null;
}

// ============================================================================
// Course Subscriptions (/api/v1/subscriptions* & /api/v1/students/{id}/subscriptions)
// ============================================================================

export type SubscriptionStatus = 'pending' | 'active' | 'expired' | 'cancelled' | 'rejected';

export interface SubscriptionCourseInfo {
  id: number;
  name: string | null;
  price?: number | string | null;
  icon?: string | null;
  description?: string | null;
}

export interface SubscriptionStudentInfo {
  id: number;
  name: string | null;
  phone?: string | null;
  grade?: number | null;
  field?: string | null;
}

export interface Subscription {
  id: number;
  course_id: number;
  student_id: number;
  status: SubscriptionStatus;
  is_active: 0 | 1;
  monthly_fee: number | null;
  has_terms?: boolean;
  terms_count?: number;
  tuition_status?: string | null;
  note: string | null;
  started_at: string | null;
  end_at: string | null;
  created_at?: string;
  updated_at?: string;
  course: SubscriptionCourseInfo;
  student: SubscriptionStudentInfo;
}

export interface SubscriptionListQuery {
  page?: number;
  per_page?: number;
  student_id?: number | string;
  course_id?: number | string;
  status?: SubscriptionStatus | '';
  is_active?: 0 | 1 | '';
  search?: string;
}

export interface SubscriptionCreateRequest {
  student_id: number;
  course_id: number;
  status?: SubscriptionStatus;
  is_active?: 0 | 1;
  monthly_fee?: number | null;
  note?: string | null;
  started_at?: string | null;
  end_at?: string | null;
}

export interface SubscriptionUpdateRequest {
  student_id?: number;
  course_id?: number;
  status?: SubscriptionStatus;
  is_active?: 0 | 1;
  monthly_fee?: number | null;
  fee_change_reason?: string | null;
  note?: string | null;
  started_at?: string | null;
  end_at?: string | null;
}

export interface SubscriptionStatusUpdateRequest {
  status: SubscriptionStatus;
  note?: string | null;
}

// ============================================================================
// Student → Supporter Assignments (/api/v1/assignments*)
// ============================================================================

export type AssignmentFilterStatus = 'all' | 'assigned' | 'unassigned';

export interface SupportAssignment {
  student_id: number;
  supporter_id: number | null;
  supporter_name: string | null;
  assigned_at: string | null;
  note?: string | null;
}

export interface AssignmentStudentRow {
  student_id: number;
  name: string;
  phone: string;
  national_id?: string | null;
  grade: number;
  field: AcademicField | string;
  is_active: 0 | 1;
  supporter_id: number | null;
  supporter_name: string | null;
  assigned_at: string | null;
  note: string | null;
}

export interface AssignmentStudentsQuery {
  status?: AssignmentFilterStatus;
  search?: string;
  field?: string;
  grade?: number | string;
  supporter_id?: number | string;
  include_inactive?: boolean;
  page?: number;
  per_page?: number;
}

export interface AssignStudentRequest {
  student_id: number;
  supporter_id: number;
  note?: string | null;
}

export interface AssignmentHistoryEntry {
  id: number;
  student_id: number;
  supporter_id: number | null;
  supporter_name: string | null;
  assigned_at: string | null;
  unassigned_at: string | null;
  is_active: boolean;
  assigned_by_name?: string | null;
  note: string | null;
}

export interface AssignmentInitialFillRequest {
  dry_run?: boolean;
  only_unassigned?: boolean;
  student_ids?: number[];
}

export interface AssignmentInitialFillItem {
  student_id: number;
  student_name: string;
  grade: number | null;
  field: string | null;
  supporter_id: number | null;
  supporter_name: string | null;
  outcome: 'assigned' | 'would_assign' | 'skipped' | 'ambiguous' | 'no_match';
  reason?: string | null;
}

export interface AssignmentInitialFillReport {
  dry_run: boolean;
  total_candidates: number;
  assigned_count: number;
  skipped_count: number;
  ambiguous_count: number;
  no_match_count: number;
  items: AssignmentInitialFillItem[];
}

// ============================================================================
// Admissions / قبولی‌ها (/api/v1/admissions*)
// ============================================================================

export type AdmissionStatus = 'draft' | 'published';

export type AdmissionExamType =
  | 'konkur'
  | 'tizhooshan'
  | 'nemoone'
  | 'olympiad'
  | 'other'
  | (string & {});

export interface AdmissionRecord {
  id: number;
  student_name: string;
  year: number; // Jalali year, e.g. 1404
  exam_type: AdmissionExamType;
  field: AcademicField | string;
  admission_title: string; // e.g. پزشکی دانشگاه علوم پزشکی تهران
  rank: string | number | null;
  display_order: number;
  photo_url: string | null;
  status: AdmissionStatus;
  consent_obtained: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface GetAdmissionsQuery {
  page?: number;
  per_page?: number;
  year?: number | string;
  status?: AdmissionStatus | '';
  search?: string;
  sort?: AdmissionSortKey;
  order?: SortOrder;
}

export interface AdmissionUpsertInput {
  student_name: string;
  year: number;
  exam_type: AdmissionExamType;
  field: string;
  admission_title: string;
  rank?: string | null;
  display_order: number;
  status: AdmissionStatus;
  consent_obtained: boolean;
  photo?: File | null;
  remove_photo?: boolean;
}

// ============================================================================
// Testimonials / نظرات (/api/v1/testimonials*)
// ============================================================================

export type TestimonialStatus = 'pending' | 'approved' | 'rejected';

export type TestimonialSource = 'public_form' | 'admin';

export type TestimonialAuthorRole = 'student' | 'parent' | 'graduate' | 'other' | (string & {});

export interface TestimonialRecord {
  id: number;
  author_name: string;
  author_role: TestimonialAuthorRole;
  author_subtitle: string | null;
  rating: number; // 1..5
  content: string;
  status: TestimonialStatus;
  source: TestimonialSource;
  course_id: number | null;
  course_name: string | null;
  instructor_id: number | null;
  instructor_name: string | null;
  rejection_reason: string | null;
  created_at: string | null;
  updated_at?: string | null;
}

export interface GetTestimonialsQuery {
  status?: TestimonialStatus | '';
  search?: string;
  source?: TestimonialSource | '';
  page?: number;
  per_page?: number;
  sort?: TestimonialSortKey;
  order?: SortOrder;
}

export interface TestimonialCreateInput {
  author_name: string;
  author_role: TestimonialAuthorRole;
  author_subtitle?: string | null;
  rating: number;
  content: string;
  status?: TestimonialStatus;
  source?: TestimonialSource;
  course_id?: number | null;
  instructor_id?: number | null;
}

export interface TestimonialUpdateInput {
  author_name?: string;
  author_role?: TestimonialAuthorRole;
  author_subtitle?: string | null;
  rating?: number;
  content?: string;
  course_id?: number | null;
  instructor_id?: number | null;
}

export interface TestimonialModerateInput {
  status: 'approved' | 'rejected';
  rejection_reason?: string | null;
}

export interface TestimonialBulkRejectInput {
  ids: number[];
  rejection_reason?: string | null;
}

// ============================================================================
// Tuition / مدیریت شهریه (/api/v1/tuition/*) — Contract v1
// ============================================================================

export type TuitionSettlement = 'paid' | 'partial' | 'unpaid' | 'exempt';
export type TuitionTermStatus = 'open' | 'closed' | 'cancelled';
export type TuitionPaymentKind = 'payment' | 'reversal';
export type TuitionPaymentMethod = 'cash' | 'card_transfer' | 'gateway';

export type TuitionTermsSortKey =
  | 'due_date'
  | 'start_date'
  | 'amount'
  | 'remaining'
  | 'student_name'
  | 'created_at';

export interface TuitionStudentRef {
  id: number;
  name: string;
  phone?: string | null;
}

export interface TuitionCourseRef {
  id: number;
  name: string;
}

export interface TuitionActorRef {
  id: number;
  name: string;
  role?: string | null;
}

export interface TuitionTerm {
  id: number;
  subscription_id: number;
  term_number: number;
  student: TuitionStudentRef;
  course: TuitionCourseRef;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  amount: number; // integer Toman
  paid_total: number; // integer Toman
  remaining: number; // integer Toman (computed = amount - paid_total)
  settlement: TuitionSettlement;
  is_overdue: boolean;
  adjustment_reason: string | null;
  status: TuitionTermStatus;
  created_at: string | null;
}

export interface TuitionPayment {
  id: number;
  term_id: number;
  kind: TuitionPaymentKind;
  /** Positive for payment, negative for reversal (integer Toman) */
  amount: number;
  reverses_payment_id: number | null;
  paid_on: string; // YYYY-MM-DD
  method: TuitionPaymentMethod;
  reference: string | null;
  note: string | null;
  recorded_by: TuitionActorRef;
  is_reversed: boolean;
  created_at: string | null;
}

export interface TuitionTermDetails extends TuitionTerm {
  payments: TuitionPayment[];
}

export interface TuitionPreviousTermSummary {
  id: number;
  term_number: number;
  end_date: string;
  amount: number;
  remaining: number;
}

export interface TuitionSuggestedTermValues {
  term_number: number;
  start_date: string;
  end_date: string;
  due_date: string;
  amount: number;
}

export interface TuitionTermSuggestion {
  subscription_id: number;
  student: TuitionStudentRef;
  course: TuitionCourseRef;
  previous_term: TuitionPreviousTermSummary | null;
  student_total_remaining: number;
  suggested: TuitionSuggestedTermValues;
}

export interface GetTuitionTermSuggestionsQuery {
  within_days?: number;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface TuitionBulkCreateTermItem {
  subscription_id: number;
  term_number: number;
  start_date: string;
  amount: number;
  due_date?: string;
  reason?: string;
}

export interface TuitionBulkSkippedItem {
  subscription_id: number;
  term_number: number;
  reason: string;
}

export interface TuitionBulkCreateResult {
  created: TuitionTerm[];
  skipped: TuitionBulkSkippedItem[];
}

export interface GetTuitionTermsQuery {
  student_id?: number | string;
  subscription_id?: number | string;
  settlement?: TuitionSettlement | '';
  overdue?: boolean | 1 | '1';
  due_from?: string;
  due_to?: string;
  status?: TuitionTermStatus | '';
  search?: string;
  sort?: TuitionTermsSortKey;
  order?: SortOrder;
  page?: number;
  per_page?: number;
}

export type GetTuitionSummaryQuery = Omit<
  GetTuitionTermsQuery,
  'page' | 'per_page' | 'sort' | 'order'
>;

export interface TuitionSummary {
  amount_total: number;
  paid_total: number;
  remaining_total: number;
  overdue_count: number;
  terms_count: number;
}

export interface UpdateTuitionTermRequest {
  amount?: number;
  start_date?: string;
  due_date?: string;
  reason: string;
  set_as_default?: boolean;
  status?: 'cancelled';
}

export interface CreateTuitionPaymentRequest {
  amount: number;
  paid_on: string;
  method: TuitionPaymentMethod;
  reference?: string | null;
  note?: string | null;
  client_uuid: string;
}

export interface ReverseTuitionPaymentRequest {
  reason: string;
}

export interface TuitionStatementTotals {
  amount: number;
  paid_total: number;
  remaining: number;
}

export interface TuitionStatementSubscriptionGroup {
  subscription_id: number;
  course: TuitionCourseRef;
  monthly_fee?: number | null;
  terms: TuitionTerm[];
}

export interface TuitionStudentStatement {
  student: TuitionStudentRef;
  totals: TuitionStatementTotals;
  subscriptions: TuitionStatementSubscriptionGroup[];
}

export interface TuitionAuditLogItem {
  id: number;
  actor: TuitionActorRef;
  entity_type: string;
  entity_id: number;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
  created_at: string | null;
}

export interface GetTuitionAuditLogQuery {
  entity_type?: string;
  entity_id?: number | string;
  actor_user_id?: number | string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface TuitionPaymentReceipt {
  receipt_number?: string | null;
  payment: TuitionPayment;
  term: TuitionTerm;
  student: TuitionStudentRef;
  course: TuitionCourseRef;
  issued_at?: string | null;
}





