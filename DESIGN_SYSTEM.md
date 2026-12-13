# سیستم طراحی مشترک آموزشگاه فامو (`@famo/ui`)

این سند مرجع رسمی سیستم طراحی پنل‌های آموزشگاه فامو است که برای استفاده‌ی یکسان در **پنل ادمین**، **پنل مدیر داخلی** و **پنل مدرس** از پنل ادمین استخراج شده و در پکیج مشترک `packages/ui` (`@famo/ui`) نگهداری می‌شود.

---

## ۱. ساختار مونورپو و نحوه اتصال هر پنل

این مخزن به‌صورت **npm workspaces** ساختاردهی شده تا سه پنل مستقل و پکیج‌های مشترک در کنار هم توسعه و بیلد شوند:

```text
apps/
  admin/                       # @famo/admin — پنل مدیریت (زیردامنه admin.famoacademy.ir)
  internal-manager/            # @famo/internal-manager — پنل مدیر داخلی (زیردامنه manager.famoacademy.ir)
  teacher/                     # @famo/teacher — پنل مدرس (زیردامنه teacher.famoacademy.ir)
packages/
  api-client/                  # @famo/api-client — کلاینت اشتراکی API (در حال آماده‌سازی)
  ui/                          # @famo/ui — سیستم طراحی و کامپوننت‌های مشترک
    package.json               # تعریف پکیج @famo/ui و exports
    tsconfig.json              # تایپ‌چک مستقل پکیج
    src/
      index.ts                 # خروجی یکپارچه کامپوننت‌ها، تایپ‌ها و توابع کمکی
      styles/
        index.css              # نقطه ورود استایل‌ها (tokens + base + print)
        tokens.css             # منبع حقیقت واحد (:root --ds-* + [data-theme] + @theme inline)
        base.css               # @source، قواعد RTL، اسکرول‌بار و انیمیشن خطا
        print.css              # قواعد عمومی چاپ (بدون #printable-* اختصاصی)
      lib/
        jalali.ts              # تبدیل تاریخ شمسی/میلادی و ارقام فارسی/انگلیسی
        money-input.ts         # فرمت و پارس مبالغ تومانی
        table-sort.ts          # هوک useTableSort و توابع خالص مرتب‌سازی
      components/
        AppShell.tsx           # لایه اصلی پنل (سایدبار + محتوا + مودال + توست)
        Sidebar.tsx            # سایدبار دسکتاپ و هدر/کشو موبایل (کاملاً قابل پیکربندی با props)
        FormControls.tsx       # ActionButton، FieldError و getFieldClass
        MoneyInput.tsx         # ورودی مبلغ به تومان با جداکننده هزارگان فارسی
        Badge.tsx              # نشان وضعیت (Status Badge)
        DataTable.tsx          # جدول واکنش‌گرا + کارت موبایل + مرتب‌سازی + صفحه‌بندی
        Modal.tsx              # پنجره مودال استاندارد
        ConfirmModal.tsx       # پنجره تایید عملیات حساس/حذفی
        ToastStack.tsx         # پشته اعلان‌های پایین-راست
        JalaliDatePicker.tsx   # انتخاب‌گر تاریخ شمسی (خروجی ISO میلادی)
```

### زیردامنه‌ها و متغیرهای محیطی مجزای هر اپ (`VITE_*`)

هر اپلیکیشن فایل `.env.example` مستقل خود را در `apps/<app>/.env.example` دارد:

| اپلیکیشن | Workspace | زیردامنه (`VITE_APP_URL`) | ویژگی `data-theme` روی `<html>` |
|---|---|---|---|
| پنل ادمین | `@famo/admin` | `https://admin.famoacademy.ir` | `data-theme="admin"` |
| پنل مدیر داخلی | `@famo/internal-manager` | `https://manager.famoacademy.ir` | `data-theme="internal-manager"` |
| پنل مدرس | `@famo/teacher` | `https://teacher.famoacademy.ir` | `data-theme="teacher"` |

### اتصال در یک پنل React + Vite + Tailwind v4 داخل `apps/<panel>`

1. **مسیرهای TypeScript (`apps/<panel>/tsconfig.json`):**
```json
{
  "compilerOptions": {
    "paths": {
      "@famo/ui": ["../../packages/ui/src/index.ts"],
      "@famo/ui/*": ["../../packages/ui/src/*"],
      "@famo/api-client": ["../../packages/api-client/src/index.ts"]
    }
  }
}
```

2. **مسیرهای Vite (`apps/<panel>/vite.config.ts`):**
```ts
resolve: {
  alias: [
    { find: '@famo/ui/styles', replacement: path.resolve(__dirname, '../../packages/ui/src/styles/index.css') },
    { find: '@famo/ui', replacement: path.resolve(__dirname, '../../packages/ui/src/index.ts') },
    { find: '@famo/api-client', replacement: path.resolve(__dirname, '../../packages/api-client/src/index.ts') },
  ],
}
```

3. **فراخوانی استایل‌ها در `apps/<panel>/src/index.css` و تعیین تم در `index.html`:**
```html
<!-- apps/<panel>/index.html -->
<html lang="fa" dir="rtl" data-theme="teacher">
```
```css
/* apps/<panel>/src/index.css */
@import "tailwindcss";
@import "../../../packages/ui/src/styles/index.css";

/* استایل‌ها و قواعد چاپ اختصاصی همین پنل زیر این خط اضافه می‌شوند */
```

