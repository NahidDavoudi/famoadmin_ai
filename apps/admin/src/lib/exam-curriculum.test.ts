import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExamSubmitPayload,
  buildSessionTopicsUpdatePayload,
  findBestCurriculumMatch,
  flattenCurriculumJsonTree,
  formatShelfJalaliDateTime,
  formatTopicChipLabel,
  mergeRecalculatedSessionTopics,
  normalizeCurriculumNode,
  normalizeExamSession,
  normalizeLernitoShelf,
  normalizePersianText,
  parseTopicIds,
  sessionTopicsToSubjectDrafts,
  syncRowsWithSavedSessionTopics,
} from './exam-curriculum';

test('parseTopicIds handles arrays, JSON strings, CSV strings, and object arrays', () => {
  assert.deepEqual(parseTopicIds([101, 102, 101, 0, -3]), [101, 102]);
  assert.deepEqual(parseTopicIds('[201, 202]'), [201, 202]);
  assert.deepEqual(parseTopicIds('301, 302, 301'), [301, 302]);
  assert.deepEqual(parseTopicIds([{ id: 401 }, { topic_id: 402 }]), [401, 402]);
});

test('normalizeLernitoShelf normalizes flat and nested student assignment responses', () => {
  const flat = normalizeLernitoShelf({
    id: 42,
    title: 'آزمون هفته اول زیست',
    account: 'motevasete2',
    question_count: 35,
    is_assigned: 1,
    is_active: true,
  });
  assert.equal(flat.id, 42);
  assert.equal(flat.title, 'آزمون هفته اول زیست');
  assert.equal(flat.question_count, 35);
  assert.equal(flat.effective_question_count, null);
  assert.equal(flat.is_assigned, true);

  const nested = normalizeLernitoShelf({
    shelf_id: 77,
    assigned_at: '2026-11-28T10:00:00Z',
    effective_question_count: 68,
    shelf: { id: 77, name: 'شلف جامع تجربی', questions_count: 60 },
  });
  assert.equal(nested.id, 77);
  assert.equal(nested.title, 'شلف جامع تجربی');
  assert.equal(nested.question_count, 60);
  assert.equal(nested.effective_question_count, 68);
  assert.equal(nested.is_assigned, true);

  const liveShape = normalizeLernitoShelf({
    id: 325,
    lernito_id: '6b09a3d7a9daacee2fe29599',
    account: 'motevasete1',
    name: 'زهرا ۳ باره',
    color: '#cddc39',
    record_count: 5,
    is_active: true,
    is_assigned: false,
    missing_since: null,
    lernito_created_at: '2026-11-27 15:37:59',
    lernito_modified_at: '2026-11-27 15:37:59',
    last_synced_at: '2026-11-29 18:21:14',
  });
  assert.equal(liveShape.id, 325);
  assert.equal(liveShape.title, 'زهرا ۳ باره');
  assert.equal(liveShape.question_count, 5);
  assert.equal(liveShape.color, '#cddc39');
  assert.equal(liveShape.lernito_created_at, '2026-11-27 15:37:59');
  assert.equal(liveShape.lernito_modified_at, '2026-11-27 15:37:59');
  assert.equal(liveShape.last_synced_at, '2026-11-29 18:21:14');

  const formattedCreated = formatShelfJalaliDateTime(liveShape.lernito_created_at);
  assert.ok(formattedCreated && formattedCreated.includes('آذر') && formattedCreated.includes('۱۹:۰۷'));
});

test('normalizeExamSession and sessionTopicsToSubjectDrafts map auto suggestions and existing scores', () => {
  const session = normalizeExamSession({
    session: {
      id: 501,
      student_id: 12,
      shelf_id: 42,
      shelf_title: 'آزمون هفته ۱',
      exam_date: '2026-11-29',
    },
    topics: [
      {
        id: 9001,
        subject_id: 10,
        lesson: 'زیست‌شناسی',
        topic_ids: [101, 102],
        topic: 'دهم، فصل ۱، گفتار ۱',
        auto_count: 15,
        final_count: 15,
        is_manual: false,
      },
      {
        id: 9002,
        subject_id: 20,
        lesson: 'شیمی',
        topic_ids: [201],
        topic: 'دهم، فصل ۱',
        auto_count: 10,
        final_count: 10,
        is_manual: false,
      },
    ],
    results: [
      {
        id: 7001,
        exam_session_topic_id: 9001,
        subject_id: 10,
        subject: 'زیست‌شناسی',
        total_q: 15,
        correct: 11,
        wrong: 2,
        skipped: 2,
        percentage: 68.9,
      },
    ],
  });

  assert.equal(session.id, 501);
  assert.equal(session.topics.length, 2);
  assert.equal(session.question_count, 25);

  const drafts = sessionTopicsToSubjectDrafts(session.topics, session.results);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].subject_id, 10);
  assert.deepEqual(drafts[0].topic_ids, [101, 102]);
  assert.equal(drafts[0].total_q, '15');
  assert.equal(drafts[0].correct, '11');
  assert.equal(drafts[0].wrong, '2');
  assert.equal(drafts[0].origin, 'shelf');
  assert.equal(drafts[1].correct, '');
});

