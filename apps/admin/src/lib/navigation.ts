import { canAccessAdminOnlySections } from './admissions-testimonials';
import { canAccessTuition } from './tuition';
import type { NavGroupId, PageId, UserRole } from '../types';

export const TAB_QUERY_PARAM = 'tab';
export const SECTION_QUERY_PARAM = 'section';

export const PAGE_SPECIFIC_QUERY_PARAMS = [
  'sort',
  'order',
  'page',
  'view',
  'subtab',
  'exam_date',
  'week_date',
] as const;

export type NavGuardKind = 'adminOnly' | 'tuitionAccess';

export interface NavTabConfig {
  id: PageId;
  label: string;
  guard?: NavGuardKind;
}

export interface NavGroupConfig {
  id: NavGroupId;
  label: string;
  tabs: readonly NavTabConfig[];
}

export const NAV_GROUPS: readonly NavGroupConfig[] = [
  {
    id: 'overview',
    label: 'داشبورد',
    tabs: [{ id: 'overview', label: 'داشبورد' }],
  },
  {
    id: 'people',
    label: 'افراد و کاربران',
    tabs: [
      { id: 'students', label: 'دانش‌آموزان' },
      { id: 'supporters', label: 'پشتیبان‌ها و تخصیص' },
      { id: 'instructors', label: 'اساتید' },
      { id: 'internal_managers', label: 'مدیران داخلی', guard: 'adminOnly' },
    ],
  },
  {
    id: 'courses-tuition',
    label: 'دوره‌ها و شهریه',
    tabs: [
      { id: 'courses', label: 'دوره‌ها و اشتراک‌ها' },
      { id: 'tuition', label: 'شهریه', guard: 'tuitionAccess' },
    ],
  },
  {
    id: 'exams',
    label: 'آزمون‌ها',
    tabs: [
      { id: 'exams', label: 'نتایج آزمون' },
      { id: 'exam_entry', label: 'ثبت نتایج' },
      { id: 'files', label: 'فایل‌ها' },
    ],
  },
  {
    id: 'daily-ops',
    label: 'عملیات روزانه',
    tabs: [
      { id: 'appointments', label: 'نوبت‌دهی هفتگی' },
      { id: 'session_templates', label: 'الگوهای حضور', guard: 'adminOnly' },
    ],
  },
  {
    id: 'site-content',
    label: 'محتوای سایت',
    tabs: [
      { id: 'admissions', label: 'قبولی‌ها', guard: 'adminOnly' },
      { id: 'testimonials', label: 'نظرات', guard: 'adminOnly' },
      { id: 'blog', label: 'وبلاگ', guard: 'adminOnly' },
    ],
  },
  {
    id: 'monitoring',
    label: 'پایش و گزارش‌ها',
    tabs: [
      { id: 'activity_logs', label: 'لاگ فعالیت‌ها' },
      { id: 'teacher_checkins', label: 'ورود مدرسین', guard: 'adminOnly' },
      { id: 'lernito_sync', label: 'همگام‌سازی لرنیتو', guard: 'adminOnly' },
      { id: 'reports', label: 'گزارش‌ها' },
    ],
  },
];

export const VALID_GROUP_IDS: readonly NavGroupId[] = NAV_GROUPS.map((g) => g.id);

export const VALID_PAGE_IDS: readonly PageId[] = NAV_GROUPS.flatMap((g) =>
  g.tabs.map((t) => t.id)
);

export interface RouteTarget {
  group: NavGroupId;
  section: PageId;
}

/**
 * Legacy `?tab=<old>` -> `{ group, section }` mapping for backwards-compatible redirects.
 * Includes all previous page IDs plus `blog-editor` and removed `analytics` fallback.
 */
export const LEGACY_TAB_MAP: Readonly<Record<string, RouteTarget>> = {
  overview: { group: 'overview', section: 'overview' },
  students: { group: 'people', section: 'students' },
  supporters: { group: 'people', section: 'supporters' },
  instructors: { group: 'people', section: 'instructors' },
  internal_managers: { group: 'people', section: 'internal_managers' },
  courses: { group: 'courses-tuition', section: 'courses' },
  tuition: { group: 'courses-tuition', section: 'tuition' },
  exams: { group: 'exams', section: 'exams' },
  exam_entry: { group: 'exams', section: 'exam_entry' },
  files: { group: 'exams', section: 'files' },
  appointments: { group: 'daily-ops', section: 'appointments' },
  session_templates: { group: 'daily-ops', section: 'session_templates' },
  admissions: { group: 'site-content', section: 'admissions' },
  testimonials: { group: 'site-content', section: 'testimonials' },
  blog: { group: 'site-content', section: 'blog' },
  'blog-editor': { group: 'site-content', section: 'blog' },
  activity_logs: { group: 'monitoring', section: 'activity_logs' },
  teacher_checkins: { group: 'monitoring', section: 'teacher_checkins' },
  lernito_sync: { group: 'monitoring', section: 'lernito_sync' },
  reports: { group: 'monitoring', section: 'reports' },
  analytics: { group: 'overview', section: 'overview' },
};

export function isValidGroupId(value: unknown): value is NavGroupId {
  return typeof value === 'string' && (VALID_GROUP_IDS as readonly string[]).includes(value);
}

export function isValidPageId(value: unknown): value is PageId {
  return typeof value === 'string' && (VALID_PAGE_IDS as readonly string[]).includes(value);
}