> فایل `base.css` شامل دستور `@source "../";` است، بنابراین Tailwind v4 به‌صورت خودکار تمام کلاس‌های استفاده‌شده در `packages/ui/src` را اسکن می‌کند.

---

## ۲. توکن‌ها (Single Source of Truth)

در نسخه‌ی قبلی دو مجموعه متغیر جداگانه (`@theme` و `--ds-*`) با مقادیر تکراری وجود داشت. اکنون **منبع حقیقت واحد** فایل `packages/ui/src/styles/tokens.css` است:
- همه‌ی مقادیر خام (رنگ، فونت، فاصله، شعاع و سایه) **فقط یک بار** به‌عنوان CSS Custom Property با پیشوند `--ds-*` در `:root` تعریف می‌شوند.
- بلوک `@theme inline` در همان فایل، توکن‌های Tailwind v4 را مستقیماً به `var(--ds-*)` متصل می‌کند (بدون تکرار هیچ کد رنگ یا اندازه‌ای).
- نتیجه: هرگونه استفاده از `var(--ds-color-primary)` یا کلاس Tailwind مثل `bg-primary` / `text-primary` / `bg-primary/15` به یک مقدار واحد ارجاع می‌دهد.

### ۲.۱ توکن‌های رنگ

#### الف) پالت برند و مکمل
| توکن `--ds-*` | کلاس/توکن `@theme` | مقدار پایه | کاربرد |
|---|---|---|---|
| `--ds-color-primary-100` | `primary-100` | `#eef2f7` | پس‌زمینه ملایم برند، badge برند |
| `--ds-color-primary-200` | `primary-200` | `#d5e0ee` | حاشیه و حالت hover ملایم برند |
| `--ds-color-primary-400` | `primary-light` / `primary-400` | `#5a779e` | سطح روشن برند |
| `--ds-color-primary-500` | `primary` / `primary-500` | `#445d84` | رنگ اصلی دکمه‌ها، فوکوس فیلدها، لینک‌ها، آیکون‌های تاکیدی |
| `--ds-color-primary-700` | `primary-dark` / `primary-700` | `#374a6b` | حالت hover دکمه اصلی |
| `--ds-color-primary-800` | `primary-800` | `#344868` | پس‌زمینه سایدبار، هدر موبایل، هدر جدول (`thead`) و گرادیان مودال |
| `--ds-color-primary-900` | `primary-900` | `#2d3d59` | حالت active (فشردن) دکمه اصلی |
| `--ds-color-primary` | `primary` | `var(--ds-color-primary-500)` | نام مستعار معنایی برند اصلی |
| `--ds-color-primary-light` | `primary-light` | `var(--ds-color-primary-400)` | نام مستعار برند روشن |
| `--ds-color-primary-dark` | `primary-dark` | `var(--ds-color-primary-700)` | نام مستعار برند تیره |
| `--ds-color-primary-light-100` | — | `var(--ds-color-primary-100)` | سازگاری عقب‌رو با نسخه‌های قبلی |
| `--ds-color-primary-light-200` | — | `var(--ds-color-primary-200)` | سازگاری عقب‌رو با نسخه‌های قبلی |
| `--ds-color-secondary` | `secondary` | `#6d8b9e` | رنگ فرعی برند |
| `--ds-color-accent` | `accent` | `#8b786d` (پیش‌فرض ادمین) | **تنها توکن رنگی قابل Override توسط `data-theme` هر پنل** |
| `--ds-color-cream` | `cream` | `#e2d9c6` | رنگ مکمل کرم |

#### الف-۲) مقادیر `data-theme` برای هر پنل (فقط `--ds-color-accent`)
هر پنل روی تگ ریشه `<html>` ویژگی `data-theme` خود را تنظیم می‌کند و در `packages/ui/src/styles/tokens.css` **فقط** متغیر `--ds-color-accent` بازنویسی می‌شود:

| سلکتور ریشه (`<html>`) | پنل | مقدار `--ds-color-accent` |
|---|---|---|
| `[data-theme="admin"]` | پنل مدیریت (`apps/admin`) | `#8b786d` |
| `[data-theme="internal-manager"]` | پنل مدیر داخلی (`apps/internal-manager`) | `#0f766e` |
| `[data-theme="teacher"]` | پنل مدرس (`apps/teacher`) | `#7c3aed` |

#### ب) رنگ‌های معنایی وضعیت (Semantic Status)
| توکن `--ds-*` | مقدار | کاربرد |
|---|---|---|
| `--ds-color-success` | `#16a34a` | موفقیت، تایید، پرداخت‌شده، فعال |
| `--ds-color-warning` | `#f59e0b` | هشدار، در انتظار بررسی، پرداخت جزئی |
| `--ds-color-danger` | `#dc2626` | خطا، حذف، بدهی/معوق، ابطال |
| `--ds-color-info` | `#0284c7` | اطلاع‌رسانی، معاف از شهریه |

