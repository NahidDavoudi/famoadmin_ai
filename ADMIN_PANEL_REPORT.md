# گزارش تحلیل معماری و کد پنل ادمین Famo

> **دامنه و محدودیت این مخزن (بسیار مهم):**
> این مخزن **فقط شامل کد فرانت‌اند SPA پنل ادمین** (`React 19 + TypeScript + Vite 6 + Tailwind CSS v4`) است (`package.json:1-34`).
> **کد بک‌اند PHP، فایل‌های مایگریشن/اسکیمای دیتابیس SQL، و سورس‌کد سایر پنل‌ها (`dashboard`، `nobat`، `plan`، `auth`، ربات تلگرام) در این مخزن موجود نیستند.**
> بنابراین در سراسر این گزارش، هر جا موضوع مربوط به بک‌اند PHP، ساختار واقعی جداول دیتابیس (ستون‌ها، FKها، ایندکس‌ها)، میدل‌ویرهای سمت سرور یا کد سایر پنل‌ها باشد، صریحاً با برچسب **«نامطمئن»** مشخص شده است و صرفاً قراردادهای HTTP و مدل‌های داده‌ای که از کلاینت فرانت‌اند (`src/lib/api.ts` و `src/types.ts`) قابل مشاهده‌اند با استناد دقیق مستند شده‌اند.

---

## ۱. نقشه‌ی ماژول‌ها

### ۱-۱. صفحات و روت‌های فرانت‌اند ادمین (React SPA)

مسیریابی در این پروژه از `react-router` استفاده نمی‌کند و کاملاً **مبتنی بر State** (`currentPage`) و همگام‌سازی پارامتر Query String به شکل `?tab=<PageId>` در `src/App.tsx:26-53, 67-85` است.
کل صفحات تعریف‌شده در `VALID_PAGES` (`src/App.tsx:26-44`) برابر **۱۷ شناسه** است که در سایدبار (`src/components/Sidebar.tsx:43-66`) به صورت **۱۶ آیتم منو** نمایش داده می‌شوند (`blog-editor` از همان کامپوننت `BlogPage` استفاده می‌کند؛ `src/App.tsx:267-269`).

| # | شناسه و مسیر URL | فایل کامپوننت | هدف صفحه | اندپوینت‌های API فراخوانی‌شده (با استناد) |
|---|---|---|---|---|
| ۱ | `/?tab=overview` (پیش‌فرض) | `src/pages/OverviewPage.tsx` (`OverviewPage`) | داشبورد خلاصه وضعیت: ۴ کارت KPI، نمودار دایره‌ای رشته‌ها، ۵ فعالیت اخیر | `GET /admin/stats/dashboard` (`OverviewPage.tsx:31` → `api.ts:888`)، `GET /admin/activity-logs` با fallback (`OverviewPage.tsx:32` → `api.ts:670`) |
| ۲ | `/?tab=analytics` | `src/pages/AnalyticsPage.tsx` (`AnalyticsPage`) | نمایشگر گرافیکی آمار آزمون‌ها (فعلاً **۱۰۰٪ داده ساختگی/Mock** بدون تماس API) | **هیچ اندپوینتی صدا نمی‌زند** (`AnalyticsPage.tsx:16` صرفاً `API` را import کرده اما استفاده نکرده؛ داده‌های ثابت در `AnalyticsPage.tsx:62-94`) |
| ۳ | `/?tab=activity_logs` | `src/pages/ActivityLogsPage.tsx` (`ActivityLogsPage`) | رصد فعالیت‌های کادر (ادمین، پشتیبان، استاد)، فیلتر نقش/بخش/عملیات/تاریخ/فرد و جزئیات JSON | `GET /admin/activity-logs` (+ fallbackهای `/admin/stats/activity-logs`, `/activity-logs` و `localStorage`؛ `ActivityLogsPage.tsx:173` → `api.ts:437-627`)، `GET /admin/activity-logs/stats` (`ActivityLogsPage.tsx:189` → `api.ts:629-668`) |
| ۴ | `/?tab=appointments` (پشتیبانی از `?sort=&order=&page=` در تب لیست) | `src/pages/AppointmentsPage.tsx` (`AppointmentsPage`) | **مونولیت ۳ دامنه مجزا:** (۱) جدول شیت نوبت هفتگی + مدیریت شماره والدین + ارسال پیامک و لاگ پیامک؛ (۲) لیست صفحه‌بندی‌شده نوبت‌ها؛ (۳) حضور و غیاب روزانه + ماتریس کلاس‌های رفع اشکال + تغییر وضعیت استاد | `GET /students/list` (`api.ts:944`)، `GET /appointments/sms/preview` (`api.ts:2943`)، `POST /appointments/sms/send` (`api.ts:3040`)، `GET /appointments/sms/log` (`api.ts:3084`)، `GET /appointments` (`api.ts:3124`)، `POST /appointments` و `PUT /appointments/{id}` (`api.ts:3158`)، `PATCH /appointments/{id}/status` (`api.ts:3192`)، `DELETE /appointments/{id}` (`api.ts:3209`)، `GET/POST/PUT/DELETE /students/{id}/parent-contacts` (`api.ts:3221-3286`)، `GET /attendance` (`api.ts:3294`)، `PUT /attendance/entries` (`api.ts:3329`)، `PATCH /attendance/{id}/times` (`api.ts:3353`)، `POST /attendance/guests` (`api.ts:3373`)، `GET /tutoring/board` (`api.ts:3417`)، `PUT /tutoring/status` (`api.ts:3463`)، `POST /tutoring/sessions` (`api.ts:3502`)، `POST /tutoring/sessions/{id}/end` (`api.ts:3528`)، `POST /tutoring/classrooms` (`api.ts:3548`)، `DELETE /tutoring/classrooms/{id}` (`api.ts:3579`) |
| ۵ | `/?tab=students` (پشتیبانی از `?sort=&order=&page=`) | `src/pages/StudentsPage.tsx` (`StudentsPage`) + مودال‌های `StudentSubscriptionsModal`, `StudentAssignmentModal`, `StudentTuitionStatementModal` | CRUD دانش‌آموزان، ایجاد حساب، بازنشانی رمز، تغییر وضعیت، مدیریت اشتراک‌ها، تخصیص پشتیبان و صورت‌حساب شهریه هر دانش‌آموز | `GET /students` (`StudentsPage.tsx:154` → `api.ts:915`)، `POST /students` (`api.ts:954`)، `PUT /students/{id}` (`api.ts:979`)، `DELETE /students/{id}` (`api.ts:1007`)، `POST /students/{id}/toggle-status` (`api.ts:1015`)، `POST /students/{id}/create-account` (`api.ts:1023`)، `POST /students/{id}/reset-password` (`api.ts:1033`) + از مودال‌ها: `/subscriptions/*`، `/courses`، `/assignments/*`، `/supporters`، `/tuition/students/{id}/statement` |
| ۶ | `/?tab=courses` | `src/pages/CoursesPage.tsx` (`CoursesPage`) + `StudentSubscriptionsModal` | ۲ تب داخلی: (۱) CRUD کاتالوگ دوره‌های آموزشی؛ (۲) CRUD اشتراک‌ها، تغییر وضعیت سریع و تعیین شهریه ماهانه اختصاصی هر دانش‌آموز | `GET/POST/PUT/DELETE /courses` (`api.ts:1042-1112`)، `GET /students` (`CoursesPage.tsx:150`)، `GET /subscriptions` (`api.ts:1114`)، `GET /students/{id}/subscriptions` (`api.ts:1162`)، `POST /subscriptions` (`api.ts:1208`)، `PUT /subscriptions/{id}` (`api.ts:1251`)، `PATCH /subscriptions/{id}/status` (`api.ts:1297`)، `DELETE /subscriptions/{id}` (`api.ts:1341`) |
| ۷ | `/?tab=tuition` (زیرتب‌های `?subtab=suggestions\|audit` + `?sort=&order=&page=`) | `src/pages/TuitionPage.tsx` (`TuitionPage`) + کامپوننت‌های `src/components/tuition/*` | ۳ زیرتب: (۱) جدول ترم‌های شهریه + KPI + ثبت پرداخت + جزئیات/ابطال/ویرایش مبلغ/لغو ترم + رسید چاپی + خروجی Excel/CSV؛ (۲) پیشنهاد و ساخت دسته‌جمعی ترم ۲۸ روزه؛ (۳) لاگ ممیزی شهریه (فقط ادمین) | `GET /tuition/terms` (`api.ts:4153`)، `GET /tuition/summary` (`api.ts:4177`)، `GET /tuition/terms/{id}` (`api.ts:4197`)، `PATCH /tuition/terms/{id}` (`api.ts:4215`)، `POST /tuition/terms/{id}/payments` (`api.ts:4240`)، `POST /tuition/payments/{id}/reverse` (`api.ts:4265`)، `GET /tuition/students/{id}/statement` (`api.ts:4292`)، `GET /tuition/term-suggestions` (`api.ts:4100`)، `POST /tuition/terms/bulk` (`api.ts:4133`)، `GET /tuition/audit` (`api.ts:4310`)، `GET /tuition/export` (`api.ts:4350`)، `GET /tuition/payments/{id}/receipt` (`api.ts:4394`) |
| ۸ | `/?tab=instructors` | `src/pages/InstructorsPage.tsx` (`InstructorsPage`) | CRUD پروفایل اساتید/مدرسین (نام، عنوان، درس، توضیحات، آپلود عکس، ترتیب نمایش) | `GET /instructors` (`api.ts:1350`)، `POST /instructors` (`api.ts:1362`)، `POST/PUT /instructors/{id}` (`api.ts:1400`)، `DELETE /instructors/{id}` (`api.ts:1437`) |
| ۹ | `/?tab=exams` (نماهای `?view=list\|students\|weekly_ranking`, `?exam_date=`, `?week_date=`, `?sort=&order=&page=`) | `src/pages/ExamsPage.tsx` (`ExamsPage`) + `WeeklyRankingView`, `EditExamResultModal`, `ExamCommentsSection`, `ExamShareLinksModal`, `ExamStandardizeModal`, `ExamReportCardPrintSheet` | مشاهده آزمون‌ها به تفکیک تاریخ/فهرست تخت/شرکت‌کنندگان/جزئیات کارنامه، نمودار روند ۵ آزمون، چاپ کارنامه A4، رتبه‌بندی هفتگی و چاپ (با/بدون درصد و ادغام پایه راهنمایی)، ویرایش نمره، ثبت نظر استاد/مشاور، لینک اشتراک ۱۴ روزه و پیامک به والدین، استانداردسازی داده‌های قدیمی | `GET /exams/dates` (`api.ts:1950`)، `GET /exams/students` (`api.ts:1972`)، `GET /exams/details` (`api.ts:2002`)، `GET /exams` (`api.ts:2038, 2083`)، `PATCH /exams/{id}` (`api.ts:2135`)، `PUT /exams/comments` (`api.ts:2265`)، `GET /exams/share-links` (`api.ts:2293`)، `POST /exams/share-links` (`api.ts:2325`)، `POST /exams/share-links/send-sms` (`api.ts:2354`)، `DELETE /exams/share-links/{id}` (`api.ts:2383`)، `GET /public/exams/shared/{token}` (`api.ts:2405`)، `GET /students/list` (`api.ts:944`)، `GET /students/{id}/parent-contacts` (`api.ts:3221`)، `GET /curriculum/autocomplete` (`api.ts:2718`)، `GET /curriculum/nodes/{id}/path` (`api.ts:2786`) |
| ۱۰ | `/?tab=exam_entry` | `src/pages/ExamEntryPage.tsx` (`ExamEntryPage`) + `ExamEntrySidebar`, `CurriculumSubjectPicker`, `ExamReportCardPrintSheet` | ثبت سریع نتایج آزمون دانش‌آموزان: انتخاب دانش‌آموز و تاریخ شمسی، اتصال شلف‌های لرنیتو در سایدبار چپ، ادغام سریع/Drag&Drop دروس، ثبت نمره، چاپ مستقیم کارنامه پس از ثبت و لیست ثبت‌های همین نشست | `GET /students/list` (`api.ts:944`)، `GET /admin/lernito/shelves` (`api.ts:2527`)، `POST/DELETE /students/{id}/shelves` (`api.ts:2586, 2604`)، `GET /exam-sessions` (`api.ts:2615`)، `POST /exam-sessions` (`api.ts:2653`)، `GET /exam-sessions/{id}` (`api.ts:2676`)، `PUT /exam-sessions/{id}/topics` (`api.ts:2688`)، `POST /exam-sessions/{id}/recalculate` (`api.ts:2706`)، `POST /exams/entry` (`api.ts:2510`)، `GET /exams/details` (`api.ts:2002`)، `GET /exams` (برای نمودار روند در `api.ts:2441`)، `GET /curriculum/autocomplete` (`api.ts:2718`)، `GET /curriculum/nodes/{id}/path` (`api.ts:2786`) |
| ۱۱ | `/?tab=files` | `src/pages/FilesPage.tsx` (`FilesPage`) | آپلود، مشاهده/لینک و حذف فایل‌های آزمون (PDF و تصویر) برای دانش‌آموزان | `GET /files` (`api.ts:2806`)، `GET /students/list` (`api.ts:944`)، `POST /files` (`api.ts:2810`)، `DELETE /files/{id}` (`api.ts:2840`) |
| ۱۲ | `/?tab=supporters` | `src/pages/SupportersPage.tsx` (`SupportersPage`) + `StudentAssignmentModal` | ۲ تب داخلی: (۱) CRUD پشتیبان‌های تحصیلی (شامل `chat_id` تلگرام، تصویر، توضیحات و رمز) و مشاهده شاگردان هر پشتیبان؛ (۲) مدیریت تخصیص دانش‌آموز به پشتیبان، تاریخچه تخصیص و تخصیص خودکار اولیه (`initial-fill` با پیش‌نمایش `dry_run`) | `GET/POST/PUT/DELETE /supporters` (`api.ts:1446-1778`)، `GET /assignments/students` (`api.ts:1781`)، `POST /assignments` (`api.ts:1826`)، `DELETE /assignments/{studentId}` (`api.ts:1852`)، `GET /assignments/supporters/{id}/students` (`api.ts:1866`)، `GET /assignments/students/{id}/history` (`api.ts:1894`)، `POST /assignments/initial-fill` (`api.ts:1922`) |
| ۱۳ | `/?tab=admissions` (پشتیبانی از `?sort=&order=&page=`) | `src/pages/AdmissionsPage.tsx` (`AdmissionsPage`) + `AdmissionFormModal` + صف خوش‌بینانه `src/lib/admissions-queue.ts` | CRUD افتخارات و قبولی‌های دانش‌آموزان با صف ذخیره خوش‌بینانه (`Idempotency-Key`)، کنترل اجباری رضایت‌نامه قبل از انتشار و تغییر وضعیت `draft`/`published` (فقط ادمین) | `GET /admin/admissions` (`api.ts:3596`)، `POST /admin/admissions` (`api.ts:3670`)، `POST/PUT /admin/admissions/{id}` (`api.ts:3704`)، `PATCH /admin/admissions/{id}/status` (`api.ts:3739`)، `DELETE /admin/admissions/{id}` (`api.ts:3766`) |
| ۱۴ | `/?tab=testimonials` | `src/pages/TestimonialsPage.tsx` (`TestimonialsPage`) + `TestimonialFormModal` | صف بررسی، تأیید، رد تکی و رد دسته‌جمعی (بسته‌های ۱۰۰تایی) نظرات دانش‌آموزان/والدین و ثبت مستقیم نظر توسط ادمین (فقط ادمین) | `GET /admin/testimonials` (`api.ts:3781, 3855`)، `POST /admin/testimonials` (`api.ts:3869`)، `PUT /admin/testimonials/{id}` (`api.ts:3907`)، `PATCH /admin/testimonials/{id}/moderate` (`api.ts:3958`)، `POST /admin/testimonials/bulk-reject` (`api.ts:3993`)، `DELETE /admin/testimonials/{id}` (`api.ts:4038`)، `GET /courses` و `GET /instructors` (`TestimonialsPage.tsx:186`) |
| ۱۵ | `/?tab=blog` و `/?tab=blog-editor` | `src/pages/BlogPage.tsx` (`BlogPage`) | CRUD مقالات وبلاگ، ویرایشگر Rich Text، آپلود تصویر شاخص، متادیتای SEO و انتشار/پیش‌نویس | `GET /blog/posts` (`api.ts:2845`)، `GET /blog/posts/{id}` (`api.ts:2865`)، `POST /blog/posts` و `PUT /blog/posts/{id}` (`api.ts:2878`)، `DELETE /blog/posts/{id}` (`api.ts:2907`) |
| ۱۶ | `/?tab=reports` | `src/pages/ReportsPage.tsx` (`ReportsPage`) | گزارش آماری کلان: کارت‌های عددی، نمودار میله‌ای ثبت‌نام‌ها، نمودار دایره‌ای وضعیت نوبت‌ها و توزیع رشته‌ها | `GET /admin/stats/reports` (`ReportsPage.tsx:24` → `api.ts:2912`) |
| *پوسته سراسری* | همه صفحات | `src/App.tsx` + `src/components/Sidebar.tsx` | بررسی نشست کاربر در بارگذاری اولیه، نمایش بج تعداد نظرات در انتظار، خروج از حساب | `GET /auth/me` (`App.tsx:113` → `api.ts:376`)، `GET /admin/testimonials?status=pending&per_page=1` (`App.tsx:157` → `api.ts:3855`)، `POST /auth/logout` (`App.tsx:189` → `api.ts:806`) |