export function findGroupForPage(pageId: PageId): NavGroupConfig {
  const found = NAV_GROUPS.find((g) => g.tabs.some((t) => t.id === pageId));
  return found ?? NAV_GROUPS[0];
}

export function getGroupConfig(groupId: NavGroupId): NavGroupConfig {
  return NAV_GROUPS.find((g) => g.id === groupId) ?? NAV_GROUPS[0];
}

export function canAccessNavTab(
  tab: Pick<NavTabConfig, 'guard'>,
  userRole?: UserRole | string | null,
  authLoaded = true
): boolean {
  if (!tab.guard) return true;
  if (!authLoaded) return false;
  if (tab.guard === 'adminOnly') return canAccessAdminOnlySections(userRole);
  if (tab.guard === 'tuitionAccess') return canAccessTuition(userRole);
  return true;
}

export function canAccessPage(
  pageId: PageId,
  userRole?: UserRole | string | null,
  authLoaded = true
): boolean {
  for (const group of NAV_GROUPS) {
    const tab = group.tabs.find((t) => t.id === pageId);
    if (tab) {
      return canAccessNavTab(tab, userRole, authLoaded);
    }
  }
  return false;
}

export function getVisibleTabsForGroup(
  groupId: NavGroupId,
  userRole?: UserRole | string | null,
  authLoaded = true
): NavTabConfig[] {
  const group = getGroupConfig(groupId);
  return group.tabs.filter((tab) => canAccessNavTab(tab, userRole, authLoaded));
}

export function getFirstVisibleTabForGroup(
  groupId: NavGroupId,
  userRole?: UserRole | string | null,
  authLoaded = true
): PageId | null {
  const visible = getVisibleTabsForGroup(groupId, userRole, authLoaded);
  if (visible.length > 0) return visible[0].id;
  return null;
}

export function getVisibleNavGroups(
  userRole?: UserRole | string | null,
  authLoaded = true
): Array<NavGroupConfig & { visibleTabs: NavTabConfig[] }> {
  return NAV_GROUPS.map((group) => ({
    ...group,
    visibleTabs: group.tabs.filter((tab) => canAccessNavTab(tab, userRole, authLoaded)),
  })).filter((group) => group.visibleTabs.length > 0);
}

export interface ResolvedRoute extends RouteTarget {
  needsRedirect: boolean;
  canonicalSearch: string;
}

export function buildNavigationSearch(
  currentSearch: string,
  targetGroup: NavGroupId,
  targetSection: PageId,
  clearPageParams = false
): string {
  const normalized = currentSearch.startsWith('?') ? currentSearch.slice(1) : currentSearch;
  const params = new URLSearchParams(normalized);
  params.set(TAB_QUERY_PARAM, targetGroup);
  params.set(SECTION_QUERY_PARAM, targetSection);
  if (clearPageParams) {
    for (const key of PAGE_SPECIFIC_QUERY_PARAMS) {
      params.delete(key);
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Resolves the current URL query string to `{ group, section }` and determines
 * whether a `history.replaceState` redirect from a legacy `?tab=<old>` or incomplete
 * route is required. Always preserves page query params (`sort`, `order`, `page`, `view`, `subtab`, ...).
 */
export function resolveRouteFromSearch(search: string): ResolvedRoute {
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);
  const rawTab = (params.get(TAB_QUERY_PARAM) ?? '').trim();
  const rawSection = (params.get(SECTION_QUERY_PARAM) ?? '').trim();

  if (!rawTab) {
    if (rawSection && isValidPageId(rawSection)) {
      const group = findGroupForPage(rawSection);
      return {
        group: group.id,
        section: rawSection,
        needsRedirect: true,
        canonicalSearch: buildNavigationSearch(search, group.id, rawSection, false),
      };
    }
    return {
      group: 'overview',
      section: 'overview',
      needsRedirect: false,
      canonicalSearch: normalized ? `?${normalized}` : '',
    };
  }

  // Case 1: New group URL (`?tab=<group>&section=<tab>`)
  if (isValidGroupId(rawTab)) {
    const group = getGroupConfig(rawTab);
    if (rawSection && group.tabs.some((t) => t.id === rawSection)) {
      return {
        group: group.id,
        section: rawSection as PageId,
        needsRedirect: false,
        canonicalSearch: normalized ? `?${normalized}` : '',
      };
    }

    // Legacy `?tab=overview` or `?tab=exams` (where group id overlaps old tab id) or invalid section
    const defaultSection = group.tabs[0].id;
    return {
      group: group.id,
      section: defaultSection,
      needsRedirect: true,
      canonicalSearch: buildNavigationSearch(search, group.id, defaultSection, false),
    };
  }

  // Case 2: Legacy `?tab=<old>` redirect
  const legacyTarget = LEGACY_TAB_MAP[rawTab];
  if (legacyTarget) {
    return {
      group: legacyTarget.group,
      section: legacyTarget.section,
      needsRedirect: true,
      canonicalSearch: buildNavigationSearch(
        search,
        legacyTarget.group,
        legacyTarget.section,
        false
      ),
    };
  }

  // Case 3: Unknown `?tab=...` -> fallback to overview
  return {
    group: 'overview',
    section: 'overview',
    needsRedirect: true,
    canonicalSearch: buildNavigationSearch(search, 'overview', 'overview', false),
  };
}