#### ج) رنگ‌های خنثی و سطوح (Neutral & Surface Roles)
| توکن `--ds-*` | کلاس/توکن `@theme` | مقدار | کاربرد |
|---|---|---|---|
| `--ds-color-white` | — | `#ffffff` | کارت‌ها و پس‌زمینه ورودی‌ها |
| `--ds-color-neutral-50` .. `900` | — | `#f8fafc` .. `#0f172a` | مقیاس Slate استاندارد |
| `--ds-color-surface` | `surface` | `var(--ds-color-neutral-50)` | پس‌زمینه اصلی صفحات پنل |
| `--ds-color-surface-card` | `surface-card` | `var(--ds-color-white)` | پس‌زمینه کارت، جدول و مودال |
| `--ds-color-surface-muted` | `surface-muted` | `var(--ds-color-neutral-100)` | پس‌زمینه فوتر مودال، دکمه‌های ثانویه، اسکرول‌بار |
| `--ds-color-border` | `border-default` | `var(--ds-color-neutral-200)` | خطوط جداکننده و حاشیه فیلدها |
| `--ds-color-foreground` | `foreground` | `var(--ds-color-neutral-800)` | رنگ متن اصلی |
| `--ds-color-muted-foreground` | `muted-foreground` | `var(--ds-color-neutral-500)` | رنگ زیرعنوان و متن توضیحی |

### ۲.۲ توکن‌های تایپوگرافی و فونت
| توکن `--ds-*` | `@theme` | مقدار | کاربرد |
|---|---|---|---|
| `--ds-font-sans` | `font-sans` | `'Vazirmatn', system-ui, -apple-system, sans-serif` | فونت اصلی تمامی پنل‌ها |
| `--ds-font-mono` | `font-mono` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | کلیدهای میانبر، کدها |
| `--ds-text-2xs` | — | `0.6875rem` (`11px`) | Badgeها و برچسب‌های ریز |
| `--ds-text-xs` | — | `0.75rem` (`12px`) | هدر جدول، برچسب فرم، خطای زیر فیلد |
| `--ds-text-sm` | — | `0.875rem` (`14px`) | متن بدنه، ورودی‌ها، دکمه‌های پیش‌فرض، منوی سایدبار |
| `--ds-text-base` | — | `1rem` (`16px`) | عنوان برند، تیتر مودال و کارت |
| `--ds-text-lg` | — | `1.125rem` (`18px`) | تیتر بخش‌ها و مودال دسکتاپ |
| `--ds-text-xl` | — | `1.25rem` (`20px`) | تیتر صفحه |
| `--ds-text-2xl` | — | `1.5rem` (`24px`) | اعداد KPI و مونوگرام برند |

### ۲.۳ توکن‌های فاصله و ابعاد لایه (Spacing & Layout)
| توکن `--ds-*` | مقدار | معادل پیکسل / کلاس |
|---|---|---|
| `--ds-space-unit` / `--ds-space-1` | `0.25rem` | `4px` (شبکه پایه ۴ پیکسلی) |
| `--ds-space-1_5` | `0.375rem` | `6px` |
| `--ds-space-2` | `0.5rem` | `8px` |
| `--ds-space-3` | `0.75rem` | `12px` |
| `--ds-space-4` | `1rem` | `16px` (پدینگ موبایل صفحه) |
| `--ds-space-5` | `1.25rem` | `20px` |
| `--ds-space-6` | `1.5rem` | `24px` (پدینگ مودال و هدر سایدبار) |
| `--ds-space-8` | `2rem` | `32px` (پدینگ دسکتاپ صفحه) |
| `--ds-sidebar-width` | `18rem` | `288px` (`md:w-72` / `md:mr-72`) |
| `--ds-sidebar-mobile-width` | `16rem` | `256px` (`w-64`) |
| `--ds-mobile-header-height` | `3.5rem` | `56px` (`h-14`) |
| `--ds-container-max` | `80rem` | `1280px` (`max-w-7xl`) |
| `--ds-container-wide` | `90rem` | `1440px` (`max-w-[1440px]`) |

### ۲.۴ توکن‌های شعاع گوشه (Border Radius)
| توکن `--ds-*` | کلاس Tailwind | مقدار | کاربرد رایج |
|---|---|---|---|
| `--ds-radius-xs` | `rounded-xs` | `0.125rem` (`2px`) | عناصر ریز |
| `--ds-radius-sm` | `rounded-sm` | `0.25rem` (`4px`) | اسکرول‌بار |
| `--ds-radius-md` | `rounded-md` | `0.375rem` (`6px`) | دکمه‌های سورت داخل هدر جدول |
| `--ds-radius-lg` | `rounded-lg` | `0.5rem` (`8px`) | Badgeها، دکمه‌های `xs`، کنترل صفحه‌بندی |
| `--ds-radius-xl` | `rounded-xl` | `0.75rem` (`12px`) | ورودی‌ها، دکمه‌های `sm/md/lg`، آیتم‌های سایدبار، توست |
| `--ds-radius-2xl` | `rounded-2xl` | `1rem` (`16px`) | کارت‌ها، جدول `DataTable`، مودال و `ConfirmModal` |
| `--ds-radius-full` | `rounded-full` | `9999px` | شمارنده badge سایدبار و آواتار |