---

### ۱-۲. کنترلرها و روت‌های بک‌اند (PHP) مرتبط با ادمین

> **وضعیت:** **نامطمئن** — کد سورس بک‌اند PHP (کنترلرها، فایل‌های روتینگ، میدل‌ویرها و سرویس‌ها) در این مخزن وجود ندارد.

تمام اندپوینت‌های زیر **صرفاً بر اساس فراخوانی‌های تعریف‌شده در کلاینت فرانت‌اند (`src/lib/api.ts`)** استخراج شده‌اند (پایه پیش‌فرض: `https://api.famoacademy.ir/api/v1` در `src/lib/api.ts:200`):

- **احراز هویت و پروفایل:**
  - `GET /auth/me` (`api.ts:376`) — مصرف‌شده در `App.tsx:113`
  - `POST /auth/logout` (`api.ts:806`) — مصرف‌شده در `App.tsx:189`
  - `POST /auth/login` (`api.ts:675`)، `POST /auth/verify-2fa` (`api.ts:720`)، `POST /auth/register` (`api.ts:759`)، `PUT /auth/profile` (`api.ts:403`)، `POST /auth/change-password` (`api.ts:419`)، `GET /health` (`api.ts:365`) — **در UI فعلی بدون مصرف‌کننده (Dead/Unused)** (`updateProfile` و `changePassword` فقط در `AdminProfileModal.tsx` بدون import استفاده شده‌اند).
- **آمار و لاگ فعالیت:**
  - `GET /admin/stats/dashboard` (`api.ts:888`)
  - `GET /admin/stats/reports` (`api.ts:2912`)
  - `GET /admin/activity-logs` (با fallback به `GET /admin/stats/activity-logs` و `GET /activity-logs`؛ `api.ts:461-470`)
  - `GET /admin/activity-logs/stats` (با fallback به `GET /admin/stats/activity-logs/stats`؛ `api.ts:648-654`)
- **دانش‌آموزان و والدین:**
  - `GET /students` (`api.ts:915`)، `GET /students/list` (`api.ts:944`)، `POST /students` (`api.ts:954`)، `PUT /students/{id}` (`api.ts:979`)، `DELETE /students/{id}` (`api.ts:1007`)
  - `POST /students/{id}/toggle-status` (`api.ts:1015`)، `POST /students/{id}/create-account` (`api.ts:1023`)، `POST /students/{id}/reset-password` (`api.ts:1033`)
  - `GET /students/{id}/parent-contacts` (`api.ts:3221`)، `POST /students/{id}/parent-contacts` (`api.ts:3237`)، `PUT /students/{id}/parent-contacts/{contactId}` (`api.ts:3256`)، `DELETE /students/{id}/parent-contacts/{contactId}` (`api.ts:3276`)
- **دوره‌ها و اشتراک‌ها:**
  - `GET /courses` (`api.ts:1042`)، `POST /courses` (`api.ts:1046`)، `PUT /courses/{id}` (`api.ts:1074`)، `DELETE /courses/{id}` (`api.ts:1109`)
  - `GET /subscriptions` (`api.ts:1114`)، `GET /students/{id}/subscriptions` (`api.ts:1162`)، `GET /subscriptions/{id}` (`api.ts:1196` — بدون مصرف در UI)، `POST /subscriptions` (`api.ts:1208`)، `PUT /subscriptions/{id}` (`api.ts:1251`)، `PATCH /subscriptions/{id}/status` (`api.ts:1297`)، `DELETE /subscriptions/{id}` (`api.ts:1341`)
- **شهریه (`/tuition/*`):**
  - `GET /tuition/term-suggestions` (`api.ts:4100`)، `POST /tuition/terms/bulk` (`api.ts:4133`)، `GET /tuition/terms` (`api.ts:4153`)، `GET /tuition/summary` (`api.ts:4177`)، `GET /tuition/terms/{id}` (`api.ts:4197`)، `PATCH /tuition/terms/{id}` (`api.ts:4215`)
  - `POST /tuition/terms/{id}/payments` (`api.ts:4240`)، `POST /tuition/payments/{id}/reverse` (`api.ts:4265`)، `GET /tuition/payments/{id}/receipt` (`api.ts:4394`)
  - `GET /tuition/students/{id}/statement` (`api.ts:4292`)، `GET /tuition/audit` (`api.ts:4310`)، `GET /tuition/export` (`api.ts:4350`)
- **اساتید، پشتیبان‌ها و تخصیص پشتیبان:**
  - `GET /instructors` (`api.ts:1350`)، `POST /instructors` (`api.ts:1362`)، `POST /instructors/{id}` (با `_method=PUT` برای FormData) یا `PUT /instructors/{id}` (`api.ts:1400-1434`)، `DELETE /instructors/{id}` (`api.ts:1437`)
  - `GET /supporters` (`api.ts:1446`)، `POST /supporters` (`api.ts:1523`)، `POST /supporters/{id}` (FormData با `_method=PUT`) یا `PUT /supporters/{id}` (`api.ts:1634`)، `DELETE /supporters/{id}` (`api.ts:1770`)
  - `GET /assignments/students` (`api.ts:1781`)، `POST /assignments` (`api.ts:1826`)، `DELETE /assignments/{studentId}` (`api.ts:1852`)، `GET /assignments/supporters/{supporterId}/students` (`api.ts:1866`)، `GET /assignments/students/{studentId}/history` (`api.ts:1894`)، `POST /assignments/initial-fill` (`api.ts:1922`)
