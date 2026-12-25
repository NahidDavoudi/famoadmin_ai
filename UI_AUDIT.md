# UI/UX Audit (`web-design-guidelines`)

دامنه بررسی: `packages/ui`، `apps/admin`، `apps/internal-manager` و `apps/teacher` (بر اساس قوانین `web-design-guidelines`).
هیچ فایل کدی تغییر نکرده است. رنگ‌ها، فونت‌ها، منطق و API خارج از محدوده اصلاح هستند.

---

## بخش اول: مشترک (`packages/ui` و الگوهای بین پنل‌ها)

### بحرانی (Critical)

- **عدم پشتیبانی از `prefers-reduced-motion` و انیمیشن‌های بی‌وقفه**
  - `packages/ui/src/styles/base.css:44` — `.input-error-shake` بدون شرط `prefers-reduced-motion`.
  - `packages/ui/src/styles/base.css:51` — `.famo-auth-loader-bar` دارای انیمیشن `infinite` بدون توقف/ساده‌سازی در حالت `prefers-reduced-motion: reduce`.
  - (در کل ریپو `0` استفاده از `prefers-reduced-motion` یا `motion-reduce` وجود دارد.)

- **نبود لینک پرش به محتوای اصلی (Skip Link) و `id` روی `<main>`**
  - `packages/ui/src/components/AppShell.tsx:143` — `<main>` فاقد `id="main-content"` و لینک «پرش به محتوای اصلی» در ابتدای `AppShell`.

- **ردیف‌ها و کارت‌های کلیک‌پذیر بدون پشتیبانی کیبورد و تگ معنایی مناسب**
  - `packages/ui/src/components/DataTable.tsx:410` — `<tr onClick={...}>` فاقد `tabIndex`، `onKeyDown` (`Enter`/`Space`) و `focus-visible`.
  - `packages/ui/src/components/DataTable.tsx:441` و `packages/ui/src/components/DataTable.tsx:453` — `<div onClick={...}>` روی کارت‌های موبایل؛ باید `<button>` یا دارای نقش/کیبورد هندلر باشند.

### مهم (High)

- **مدال‌ها و دراورها فاقد `overscroll-behavior: contain` و Focus Trap / بازگشت فوکوس**
  - `packages/ui/src/components/Modal.tsx:126` — بدنه اسکرول‌شونده فاقد `overscroll-contain`؛ همچنین فوکوس هنگام بازشدن به داخل مدال منتقل نمی‌شود و پس از بستن به دکمه بازکننده برنمی‌گردد.
  - `packages/ui/src/components/Modal.tsx:115` — دکمه بستن `w-9 h-9` (`36px`) است؛ برای موبایل زیر حداقل `44px`.
  - `packages/ui/src/components/ConfirmModal.tsx:95` — فاقد `max-h-[90vh] overflow-y-auto overscroll-contain` (در صفحه‌های کوتاه یا پیام‌های طولانی ممکن است از ویوپورت بیرون بزند) و فاقد مدیریت بازگشت فوکوس.
  - `packages/ui/src/components/Sidebar.tsx:235` — `<nav className="... overflow-y-auto">` فاقد `overscroll-contain`.

- **حذف `outline` بدون جایگزین `focus-visible` استاندارد و نبود حلقه فوکوس روی دکمه‌های مشترک**
  - `packages/ui/src/components/FormControls.tsx:122` — `ActionButton` فاقد `focus-visible:ring-*`.
  - `packages/ui/src/components/FormControls.tsx:183` — `getFieldClass` از `focus:outline-none` با `focus:ring-*` استفاده می‌کند (توصیه: `focus-visible:`).
  - `packages/ui/src/components/DataTable.tsx:311` — `select` مرتب‌سازی موبایل با `focus:outline-none focus:border-primary` (بدون `focus-visible:ring-*`).
  - `packages/ui/src/components/JalaliDatePicker.tsx:133`, `:153`, `:176` — `focus:outline-none` روی سه `<select>` (فقط `focus:border-primary` دارد، بهتر است `focus-visible:ring-*` اضافه شود).
  - `packages/ui/src/components/ImpersonationBanner.tsx:120` — دکمه خروج فاقد `focus-visible:ring-*`.
  - `packages/ui/src/components/ToastStack.tsx:59` — دکمه بستن اعلان `p-1` (ناحیه لمس حدود `24px`) و فاقد `focus-visible:ring-*`.