### ۲.۵ توکن‌های سایه (Shadows)
| توکن `--ds-*` | کلاس Tailwind | مقدار | کاربرد رایج |
|---|---|---|---|
| `--ds-shadow-2xs` | `shadow-2xs` | `0 1px rgb(0 0 0 / 0.05)` | دکمه `outline` |
| `--ds-shadow-xs` | `shadow-xs` | `0 1px 2px 0 rgb(0 0 0 / 0.05)` | کارت‌ها، `DataTable`، دکمه‌های اصلی |
| `--ds-shadow-sm` | `shadow-sm` | `0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)` | کارت‌های برجسته |
| `--ds-shadow-md` | `shadow-md` | `0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)` | هدر موبایل، لوگو باکس سایدبار |
| `--ds-shadow-lg` | `shadow-lg` | `0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)` | آیتم‌های `ToastStack` |
| `--ds-shadow-xl` | `shadow-xl` | `0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)` | کشوی سایدبار موبایل |
| `--ds-shadow-2xl` | `shadow-2xl` | `0 25px 50px -12px rgb(0 0 0 / 0.25)` | پنجره `Modal` و `ConfirmModal` |

---

## ۳. مرجع کامپوننت‌های `@famo/ui`

همه‌ی کامپوننت‌ها از `@famo/ui` ایمپورت می‌شوند:
```tsx
import {
  ActionButton,
  FieldError,
  getFieldClass,
  MoneyInput,
  Badge,
  DataTable,
  useTableSort,
  Modal,
  ConfirmModal,
  ToastStack,
  JalaliDatePicker,
  Sidebar,
  AppShell,
} from '@famo/ui';
```

### ۳.۱ `ActionButton`، `FieldError` و `getFieldClass`
دکمه استاندارد با محافظت خودکار در برابر کلیک مضاعف (`loading`)، پیام خطای زیر فیلد و تابع کلاس‌دهی یکپارچه برای `input` / `select` / `textarea`.

**Props کامپوننت `ActionButton`:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'danger' \| 'emerald' \| 'success' \| 'warning' \| 'ghost' \| 'outline'` | `'primary'` | نوع بصری دکمه |
| `size` | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'` | اندازه و پدینگ |
| `loading` | `boolean` | `false` | نمایش اسپینر، `aria-busy` و غیرفعال‌سازی کلیک (اگر `onClick` یک Promise برگرداند به‌صورت خودکار فعال می‌شود) |
| `loadingText` | `string` | — | متن جایگزین هنگام بارگذاری |
| `icon` | `React.ReactNode` | — | آیکون کناری (هنگام `loading` با اسپینر جایگزین می‌شود) |
| `cooldownMs` | `number` | `0` | قفل موقت دکمه پس از کلیک (میلی‌ثانیه) برای جلوگیری از کلیک مضاعف |
| `fullWidth` | `boolean` | `false` | اعمال `w-full` |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | نوع دکمه HTML (پشتیبانی از `ref` با `forwardRef`) |
| سایر props | `ButtonHTMLAttributes` | — | `disabled`, `onClick`, `className`, `title`, ... |

**Props کامپوننت `FieldError`:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `message` | `string \| null` | — | اگر خالی باشد چیزی رندر نمی‌شود (`role="alert"`) |
| `id` | `string` | — | برای اتصال با `aria-describedby` |
| `className` | `string` | `''` | کلاس اضافی |

**تابع `getFieldClass(hasError?: boolean, extraClasses?: string): string`:**
کلاس‌های پایه (`border-2 rounded-xl text-sm`)، رنگ فوکوس برند (`focus:border-primary focus:ring-primary/15`) یا حالت خطا (`border-red-500 bg-red-50/40 input-error-shake`) را برمی‌گرداند.

```tsx
<div>
  <label htmlFor="student-name" className="block text-xs font-bold text-slate-700 mb-1.5">
    نام دانش‌آموز
  </label>
  <input
    id="student-name"
    value={name}
    onChange={(e) => setName(e.target.value)}
    className={getFieldClass(Boolean(errors.name))}
  />
  <FieldError id="student-name-error" message={errors.name} />
</div>

<ActionButton
  type="submit"
  variant="primary"
  loading={saving}
  loadingText="در حال ذخیره..."
  icon={<Save className="w-4 h-4" />}
>
  ذخیره اطلاعات
</ActionButton>
```

---

### ۳.۲ `MoneyInput`
فیلد ورودی مبلغ به تومان با ارقام فارسی، جداکننده سه‌رقمی (`٬`)، جهت `dir="ltr"` و خروجی عدد صحیح (`number | null`).

**Props:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `value` | `number \| null` | الزامی | مقدار عددی کنترل‌شده به تومان |
| `onChange` | `(value: number \| null) => void` | الزامی | مقدار پاکسازی‌شده یا `null` در صورت خالی بودن |
| `label` | `string` | — | برچسب بالای فیلد |
| `required` | `boolean` | `false` | نمایش ستاره قرمز اجباری |
| `error` | `string` | — | نمایش خطا از طریق `FieldError` |
| `placeholder` | `string` | `'مثلاً ۱٬۵۰۰٬۰۰۰'` | متن راهنما |
| `showUnit` | `boolean` | `true` | نمایش برچسب «تومان» در سمت چپ فیلد |
| `allowZero` | `boolean` | `true` | اجازه مقدار `0` |
| `disabled` | `boolean` | `false` | حالت فقط‌خواندنی/غیرفعال |
| `id`, `name`, `className`, `inputClassName`, `ariaLabel` | `string` | — | مشخصات استاندارد فرم |

```tsx
<MoneyInput
  id="monthly-fee"
  label="شهریه ماهانه"
  required
  value={fee}
  onChange={setFee}
  error={errors.fee}
/>
```

---

### ۳.۳ `Badge`
نشان وضعیت یکپارچه برای وضعیت‌ها، نقش‌ها، روش‌های پرداخت و برچسب‌های جدول.