- **نوبت‌دهی هفتگی و پیامک نوبت:**
  - `GET /appointments` (`api.ts:3124`)، `POST /appointments` و `PUT /appointments/{id}` (`api.ts:3158`)، `PATCH /appointments/{id}/status` (`api.ts:3192`)، `DELETE /appointments/{id}` (`api.ts:3209`)
  - `GET /appointments/sms/preview` (`api.ts:2943`)، `POST /appointments/sms/send` (`api.ts:3040`)، `GET /appointments/sms/log` (`api.ts:3084`)
- **حضور و غیاب روزانه (`/attendance/*`) و کلاس‌های رفع اشکال (`/tutoring/*`):**
  - `GET /attendance` (`api.ts:3294`)، `PUT /attendance/entries` (`api.ts:3329`)، `PATCH /attendance/{id}/times` (`api.ts:3353`)، `POST /attendance/guests` (`api.ts:3373`)، `GET /attendance/print` (`api.ts:3393` — بدون مصرف در UI)
  - `GET /tutoring/board` (`api.ts:3417`)، `GET /tutoring/me` (`api.ts:3442` — بدون مصرف در UI)، `PUT /tutoring/status` (`api.ts:3463`)، `GET /tutoring/students` (`api.ts:3479` — بدون مصرف در UI)، `POST /tutoring/sessions` (`api.ts:3502`)، `POST /tutoring/sessions/{id}/end` (`api.ts:3528`)، `POST /tutoring/classrooms` (`api.ts:3548`)، `DELETE /tutoring/classrooms/{id}` (`api.ts:3579`)
- **آزمون‌ها، کارنامه‌ها، لرنیتو و درخت سرفصل‌ها:**
  - `GET /exams/dates` (`api.ts:1950`)، `GET /exams/students` (`api.ts:1972`)، `GET /exams/details` (`api.ts:2002`)، `GET /exams` (`api.ts:2038, 2083`)، `POST /exams/entry` (`api.ts:2510`)، `PATCH /exams/{id}` (`api.ts:2135`)، `PUT /exams/comments` (`api.ts:2265`)
  - `GET /exams/share-links` (`api.ts:2293`)، `POST /exams/share-links` (`api.ts:2325`)، `POST /exams/share-links/send-sms` (`api.ts:2354`)، `DELETE /exams/share-links/{id}` (`api.ts:2383`)، `GET /public/exams/shared/{token}` (`api.ts:2405`)
  - `GET /admin/lernito/shelves` (`api.ts:2527`)، `GET /students/{id}/shelves` (`api.ts:2564` — بدون مصرف در UI)، `POST /students/{id}/shelves` (`api.ts:2586`)، `DELETE /students/{id}/shelves/{shelfId}` (`api.ts:2604`)
  - `GET /exam-sessions` (`api.ts:2615`)، `POST /exam-sessions` (`api.ts:2653`)، `GET /exam-sessions/{id}` (`api.ts:2676`)، `PUT /exam-sessions/{id}/topics` (`api.ts:2688`)، `POST /exam-sessions/{id}/recalculate` (`api.ts:2706`)
  - `GET /curriculum/autocomplete` (`api.ts:2718`)، `GET /curriculum/nodes` (`api.ts:2757` — بدون مصرف در UI)، `GET /curriculum/nodes/{id}/path` (`api.ts:2786`)
- **فایل‌ها، وبلاگ، قبولی‌ها، نظرات و اندپوینت‌های عمومی:**
  - `GET /files` (`api.ts:2806`)، `POST /files` (`api.ts:2810`)، `DELETE /files/{id}` (`api.ts:2840`)
  - `GET /blog/posts` (`api.ts:2845`)، `GET /blog/posts/{id}` (`api.ts:2865`)، `POST /blog/posts` و `PUT /blog/posts/{id}` (`api.ts:2878`)، `DELETE /blog/posts/{id}` (`api.ts:2907`)
  - `GET /admin/admissions` (`api.ts:3596`)، `GET /admin/admissions/{id}` (`api.ts:3653` — بدون مصرف در UI)، `POST /admin/admissions` (`api.ts:3670`)، `POST/PUT /admin/admissions/{id}` (`api.ts:3704`)، `PATCH /admin/admissions/{id}/status` (`api.ts:3739`)، `DELETE /admin/admissions/{id}` (`api.ts:3766`)
  - `GET /admin/testimonials` (`api.ts:3781, 3855`)، `POST /admin/testimonials` (`api.ts:3869`)، `PUT /admin/testimonials/{id}` (`api.ts:3907`)، `PATCH /admin/testimonials/{id}/moderate` (`api.ts:3958`)، `POST /admin/testimonials/bulk-reject` (`api.ts:3993`)، `DELETE /admin/testimonials/{id}` (`api.ts:4038`)
  - اندپوینت‌های `/public/*` تعریف‌شده ولی **بدون مصرف در UI**: `GET /public/courses` (`api.ts:816`)، `GET /public/instructors` (`api.ts:824`)، `GET /public/supporters` (`api.ts:832`)، `GET /public/blog/categories` (`api.ts:840`)، `GET /public/blog/posts` (`api.ts:848`)، `GET /public/blog/posts/{slug}` (`api.ts:865`)، `GET /public/blog/categories/{slug}` (`api.ts:875`).

---

## ۲. قابلیت‌ها (Feature Inventory) و تفکیک عملیاتی در برابر مدیریتی

| ماژول | قابلیت‌های پیاده‌سازی‌شده (CRUD، گزارش، خروجی، چاپ، جستجو، فیلتر) | ماهیت عملیات | پیشنهاد جایگاه پس از تقسیم |
|---|---|---|---|
| **دانش‌آموزان** (`StudentsPage.tsx`) | CRUD کامل، فعال/غیرفعال‌سازی (`toggleStudentStatus`)، ایجاد حساب (`createStudentAccount`)، ریست رمز (`resetStudentPassword`)، جستجو (نام/موبایل/کدملی)، فیلتر رشته/پایه/وضعیت، مرتب‌سازی ۵ ستونه (`STUDENTS_SORT_CONFIG:39-51`)، صفحه‌بندی، دسترسی سریع به مودال اشتراک، پشتیبان و صورت‌حساب شهریه | **مدیریتی / پیکربندی** (به‌جز مشاهده سریع پرونده در عملیات) | پنل ادمین باقی‌مانده |
| **دوره‌ها و اشتراک‌ها** (`CoursesPage.tsx`, `StudentSubscriptionsModal.tsx`) | CRUD دوره‌ها (نام، قیمت پایه، گرادیان، ترتیب)؛ CRUD اشتراک‌های شاگرد در دوره؛ تعیین شهریه ماهانه اختصاصی + معافیت صفر + دلیل اجباری تغییر مبلغ (`SubscriptionMonthlyFeeField`)؛ قفل شدن وضعیت اشتراک در صورت داشتن ترم شهریه؛ جستجو، فیلتر دوره/وضعیت/فعال، ۴ کارت KPI | **مدیریتی / پیکربندی** | پنل ادمین باقی‌مانده |
| **شهریه و پرداخت‌ها** (`TuitionPage.tsx`, `components/tuition/*`) | جدول ترم‌ها با مرتب‌سازی ۶ ستونه و فیلتر (جستجو، تسویه، وضعیت ترم، معوق، بازه سررسید شمسی)، ۴ کارت KPI از `/tuition/summary`، ثبت پرداخت، ابطال پرداخت (reversal)، ویرایش مبلغ/سررسید و لغو ترم (فقط ادمین)، تخصیص دسته‌جمعی ترم ۲۸ روزه (`/term-suggestions` و `/terms/bulk`)، صورت‌حساب کامل شاگرد، **چاپ رسید** (`TuitionPrintSheet`)، **خروجی Excel و CSV** (`/tuition/export`)، لاگ ممیزی مالی (فقط ادمین) | **مختلط** (ثبت پرداخت و رسید: عملیات روزانه مالی؛ ویرایش مبلغ، ابطال، تخصیص ترم و ممیزی: مدیریتی) | پنل ادمین باقی‌مانده (و بخش ثبت پرداخت برای پشتیبان) |
| **نوبت‌دهی هفتگی و پیامک** (`AppointmentsPage.tsx` تب‌های `sheet` و `list`) | شیت هفتگی زمان‌بندی دانش‌آموزان به تفکیک ۳ رشته (تجربی/ریاضی/انسانی)، ثبت/ویرایش/حذف گروهی نوبت‌ها، مدیریت شماره تماس والدین (`parent-contacts`)، پیش‌نمایش و ارسال پیامک یادآوری نوبت (`/appointments/sms/send`)، کشوی تاریخچه پیامک با فیلتر وضعیت، تب فهرست صفحه‌بندی‌شده با مرتب‌سازی ۴ ستونه و auto-refresh هر ۳۰ ثانیه (`AppointmentsPage.tsx:601-612`) | **عملیات روزانه / هفتگی** | پنل مدیر داخلی (یا مشترک با ادمین/پشتیبان) |
| **حضور و غیاب روزانه و کلاس‌های رفع اشکال** (`AppointmentsPage.tsx` تب `remedial`) | انتخاب تاریخ شمسی و رشته، ثبت ۴ مهر زمانی برای هر شاگرد (`arrived_at`, `exam_started_at`, `exam_ended_at`, `departed_at`)، افزودن دانش‌آموز مهمان (`addAttendanceGuest`)، ماتریس تیک کلاس‌های رفع اشکال (در حال کلاس / اتمام / تیک)، شروع و پایان جلسه رفع اشکال (`startTutoringSession` / `endTutoringSession`)، افزودن/حذف ستون کلاس (`createTutoringClassroom` / `deleteTutoringClassroom`)، تغییر وضعیت حضور استاد (`ready`/`break`/`absent`)، جستجو و فیلتر وضعیت، **بدون چاپ در UI** (اندپوینت `getAttendancePrint` پیاده شده اما دکمه‌ای ندارد) | **عملیات روزانه (هسته اصلی)** | **تقسیم بین پنل مدیر داخلی** (حضور، مهمان، ارجاع به کلاس، ماتریس تیک، مدیریت ستون کلاس) و **پنل مدرس** (مشاهده شاگردان کلاس خود، شروع/پایان جلسه، وضعیت استاد) |
| **آزمون‌ها و کارنامه** (`ExamsPage.tsx`, `WeeklyRankingView.tsx`) | ۴ نما: تاریخ‌های آزمون (فیلتر ماه)، فهرست تخت نتایج (فیلتر شاگرد و بازه تاریخ، مرتب‌سازی و صفحه‌بندی)، شرکت‌کنندگان هر تاریخ، کارنامه تفصیلی شاگرد با نمودار روند ۵ آزمون؛ **چاپ کارنامه A4** (`ExamReportCardPrintSheet`)؛ **رتبه‌بندی هفتگی و چاپ** با حالت بدون درصد و تجمیع پایه‌های ۷-۹ تحت «راهنمایی» (`WeeklyRankingView.tsx`)؛ ویرایش نمره (`EditExamResultModal` برای ادمین/استاد)؛ ثبت نظر استاد/مشاور (`ExamCommentsSection`)؛ ساخت/ابطال لینک ۱۴ روزه و ارسال پیامک کارنامه (`ExamShareLinksModal`)؛ استانداردسازی داده‌های قدیمی (`ExamStandardizeModal` فقط ادمین) | **عملیات روزانه** (به‌جز استانداردسازی داده‌های قدیمی که مدیریتی است) | پنل ادمین + **پنل مدرس** (مشاهده کارنامه، ثبت نظر و ویرایش نمره در حد مجاز) + احتمالاً چاپ کارنامه در پنل مدیر داخلی |
| **ثبت نتایج آزمون** (`ExamEntryPage.tsx`) | انتخاب شاگرد و تاریخ شمسی (حفظ تاریخ بین ثبت‌ها)، سایدبار چپ چسبان با شلف‌های لرنیتو و پین‌کردن شلف به شاگرد، اتصال/بازمحاسبه جلسه آزمون (`exam-sessions`)، ادغام سریع دروس (منوی ردیف + Drag & Drop + Undo)، ورود سریع با کلید Enter، ثبت نتیجه، **چاپ مستقیم کارنامه از بنر موفقیت** و لیست ثبت‌های همین نشست | **عملیات روزانه** | پنل مدیر داخلی (یا مشترک با ادمین/اپراتور آزمون) |
| **فایل‌های آزمون** (`FilesPage.tsx`) | آپلود فایل PDF/تصویر برای شاگرد با انتخاب درس، مشاهده/دانلود لینک، حذف فایل (فیلد `examDate` در فرم هست اما ارسال نمی‌شود!) | **عملیات روزانه** | پنل مدیر داخلی / پنل ادمین |
| **اساتید** (`InstructorsPage.tsx`) | CRUD اساتید (نام، عنوان، درس، بیوگرافی، عکس، ترتیب) | **مدیریتی / پیکربندی** | پنل ادمین باقی‌مانده |
| **پشتیبان‌ها و تخصیص** (`SupportersPage.tsx`) | CRUD پشتیبان‌ها (نام، موبایل، پایه، رشته، `chat_id` تلگرام، عکس، توضیحات، وضعیت، رمز)؛ مشاهده شاگردان هر پشتیبان؛ جدول تخصیص با جستجو و فیلترهای متعدد؛ تخصیص/لغو تکی + تاریخچه؛ تخصیص خودکار اولیه با پیش‌نمایش (`initial-fill`) | **مدیریتی / پیکربندی** | پنل ادمین باقی‌مانده |
| **قبولی‌ها** (`AdmissionsPage.tsx`) | CRUD قبولی‌های کنکور/المپیاد/تیزهوشان، صف خوش‌بینانه (`useOptimisticQueue`) با مدیریت خطای شبکه و ۴۲۲، کنترل اجباری رضایت‌نامه (`consent_obtained`)، انتشار/لغو انتشار، جستجو، فیلتر سال و وضعیت، مرتب‌سازی ۶ ستونه | **مدیریتی / محتوایی** | پنل ادمین باقی‌مانده |
| **نظرات** (`TestimonialsPage.tsx`) | صف بررسی (در انتظار/تأییدشده/ردشده)، تأیید تکی، رد تکی با دلیل، رد دسته‌جمعی (بسته‌های ۱۰۰تایی)، CRUD مستقیم توسط ادمین با اتصال به دوره/استاد، جستجو | **مدیریتی / محتوایی** | پنل ادمین باقی‌مانده |
| **وبلاگ** (`BlogPage.tsx`) | CRUD مقالات، ویرایشگر Rich Text، آپلود تصویر کاور، فیلدهای SEO (`meta_title`, `meta_description`, `keywords`, `slug`)، پیش‌نویس/انتشار | **مدیریتی / محتوایی** | پنل ادمین باقی‌مانده |
| **داشبورد، گزارش‌ها و لاگ فعالیت** (`OverviewPage`, `ReportsPage`, `ActivityLogsPage`) | نمای کلی KPI، گزارش نموداری ثبت‌نام/نوبت/رشته، رصد جامع لاگ فعالیت کادر با فیلتر نقش/ماژول/اکشن/بازه تاریخ/UID/PID و نمودار فعال‌ترین افراد | **مدیریتی / نظارتی** | پنل ادمین باقی‌مانده |
| **آنالیتیکس** (`AnalyticsPage.tsx`) | UI نمایشی با داده‌های ساختگی ثابت (فیلترها بی‌اثرند) | **کد آزمایشی / Mock** | نیازمند تصمیم حذف یا پیاده‌سازی واقعی در پنل ادمین |

