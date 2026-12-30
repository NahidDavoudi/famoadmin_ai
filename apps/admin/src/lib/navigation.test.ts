import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchWithSortState,
  resolveSortStateFromSearch,
} from './table-sort';
import {
  LEGACY_TAB_MAP,
  NAV_GROUPS,
  SECTION_QUERY_PARAM,
  TAB_QUERY_PARAM,
  VALID_GROUP_IDS,
  VALID_PAGE_IDS,
  buildNavigationSearch,
  canAccessPage,
  getFirstVisibleTabForGroup,
  getVisibleNavGroups,
  getVisibleTabsForGroup,
  resolveRouteFromSearch,
} from './navigation';

test('NAV_GROUPS defines the 6 groups in exact order and excludes analytics/blog-editor/daily-ops from VALID_PAGE_IDS', () => {
  assert.deepEqual(VALID_GROUP_IDS, [
    'overview',
    'people',
    'courses-tuition',
    'exams',
    'site-content',
    'monitoring',
  ]);

  assert.equal(NAV_GROUPS.length, 6);
  assert.equal(VALID_PAGE_IDS.length, 16);
  assert.equal((VALID_PAGE_IDS as readonly string[]).includes('analytics'), false);
  assert.equal((VALID_PAGE_IDS as readonly string[]).includes('blog-editor'), false);
  assert.equal((VALID_PAGE_IDS as readonly string[]).includes('appointments'), false);
  assert.equal((VALID_PAGE_IDS as readonly string[]).includes('session_templates'), false);
  assert.equal((VALID_PAGE_IDS as readonly string[]).includes('exam_entry'), false);
  assert.equal((VALID_PAGE_IDS as readonly string[]).includes('files'), false);

  assert.deepEqual(
    NAV_GROUPS.map((g) => ({ id: g.id, tabs: g.tabs.map((t) => t.id) })),
    [
      { id: 'overview', tabs: ['overview'] },
      { id: 'people', tabs: ['students', 'supporters', 'instructors', 'internal_managers'] },
      { id: 'courses-tuition', tabs: ['courses', 'tuition'] },
      { id: 'exams', tabs: ['exams', 'descriptive_exams', 'exam_builder'] },
      { id: 'site-content', tabs: ['admissions', 'testimonials', 'blog'] },
      { id: 'monitoring', tabs: ['activity_logs', 'teacher_checkins', 'reports'] },
    ]
  );
});

test('LEGACY_TAB_MAP redirects every legacy ?tab=<old> URL via replaceState target while preserving page params', () => {
  const expectedMappings: ReadonlyArray<[string, string, string]> = [
    ['overview', 'overview', 'overview'],
    ['students', 'people', 'students'],
    ['supporters', 'people', 'supporters'],
    ['instructors', 'people', 'instructors'],
    ['internal_managers', 'people', 'internal_managers'],
    ['courses', 'courses-tuition', 'courses'],
    ['tuition', 'courses-tuition', 'tuition'],
    ['exams', 'exams', 'exams'],
    ['descriptive_exams', 'exams', 'descriptive_exams'],
    ['exam_builder', 'exams', 'exam_builder'],
    ['exam_entry', 'exams', 'exams'],
    ['files', 'exams', 'exams'],
    ['appointments', 'overview', 'overview'],
    ['session_templates', 'overview', 'overview'],
    ['admissions', 'site-content', 'admissions'],
    ['testimonials', 'site-content', 'testimonials'],
    ['blog', 'site-content', 'blog'],
    ['blog-editor', 'site-content', 'blog'],
    ['activity_logs', 'monitoring', 'activity_logs'],
    ['teacher_checkins', 'monitoring', 'teacher_checkins'],
    ['lernito_sync', 'overview', 'overview'],
    ['reports', 'monitoring', 'reports'],
    ['analytics', 'overview', 'overview'],
  ];

  assert.equal(Object.keys(LEGACY_TAB_MAP).length, expectedMappings.length);
  for (const [legacyTab, expectedGroup, expectedSection] of expectedMappings) {
    const resolved = resolveRouteFromSearch(
      `?tab=${legacyTab}&sort=name&order=asc&page=3&view=students&subtab=audit&exam_date=2026-10-01&week_date=2026-10-03`
    );
    assert.equal(resolved.group, expectedGroup, `group mismatch for ${legacyTab}`);
    assert.equal(resolved.section, expectedSection, `section mismatch for ${legacyTab}`);
    assert.equal(resolved.needsRedirect, true, `needsRedirect should be true for ${legacyTab}`);

    const params = new URLSearchParams(resolved.canonicalSearch);
    assert.equal(params.get(TAB_QUERY_PARAM), expectedGroup);
    assert.equal(params.get(SECTION_QUERY_PARAM), expectedSection);
    assert.equal(params.get('sort'), 'name');
    assert.equal(params.get('order'), 'asc');
    assert.equal(params.get('page'), '3');
    assert.equal(params.get('view'), 'students');
    assert.equal(params.get('subtab'), 'audit');
    assert.equal(params.get('exam_date'), '2026-10-01');
    assert.equal(params.get('week_date'), '2026-10-03');
  }
});