**Props:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `variant` | `'neutral' \| 'neutral-subtle' \| 'primary' \| 'success' \| 'warning' \| 'danger' \| 'danger-solid' \| 'info' \| 'rose' \| 'purple'` | `'neutral'` | رنگ و سبک معنایی |
| `size` | `'sm' \| 'md'` | `'sm'` | `sm`: `11px`، `md`: `12px` |
| `strike` | `boolean` | `false` | خط‌خورده (مثلاً وضعیت ابطال‌شده) |
| سایر props | `HTMLAttributes<HTMLSpanElement>` | — | `className`, `title`, `aria-label`, ... |

```tsx
<Badge variant="success">تسویه شده</Badge>
<Badge variant="danger-solid">معوق</Badge>
<Badge variant="rose" strike>باطل شده</Badge>
```

---

### ۳.۴ `DataTable<T>` و `useTableSort<K>`
جدول واکنش‌گرا با هدر تیره برند (`bg-primary-800`)، اسکلت بارگذاری، حالت خالی، کارت خودکار موبایل، مخفی‌سازی ستون‌های خالی (`hideWhenEmpty`)، مرتب‌سازی سرور-ساید و صفحه‌بندی.

**Props کلیدی `DataTable<T>`:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `columns` | `Column<T>[]` | الزامی | تعریف ستون‌ها (`key`, `header`, `headerTooltip`, `cell`, `align`, `priority: 'primary' \| 'secondary' \| 'desktop-only'`, `sortKey`, `sortable`, `hideWhenEmpty`, `value`/`rawValue`, `isAction`, `mobileLabel`) |
| `data` / `rows` | `T[]` | الزامی | آرایه داده‌ها |
| `rowKey` | `(row: T, index: number) => string \| number` | الزامی | کلید یکتای هر سطر |
| `ariaLabel` / `tableAriaLabel` | `string` | — | برچسب دسترس‌پذیری جدول |
| `sortController` / `sortControls` | `TableSortControls<any>` | — | خروجی هوک `useTableSort` (سورت هدر دسکتاپ + نوار سورت موبایل) |
| `renderActions` | `(row: T, index: number) => React.ReactNode` | — | ستون عملیات انتهایی (`actionsHeader`, `actionsHeaderClassName`, `actionsCellClassName`) |
| `emptyState` | `React.ReactNode` | — | نمای سفارشی حالت خالی (در نبود آن `emptyTitle` / `emptySubtitle` نمایش داده می‌شود) |
| `renderMobileCard` / `mobileCardRender` | `(row: T, index: number) => React.ReactNode` | — | بازنویسی کارت موبایل در صورت نیاز |
| `loading`, `compact`, `pagination`, `onRowClick`, `rowClassName` | — | — | اسکلت بارگذاری، تراکم فشرده، صفحه‌بندی و کلیک روی سطر |

```tsx
const sortControls = useTableSort({
  allowedKeys: ['created_at', 'name'] as const,
  defaultSort: 'created_at',
  defaultOrder: 'desc',
  columns: [
    { key: 'created_at', label: 'تاریخ ثبت' },
    { key: 'name', label: 'نام', defaultOrder: 'asc' },
  ],
});

<DataTable
  columns={[
    { key: 'name', header: 'نام', sortable: true, isMobileTitle: true, cell: (r) => r.name },
    { key: 'status', header: 'وضعیت', align: 'center', cell: (r) => <Badge variant="success">{r.status}</Badge> },
  ]}
  rows={items}
  rowKey={(r) => r.id}
  loading={loading}
  sortControls={sortControls}
  pagination={{ page, totalPages, total, onPageChange: sortControls.setPage }}
/>
```

---

### ۳.۵ `Modal`
پنجره مودال استاندارد با هدر گرادیان برند، قفل اسکرول بدنه، بستن با کلید `Escape` و کلیک پس‌زمینه، و ناحیه فوتر اختیاری.

**Props:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `isOpen` | `boolean` | الزامی | وضعیت نمایش |
| `onClose` | `() => void` | الزامی | تابع بستن |
| `title` | `string` | الزامی | عنوان اصلی هدر |
| `subtitle` | `string` | — | زیرعنوان اختیاری |
| `icon` | `React.ReactNode` | — | آیکون داخل باکس هدر |
| `iconColorClass` | `string` | `'bg-primary text-white'` | رنگ پس‌زمینه و آیکون در هدر استاندارد |
| `size` | `'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | اندازه عرض مودال (`max-w-md` تا `max-w-4xl`) |
| `maxWidthClass` | `string` | — | بازنویسی دقیق کلاس حداکثر عرض در صورت نیاز |
| `headerBgClass` | `string` | — | اختیاری؛ برای هدرهای رنگی/گرادیان |
| `footer` | `React.ReactNode` | — | نوار دکمه‌های پایین مودال |
| `children` | `React.ReactNode` | الزامی | محتوای اسکرول‌پذیر بدنه |

```tsx
<Modal
  isOpen={open}
  onClose={() => setOpen(false)}
  title="ثبت کلاس جدید"
  subtitle="مشخصات جلسه هفتگی را وارد کنید"
  icon={<Calendar className="w-5 h-5" />}
  footer={
    <div className="flex justify-end gap-2">
      <ActionButton variant="secondary" onClick={() => setOpen(false)}>انصراف</ActionButton>
      <ActionButton variant="primary" onClick={handleSave} loading={saving}>ذخیره</ActionButton>
    </div>
  }