---

## ۳. احراز هویت و دسترسی (Auth & Authorization)

### ۳-۱. جریان لاگین ادمین (شامل SMS / 2FA)

- **فرانت‌اند این مخزن صفحه لاگین ندارد.** احراز هویت به سامانه خارجی **SSO** در آدرس `https://auth.famoacademy.ir` (تنظیم‌پذیر با `VITE_AUTH_URL` یا `window.FAMO_ENV.AUTH_URL` در `src/lib/api.ts:202, 232-238`) واگذار شده است.
- متد `API.getLoginRedirectUrl()` (`src/lib/api.ts:275-279`) آدرس `https://auth.famoacademy.ir/?redirect=<currentHref>` را می‌سازد و `App.tsx:124-139` در صورت ناموفق بودن `GET /auth/me` کاربر را به آن هدایت می‌کند.
- هنگام بازگشت از `auth.famoacademy.ir`، تابع `API.consumeUrlToken()` (`src/lib/api.ts:281-289`) در ابتدای `App.tsx:108` اجرا می‌شود، پارامتر `?token=...` را از URL می‌خواند، در `localStorage['famo_jwt']` ذخیره می‌کند و کل query string را با `window.history.replaceState` پاک می‌کند.
- **وضعیت 2FA / SMS:** در `src/lib/api.ts:675-757` دو متد بلااستفاده `API.login()` (`POST /auth/login`) و `API.verify2fa()` (`POST /auth/verify-2fa`) وجود دارد. در پاسخ `login` فیلدهای `requires_2fa` و `email_mask` تعریف شده (`api.ts:681-687`) و اشاره‌ای به SMS OTP نشده است. **جریان واقعی لاگین با پیامک یا 2FA در `auth.famoacademy.ir` و بک‌اند PHP: نامطمئن.**

### ۳-۲. نوع توکن و محل نگهداری آن

- **نوع توکن:** Bearer JWT (در `src/lib/api.ts:248-261` با کلید `famo_jwt` شناخته می‌شود؛ ساختار دقیق Claims، الگوریتم امضا، زمان انقضا و Refresh Token در بک‌اند: **نامطمئن**).
- **ترتیب خواندن توکن در کلاینت** (`FamoApiClient.getToken` در `src/lib/api.ts:248-261`):
  1. `localStorage.getItem('famo_jwt')`
  2. کوکی‌های مرورگر (`document.cookie`) به ترتیب کلیدهای `famo_jwt`، `token`، `access_token`
- **نحوه ارسال در هر درخواست** (`FamoApiClient.getHeaders` و `fetch` در `src/lib/api.ts:291-311`):
  - هدر `Authorization: Bearer <token>` (در صورت وجود توکن)
  - به‌علاوه `credentials: 'include'` برای ارسال خودکار کوکی‌های احتمالی HttpOnly سمت سرور.
- **خروج (`API.logout` در `src/lib/api.ts:806-814`):** درخواست `POST /auth/logout` می‌فرستد، `localStorage.removeItem('famo_jwt')` را اجرا می‌کند و سپس `App.tsx:190` کاربر را به `auth.famoacademy.ir` ریدایرکت می‌کند (کوکی‌های `famo_jwt`/`token` را از سمت کلاینت پاک نمی‌کند؛ پاک‌سازی کوکی HttpOnly در سرور: **نامطمئن**).

### ۳-۳. نقش‌های موجود و مکان‌های بررسی نقش

در `src/types.ts:534` فقط **۴ نقش** تعریف شده است:
```ts
export type UserRole = 'admin' | 'supporter' | 'student' | 'teacher';
```
> **نکته کلیدی برای تقسیم پنل‌ها:** نقش **`internal_manager` (مدیر داخلی)** در حال حاضر هیچ وجودی در تایپ‌ها، هلپرها یا UI این پروژه ندارد (وضعیت آن در بک‌اند: **نامطمئن**).

**آیا سیستم Permission مجزا وجود دارد؟**
- در فرانت‌اند: **خیر** — هیچ ساختار Permission/Capability (مانند `can('tuition.write')`) وجود ندارد؛ تمام کنترل‌های دسترسی به صورت بررسی مستقیم رشته `role` (Role-Based) پیاده شده‌اند.
- در بک‌اند PHP (میدل‌ویرها، گاردها، Policyها): **نامطمئن**.

**فهرست دقیق تمام نقاط بررسی نقش در کد فرانت‌اند:**

| فایل و خط | تابع / منطق | نقش‌های مجاز | اثر در UI |
|---|---|---|---|
| `src/lib/admissions-testimonials.ts:40-42` | `canAccessAdminOnlySections(role)` | فقط `'admin'` | مخفی‌سازی آیتم‌های `admissions` و `testimonials` در `Sidebar.tsx:86` و گارد صفحه‌ای در `AdmissionsPage.tsx:101, 651` و `TestimonialsPage.tsx:64, 332` |
| `src/lib/tuition.ts:110-113` | `canAccessTuition(role)` | `'admin'` یا `'supporter'` | مخفی‌سازی آیتم `tuition` در `Sidebar.tsx:87`، دکمه شهریه در `StudentsPage.tsx:78, 494` و گارد صفحه‌ای در `TuitionPage.tsx:103, 359` |
| `src/lib/tuition.ts:115-117` | `canManageTuitionAdmin(role)` | فقط `'admin'` | نمایش زیرتب لاگ ممیزی در `TuitionPage.tsx:104, 149, 574`، ویرایش مبلغ/ابطال/لغو ترم در `TuitionTermDetailsModal`، ساخت دسته‌جمعی در `TuitionSuggestionsTab`، و ویرایش فیلد `monthly_fee` در `CoursesPage.tsx:68, 401` و `StudentSubscriptionsModal.tsx` |
| `src/lib/exam-math.ts:651-654` | `canEditExamResults(role)` | `'admin'` یا `'teacher'` | نمایش دکمه و مودال ویرایش نمره آزمون (`EditExamResultModal`) در `ExamsPage.tsx:133, 2154` |
| `src/pages/ExamsPage.tsx:249` | `if (effectiveRole === 'student') return;` | غیر از `'student'` | جلوگیری از فراخوانی `GET /students/list` برای نقش دانش‌آموز |
| `src/pages/ExamsPage.tsx:384` | `if (effectiveRole === 'teacher')` | `'teacher'` | دور زدن `GET /exams/students` (که طبق کامنت خط ۳۸۲ برای `teacher` خطای `403` می‌دهد) و گروه‌بندی نتایج از `GET /exams` |
| `src/pages/ExamsPage.tsx:981, 2165` | `effectiveRole === 'admin'` | فقط `'admin'` | نمایش دکمه و مودال «استانداردسازی داده‌های قبلی» (`ExamStandardizeModal`) |
| `src/App.tsx:151` | `if (canAccessAdminOnlySections(userRole))` | فقط `'admin'` | واکشی تعداد نظرات در انتظار (`getTestimonialsPendingCount`) برای بج سایدبار |
| `src/pages/OverviewPage.tsx` تا `AppointmentsPage.tsx` (بقیه ۱۲ صفحه) | **هیچ بررسی نقشی در فرانت وجود ندارد** | هر کاربری با دسترسی به صفحه | در `App.tsx:227-273` هیچ گارد صفحه‌ای برای `students`, `courses`, `instructors`, `supporters`, `appointments`, `exam_entry`, `files`, `blog`, `reports`, `activity_logs`, `overview` وجود ندارد و منوی آن‌ها در `Sidebar.tsx:43-66` برای هر نقش نمایش داده می‌شود. |