test('mergeRecalculatedSessionTopics preserves manually edited and manually added rows', () => {
  const currentRows = [
    {
      id: 'row-1',
      subject_id: 10,
      topic_ids: [101],
      topic_labels: ['دهم، فصل ۱، گفتار ۱'],
      exam_session_topic_id: 9001,
      subject: 'زیست‌شناسی',
      chapter: 'دهم، فصل ۱، گفتار ۱',
      total_q: '18', // edited manually from 15 to 18
      correct: '12',
      wrong: '3',
      auto_count: 15,
      is_manual: true,
      origin: 'shelf' as const,
    },
    {
      id: 'row-2',
      subject_id: 20,
      topic_ids: [201],
      topic_labels: ['دهم، فصل ۱'],
      exam_session_topic_id: 9002,
      subject: 'شیمی',
      chapter: 'دهم، فصل ۱',
      total_q: '10',
      correct: '8',
      wrong: '1',
      auto_count: 10,
      is_manual: false,
      origin: 'shelf' as const,
    },
    {
      id: 'row-manual',
      subject_id: 30,
      topic_ids: [301],
      topic_labels: ['حرکت‌شناسی'],
      exam_session_topic_id: null,
      subject: 'فیزیک',
      chapter: 'حرکت‌شناسی',
      total_q: '12',
      correct: '9',
      wrong: '1',
      auto_count: 0,
      is_manual: true,
      origin: 'manual' as const,
    },
  ];

  const recalculated = [
    {
      id: 9001,
      subject_id: 10,
      lesson: 'زیست‌شناسی',
      topic_ids: [101],
      topic: 'دهم، فصل ۱، گفتار ۱',
      topic_labels: ['دهم، فصل ۱، گفتار ۱'],
      auto_count: 15,
      final_count: 15,
      is_manual: false,
    },
    {
      id: 9002,
      subject_id: 20,
      lesson: 'شیمی',
      topic_ids: [201, 202],
      topic: 'دهم، فصل ۱ | فصل ۲',
      topic_labels: ['دهم، فصل ۱', 'فصل ۲'],
      auto_count: 14,
      final_count: 14,
      is_manual: false,
    },
  ];

  const merged = mergeRecalculatedSessionTopics(currentRows, recalculated);
  assert.equal(merged.length, 3);
  // Row 1 was manually edited -> stays 18
  assert.equal(merged[0].total_q, '18');
  assert.equal(merged[0].is_manual, true);
  // Row 2 was untouched auto -> updates to 14 & [201, 202] while keeping typed scores
  assert.equal(merged[1].total_q, '14');
  assert.deepEqual(merged[1].topic_ids, [201, 202]);
  assert.equal(merged[1].correct, '8');
  // Manual row 3 is preserved
  assert.equal(merged[2].subject, 'فیزیک');
  assert.equal(merged[2].total_q, '12');
});

test('buildSessionTopicsUpdatePayload and buildExamSubmitPayload output OpenAPI 3.1.0 contracts', () => {
  const rows = [
    {
      id: 'r1',
      subject_id: 10,
      topic_ids: [101, 102],
      exam_session_topic_id: 9001,
      subject: 'زیست‌شناسی',
      chapter: 'دهم، فصل ۱، گفتار ۱',
      total_q: '۱۵',
      correct: '۱۲',
      wrong: '۲',
      auto_count: 15,
      is_manual: false,
      origin: 'shelf' as const,
    },
  ];

  const topicUpdate = buildSessionTopicsUpdatePayload(rows);
  assert.equal(topicUpdate.topics.length, 1);
  assert.equal(topicUpdate.topics[0].subject_id, 10);
  assert.deepEqual(topicUpdate.topics[0].topic_ids, [101, 102]);
  assert.equal(topicUpdate.topics[0].final_count, 15);

  const { payload, invalidRowSubject } = buildExamSubmitPayload({
    studentId: 12,
    examDate: '2026-11-29',
    examSessionId: 501,
    rows,
  });

  assert.equal(invalidRowSubject, undefined);
  assert.equal(payload.exam_session_id, 501);
  assert.equal(payload.subjects.length, 1);
  assert.equal(payload.subjects[0].subject_id, 10);
  assert.deepEqual(payload.subjects[0].topic_ids, [101, 102]);
  assert.equal(payload.subjects[0].exam_session_topic_id, 9001);
  assert.equal(payload.subjects[0].total_q, 15);
  assert.equal(payload.subjects[0].correct, 12);
  assert.equal(payload.subjects[0].wrong, 2);
  assert.equal(payload.subjects[0].skipped, 1);
});