>
  {/* بدنه فرم */}
</Modal>
```

---

### ۳.۶ `ConfirmModal`
دیالوگ تایید عملیات حساس (`z-[60]`، بالاتر از `Modal` با `z-50` تا بتواند روی مودال‌های باز نمایش داده شود).

**Props:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `isOpen` | `boolean` | الزامی | وضعیت نمایش |
| `title` | `string` | الزامی | عنوان هشدار |
| `message` | `string` | الزامی | توضیح عملیات (پشتیبانی از چندخطی `whitespace-pre-line`) |
| `confirmText` / `confirmLabel` | `string` | `'تایید'` | متن دکمه تایید |
| `cancelText` / `cancelLabel` | `string` | `'انصراف'` | متن دکمه انصراف |
| `variant` | `'danger' \| 'warning' \| 'primary'` | `'danger'` | رنگ و آیکون دیالوگ |
| `loading` | `boolean` | `false` | قفل‌کردن دکمه‌ها و `Escape` حین اجرا (پشتیبانی خودکار از `onConfirm` ناهمگام) |
| `confirmDisabled` | `boolean` | `false` | غیرفعال‌کردن دکمه تایید (مثلاً تا تکمیل علت ابطال) |
| `children` | `React.ReactNode` | — | محتوای اختیاری داخل بدنه (مثلاً فیلد دلیل عملیات) |
| `onConfirm` | `() => void \| Promise<unknown>` | الزامی | اقدام تایید |
| `onCancel` | `() => void` | الزامی | اقدام انصراف |

```tsx
<ConfirmModal
  isOpen={Boolean(deletingId)}
  title="حذف جلسه"
  message="آیا از حذف این جلسه مطمئن هستید؟ این عملیات قابل بازگشت نیست."
  confirmLabel="بله، حذف شود"
  variant="danger"
  loading={deleting}
  onConfirm={handleConfirmDelete}
  onCancel={() => setDeletingId(null)}
/>
```

---

### ۳.۷ `ToastStack`
پشته اعلان‌های شناور در گوشه‌ی پایین-راست (`bottom-4 right-4 z-[100]`). در صورت استفاده از `AppShell` به‌صورت خودکار متصل می‌شود.

**Props:**
| Prop | نوع | توضیح |
|---|---|---|
| `toasts` | `ToastItem[]` (`{ id, message, type: 'success' \| 'error' \| 'warning' \| 'info' }`) | آرایه اعلان‌های فعال |
| `onDismiss` | `(id: string) => void` | بستن دستی اعلان |

---

### ۳.۸ `JalaliDatePicker`
انتخاب‌گر تاریخ شمسی با سه منوی کشویی (سال/ماه/روز)، تبدیل خودکار به رشته میلادی `YYYY-MM-DD` برای API، محاسبه دقیق سال کبیسه و حالت اختیاری پاک‌شدنی.

**Props:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `value` | `string \| null` | — | تاریخ میلادی `YYYY-MM-DD` |
| `onChange` | `(gregorianIso: string) => void` | الزامی | خروجی میلادی `YYYY-MM-DD` (یا `''` پس از پاک‌کردن) |
| `defaultToToday` | `boolean` | `false` | اگر مقدار خالی باشد، تاریخ امروز را ثبت می‌کند |
| `clearable` | `boolean` | `false` | حالت فیلتر اختیاری با دکمه «امروز» و دکمه پاک‌کردن |
| `placeholder` | `string` | `'انتخاب نشده'` | برچسب حالت خالی در مد `clearable` |
| `hasError` | `boolean` | `false` | نمایش حاشیه خطای قرمز |
| `disabled`, `id`, `className` | — | — | مشخصات استاندارد |

```tsx
<JalaliDatePicker
  value={fromDate}
  onChange={setFromDate}
  clearable
  placeholder="از تاریخ"