---

## ۴. مدل داده (Data Model)

> **وضعیت کلی دیتابیس:** **نامطمئن** — هیچ فایل SQL، مایگریشن، یا مدل ORM/PDO بک‌اند در این مخزن موجود نیست. نام دقیق جداول دیتابیس، نوع ستون‌ها (`INT`/`BIGINT`/`ENUM`), کلیدهای خارجی (`FOREIGN KEY`)، قیدهای `UNIQUE` و ایندکس‌ها در سرور قابل تأیید مستقیم نیستند.

اطلاعات زیر صرفاً **موجودیت‌ها و فیلدهایی هستند که از تایپ‌ها (`src/types.ts`) و قراردادهای `src/lib/api.ts` مشاهده شده‌اند**:

### ۴-۱. موجودیت‌های مشاهده‌شده در قرارداد API فرانت‌اند

1. **کاربر احراز هویت شده (`User` در `src/types.ts:536-547`):**
   - `id`, `username`, `full_name`, `email`, `phone`, `role` (`admin|supporter|student|teacher`), `linked_id`, `is_active`, `has_2fa`, `last_login`, `created_at`
2. **دانش‌آموز و والدین (`Student` در `src/types.ts:24-39`, `ParentContact` در `src/types.ts:1158-1171`):**
   - دانش‌آموز: `id`, `user_id?`, `name`, `phone`, `national_id`, `grade` (۷–۱۲), `field`, `status`/`is_active`, `created_at`
   - والدین: `id`, `student_id`, `parent_name`, `relationship` (`father|mother|guardian|other`), `phone`, `is_primary`, `created_at`
3. **دوره و اشتراک (`Course` در `src/types.ts:41-52`, `Subscription` در `src/types.ts:62-84`):**
   - دوره: `id`, `name`, `icon`, `gradient_color_from`, `gradient_color_to`, `description`, `price`, `display_order`
   - اشتراک: `id`, `course_id`, `student_id`, `status` (`active|pending|cancelled|expired|rejected`), `is_active`, `monthly_fee`, `has_terms`, `terms_count`, `tuition_status`, `note`, `started_at`, `end_at`, `created_at`, `updated_at`
4. **شهریه (`TuitionTerm`, `TuitionPayment`, `TuitionAuditLogEntry` در `src/types.ts:1443-1560`):**
   - ترم: `id`, `subscription_id`, `term_number`, `student`, `course`, `start_date`, `end_date`, `due_date`, `amount`, `paid_total`, `remaining`, `settlement` (`paid|partial|unpaid|exempt`), `is_overdue`, `adjustment_reason`, `status` (`open|closed|cancelled`), `created_at`
   - پرداخت: `id`, `term_id`, `kind` (`payment|reversal`), `amount`, `reverses_payment_id`, `paid_on`, `method` (`cash|card_transfer|gateway`), `reference`, `note`, `recorded_by`, `is_reversed`, `created_at`
   - لاگ ممیزی شهریه: `id`, `action`, `entity_type`, `entity_id`, `actor`, `reason`, `before`, `after`, `created_at`
5. **اساتید (`Instructor` در `src/types.ts:86-98`):**
   - `id`, `name`, `title`, `subject`, `description`, `image_url`, `display_order`, `created_at`
6. **پشتیبان‌ها و تخصیص (`Supporter` در `src/types.ts:100-118`, `StudentSupporterAssignment*` در `src/types.ts:120-210`):**
   - پشتیبان: `id`, `name`, `phone`, `grade`, `field`, `description`, `avatar`/`avatar_url`, `is_active`, `chat_id`, `replied_count`, `pending_count`
   - تخصیص: نگاشت `student_id ↔ supporter_id` با تاریخچه (`assigned_at`, `unassigned_at`, `note`, `actor`)
7. **نوبت‌دهی هفتگی و لاگ پیامک (`AppointmentRecord`, `AppointmentSmsLogItem` در `src/types.ts:1185-1350`):**
   - نوبت: `id`, `student_id`, `supporter_id?`, `appointment_date`, `start_time`, `end_time`, `status`, `description`
   - لاگ پیامک: `id`, `student_id`, `mobile`/`mobile_mask`, `status` (`sent|failed|skipped_no_phone`), `sent_at`, `last_error`
8. **حضور و غیاب روزانه و رفع اشکال (`AttendanceEntry`, `TutoringBoardClass`, `TutoringSession` در `src/types.ts:1355-1440`):**
   - حضور روزانه: `id`, `attendance_date`, `student_id` (یا `guest_name`), `field`, `arrived_at`, `exam_started_at`, `exam_ended_at`, `departed_at`, `removed`
   - کلاس رفع اشکال و جلسه: `classroom` (`id`, `name`/`class_name`, `teacher_name`, `instructor_id?`, `teacher_status`: `ready|break|absent`), `session` (`id`, `classroom_id`, `student_id`, `started_at`, `ended_at`, `status`)
9. **آزمون، سرفصل، شلف لرنیتو، کارنامه، کامنت، لینک اشتراک و فایل‌ها:**
   - نتیجه آزمون (`ExamListItem` / `SubjectResult` در `src/types.ts:212-380`): `id`, `student_id`, `file_id`, `exam_date`, `exam_session_id`, `exam_session_topic_id`, `subject_id`, `topic_ids[]`, `subject`, `chapter`, `total_q`, `correct`, `wrong`, `skipped`, `percentage`, `created_at`
   - جلسه آزمون و شلف لرنیتو (`LernitoShelf`, `ExamSession`, `ExamSessionTopic` در `src/types.ts:280-360`): اتصال `(student_id, shelf_id, exam_date)` به آرایه `topics` با `auto_count`, `is_manual`, `merged_sources`
   - درخت سرفصل (`CurriculumNode` در `src/types.ts:260-279`): گره‌های سلسله‌مراتبی درس/فصل/مبحث با `parent_id` و مسیر `/curriculum/nodes/{id}/path`
   - نظرات کارنامه (`ExamComment` در `src/types.ts:382-395`): `id`, `student_id`, `exam_date`, `teacher_user_id`, `author_name`, `author_role`, `body`
   - لینک اشتراک کارنامه (`ExamShareLinkItem` در `src/types.ts:400-420`): `id`, `student_id`, `exam_date`, `status` (`active|expired|revoked`), `expires_at`, `revoked_at`, `sms_sent_at`, `last_viewed_at`
   - فایل آزمون (`ExamFile` در `src/types.ts:440-460`): `id`, `student_id`, `subject`, `file_path`/`url`, `created_at`
10. **محتوا و لاگ کادر:**
    - `BlogPost` (`src/types.ts:465-490`)، `AdmissionRecord` (`src/types.ts:990-1040`)، `TestimonialRecord` (`src/types.ts:1060-1120`)، `staff_activity_logs` (نام جدول صرفاً در کامنت `src/lib/activity-log.ts:165, 880` ذکر شده؛ ساختار واقعی جدول در DB: **نامطمئن**).

### ۴-۲. رابطه‌ی `users` با `students`، `supporters` و `teachers/instructors`

> **توجه:** وجود یا عدم وجود FK واقعی و تریگر/سینک سمت دیتابیس **نامطمئن** است. موارد زیر صرفاً شواهد قابل استناد در کد فرانت‌اند هستند:

- **`users` ↔ `students`:**
  - فیلد `user_id?: number | null` روی `Student` وجود دارد (`src/types.ts:26`, `StudentsPage.tsx:471`).
  - در `StudentsPage.tsx:257, 885` هنگام افزودن دانش‌آموز، پیام می‌گوید حساب کاربری با شماره موبایل و رمز پیش‌فرض `1234` ساخته می‌شود؛ همچنین اندپوینت‌های صریح `POST /students/{id}/create-account` (`api.ts:1023`) و `POST /students/{id}/reset-password` (`api.ts:1033`) نشان می‌دهد ممکن است دانش‌آموزانی **بدون حساب کاربری (`user_id = null`)** وجود داشته باشند و همگام‌سازی خودکار مطلق نباشد.
- **`users` ↔ `supporters`:**
  - در فرم ویرایش پشتیبان (`SupportersPage.tsx:324` و `api.ts:1645`) فیلد `password` به `PUT /supporters/{id}` ارسال می‌شود و در `ActivityLogsPage.tsx:477-482, 950` دو شناسه مجزا نمایش داده می‌شود: `actor_user_id` (`UID`) و `actor_linked_id` (`PID` / شناسه پروفایل؛ همچنین `User.linked_id` در `src/types.ts:542`). اما روی تایپ `Supporter` (`src/types.ts:100-118`) فیلد `user_id` تعریف نشده است. مکانیزم سینک دقیق در DB: **نامطمئن**.
- **`users` ↔ `teachers` (`instructors`):**
  - در `InstructorsPage.tsx` (کل فایل) هیچ فیلدی برای `phone`، `username`، `password` یا `user_id` وجود ندارد و `Instructor` صرفاً پروفایل نمایشی سایت (نام، عنوان، درس، بیو، عکس) است (`src/types.ts:86-98`).
  - در مقابل، در سیستم احراز هویت و لاگ فعالیت (`User.role = 'teacher'`، `ExamComment.teacher_user_id` در `src/types.ts:386`، `GET /tutoring/me` و `PUT /tutoring/status` در `api.ts:3442-3477`) نقش `teacher` وجود دارد. اینکه جدول `instructors` به `users` با FK متصل است یا جدول جداگانه‌ای برای `teachers` وجود دارد یا از `users.linked_id` استفاده می‌شود: **نامطمئن**.

### ۴-۳. مسیر ثبت آزمون، زمان شروع/پایان آزمون، کارنامه و پاسخ‌برگ (مشاهده‌شده در فرانت)

1. **زمان شروع و پایان آزمون (Attendance):**
   - از مسیر `PATCH /api/v1/attendance/{id}/times` (`src/lib/api.ts:3353-3371`) با فیلدهای `arrived_at`, `exam_started_at`, `exam_ended_at`, `departed_at` در تب `remedial` صفحه `AppointmentsPage.tsx:1375-1429` ثبت می‌شود. این زمان‌ها به رکورد حضور روزانه وصل‌اند و در فرانت هیچ پیوندی به `exam_session_id` یا جدول نتایج آزمون ندارند (ارتباط آن‌ها در DB: **نامطمئن**).