test('flattenCurriculumJsonTree and findBestCurriculumMatch match noisy Persian legacy rows', () => {
  const sampleTree = [
    {
      id: 10,
      title: 'زیست‌شناسی',
      node_type: 'lesson',
      children: [
        {
          id: 101,
          title: 'دهم، فصل ۱',
          node_type: 'chapter',
          children: [
            { id: 1011, title: 'گفتار ۱ - زیست‌شناسی چیست', node_type: 'subtopic' },
            { id: 1012, title: 'گفتار ۲ - گستره حیات', node_type: 'subtopic' },
          ],
        },
      ],
    },
    {
      id: 20,
      title: 'شیمی',
      node_type: 'lesson',
      children: [{ id: 201, title: 'کیهان زادگاه الفبای هستی', node_type: 'chapter' }],
    },
  ];

  const flat = flattenCurriculumJsonTree(sampleTree);
  assert.equal(flat.length, 6);
  assert.equal(flat[2].subject_id, 10);
  assert.equal(normalizePersianText('زيست شناسي'), 'زیست شناسی');

  const exactMatch = findBestCurriculumMatch('زيست شناسي', 'فصل ۱ گفتار ۱', flat);
  assert.equal(exactMatch.subjectNode?.id, 10);
  assert.equal(exactMatch.topicNodes[0]?.id, 1011);

  const chip = formatTopicChipLabel(
    normalizeCurriculumNode({
      id: 1011,
      title: 'گفتار ۱',
      path_label: 'زیست‌شناسی - دهم، فصل ۱، گفتار ۱',
      node_type: 'subtopic',
    }),
    'زیست‌شناسی'
  );
  assert.equal(chip, 'دهم، فصل ۱، گفتار ۱');
});

test('syncRowsWithSavedSessionTopics remaps freshly inserted topic IDs and prevents stale FK 409 CONFLICT', () => {
  const rows = [
    {
      id: 'row-1',
      subject_id: 10,
      topic_ids: [101],
      topic_labels: ['دهم، فصل ۱'],
      exam_session_topic_id: 9001, // old ID deleted by PUT /topics
      subject: 'زیست‌شناسی',
      chapter: 'دهم، فصل ۱',
      total_q: '18',
      correct: '14',
      wrong: '2',
      auto_count: 15,
      is_manual: true,
      origin: 'shelf' as const,
    },
    {
      id: 'row-2',
      subject_id: null,
      topic_ids: [],
      topic_labels: [],
      exam_session_topic_id: 9002, // old ID not returned by server
      subject: 'فیزیک',
      chapter: '',
      total_q: '10',
      correct: '7',
      wrong: '1',
      auto_count: 0,
      is_manual: true,
      origin: 'manual' as const,
    },
  ];

  // Server replaced old IDs 9001/9002 with fresh ID 9501 (only matching row-1)
  const synced = syncRowsWithSavedSessionTopics(rows, [
    {
      id: 9501,
      subject_id: 10,
      lesson: 'زیست‌شناسی',
      topic_ids: [101],
      topic: 'دهم، فصل ۱',
      topic_labels: ['دهم، فصل ۱'],
      auto_count: 15,
      final_count: 18,
      is_manual: true,
    },
  ]);

  assert.equal(synced[0].exam_session_topic_id, 9501);
  assert.equal(synced[1].exam_session_topic_id, null);

  // Also verify buildExamSubmitPayload strips exam_session_topic_id when no examSessionId is attached
  const withoutSession = buildExamSubmitPayload({
    studentId: 12,
    examDate: '2026-11-29',
    examSessionId: null,
    rows: synced,
  });
  assert.equal(withoutSession.payload.exam_session_id, undefined);
  assert.equal(withoutSession.payload.subjects[0].exam_session_topic_id, null);

  // Verify mergeRecalculatedSessionTopics refreshes exam_session_topic_id on manual rows too
  const merged = mergeRecalculatedSessionTopics(rows, [
    {
      id: 9601,
      subject_id: 10,
      lesson: 'زیست‌شناسی',
      topic_ids: [101],
      topic: 'دهم، فصل ۱',
      topic_labels: ['دهم، فصل ۱'],
      auto_count: 15,
      final_count: 15,
      is_manual: false,
    },
  ]);
  assert.equal(merged[0].total_q, '18'); // manual edit preserved
  assert.equal(merged[0].exam_session_topic_id, 9601); // FK refreshed!
  assert.equal(merged[1].exam_session_topic_id, null); // unmatched manual row cleared!
});