/>
```

---

### ۳.۹ `Sidebar<TId>` و `AppShell<TId>`
ساختار اسکلت اصلی همه‌ی پنل‌های فامو. هیچ آیتم منو یا عنوان پنل ثابتی داخل `@famo/ui` وجود ندارد؛ هر پنل (ادمین، مدیر داخلی، مدرس) صرفاً `panelTitle`، `user`، `navItems` و `onLogout` خود را از طریق props پاس می‌دهد.

**تایپ `PanelUser`:**
```ts
export interface PanelUser {
  name: string;
  roleLabel?: string;
}
```

**Props کامپوننت `Sidebar<TId>`:**
| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `panelTitle` | `string` | `''` | عنوان پنل در هدر موبایل و سایدبار دسکتاپ (مثلاً «پنل مدیریت فامو»، «پنل مدیر داخلی فامو»، «پنل مدرس فامو»). نام مستعار `brandTitle` برای سازگاری عقب‌رو نیز پشتیبانی می‌شود. |
| `brandMonogram` | `string` | `'ف'` | حرف/نشان داخل باکس لوگو |
| `user` | `PanelUser \| string \| null` | — | نام و (اختیاری) نقش کاربر واردشده؛ نام مستعار `subtitle` برای سازگاری عقب‌رو نیز پشتیبانی می‌شود. |
| `navItems` | `readonly SidebarNavItem<TId>[]` | الزامی | آیتم‌های منو (`id`, `label`, `icon`, `badgeCount?`, `badgeAriaLabel?`, `badgeTestId?`) |
| `activeItemId` | `TId` | الزامی | شناسه آیتم فعال |
| `isOpenMobile` | `boolean` | الزامی | وضعیت کشوی موبایل |
| `onNavigate` | `(itemId: TId) => void` | الزامی | ناوبری به صفحه |
| `onToggleMobile` / `onCloseMobile` | `() => void` | الزامی | کنترل منوی موبایل |
| `onOpenShortcuts` | `() => void` | — | اختیاری؛ اگر داده شود دکمه راهنمای میانبرها نمایش داده می‌شود |
| `onLogout` | `() => void \| Promise<void>` | — | اختیاری؛ دکمه خروج با وضعیت `loading` خودکار |
| `navAriaLabel` | `string` | خودکار از `panelTitle` | برچسب دسترس‌پذیری `nav` |
| `footerExtra` | `React.ReactNode` | — | محتوای اضافی بالای دکمه خروج |

**Props کامپوننت `AppShell<TId>`:**
`AppShell` هم می‌تواند به‌صورت **اعلانی** مستقیماً `panelTitle`، `navItems`، `activeItemId`، `onNavigate`، `user` و `onLogout` را بگیرد (و وضعیت کشوی موبایل را خودش مدیریت کند)، و هم در صورت نیاز یک `sidebar` سفارشی (مثل رپر ادمین) بپذیرد:

| Prop | نوع | پیش‌فرض | توضیح |
|---|---|---|---|
| `panelTitle` | `string` | — | عنوان پنل (ارسال‌شده به `Sidebar` داخلی) |
| `user` | `PanelUser \| string \| null` | — | کاربر واردشده (ارسال‌شده به `Sidebar` داخلی) |
| `navItems` | `readonly SidebarNavItem<TId>[]` | — | فهرست آیتم‌های ناوبری |
| `activeItemId` | `TId` | — | شناسه صفحه فعال |
| `onNavigate` | `(itemId: TId) => void` | — | کال‌بک تغییر صفحه |
| `onLogout` | `() => void \| Promise<void>` | — | کال‌بک خروج از حساب |
| `sidebar` | `React.ReactNode` | — | اختیاری؛ در صورت نیاز به جایگزینی کل کامپوننت `Sidebar` |
| `children` | `React.ReactNode` | الزامی | محتوای صفحه فعال |
| `contentMaxWidthClass` | `string` | `'max-w-7xl'` | عرض حداکثر کانتینر (برای صفحات عریض مثل ثبت آزمون: `max-w-[1440px]`) |
| `overlays` | `React.ReactNode` | — | مودال‌های سراسری پنل |
| `toasts` / `onDismissToast` | `ToastItem[]` / `(id: string) => void` | — | اتصال خودکار `ToastStack` |

```tsx
// مثال راه‌اندازی پنل مدرس با AppShell به‌صورت اعلانی (بدون نیاز به مدیریت دستی منوی موبایل)
<AppShell
  panelTitle="پنل مدرس فامو"
  user={{ name: teacherName, roleLabel: 'مدرس' }}
  navItems={[
    { id: 'welcome', label: 'خوش آمدید', icon: Home },
    { id: 'classes', label: 'کلاس‌های من', icon: BookOpen },
  ]}
  activeItemId={page}
  onNavigate={setPage}
  onLogout={handleLogout}
  toasts={toasts}
  onDismissToast={dismissToast}
>
  {/* صفحات پنل مدرس */}
</AppShell>
```

---

## ۴. تفکیک قواعد چاپ (Print Architecture)

قواعد چاپ به دو لایه‌ی کاملاً مجزا تقسیم شده‌اند:

1. **قواعد عمومی مشترک (`packages/ui/src/styles/print.css`):**
   - تنظیم پیش‌فرض صفحه: `@page { size: A4 portrait; margin: 8mm; }`
   - ریست بدنه برای چاپ با `print-color-adjust: exact`
   - مخفی‌سازی خودکار کروم رابط کاربری (`aside`, `nav`, `header`, `#mobileHeader`, `#sidebar`, `#sidebarOverlay`, `.no-print`)
   - کلاس‌های کمکی صفحه‌بندی چاپ: `.print-avoid-break` و `.print-page-break-before`

2. **قواعد اختصاصی هر پنل (در `src/index.css` همان پنل):**
   - در پنل ادمین، تمام قواعد مربوط به `#printable-report-card` (کارنامه آزمون)، `#printable-weekly-ranking` (رتبه‌بندی هفتگی)، `#printable-tuition-sheet` (لیست و صورت‌حساب شهریه) و `@page tuition-portrait / tuition-landscape` همچنان داخل `src/index.css` ادمین باقی مانده‌اند.
   - پنل‌های مدیر داخلی و مدرس نیز در صورت نیاز به برگه‌ی چاپی اختصاصی، شناسه‌ی `#printable-*` خود را فقط در `src/index.css` خودشان تعریف می‌کنند و آن را وارد `packages/ui` نمی‌کنند.

---

## ۵. قواعد RTL و زبان فارسی