2. **ساخت جلسه آزمون و ثبت نمرات (کارنامه):**
   - **مسیر اول (با شلف لرنیتو):** در `ExamEntryPage.tsx:377-405` ابتدا `POST /exam-sessions` (`student_id`, `shelf_id`, `exam_date`) زده می‌شود؛ در صورت ویرایش/ادغام دروس `PUT /exam-sessions/{id}/topics` (`ExamEntryPage.tsx:810`) و سپس `POST /exams/entry` (`ExamEntryPage.tsx:844` با `exam_session_id` و آرایه `subjects`).
   - **مسیر دوم (دستی بدون شلف):** مستقیم `POST /exams/entry` با `exam_session_id: null` (`ExamEntryPage.tsx:837-844`).
   - **ویرایش بعدی نمره:** `PATCH /exams/{id}` از `EditExamResultModal.tsx:159` (`ExamsPage.tsx`).
   - **کارنامه:** از تجمیع ردیف‌های یک `(exam_date, student_id)` در `GET /exams/details` ساخته می‌شود، همراه با نظرات `PUT /exams/comments` (`ExamCommentsSection.tsx:77`) و لینک اشتراک `POST /exams/share-links` (`ExamShareLinksModal.tsx:143`). چاپ کارنامه کاملاً سمت کلاینت (`window.print()`) با کامپوننت `ExamReportCardPrintSheet.tsx` انجام می‌شود.
3. **پاسخ‌برگ / فایل آزمون:**
   - از طریق `FilesPage.tsx:67` → `POST /files` (`multipart/form-data` شامل `student_id`, `subject`, `file`) آپلود می‌شود. در `ExamListItem` فیلد `file_id?: number | null` وجود دارد (`src/types.ts` / `exam-math.ts:908`) اما در `ExamEntryPage.tsx` یا `FilesPage.tsx` هیچ UI برای اتصال `file_id` به رکورد آزمون پیاده‌سازی نشده است (ذخیره‌سازی فایل و ارتباط در DB: **نامطمئن**).

---

## ۵. وابستگی‌ها و کدهای مشترک

### ۵-۱. کد مشترک با سایر پنل‌ها (`dashboard`، `nobat`، `plan`، ربات تلگرام)

> **وضعیت:** **نامطمئن** — مخزن یا پوشه کد هیچ‌یک از پنل‌های دیگر (`dashboard`, `nobat`, `plan`, `auth`, ربات تلگرام) در این workspace وجود ندارد. بنابراین امکان بررسی اشتراک کتابخانه، پکیج یا کد بک‌اند بین آن‌ها وجود ندارد.

نقاط تماس مشاهده‌شده در همین مخزن با اکوسیستم بیرونی Famo:
- **سایت اصلی (`https://famoacademy.ir`):** تنظیم‌شده با `VITE_MAIN_SITE_URL` (`api.ts:201`, `.env.example:2`)؛ لینک بازگشت در `Sidebar.tsx` و ساخت لینک کارنامه عمومی (`/public/exams/shared/{token}` در `api.ts:2405`).
- **سامانه احراز هویت (`https://auth.famoacademy.ir`):** تنظیم‌شده با `VITE_AUTH_URL` (`api.ts:202`, `.env.example:3`) برای ریدایرکت ورود و خروج (`App.tsx:128, 190`).
- **بک‌اند مرکزی (`https://api.famoacademy.ir/api/v1`):** تنظیم‌شده با `VITE_API_BASE` (`api.ts:200`, `.env.example:1`).
- **نشانه‌های غیرمستقیم ربات تلگرام:**
  - فیلد `chat_id` در فرم پشتیبان (`SupportersPage.tsx:109, 280, 323`)
  - فیلتر شدن مسیر `/bot/ping` در `describeApiMutation` (`src/lib/activity-log.ts:307`)

### ۵-۲. سرویس‌های خارجی و وابستگی‌ها

| سرویس / وابستگی | شواهد در کد | وضعیت جزئیات سمت سرور |
|---|---|---|
| **پیامک (SMS / ملی‌پیامک)** | کامنت `Melipayamak SMS Modal` در `ExamsPage.tsx:2143`؛ اندپوینت‌های `GET /appointments/sms/preview`, `POST /appointments/sms/send`, `GET /appointments/sms/log` (`api.ts:2943-3122`) و `POST /exams/share-links/send-sms` (`api.ts:2354`) | پیکربندی پنل پیامک، قالب‌ها و صف ارسال در بک‌اند: **نامطمئن** |
| **لرنیتو (Lernito)** | `GET /admin/lernito/shelves` (`api.ts:2527`)، فیلدهای `lernito_id`, `lernito_created_at`, `lernito_modified_at` (`src/types.ts:284-293`, `src/lib/exam-curriculum.ts:108-127`) | نحوه همگام‌سازی/کران با API لرنیتو در سرور: **نامطمئن** |
| **CDN و فایل‌های مدیا** | ارجاع به `https://cdn.famoacademy.ir/avatars/1.jpg` در تست `src/lib/logic.test.ts:747` و پیشوند سخت‌کد شده `https://api.famoacademy.ir` در `src/lib/image-upload.ts:1` | سرویس ذخیره‌سازی (دیسک محلی/S3/CDN) در سرور: **نامطمئن** |
| **فونت Google Fonts** | بارگذاری فونت `Vazirmatn` از `fonts.googleapis.com` در `index.html:13-15` | وابستگی مستقیم کلاینت به اینترنت برای فونت |
| **Redis / Queue / WebSocket** | **هیچ اشاره‌ای** در کد فرانت‌اند وجود ندارد (نه WebSocket، نه SSE/EventSource) | استفاده از Redis یا صف در بک‌اند: **نامطمئن** |
| **پکیج‌های فرانت‌اند (`package.json`)** | `react` 19.2.3، `react-dom` 19.2.3، `lucide-react` 0.562.0، `vite` 6.2.0، `tailwindcss` 4.1.17، `@tailwindcss/vite`، `typescript` ~5.8.2، `tsx` (برای اجرای تست‌های `node:test`) | بسیار سبک و بدون وابستگی به Redux یا React Query |

---

## ۶. نقاط کوپلینگ و ریسک تقسیم

### ۶-۱. بخش‌های به‌شدت کوپل‌شده (Coupled) در پنل ادمین فعلی

1. **مونولیت `src/pages/AppointmentsPage.tsx` (۳٬۸۰۹ خط):**
   - سه دامنه کاملاً متفاوت را در یک فایل و یک state-tree در هم تنیده است: (الف) شیت نوبت هفتگی و پیامک والدین، (ب) لیست صفحه‌بندی‌شده نوبت‌ها، (ج) **حضور و غیاب روزانه + ماتریس رفع اشکال + تغییر وضعیت استاد**.
   - کلیدهای مشترک مانند `students`, `remedialDate`, `remedialFieldTab`, `remedialClasses` و توابع کمکی (`src/lib/appointments-logic.ts`) در هم گره خورده‌اند. تقسیم این صفحه بزرگ‌ترین ریسک فنی است.
2. **کوپلینگ `StudentsPage.tsx` با ۳ دامنه دیگر:**
   - در ستون عملیات هر ردیف دانش‌آموز (`StudentsPage.tsx:474-505`) سه مودال از دامنه‌های دیگر مستقیماً باز می‌شوند: `StudentAssignmentModal` (پشتیبان)، `StudentSubscriptionsModal` (دوره‌ها) و `StudentTuitionStatementModal` (شهریه).
3. **کوپلینگ `CoursesPage.tsx` با ماژول شهریه:**
   - `CoursesPage.tsx:40, 68, 377, 689` مستقیماً از `canManageTuitionAdmin` (`src/lib/tuition.ts`) و فیلدهای `monthly_fee`, `has_terms`, `terms_count` برای قفل کردن وضعیت اشتراک استفاده می‌کند.
4. **کوپلینگ مستقیم صفحه به صفحه (`OverviewPage` → `ActivityLogsPage`):**
   - `src/pages/OverviewPage.tsx:6` تابع `getActionBadgeStyle` را مستقیماً از `./ActivityLogsPage` import کرده است.
5. **کوپلینگ سراسری در `src/App.tsx` و سینگلتون `API` (`src/lib/api.ts`):**
   - تمام ۱۷ صفحه، ناوبری `?tab=`، احراز هویت `getMe()`، و یک کلاس غول‌پیکر `FamoApiClient` (۴٬۴۱۵ خط) برای کل سیستم در یک فایل متمرکزند و `API.currentActorRole` / `API.currentActorName` به‌عنوان state سراسری در `ExamCommentsSection.tsx:93-94` و `ExamsPage.tsx:132` خوانده می‌شوند.
6. **کوپلینگ چاپ کارنامه (`ExamReportCardPrintSheet.tsx`):**
   - بین `ExamsPage.tsx:2131` و `ExamEntryPage.tsx:1790+` مشترک است و برای چاپ به استایل‌های `@media print` و کلاس‌های `no-print` وابسته است (`src/lib/print-mode.ts`).

---

### ۶-۲. بررسی عمیق تمام بخش‌های پیاده‌سازی‌کننده «حضور و غیاب»، «وضعیت مدرس» و «نمایش زنده کلاس‌ها»

تمام منطق فعلی این سه حوزه صرفاً در **`src/pages/AppointmentsPage.tsx`** (تب `remedial`)، **`src/lib/api.ts:3288-3587`** و تایپ‌های **`src/types.ts:1355-1440`** متمرکز است:

1. **ثبت حضور و غیاب روزانه (`/api/v1/attendance*`):**
   - **واکشی برد روزانه:** `API.getAttendanceBoard({ date, field })` (`api.ts:3294-3327`) در `AppointmentsPage.tsx` فراخوانی می‌شود.
   - **ثبت ۴ زمان کلیدی (`arrived_at`, `exam_started_at`, `exam_ended_at`, `departed_at`):** تابع `handleStampStudentAttendanceTime` (`AppointmentsPage.tsx:1375-1429`) با `API.patchAttendanceTime(id, { [field]: 'now' | null })` (`api.ts:3353-3371`). اگر ردیف حضور هنوز ID نداشته باشد، ابتدا با `upsertAttendanceEntry` ساخته می‌شود. دکمه‌ها در نمای دسکتاپ (`AppointmentsPage.tsx:2720-2832`) و موبایل (`AppointmentsPage.tsx:3037-3147`) تکرار شده‌اند.
   - **دانش‌آموز مهمان:** مودال خطوط `3723-3803` → `API.addAttendanceGuest({ date, full_name, field })` (`api.ts:3373-3391`).
   - **اندپوینت چاپ حضور و غیاب:** `API.getAttendancePrint` (`api.ts:3393-3408`) وجود دارد ولی در UI استفاده نشده است.

