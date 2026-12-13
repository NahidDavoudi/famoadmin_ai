# CSP Notes for Caddy — Famo Panels

تمام هدرهای امنیتی و `Content-Security-Policy` در لایه‌ی **Caddy** تنظیم می‌شوند (فایل‌های `nginx.conf` هر پنل عمداً فاقد هدر امنیتی هستند).

این سند منابع واقعیِ مورد نیاز هر سه پنل را بر اساس کد فعلی مستند می‌کند.

---

## نکات مشترک در هر سه پنل

- **فونت‌ها (`font-src`)**: فونت `Vazirmatn` به‌صورت کامل از بسته‌ی محلی `vazirmatn` در باندل `/assets/*.woff2` هر اپ قرار دارد. هیچ درخواستی به `fonts.googleapis.com` یا `fonts.gstatic.com` ارسال نمی‌شود → **`font-src 'self'`**.
- **اسکریپت‌ها (`script-src`)**:
  - فایل تنظیمات زمان اجرا `/env.js` از همان دامنه (`'self'`) لود می‌شود (`<script src="/env.js"></script>`).
  - هیچ `<script>` درون‌خطی (inline script) و هیچ `eval()` / `new Function()` در کد هر سه اپ وجود ندارد → **`script-src 'self'`** (بدون `'unsafe-inline'` و بدون `'unsafe-eval'`).
- **ورکرها (`worker-src`)**: هیچ Web Worker، SharedWorker یا Service Worker ثبت نشده است → **`worker-src 'none'`**.
- **آبجکت و فریم**: **`object-src 'none'; base-uri 'self'; frame-ancestors 'none'`**.
- **اتصال API (`connect-src`)**:
  - اگر کانتینر با پیش‌فرض `API_BASE=/api/v1` پشت Caddy (پروکسی روی همان دامنه) اجرا شود: **`connect-src 'self'`**.
  - اگر `API_BASE=https://api.famoacademy.ir/api/v1` باشد: **`connect-src 'self' https://api.famoacademy.ir`**.

---

## ۱. پنل ادمین (`apps/admin` — `admin.famoacademy.ir`)

| منبع | نیاز واقعی | دلیل در کد |
| :--- | :--- | :--- |
| `script-src` | `'self'` | باندل Vite (`/assets/*.js`) و `/env.js`. بدون inline script و بدون `eval`. |
| `style-src` | `'self' 'unsafe-inline'` *(یا `style-src 'self'; style-src-attr 'unsafe-inline'`)* | استفاده از `style={{ ... }}` در `ExamEntrySidebar.tsx` (رنگ شلف)، `Charts.tsx`، `CoursesPage.tsx`، و همچنین `recharts` و `react-datepicker` که inline style روی DOM/SVG می‌گذارند. |
| `font-src` | `'self'` | فونت محلی `Vazirmatn[wght].woff2` در `/assets/`. |
| `img-src` | `'self' https://api.famoacademy.ir data: blob:` *(در صورت نیاز به پیش‌نمایش کاور خارجی در وبلاگ: اضافه کردن `https:`)* | تصاویر آپلودشده‌ی اساتید، پشتیبان‌ها، پذیرش و دوره‌ها از `https://api.famoacademy.ir` (`image-upload.ts`)؛ پیش‌نمایش کلاینتی فایل با `URL.createObjectURL` (`blob:`) و آواتارهای فشرده (`data:image/...`) در `AdmissionFormModal.tsx`، `AdmissionsPage.tsx`، `InstructorsPage.tsx`، `SupportersPage.tsx`. |
| `connect-src` | `'self' https://api.famoacademy.ir` | درخواست‌های API و دانلود خروجی اکسل/فایل (`TuitionPage.tsx`). در حالت `API_BASE=/api/v1` روی همان دامنه، `'self'` کافی است. |
| `worker-src` | `'none'` | عدم استفاده از Worker. |
| `eval` | نیاز نیست | بدون `unsafe-eval`. |

### پیشنهاد Caddy برای `admin.famoacademy.ir`

```caddyfile
header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https://api.famoacademy.ir data: blob:; connect-src 'self' https://api.famoacademy.ir; worker-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
```

*(اگر مدیران در `BlogPage` آدرس تصویر کاور از دامنه‌های خارجی وارد می‌کنند و پیش‌نمایش آن باید لود شود، `https:` را به `img-src` اضافه کنید.)*

---

## ۲. پنل مدیر داخلی (`apps/internal-manager` — `manager.famoacademy.ir`)

| منبع | نیاز واقعی | دلیل در کد |
| :--- | :--- | :--- |
| `script-src` | `'self'` | باندل Vite (`/assets/*.js`) و `/env.js`. بدون inline script و بدون `eval`. |
| `style-src` | `'self' 'unsafe-inline'` *(یا `style-src 'self'; style-src-attr 'unsafe-inline'`)* | نوار شمارش معکوس ۳۰ ثانیه‌ای QR در `CheckinQrCard.tsx` از `style={{ width: ... }}` استفاده می‌کند. |
| `font-src` | `'self'` | فونت محلی `Vazirmatn[wght].woff2` در `/assets/`. |
| `img-src` | `'self' data:` | کتابخانه‌ی `qrcode` در `CheckinQrCard.tsx` کد QR را با `QRCode.toDataURL(...)` به‌صورت `data:image/png;base64,...` در `<img>` رندر می‌کند. هیچ تصویر خارجی یا `blob:` ندارد. |
| `connect-src` | `'self' https://api.famoacademy.ir` | درخواست‌های `daily-sessions`، `referrals` و `checkin-qr`. در حالت `API_BASE=/api/v1` روی همان دامنه، `'self'` کافی است. |
| `worker-src` | `'none'` | عدم استفاده از Worker. |
| `eval` | نیاز نیست | بدون `unsafe-eval`. |

### پیشنهاد Caddy برای `manager.famoacademy.ir`

```caddyfile
header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://api.famoacademy.ir; worker-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
```

---

## ۳. پنل مدرس (`apps/teacher` — `teacher.famoacademy.ir`)

| منبع | نیاز واقعی | دلیل در کد |
| :--- | :--- | :--- |
| `script-src` | `'self'` | باندل Vite (`/assets/*.js`) و `/env.js`. بدون inline script و بدون `eval`. |
| `style-src` | `'self'` | هیچ `style={{ ... }}` و هیچ استایل درون‌خطی در کد و کامپوننت‌های استفاده‌شده از `@famo/ui` وجود ندارد. |
| `font-src` | `'self'` | فونت محلی `Vazirmatn[wght].woff2` در `/assets/`. |
| `img-src` | `'self'` | هیچ تگ `<img>`، `data:` یا `blob:` در پنل مدرس وجود ندارد (آیکون‌ها همگی SVG از `lucide-react` هستند). |
| `connect-src` | `'self' https://api.famoacademy.ir` | درخواست‌های `/teacher/referrals`، `/referrals/{id}/start|end`، `/checkin` و `/tutoring/status`. در حالت `API_BASE=/api/v1` روی همان دامنه، `'self'` کافی است. |
| `worker-src` | `'none'` | عدم استفاده از Worker. |
| `eval` | نیاز نیست | بدون `unsafe-eval`. |

### پیشنهاد Caddy برای `teacher.famoacademy.ir`

```caddyfile
header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self' https://api.famoacademy.ir; worker-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
```