1. **سند و لایه پایه:** تگ ریشه HTML در هر پنل باید `lang="fa" dir="rtl"` داشته باشد و `AppShell` نیز `dir="rtl"` را اعمال می‌کند.
2. **فونت:** فونت `Vazirmatn` (وزن‌های `300` تا `800`) از طریق `index.html` لود شده و توسط `--ds-font-sans` روی کل `body` اعمال می‌شود.
3. **اعداد و تراز ستون‌ها:**
   - همه‌ی اعداد، درصدها، تاریخ‌ها و مبالغ در جداول و کارت‌های KPI باید کلاس `.tabular-nums` داشته باشند تا ستون‌ها هم‌تراز بمانند.
   - برای نمایش عدد فارسی به کاربر از `toPersianDigits()` و برای تبدیل ورودی کاربر به رقم لاتین جهت ارسال به API از `toEnglishDigits()` (هر دو صادرشده از `@famo/ui`) استفاده کنید.
4. **داده‌های ذاتاً چپ‌به‌راست (LTR Islands):**
   - شماره موبایل، کد ملی، ایمیل، کد پیگیری، URL و فیلد مبلغ (`MoneyInput`) باید `dir="ltr"` و در صورت لزوم `text-left` داشته باشند تا علامت منفی، خط تیره یا پیش‌شماره معکوس نشود.
5. **جهت‌گیری المان‌های لایه:**
   - سایدبار دسکتاپ ثابت در سمت **راست** (`right-0`, `md:w-72`) و محتوای اصلی با حاشیه راست متناظر (`md:mr-72`) قرار می‌گیرد.
   - کشوی موبایل از راست وارد می‌شود (`translate-x-full` در حالت بسته، `translate-x-0` در حالت باز).
   - پشته `ToastStack` در گوشه‌ی **پایین-راست** (`bottom-4 right-4 z-[100]`) نمایش داده می‌شود.
   - در صفحه‌بندی `DataTable`، دکمه «قبلی» با `ChevronRight` (سمت راست) و «بعدی» با `ChevronLeft` (سمت چپ) مطابق جریان مطالعه راست‌به‌چپ است.

---

## ۶. سیاست Override توسط هر پنل (Panel Override Rules)

برای حفظ یکپارچگی بصری در هر سه پنل (ادمین، مدیر داخلی، مدرس) و هم‌زمان امکان تمایز نقش هر پنل، مرزهای زیر لازم‌الاجرا است:

### ✅ مواردی که هر پنل **مجاز** به Override آن‌ها است
| حوزه | روش مجاز | مثال |
|---|---|---|
| **تنها توکن رنگی قابل تغییر: `--ds-color-accent`** | تنظیم `data-theme` روی تگ ریشه `<html>` (تعریف‌شده در `packages/ui/src/styles/tokens.css`) | `data-theme="admin"` (`#8b786d`)، `data-theme="internal-manager"` (`#0f766e`)، `data-theme="teacher"` (`#7c3aed`) |
| هویت متنی و منوی پنل | Props کامپوننت `AppShell` / `Sidebar` | `panelTitle="پنل مدرس فامو"`, `user`, `navItems`, `onLogout`, `navAriaLabel` |
| چیدمان عرض صفحه | Prop `contentMaxWidthClass` در `AppShell` | `max-w-7xl` (پیش‌فرض) یا `max-w-[1440px]` برای صفحات ورود داده انبوه |
| هدر مودال خاص | Prop `headerBgClass` و `maxWidthClass` در `Modal` | استفاده از `max-w-2xl` یا `max-w-4xl` برای مودال‌های جزئیات |
| برگه‌های چاپی اختصاصی | تعریف `#printable-*` در `apps/<panel>/src/index.css` همان پنل | `#printable-attendance-sheet` در پنل مدرس |

### ❌ مواردی که پنل‌ها **مجاز به Override نیستند** (Locked)
| حوزه | دلیل قفل بودن |
|---|---|
| **پالت اصلی برند (`--ds-color-primary-100..900`، `--ds-color-primary`، `--ds-color-secondary`)** | همه‌ی پنل‌های فامو باید هویت برند یکپارچه (سرمه‌ای `#445d84` / `#344868`) داشته باشند؛ تمایز پنل‌ها **فقط** از طریق `--ds-color-accent` و `data-theme` انجام می‌شود |
| جهت `dir="rtl"` و فونت `--ds-font-sans` (`Vazirmatn`) | حفظ هویت یکپارچه فارسی و جلوگیری از شکستگی لایه‌ها |
| مقیاس فاصله (`--ds-space-*`)، شعاع (`--ds-radius-*`) و سایه (`--ds-shadow-*`) | حفظ ریتم و چگالی یکسان کارت‌ها، فرم‌ها و جداول در همه پنل‌ها |
| معنای رنگ‌های وضعیت (`--ds-color-success`, `--ds-color-warning`, `--ds-color-danger`, `--ds-color-info`) | کاربر نباید مجبور شود معنای قرمز/سبز/زرد را در هر پنل دوباره یاد بگیرد |
| لایه‌بندی `z-index` (هدر/اوورلی `40`، سایدبار و مودال `50`، `ConfirmModal` `60`، `ToastStack` `100`) | جلوگیری از افتادن مودال تایید یا اعلان زیر پنجره‌های دیگر |
| قواعد پایه چاپ در `packages/ui/src/styles/print.css` | تضمین مخفی‌شدن خودکار سایدبار و دکمه‌ها در تمامی خروجی‌های چاپی |
| کپی‌کردن یا بازنویسی کامپوننت‌های مشترک در `apps/<panel>/src/components/` | هر نیاز عمومی جدید باید به `@famo/ui` اضافه شود نه اینکه نسخه دوم در پنل ساخته شود |