test('merged_sources parses cleanly from backend topics and formats readable Persian summaries', async () => {
  const {
    normalizeExamSessionTopic,
    formatMergedSourcesSummary,
    mergeSubjectDraftRows,
  } = await import('./exam-curriculum');

  const topic = normalizeExamSessionTopic({
    id: 501,
    subject_id: 20,
    lesson: 'ریاضی',
    topic_ids: [201],
    topic_labels: ['دهم، فصل ۱، درس ۲'],
    auto_count: 15,
    final_count: 15,
    is_manual: false,
    merged_sources: [
      { subject_id: 14, lesson: 'حسابان', count: 3 },
      { subject_id: 15, lesson: 'هندسه', count: 2 },
    ],
  });

  assert.deepEqual(topic.merged_sources, [
    { subject_id: 14, lesson: 'حسابان', count: 3 },
    { subject_id: 15, lesson: 'هندسه', count: 2 },
  ]);
  assert.equal(formatMergedSourcesSummary(topic.merged_sources), 'شامل ۳ سوال حسابان و ۲ سوال هندسه');
  assert.equal(
    formatMergedSourcesSummary([
      { subject_id: 14, lesson: 'حسابان', count: 3 },
      { subject_id: 15, lesson: 'هندسه', count: 2 },
      { subject_id: 16, lesson: 'گسسته', count: 1 },
    ]),
    'شامل ۳ سوال حسابان، ۲ سوال هندسه و ۱ سوال گسسته'
  );

  // Convert to drafts and verify merged_sources carries through
  const drafts = sessionTopicsToSubjectDrafts([topic]);
  assert.equal(drafts[0].merged_sources?.length, 2);

  // Manual row merge keeps target topics by default, sums question counts, and records merged_sources
  const rows = [
    {
      id: 'r1',
      subject_id: 20,
      topic_ids: [201],
      topic_labels: ['فصل ۱، درس ۲'],
      exam_session_topic_id: 501,
      subject: 'ریاضی',
      chapter: 'فصل ۱، درس ۲',
      total_q: '10',
      correct: '8',
      wrong: '1',
      auto_count: 10,
      is_manual: false,
      origin: 'shelf' as const,
      merged_sources: [],
    },
    {
      id: 'r2',
      subject_id: 14,
      topic_ids: [301],
      topic_labels: ['فصل ۲ حسابان'],
      exam_session_topic_id: 502,
      subject: 'حسابان',
      chapter: 'فصل ۲ حسابان',
      total_q: '3',
      correct: '2',
      wrong: '0',
      auto_count: 3,
      is_manual: false,
      origin: 'shelf' as const,
      merged_sources: [],
    },
    {
      id: 'r3',
      subject_id: 15,
      topic_ids: [401],
      topic_labels: ['فصل ۱ هندسه'],
      exam_session_topic_id: 503,
      subject: 'هندسه',
      chapter: 'فصل ۱ هندسه',
      total_q: '2',
      correct: '1',
      wrong: '1',
      auto_count: 2,
      is_manual: false,
      origin: 'shelf' as const,
      merged_sources: [],
    },
  ];

  const mergedDefault = mergeSubjectDraftRows(rows, ['r1', 'r2', 'r3'], 'r1', false);
  assert.equal(mergedDefault.length, 1);
  assert.equal(mergedDefault[0].subject, 'ریاضی');
  assert.equal(mergedDefault[0].total_q, '15');
  assert.equal(mergedDefault[0].correct, '11');
  assert.equal(mergedDefault[0].wrong, '2');
  assert.deepEqual(mergedDefault[0].topic_ids, [201]); // borrowed topics NOT mixed in by default
  assert.equal(mergedDefault[0].chapter, 'فصل ۱، درس ۲');
  assert.equal(mergedDefault[0].is_manual, true);
  assert.equal(
    formatMergedSourcesSummary(mergedDefault[0].merged_sources),
    'شامل ۳ سوال حسابان و ۲ سوال هندسه'
  );

  // When includeSecondaryTopics = true, secondary topic_ids and labels are appended
  const mergedWithTopics = mergeSubjectDraftRows(rows, ['r1', 'r2'], 'r1', true);
  assert.deepEqual(mergedWithTopics[0].topic_ids, [201, 301]);
  assert.equal(mergedWithTopics[0].chapter, 'فصل ۱، درس ۲ | فصل ۲ حسابان');
});