test('resolveRouteFromSearch handles root, canonical new URLs, invalid sections, and unknown tabs', () => {
  const root = resolveRouteFromSearch('');
  assert.deepEqual(root, {
    group: 'overview',
    section: 'overview',
    needsRedirect: false,
    canonicalSearch: '',
  });

  const canonical = resolveRouteFromSearch('?tab=people&section=instructors&page=2');
  assert.deepEqual(canonical, {
    group: 'people',
    section: 'instructors',
    needsRedirect: false,
    canonicalSearch: '?tab=people&section=instructors&page=2',
  });

  const wrongSection = resolveRouteFromSearch('?tab=exams&section=students&view=list');
  assert.equal(wrongSection.group, 'exams');
  assert.equal(wrongSection.section, 'exams');
  assert.equal(wrongSection.needsRedirect, true);
  assert.equal(new URLSearchParams(wrongSection.canonicalSearch).get('view'), 'list');

  const unknownTab = resolveRouteFromSearch('?tab=unknown_page');
  assert.equal(unknownTab.group, 'overview');
  assert.equal(unknownTab.section, 'overview');
  assert.equal(unknownTab.needsRedirect, true);
});

test('section param does not collide with table-sort pagination page param', () => {
  const sortConfig = {
    allowedKeys: ['created_at', 'name'] as const,
    defaultSort: 'created_at' as const,
    defaultOrder: 'desc' as const,
  };
  const initialSearch = '?tab=people&section=students&sort=name&order=asc&page=4';
  const sortState = resolveSortStateFromSearch(initialSearch, sortConfig);
  assert.deepEqual(sortState, { sort: 'name', order: 'asc', page: 4 });

  const nextSearch = buildSearchWithSortState(initialSearch, {
    sort: 'name',
    order: 'desc',
    page: 2,
  });
  const params = new URLSearchParams(nextSearch);
  assert.equal(params.get('tab'), 'people');
  assert.equal(params.get('section'), 'students');
  assert.equal(params.get('page'), '2');
  assert.equal(params.get('sort'), 'name');
  assert.equal(params.get('order'), 'desc');
});

test('buildNavigationSearch updates tab & section and clears stale page params when requested', () => {
  const next = buildNavigationSearch(
    '?tab=exams&section=exams&view=list&exam_date=2026-10-01&sort=percentage&order=desc&page=2',
    'people',
    'supporters',
    true
  );
  const params = new URLSearchParams(next);
  assert.equal(params.get('tab'), 'people');
  assert.equal(params.get('section'), 'supporters');
  assert.equal(params.get('view'), null);
  assert.equal(params.get('exam_date'), null);
  assert.equal(params.get('sort'), null);
  assert.equal(params.get('order'), null);
  assert.equal(params.get('page'), null);
});

test('role guards filter tabs and remove empty groups for admin, supporter, and teacher', () => {
  const adminGroups = getVisibleNavGroups('admin', true);
  assert.equal(adminGroups.length, 6);
  assert.deepEqual(
    adminGroups.find((g) => g.id === 'site-content')?.visibleTabs.map((t) => t.id),
    ['admissions', 'testimonials', 'blog']
  );
  assert.deepEqual(
    adminGroups.find((g) => g.id === 'people')?.visibleTabs.map((t) => t.id),
    ['students', 'supporters', 'instructors', 'internal_managers']
  );

  // Supporter: site-content has 0 visible tabs -> removed from Sidebar
  const supporterGroups = getVisibleNavGroups('supporter', true);
  assert.deepEqual(
    supporterGroups.map((g) => g.id),
    ['overview', 'people', 'courses-tuition', 'exams', 'monitoring']
  );
  assert.deepEqual(
    getVisibleTabsForGroup('people', 'supporter', true).map((t) => t.id),
    ['students', 'supporters', 'instructors']
  );
  assert.deepEqual(
    getVisibleTabsForGroup('courses-tuition', 'supporter', true).map((t) => t.id),
    ['courses', 'tuition']
  );
  // exams now has 3 tabs (results + descriptive scores + exam builder)
  assert.deepEqual(
    getVisibleTabsForGroup('exams', 'supporter', true).map((t) => t.id),
    ['exams', 'descriptive_exams', 'exam_builder']
  );
  assert.deepEqual(
    getVisibleTabsForGroup('monitoring', 'supporter', true).map((t) => t.id),
    ['activity_logs', 'reports']
  );
  assert.equal(getVisibleTabsForGroup('site-content', 'supporter', true).length, 0);
  assert.equal(getFirstVisibleTabForGroup('site-content', 'supporter', true), null);

  // Teacher: tuition hidden too -> courses-tuition has only 1 tab
  assert.deepEqual(
    getVisibleTabsForGroup('courses-tuition', 'teacher', true).map((t) => t.id),
    ['courses']
  );
  assert.equal(canAccessPage('tuition', 'supporter', true), true);
  assert.equal(canAccessPage('tuition', 'teacher', true), false);
  assert.equal(canAccessPage('blog', 'supporter', true), false);
  assert.equal(canAccessPage('blog', 'admin', true), true);
  assert.equal(canAccessPage('internal_managers', 'admin', false), false);
});