- **نبود تنظیمات پایه لمس و Safe-Area در استایل عمومی**
  - `packages/ui/src/styles/base.css:4` — `touch-action: manipulation` و `-webkit-tap-highlight-color` تنظیم نشده‌اند.
  - `packages/ui/src/styles/base.css:4` — `overscroll-behavior: none` درون `@media (pointer: fine)` برای جلوگیری از کشش اضافی دسکتاپ تعریف نشده است.
  - `packages/ui/src/components/ToastStack.tsx:47` — موقعیت `bottom-4 right-4` فاقد `env(safe-area-inset-bottom)` / `env(safe-area-inset-right)` است و ممکن است در موبایل روی نوار پایین بنشیند.
  - `packages/ui/src/components/Sidebar.tsx:134` — هدر موبایل (`fixed top-0`) فاقد `env(safe-area-inset-top)`.

- **عدم هم‌خوانی `aria-live` و وضعیت لودینگ/تغییرات ذخیره‌نشده**
  - `packages/ui/src/components/Modal.tsx:93` — `<h3>` بدون `aria-labelledby` روی `role="dialog"` (در حال حاضر فقط `aria-label` متنی دارد).
  - `packages/ui/src/components/AppShell.tsx:143` — هدر ثابت موبایل و بنر `sticky` در `ImpersonationBanner.tsx:90` بدون `scroll-padding-top` روی `html`/`main` (احتمال قرار گرفتن المنت فوکوس‌شده زیر هدر ثابت).

### متوسط (Medium)

- **استفاده از `transition-all` به‌جای مشخص کردن پراپرتی‌ها**
  - `packages/ui/src/components/FormControls.tsx:122` — `transition-all` روی `ActionButton`.
  - `packages/ui/src/components/Sidebar.tsx:172` — `transition-all duration-300` روی `<aside>` (کافی است `transition-[width,transform]`).
  - `packages/ui/src/components/ToastStack.tsx:55` — `transition-all duration-200` روی کارت اعلان.

- **نبود `spellCheck={false}` و `autocomplete` روی کنترل‌های ورودی عمومی**
  - `packages/ui/src/components/MoneyInput.tsx:87` — فاقد `autoComplete="off"` و `spellCheck={false}`.

- **سه نقطه ASCII (`...`) به‌جای کاراکتر تایپوگرافی `…`**
  - `packages/ui/src/components/ImpersonationBanner.tsx:127` — `'در حال خروج...'` → `'در حال خروج…'`
  - `packages/ui/src/components/Sidebar.tsx:103` — `'در حال خروج...'` → `'در حال خروج…'`

- **کنترل‌های `<select>` بومی بدون صراحت `bg-white text-*` در بعضی کامپوننت‌ها (ریسک تم تیره ویندوز)**
  - `packages/ui/src/components/JalaliDatePicker.tsx:124`, `:144`, `:167` — کلاس `bg-white` فقط برای حالت غیراخطار داخل `selectBorderClass` اعمال می‌شود؛ بهتر است صراحتاً برای همه حالت‌ها در خود کلاس `<select>` تضمین شود و رنگ متن صریح باشد.

### کم (Low)

- **الگوی `truncate` و `min-w-0` در کارت‌های خالی/پاپ‌آپ**
  - `packages/ui/src/components/ImpersonationBanner.tsx:96` — کانتینر متن فاقد `min-w-0` برای نام‌های طولانی.
  - `packages/ui/src/components/ToastStack.tsx:58` — متن اعلان بدون `break-words` و `min-w-0`؛ پیام خطای طولانی/آدرس URL می‌تواند عرض کارت را بیش از حد پهن کند.

- **نام‌های برند/شناسه انگلیسی بدون `translate="no"`**
  - `packages/ui/src/components/ImpersonationBanner.tsx:108` — نمایش `meta.panel` انگلیسی بدون `translate="no"`.