2. **نمایش کلاس‌های رفع اشکال و ماتریس تیک (`/api/v1/tutoring*`):**
   - **واکشی برد کلاس‌ها:** `API.getTutoringBoard(since?)` (`api.ts:3417-3440`) که آرایه‌ای از `TutoringBoardClass` (شامل `classroom`، `teacher_status`، `active_session` و `completed_sessions`) برمی‌گرداند.
   - **ساخت و حذف ستون کلاس:** مودال خطوط `3643-3721` → `API.createTutoringClassroom` (`api.ts:3548-3577`) و `API.deleteTutoringClassroom` (`api.ts:3579-3587`).
   - **شروع/پایان جلسه و تیک ماتریس:** تابع `updateRemedialAttendance` (`AppointmentsPage.tsx:1179-1373`) هر کلیک روی سلول ماتریس را به این ترتیب مدیریت می‌کند:
     - وضعیت `in_class`: فراخوانی `POST /tutoring/sessions` (`startTutoringSession`) + هم‌زمان `PUT /attendance/entries` + `PATCH /attendance/{id}/times` (`arrived_at: 'now'`).
     - وضعیت `completed` / `tick`: فراخوانی `POST /tutoring/sessions/{id}/end` (`endTutoringSession`) + `PUT /attendance/entries`.
     - وضعیت `none` (پاک کردن سلول): فراخوانی `PUT /attendance/entries` با `removed: true`!
   - **باگ‌ها و ریسک‌های حیاتی در کد فعلی این بخش:**
     - **عدم فیلتر رشته روی ستون‌های کلاس:** `currentFieldRemedialClasses` (`AppointmentsPage.tsx:1542-1545`) کل `remedialClasses` را بدون فیلتر بر اساس `remedialFieldTab` برمی‌گرداند و هنگام merge در خطوط `330-375` رشته ستون به شکل پیش‌فرض به `'تجربی'` fallback می‌کند.
     - **تداخل `removed: true` با حضور روزانه:** ریست کردن یک سلول کلاس رفع اشکال، فلگ `removed: true` را به `PUT /attendance/entries` می‌فرستد که می‌تواند رکورد حضور روزانه شاگرد را تحت‌تأثیر قرار دهد.
     - **عدم وجود نمایش زنده واقعی (Real-time / Auto-poll):** هیچ `WebSocket` یا `EventSource` در کل پروژه وجود ندارد. حتی `setInterval` ۳۰ ثانیه‌ای (`AppointmentsPage.tsx:601-612`) فقط برای تب `list` فعال است و تب `remedial` **هیچ auto-polling ندارد**؛ داده‌ها فقط با دکمه بروزرسانی دستی (`AppointmentsPage.tsx:2605-2612`) یا پس از mutation بازخوانی می‌شوند (گرچه `getTutoringBoard(since)` پارامتر `since` دارد که در UI پاس داده نمی‌شود).
     - **نبود کامل QR Code:** هیچ کتابخانه، کامپوننت یا اندپوینتی برای تولید یا اسکن QR Code در کل مخزن وجود ندارد.

3. **وضعیت مدرس (Teacher Status):**
   - در `AppointmentsPage.tsx:2508-2531` سه دکمه وضعیت استاد (`ready` = آماده، `break` = استراحت، `absent` = غایب) قرار دارد که `API.setTutoringStatus(status)` (`PUT /tutoring/status` در `api.ts:3463-3477`) را **بدون ارسال `instructor_id`** صدا می‌زند!
   - این اندپوینت ماهیتاً برای تغییر وضعیت **خود مدرس لاگین‌شده** طراحی شده، ولی اشتباهاً درون تب ادمین در `AppointmentsPage` قرار گرفته است.
   - همچنین دو اندپوینت آماده برای پنل مدرس در `api.ts` تعریف شده ولی در هیچ کامپوننتی استفاده نشده‌اند:
     - `API.getTutoringMe()` → `GET /tutoring/me` (`api.ts:3442-3458`)
     - `API.searchTutoringStudents(q)` → `GET /tutoring/students?q=...` (`api.ts:3479-3497`)

---

### ۶-۳. نقشه قابلیت استفاده مجدد در برابر ساخت از صفر برای پنل‌های جدید

| پنل جدید | قابل استفاده مجدد از کد فعلی (با استخراج/ریفکتور) | نیازمند ساخت از صفر |
|---|---|---|
| **پنل مدیر داخلی** (شروع جلسه، QR، ارجاع شاگرد به کلاس، ماتریس تیک، عملیات روزانه) | • لایه پایه `FamoApiClient` (پس از تقسیم به ماژول‌های جداگانه)<br>• کامپوننت‌های UI پایه (`Modal`, `ConfirmModal`, `DataTable`, `JalaliDatePicker`, `ToastStack`, `FormControls`)<br>• بخش‌های حضور روزانه، ثبت ۴ مهر زمانی، افزودن مهمان و ماتریس رفع اشکال (پس از جداسازی از `AppointmentsPage.tsx` و رفع باگ `removed: true` و فیلتر رشته)<br>• در صورت انتقال ثبت آزمون: کل `ExamEntryPage.tsx` + `ExamEntrySidebar.tsx` + `ExamReportCardPrintSheet.tsx` | • **نقش `internal_manager`** در احراز هویت و گاردهای روت (بک‌اند و فرانت)<br>• **کل جریان QR Code** (تولید/اسکن، اندپوینت‌های بک‌اند، اتصال به check-in)<br>• **جریان رسمی «شروع جلسه» و «ارجاع شاگرد به کلاس»** (صف انتظار/ارجاع، وضعیت زنده)<br>• **به‌روزرسانی زنده برد** (حداقل Polling با `since` یا SSE/WebSocket)<br>• **چاپ لیست حضور و غیاب** (اتصال به `GET /attendance/print`) |
| **پنل مدرس** (مشاهده شاگردان کلاس خود، شروع/پایان جلسه رفع اشکال، وضعیت استاد، نظرات آزمون) | • متدهای آماده اما استفاده‌نشده در `api.ts`: `getTutoringMe` (`api.ts:3442`)، `searchTutoringStudents` (`api.ts:3479`)، `setTutoringStatus` (`api.ts:3463`)، `startTutoringSession` (`api.ts:3502`)، `endTutoringSession` (`api.ts:3528`)<br>• منطق `teacher` در `ExamsPage.tsx:384`، `EditExamResultModal.tsx` و `ExamCommentsSection.tsx`<br>• کامپوننت‌های مشترک UI و `jalali.ts` / `exam-math.ts` | • **پوسته و صفحات اختصاصی پنل مدرس** (نمای کلاس من، صف شاگردان ارجاع‌شده، کنترل تایمر/شروع و پایان جلسه)<br>• **تضمین ایزوله‌سازی داده مدرس** در بک‌اند (بررسی `linked_id` / `instructor_id`: در بک‌اند فعلی نامطمئن)<br>• **نمایش زنده ورود شاگرد ارجاع‌شده به کلاس** (Polling/Realtime) |

---

## ۷. ناسازگاری‌ها و بدهی فنی

### ۷-۱. شکاف‌های امنیتی، احراز هویت و دسترسی (سمت فرانت)

1. **دور زدن ریدایرکت لاگین خارج از دامنه `famoacademy.ir`:** در `src/App.tsx:124-139` اگر `window.location.hostname.endsWith('famoacademy.ir')` نباشد، در صورت شکست `getMe()` کاربر ریدایرکت نمی‌شود و پنل با `userRole = null` و نام پیش‌فرض `'مدیر سیستم (فامو)'` (`App.tsx:57`) باز می‌ماند.
2. **نبود گارد روت برای اغلب صفحات در `App.tsx`:** در `src/App.tsx:227-273` فقط صفحات `TuitionPage`, `AdmissionsPage`, `TestimonialsPage` گارد نقش دارند؛ برای سایر صفحات (مثل `students`, `instructors`, `supporters`, `appointments`, `activity_logs`, `blog`) اگر کاربر با نقش `teacher` یا `supporter` مستقیماً `?tab=instructors` را باز کند، صفحه رندر شده و درخواست API می‌زند (اتکا صرفاً به رد شدن در بک‌اند؛ وضعیت کنترل نقش در بک‌اند: **نامطمئن**).
3. **پاک شدن کل Query Params هنگام دریافت توکن SSO:** در `src/lib/api.ts:281-289` (`consumeUrlToken`) پس از خواندن `?token=...` کل `window.location.search` با `window.location.pathname` جایگزین می‌شود و پارامترهایی مثل `?tab=...` از دست می‌روند.
4. **اندپوینت‌های بدون احراز هویت / عمومی:** در `src/lib/api.ts` اندپوینت‌های `GET /public/*` (`api.ts:816-885`) و `GET /public/exams/shared/{token}` (`api.ts:2405`) بدون نیاز به لاگین طراحی شده‌اند (از طریق `API.fetch` همچنان در صورت وجود توکن هدر Authorization می‌فرستند). وجود سایر اندپوینت‌های بدون احراز هویت روی سرور PHP: **نامطمئن**.

### ۷-۲. کد مرده، بلااستفاده و Mock

1. **`src/pages/AnalyticsPage.tsx` کاملاً Mock است:** داده‌های نمودارها و کارت‌ها (`۶,۸۴۰`، `۷۹۵ نفر` و...) در `AnalyticsPage.tsx:62-94` سخت‌کد شده‌اند، فیلترها (`selectedField`, `selectedGrade`, `searchQuery`) هیچ تاثیری روی نمودار ندارند و دکمه بروزرسانی صرفاً یک `setTimeout` است.
2. **کامپوننت یتیم `src/components/AdminProfileModal.tsx` (۴۰۳ خط):** در هیچ فایلی از پروژه import نشده است؛ متدهای `API.updateProfile` (`api.ts:403`) و `API.changePassword` (`api.ts:419`) هم فقط در همین فایل بلااستفاده صدا زده شده‌اند.
3. **بیش از ۱۳ متد بلااستفاده در `src/lib/api.ts`:** `healthCheck` (`365`)، `login` (`675`)، `verify2fa` (`720`)، `registerStudent` (`759`)، `getPublicCourses` (`816`)، `getPublicInstructors` (`824`)، `getPublicSupporters` (`832`)، `getPublicBlogCategories` (`840`)، `getPublicBlogPosts` (`848`)، `getPublicBlogPostBySlug` (`865`)، `getPublicBlogPostsByCategory` (`875`)، `getSubscriptionById` (`1196`)، `getStudentShelves` (`2564`)، `getCurriculumNodes` (`2757`)، `getAttendancePrint` (`3393`)، `getTutoringMe` (`3442`)، `searchTutoringStudents` (`3479`)، `getAdmissionById` (`3653`).

### ۷-۳. نام‌گذاری متناقض، دوگانگی پارامترها و راه‌حل‌های موقت (`localStorage`)

1. **ارسال هم‌زمان پارامترهای دوگانه به بک‌اند در `src/lib/api.ts`:**
   - `perPage` و `per_page` هم‌زمان (`api.ts:922-923, 3096-3097, 3131-3132`)
   - `nationalId` و `national_id` هم‌زمان (`api.ts:969-970, 997-998`)
   - `name` و `class_name` هم‌زمان (`api.ts:3558-3559`)
   - `avatar` و `image` هم‌زمان در FormData پشتیبان (`api.ts:1562-1563`)
   - ناهماهنگی نام فیلد دوره: `background_image` در `addCourse` (`api.ts:1061`) در برابر `background_image_url` در `updateCourse` (`api.ts:1096`)