---

## بخش دوم: مخصوص هر پنل

### ۱. `apps/admin`

#### بحرانی (Critical)
- **غیرفعال کردن زوم کاربر در موبایل (نقض صریح دسترسی‌پذیری WCAG)**
  - `apps/admin/index.html:5` — `maximum-scale=1.0, user-scalable=no` باید حذف شود.

#### مهم (High)
- **فقدان جایگزین فوکوس پس از `focus:outline-none`**
  - `apps/admin/src/components/CurriculumSubjectPicker.tsx:547` — `focus:outline-none` بدون `focus:ring` / `focus-visible:` / `focus:border`.
  - `apps/admin/src/components/ExamShareLinksModal.tsx:494` — `focus:outline-none` بدون جایگزین فوکوس.
  - `apps/admin/src/pages/BlogPage.tsx:520` — `.rte-content` دارای `focus:outline-none` بدون نمایش حلقه فوکوس هنگام فوکوس کیبورد.
  - *(بیش از `50` مورد دیگر از `focus:outline-none` فقط `focus:border-primary` دارند و بهتر است به `focus-visible:` ارتقا یابند.)*

- **مودال‌های سفارشی خارج از `<Modal>` مشترک بدون `overscroll-contain` و با ریسک تله فوکوس**
  - `apps/admin/src/components/RemedialTabPanel.tsx:1457` و `:1463` — `role="dialog"` سفارشی با `fixed inset-0` بدون `overscroll-contain` و مدیریت فوکوس.
  - `apps/admin/src/components/ExamEntrySidebar.tsx:569` — `role="dialog"` دراور موبایل بدون `overscroll-contain` و انتقال/بازگشت فوکوس.
  - `apps/admin/src/components/ExamEntrySidebar.tsx:285`, `:428` و `apps/admin/src/components/ExamStandardizeModal.tsx:512` — ناحیه‌های اسکرول‌شونده داخلی فاقد `overscroll-contain`.

- **باگ عملکردی/UX در `DatePicker.tsx`**
  - `apps/admin/src/components/DatePicker.tsx:4`, `:61` — کامپوننت `format`/`parse` از `date-fns-jalali` را import کرده اما استفاده نمی‌کند و در عمل تقویم **میلادی** با placeholder شمسی (`۱۴۰۵/۰۸/۲۷`) نشان می‌دهد.

- **تصاویر `<img>` فاقد `width` و `height` صریح (ریسک CLS)**
  - `apps/admin/src/components/AdmissionFormModal.tsx:579`
  - `apps/admin/src/pages/AdmissionsPage.tsx:459` (توصیه: `loading="lazy"` برای ردیف‌های جدول)
  - `apps/admin/src/pages/InstructorsPage.tsx:315`, `:579`
  - `apps/admin/src/pages/SupportersPage.tsx:451`, `:1203`

#### متوسط (Medium)
- **استفاده از `transition-all` (۹ مورد)**
  - `apps/admin/src/components/Charts.tsx:72`
  - `apps/admin/src/components/DatePicker.tsx:68`, `:78`
  - `apps/admin/src/components/ExamEntrySidebar.tsx:509`
  - `apps/admin/src/components/RemedialTabPanel.tsx:663`, `:739`, `:751`, `:765`, `:1030`

- **تگ‌های `<select>` بدون `bg-*` و `text-*` صریح روی همان تگ**
  - `apps/admin/src/components/tuition/TuitionAuditLogTab.tsx:101`
  - `apps/admin/src/components/tuition/TuitionRecordPaymentModal.tsx:230`
  - `apps/admin/src/components/AdmissionFormModal.tsx:685`, `:711`, `:845`
  - `apps/admin/src/components/RemedialTabPanel.tsx:1507`
  - `apps/admin/src/components/StudentAssignmentModal.tsx:318`
  - `apps/admin/src/components/StudentSubscriptionsModal.tsx:373`, `:622`
  - `apps/admin/src/pages/AdmissionsPage.tsx:751`, `:770`
  - `apps/admin/src/pages/BlogPage.tsx:352`
  - `apps/admin/src/pages/CoursesPage.tsx:706`, `:1371`, `:1407`, `:1466`
  - `apps/admin/src/pages/SupportersPage.tsx:1286`, `:1308`, `:1357`

- **سه نقطه ASCII (`...`) در placeholder و متن‌های در حال بارگذاری (۸۰ مورد)**
  - نمونه فایل‌های پرتکرار: `apps/admin/src/components/tuition/TuitionRecordPaymentModal.tsx:133`, `:279`، `TuitionSuggestionsTab.tsx:182`, `:215`، `TuitionTermDetailsModal.tsx:484`, `:505`, `:741`, `:779`، `AdminProfileModal.tsx:222`, `:272`, `:365`، `Charts.tsx:347`، `CurriculumSubjectPicker.tsx:329`, `:361`, `:538`, `:539`, `:563`، `ExamShareLinksModal.tsx:395`, `:442`, `:455`, `:510`, `:591`, `:616`, `:652`، `ExamStandardizeModal.tsx:362`, `:412`, `:500`, `:569`، `ImpersonationModal.tsx:227`, `:235`, `:280`.

#### کم (Low)
- **فایل‌های wrapper قدیمی و تکراری با `@famo/ui`**
  - `apps/admin/src/components/AuthLoadingScreen.tsx:1` (فقط re-export از `@famo/ui`)
  - `apps/admin/src/components/PageTabs.tsx:1` (فقط re-export از `@famo/ui`)
  - `apps/admin/src/components/ImpersonationBanner.tsx:1` (wrapper نازک دور `@famo/ui`)
- **فقدان هشدار خروج از صفحه (`beforeunload`) در فرم‌های طولانی و ویرایشگرها**
  - در کل `apps/admin/src` هیچ `beforeunload` وجود ندارد (به‌ویژه در `BlogPage.tsx`، `ExamEntryPage.tsx` و `AdmissionFormModal.tsx`).
- **فقدان `aria-hidden="true"` روی برخی آیکون‌های تزئینی** (مثلاً `apps/admin/src/components/ExamShareLinksModal.tsx:595`).

---

### ۲. `apps/internal-manager`

#### بحرانی (Critical)
- **غیرفعال کردن زوم کاربر در موبایل (نقض صریح دسترسی‌پذیری WCAG)**
  - `apps/internal-manager/index.html:5` — `maximum-scale=1.0, user-scalable=no` باید حذف شود.

#### مهم (High)
- **تصویر QR بدون `width` و `height` صریح**
  - `apps/internal-manager/src/components/CheckinQrCard.tsx:157` — `<img src={qrImageUrl} alt="کد QR ورود مدرسین" ... />` فاقد `width` و `height` HTML.

- **`div` دارای `onClick` در ماتریس ارجاعات**
  - `apps/internal-manager/src/components/ReferralMatrix.tsx:573` — `<div className="relative" onClick={(e) => e.stopPropagation()}>` بهتر است به ساختار معنایی تمیزتر و بدون `div` تعاملی اصلاح شود.

- **فوکوس خودکار (`autoFocus`) درون مودال موبایل**
  - `apps/internal-manager/src/components/SessionListModals.tsx:92` — `autoFocus` روی فیلد جستجو باعث بازشدن ناخواسته کیبورد روی موبایل می‌شود (توصیه: فقط در دسکتاپ یا حذف شود).

- **اسکرول داخلی لیست بدون `overscroll-contain`**
  - `apps/internal-manager/src/components/SessionListModals.tsx:100` — لیست کاندیداها در `max-h-72 overflow-y-auto` فاقد `overscroll-contain`.

#### متوسط (Medium)
- **چهار تگ `<select>` بدون کلاس‌های صریح `bg-*` و `text-*`**
  - `apps/internal-manager/src/components/ExamTodayBoard.tsx:195`
  - `apps/internal-manager/src/components/SessionListModals.tsx:239`, `:263`
  - `apps/internal-manager/src/pages/TodaySessionPage.tsx:852`