2. **ذخیره‌سازی جبرانی در `localStorage` برای جبران کمبود بک‌اند:**
   - `famo_supporter_avatars_v1` و `famo_supporter_descriptions_v1` در `src/lib/image-upload.ts:84-85` که در `api.ts:1488-1505, 1621-1625, 1752-1765` روی خروجی سرور بازنویسی می‌شوند (باعث ناهماهنگی بین دستگاه‌ها/مرورگرها).
   - `famo_activity_logs_v1` در `src/lib/activity-log.ts:136` که هر mutation موفق را در `localStorage` نیز ثبت می‌کند (`api.ts:342-359`) و در صورت خطای اندپوینت سرور به آن fallback می‌کند (`api.ts:563-597`).
3. **آدرس سخت‌کد شده سرور تصاویر:** `src/lib/image-upload.ts:1` مقدار `const API_ORIGIN = 'https://api.famoacademy.ir'` را سخت‌کد کرده و متغیر محیطی `VITE_API_BASE` یا `window.FAMO_ENV.API_BASE` را نادیده می‌گیرد.

### ۷-۴. باگ‌ها و ناهماهنگی‌های رفتاری

1. **فیلد `examDate` در `FilesPage.tsx` بی‌اثر است:** در `FilesPage.tsx:24, 53-71` تاریخ آزمون اجباری و اعتبارسنجی می‌شود اما هنگام فراخوانی `API.uploadFile` (`FilesPage.tsx:67-71`, `api.ts:2810-2831`) اصلاً به بک‌اند ارسال نمی‌شود.
2. **تناقض فرمول درصد آزمون بین فرانت و بک‌اند:** طبق کامنت‌های `src/lib/exam-math.ts:84-86` و `725-727`، ستون محاسبه‌شده بک‌اند درصد ساده بدون نمره منفی (`correct / total_q * 100`) را ذخیره می‌کند، اما `normalizeExamSubject` در فرانت آن را با فرمول نمره منفی کنکور (`(3*correct - wrong) / (3*total_q) * 100`) بازنویسی می‌کند؛ در حالی که `applyUpdatedExamRowToDetails` (`exam-math.ts:991-1026`) و `normalizeExamListItem` (`exam-math.ts:893-931`) درصد سرور را عیناً نگه می‌دارند! این باعث تناقض نمایش درصد بین لیست تخت (`view=list`)، پس از ویرایش (`PATCH /exams/{id}`) و کارنامه (`view=details`) می‌شود.
3. **فایل `BlogPage.tsx`:** استفاده از API منسوخ `document.execCommand` (`BlogPage.tsx:199-203`)، تزریق مستقیم به `innerHTML` بدون sanitizer (`BlogPage.tsx:169`)، و لیست دسته‌بندی سخت‌کد شده (`BlogPage.tsx:53-59`) به جای استفاده از `getPublicBlogCategories()`.
4. **راهنمای قدیمی میانبرهای صفحه‌کلید:** مودال راهنما در `src/App.tsx:321-324` همچنان می‌گوید کلید `Enter` در صفحه ثبت آزمون ردیف جدید می‌سازد، در حالی که `ExamEntryPage.tsx:617-638` کلید `Enter` را برای جابه‌جایی بین فیلدها و `Shift+Enter` را برای افزودن ردیف جدید به‌کار می‌برد.
5. **باگ‌های ماتریس رفع اشکال در `AppointmentsPage.tsx`:** عدم فیلتر `currentFieldRemedialClasses` (`1542-1545`) بر اساس رشته، قرار گرفتن `PUT /tutoring/status` بدون `instructor_id` در صفحه ادمین (`2508-2531`) و ارسال `removed: true` به حضور روزانه هنگام پاک‌کردن یک سلول کلاس (`1179-1373`).

---

## ۸. جدول خلاصه‌ی نهایی

> **یادآوری:** چون کد بک‌اند PHP و اسکیمای دیتابیس در این مخزن نیستند، ستون **«جدول‌های DB»** برای همه ماژول‌ها **نامطمئن** است و صرفاً اندپوینت‌های مشاهده‌شده در `src/lib/api.ts` جهت ردگیری سریع در مخزن بک‌اند کنار آن قید شده‌اند. همچنین ستون **«role مورد نیاز»** تفکیک بین وضعیت **فعلی فرانت** و **الزام سمت سرور (نامطمئن)** را نشان می‌دهد.

| ماژول | فایل‌های اصلی | جدول‌های DB | role مورد نیاز |
|---|---|---|---|
| **پوسته و احراز هویت** | `src/App.tsx`, `src/components/Sidebar.tsx`, `src/lib/api.ts`, `src/components/AdminProfileModal.tsx` (بلااستفاده) | نامطمئن (بک‌اند در مخزن نیست؛ اندپوینت‌ها: `/auth/me`, `/auth/logout`, `/auth/login`, `/auth/verify-2fa`) | فرانت: لاگین از SSO (با bypass در غیر `famoacademy.ir`)؛ سرور: نامطمئن |
| **داشبورد (Overview)** | `src/pages/OverviewPage.tsx`, `src/components/Charts.tsx` | نامطمئن (اندپوینت‌ها: `/admin/stats/dashboard`, `/admin/activity-logs`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **آنالیتیکس (Mock)** | `src/pages/AnalyticsPage.tsx` | هیچ (۱۰۰٪ داده ساختگی در فرانت) | فرانت: بدون گارد |
| **لاگ فعالیت کادر** | `src/pages/ActivityLogsPage.tsx`, `src/lib/activity-log.ts` | نامطمئن — نام `staff_activity_logs` فقط در کامنت فرانت آمده (اندپوینت‌ها: `/admin/activity-logs*`) | فرانت: بدون گارد (احتمالاً نیازمند `admin`)؛ سرور: نامطمئن |
| **دانش‌آموزان** | `src/pages/StudentsPage.tsx`, `src/lib/form-validation.ts` | نامطمئن (اندپوینت‌ها: `/students/*`, `/students/{id}/parent-contacts/*`) | فرانت: بدون گارد صفحه (دکمه شهریه: `admin\|supporter`)؛ سرور: نامطمئن |
| **دوره‌ها و اشتراک‌ها** | `src/pages/CoursesPage.tsx`, `src/components/StudentSubscriptionsModal.tsx`, `src/components/SubscriptionMonthlyFeeField.tsx`, `src/lib/subscriptions.ts` | نامطمئن (اندپوینت‌ها: `/courses/*`, `/subscriptions/*`, `/students/{id}/subscriptions`) | فرانت: بدون گارد صفحه؛ ویرایش `monthly_fee` فقط `admin` (`CoursesPage.tsx:68`)؛ سرور: نامطمئن |
| **شهریه و پرداخت‌ها** | `src/pages/TuitionPage.tsx`, `src/components/tuition/*`, `src/lib/tuition.ts`, `src/lib/money.ts` | نامطمئن (اندپوینت‌ها: `/tuition/terms*`, `/tuition/summary`, `/tuition/payments*`, `/tuition/term-suggestions`, `/tuition/audit`, `/tuition/export`) | فرانت: مشاهده/پرداخت/پیشنهاد/خروجی = `admin\|supporter`؛ ساخت ترم/ویرایش مبلغ/ابطال/لغو/ممیزی = فقط `admin` (`tuition.ts:110-117`)؛ سرور: نامطمئن |
| **نوبت‌دهی هفتگی و پیامک** | `src/pages/AppointmentsPage.tsx` (تب‌های `sheet` و `list`), `src/lib/appointments-logic.ts` | نامطمئن (اندپوینت‌ها: `/appointments/*`, `/appointments/sms/*`, `/students/{id}/parent-contacts/*`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **حضور و غیاب روزانه و کلاس‌های رفع اشکال** | `src/pages/AppointmentsPage.tsx` (تب `remedial`), `src/lib/api.ts:3288-3587` | نامطمئن (اندپوینت‌ها: `/attendance/*`, `/tutoring/board`, `/tutoring/sessions*`, `/tutoring/classrooms*`, `/tutoring/status`, `/tutoring/me`, `/tutoring/students`) | فرانت: بدون گارد (نیازمند تفکیک برای `internal_manager` و `teacher`)؛ سرور: نامطمئن |
| **آزمون‌ها، کارنامه و رتبه‌بندی** | `src/pages/ExamsPage.tsx`, `src/components/WeeklyRankingView.tsx`, `src/components/EditExamResultModal.tsx`, `src/components/ExamCommentsSection.tsx`, `src/components/ExamShareLinksModal.tsx`, `src/components/ExamStandardizeModal.tsx`, `src/components/ExamReportCardPrintSheet.tsx`, `src/lib/exam-math.ts`, `src/lib/weekly-ranking.ts` | نامطمئن (اندپوینت‌ها: `/exams/*`, `/exams/comments`, `/exams/share-links*`, `/public/exams/shared/{token}`, `/curriculum/*`) | فرانت: مشاهده همه؛ ویرایش نمره = `admin\|teacher` (`exam-math.ts:651`)؛ استانداردسازی = فقط `admin` (`ExamsPage.tsx:981`)؛ محدودیت `/exams/students` برای `teacher` (`ExamsPage.tsx:384`)؛ سرور: نامطمئن |
| **ثبت نتایج آزمون و لرنیتو** | `src/pages/ExamEntryPage.tsx`, `src/components/ExamEntrySidebar.tsx`, `src/components/CurriculumSubjectPicker.tsx`, `src/lib/exam-curriculum.ts`, `src/lib/exam-entry-helpers.ts` | نامطمئن (اندپوینت‌ها: `/exams/entry`, `/admin/lernito/shelves`, `/students/{id}/shelves*`, `/exam-sessions*`, `/curriculum/*`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **فایل‌های آزمون** | `src/pages/FilesPage.tsx` | نامطمئن (اندپوینت‌ها: `/files`, `/files/{id}`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **اساتید** | `src/pages/InstructorsPage.tsx`, `src/lib/image-upload.ts` | نامطمئن (اندپوینت‌ها: `/instructors*`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **پشتیبان‌ها و تخصیص** | `src/pages/SupportersPage.tsx`, `src/components/StudentAssignmentModal.tsx`, `src/lib/assignments.ts` | نامطمئن (اندپوینت‌ها: `/supporters*`, `/assignments/*`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **قبولی‌ها** | `src/pages/AdmissionsPage.tsx`, `src/components/AdmissionFormModal.tsx`, `src/lib/admissions-queue.ts`, `src/lib/optimistic-queue.ts`, `src/lib/admissions-testimonials.ts` | نامطمئن (اندپوینت‌ها: `/admin/admissions*`) | فرانت: فقط `admin` (`admissions-testimonials.ts:40`, `AdmissionsPage.tsx:101, 651`)؛ سرور: نامطمئن |
| **نظرات** | `src/pages/TestimonialsPage.tsx`, `src/components/TestimonialFormModal.tsx`, `src/lib/admissions-testimonials.ts` | نامطمئن (اندپوینت‌ها: `/admin/testimonials*`) | فرانت: فقط `admin` (`admissions-testimonials.ts:40`, `TestimonialsPage.tsx:64, 332`)؛ سرور: نامطمئن |
| **وبلاگ** | `src/pages/BlogPage.tsx` | نامطمئن (اندپوینت‌ها: `/blog/posts*`) | فرانت: بدون گارد؛ سرور: نامطمئن |
| **گزارش‌ها** | `src/pages/ReportsPage.tsx`, `src/components/Charts.tsx` | نامطمئن (اندپوینت: `/admin/stats/reports`) | فرانت: بدون گارد؛ سرور: نامطمئن |