- **سه نقطه ASCII (`...`) در وضعیت‌ها و placeholderها (۱۱ مورد)**
  - `apps/internal-manager/src/components/CheckinQrCard.tsx:165`
  - `apps/internal-manager/src/components/CloseSessionModal.tsx:40`
  - `apps/internal-manager/src/components/ReferralMatrix.tsx:267`
  - `apps/internal-manager/src/components/SessionListModals.tsx:93`, `:213`, `:269`
  - `apps/internal-manager/src/components/TeacherStatusPanel.tsx:172`, `:200`, `:347`
  - `apps/internal-manager/src/pages/TodaySessionPage.tsx:369`, `:888`

- **انیمیشن `animate-pulse` بدون کاهش حرکت**
  - `apps/internal-manager/src/components/CheckinQrCard.tsx:164` — آیکون `QrCode` با `animate-pulse` (با اصلاح `prefers-reduced-motion` در `base.css` یا `motion-reduce:animate-none` برطرف می‌شود).

#### کم (Low)
- **دکمه سلول ماتریس با ارتفاع `42px` کمی کمتر از `44px` در موبایل**
  - `apps/internal-manager/src/components/ReferralMatrix.tsx:585` — `min-h-[42px]` → `min-h-[44px]`.

---

### ۳. `apps/teacher`

#### مهم (High)
- **صفحه وضعیت بارگذاری فاقد `role="status"` / `aria-live="polite"` و عدم استفاده از کامپوننت مشترک**
  - `apps/teacher/src/App.tsx:282` — وضعیت `loading` از `AuthLoadingScreen` مشترک (`@famo/ui`) استفاده نمی‌کند و فاقد `role="status"` و `aria-live="polite"` است. (همچنین وضعیت `forbidden` در `apps/teacher/src/App.tsx:293` از `AccessDeniedCard` مشترک استفاده نمی‌کند.)

- **نبود `focus-visible:ring-*` روی دکمه‌های اصلی و وضعیت**
  - `apps/teacher/src/components/TeacherStatusBar.tsx:100`, `:132`
  - `apps/teacher/src/components/ReferralStudentCard.tsx:128`, `:145`
  - `apps/teacher/src/pages/CheckinPage.tsx:319`, `:338`, `:401`, `:458`, `:465`
  - `apps/teacher/src/pages/MyClassesPage.tsx:292`, `:331`, `:362`

#### متوسط (Medium)
- **استفاده گسترده از `transition-all` (۱۰ مورد)**
  - `apps/teacher/src/components/ReferralStudentCard.tsx:133`, `:150`
  - `apps/teacher/src/components/TeacherStatusBar.tsx:103`, `:138`
  - `apps/teacher/src/pages/CheckinPage.tsx:323`, `:342`, `:404`, `:461`, `:469`
  - `apps/teacher/src/pages/MyClassesPage.tsx:298`
  *(پیشنهاد: جایگزینی با `transition-[colors,transform]` یا `transition-colors`.)*

- **سه نقطه ASCII (`...`) در وضعیت‌های در حال انجام (۵ مورد)**
  - `apps/teacher/src/App.tsx:287` — `'در حال بررسی نشست کاربری...'`
  - `apps/teacher/src/components/ReferralStudentCard.tsx:140` — `'در حال شروع...'`
  - `apps/teacher/src/components/ReferralStudentCard.tsx:157` — `'در حال ثبت پایان...'`
  - `apps/teacher/src/pages/CheckinPage.tsx:328` — `'در حال ثبت ورود...'`
  - `apps/teacher/src/pages/MyClassesPage.tsx:353` — `'در حال دریافت لیست ارجاعات امروز...'`

#### کم (Low)
- **نکات مثبت تأییدشده**
  - `apps/teacher/index.html:5` برخلاف دو پنل دیگر زوم کاربر را نبسته است.
  - همه دکمه‌های تعاملی `apps/teacher` حداقل `min-h-[44px]` دارند و آیکون‌های تزئینی دارای `aria-hidden="true"` هستند.
  - `CheckinPage.tsx` و `MyClassesPage.tsx` از `aria-live="polite"` و `role="alert"` به‌درستی استفاده می‌کنند.
