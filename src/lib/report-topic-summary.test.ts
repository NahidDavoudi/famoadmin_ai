import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRINT_TOPIC_MAX_CHARS,
  RLM,
  formatCompactNumberRanges,
  summarizeReportCardTopics,
} from './report-topic-summary';
import type { CurriculumNode } from '../types';

test('3 chapters with consecutive and non-consecutive lessons format accurately as فصل x، درس y and short mode', () => {
  const res = summarizeReportCardTopics(
    {
      structuredTopics: [
        { chapterNumber: 1, sectionNumber: 1 },
        { chapterNumber: 1, sectionNumber: 2 },
        { chapterNumber: 1, sectionNumber: 3 },
        { chapterNumber: 2, sectionNumber: 1 },
        { chapterNumber: 2, sectionNumber: 3 },
        { chapterNumber: 4, sectionNumber: 2 },
        { chapterNumber: 4, sectionNumber: 3 },
        { chapterNumber: 4, sectionNumber: 4 },
        { chapterNumber: 4, sectionNumber: 6 },
      ],
    },
    { maxChars: 38 }
  );

  assert.equal(res.source, 'structured');
  assert.equal(
    res.candidates.readable,
    'فصل ۱، درس ۱-۳ | فصل ۲، درس ۱، ۳ | فصل ۴، درس ۲-۴، ۶'
  );
  assert.equal(res.candidates.short, 'ف۱، د۱-۳ | ف۲، د۱، ۳ | ف۴، د۲-۴، ۶');
  assert.equal(res.level, 'short');
  assert.equal(res.text, 'ف۱، د۱-۳ | ف۲، د۱، ۳ | ف۴، د۲-۴، ۶');
});

test('Formats فصل + درس and فصل + گفتار strictly as فصل x، درس y without topic names', () => {
  const mathRes = summarizeReportCardTopics(
    {
      chapterText:
        'ریاضی دهم - فصل ۱: مجموعه، الگو و دنباله - درس ۲: دنباله‌های حسابی و هندسی و کاربردهای آن',
    },
    { maxChars: 40 }
  );
  assert.equal(mathRes.level, 'readable');
  assert.equal(mathRes.text, 'فصل ۱، درس ۲');

  const bioPairText =
    'فصل ۲: ساختار و عملکرد گوارش در انسان - گفتار ۱، گفتار ۲، گفتار ۳ | فصل ۳: تبادلات گازی در انسان - گفتار ۱';

  const wideReadable = summarizeReportCardTopics({ chapterText: bioPairText }, { maxChars: 40 });
  assert.equal(wideReadable.level, 'readable');
  assert.equal(wideReadable.text, 'فصل ۲، درس ۱-۳ | فصل ۳، درس ۱');

  const narrowShort = summarizeReportCardTopics({ chapterText: bioPairText }, { maxChars: 20 });
  assert.equal(narrowShort.level, 'short');
  assert.equal(narrowShort.text, 'ف۲، د۱-۳ | ف۳، د۱');
});

test('Standalone lessons without chapter numbers format as درس y without leaking topic names', () => {
  const res = summarizeReportCardTopics(
    {
      chapterText: 'دین و زندگی یازدهم - درس ۱: هدایت الهی | درس ۲: تداوم هدایت | درس ۳: معجزه جاویدان',
    },
    { maxChars: 40 }
  );
  assert.equal(res.level, 'readable');
  assert.equal(res.text, 'درس ۱-۳');
  assert.deepEqual(res.standaloneLessons, [1, 2, 3]);

  const singleRes = summarizeReportCardTopics({
    chapterText: 'عربی دهم، درس دوم: من آیات القرآن الکریم',
  });
  assert.equal(singleRes.text, 'درس ۲');
});

test('Descriptive topic titles with NO chapter/lesson numbers never leak into printable output', () => {
  const res = summarizeReportCardTopics({
    chapterText:
      'حرکت بر خط راست و تحلیل نمودارهای مکان-زمان و سرعت-زمان و شتاب-زمان در فیزیک دوازدهم',
  });
  assert.equal(res.level, 'empty');
  assert.equal(res.text, '');
});

test('Unsorted input (chapter 3 before chapter 2) sorts chapters and lessons numerically', () => {
  const res = summarizeReportCardTopics(
    {
      chapterText:
        'زیست دهم - فصل ۳: تنفس، گفتار ۲ | فصل ۲: گوارش، گفتار ۳ | فصل ۲: گوارش، گفتار ۱ | فصل ۲: گوارش، گفتار ۲ | فصل ۳: تنفس، گفتار ۱',
    },
    { mode: 'readable' }
  );

  assert.equal(res.text, 'فصل ۲، درس ۱-۳ | فصل ۳، درس ۱-۲');
  assert.deepEqual(
    res.chapters.map((c) => ({ chapter: c.chapter, sections: c.sections })),
    [
      { chapter: 2, sections: [1, 2, 3] },
      { chapter: 3, sections: [1, 2] },
    ]
  );
});

test('Duplicate topic appearing twice is deduplicated cleanly', () => {
  const res = summarizeReportCardTopics(
    {
      structuredTopics: [
        { chapterNumber: 2, sectionNumber: 1 },
        { chapterNumber: 2, sectionNumber: 1 },
        { chapterNumber: 2, sectionNumber: 3 },
        { chapterNumber: 2, sectionNumber: 3 },
      ],
    },
    { mode: 'readable' }
  );
  assert.equal(res.text, 'فصل ۲، درس ۱، ۳');

  const textRes = summarizeReportCardTopics(
    {
      chapterText: 'فصل ۲، درس ۱: ساختار و عملکرد | فصل ۲، درس ۱: ساختار و عملکرد در انسان',
    },
    { mode: 'readable' }
  );
  assert.equal(textRes.text, 'فصل ۲، درس ۱');
});

test('Comprehensive exam with more than 8 chapters collapses to chapter range or جامع', () => {
  const structuredTopics = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((ch) => [
    { chapterNumber: ch, sectionNumber: 1 },
    { chapterNumber: ch, sectionNumber: 2 },
  ]);

  const res = summarizeReportCardTopics(
    {
      structuredTopics,
      chapterText: 'آزمون جامع زیست‌شناسی',
      isComprehensive: true,
    },
    { maxChars: DEFAULT_PRINT_TOPIC_MAX_CHARS }
  );

  assert.equal(res.level, 'chapter_range');
  assert.equal(res.text, 'فصل ۱-۱۰');

  const pureComp = summarizeReportCardTopics({ chapterText: 'آزمون جامع دهم و یازدهم' });
  assert.equal(pureComp.level, 'comprehensive');
  assert.equal(pureComp.text, 'جامع');
});

test('Lesson with no topic returns empty string without throwing', () => {
  for (const emptyVal of [undefined, null, '', '   ', '-', '—']) {
    const res = summarizeReportCardTopics({ chapterText: emptyVal });
    assert.equal(res.text, '');
    assert.equal(res.level, 'empty');
    assert.deepEqual(res.chapters, []);
  }
});

test('Full chapter collapses to فصل ۲ ONLY when DB total-section count is provided', () => {
  const baseTopics = [
    { chapterNumber: 2, sectionNumber: 1 },
    { chapterNumber: 2, sectionNumber: 2 },
    { chapterNumber: 2, sectionNumber: 3 },
    { chapterNumber: 3, sectionNumber: 1 },
  ];

  const withoutTotals = summarizeReportCardTopics(
    { structuredTopics: baseTopics },
    { mode: 'readable' }
  );
  assert.equal(withoutTotals.text, 'فصل ۲، درس ۱-۳ | فصل ۳، درس ۱');
  assert.equal(withoutTotals.missingChapterSectionTotals, true);

  const withTotals = summarizeReportCardTopics(
    {
      structuredTopics: baseTopics,
      chapterSectionTotals: { 2: 3, 3: 2 },
    },
    { mode: 'readable' }
  );
  assert.equal(withTotals.text, 'فصل ۲ | فصل ۳، درس ۱');
  assert.equal(withTotals.missingChapterSectionTotals, false);
});

test('Structured CurriculumNode breadcrumb paths extract chapter & درس/گفتار without topic names', () => {
  const path1: CurriculumNode[] = [
    { id: 1, parent_id: null, title: 'فیزیک', node_type: 'lesson', path_label: 'فیزیک' },
    { id: 2, parent_id: 1, title: 'دوازدهم', node_type: 'grade', path_label: 'فیزیک / دوازدهم' },
    {
      id: 3,
      parent_id: 2,
      title: 'فصل اول: حرکت بر خط راست',
      node_type: 'chapter',
      path_label: 'فصل اول',
    },
    {
      id: 4,
      parent_id: 3,
      title: 'درس دوم: حرکت با سرعت ثابت و نمودارهای آن',
      node_type: 'subtopic',
      path_label: 'درس دوم',
    },
  ];
  const path2: CurriculumNode[] = [
    ...path1.slice(0, 3),
    {
      id: 5,
      parent_id: 3,
      title: 'درس سوم: حرکت با شتاب ثابت',
      node_type: 'subtopic',
      path_label: 'درس سوم',
    },
  ];

  const res = summarizeReportCardTopics(
    {
      structuredTopics: [{ pathNodes: path1 }, { pathNodes: path2 }],
    },
    { mode: 'readable' }
  );

  assert.equal(res.source, 'structured');
  assert.equal(res.text, 'فصل ۱، درس ۲-۳');
  assert.ok(!res.text.includes('حرکت'));
  assert.ok(!res.text.includes('سرعت'));
});

test('Progressive pixel-width fallback escalates readable -> short -> chapter_range -> item-boundary truncation', () => {
  const input = {
    structuredTopics: [
      { chapterNumber: 1, sectionNumber: 1 },
      { chapterNumber: 1, sectionNumber: 2 },
      { chapterNumber: 1, sectionNumber: 3 },
      { chapterNumber: 3, sectionNumber: 1 },
      { chapterNumber: 5, sectionNumber: 2 },
      { chapterNumber: 7, sectionNumber: 1 },
    ],
  };

  const measure10px = (t: string) => t.length * 10;

  // Wide box -> readable
  const r1 = summarizeReportCardTopics(input, {
    measureTextWidth: measure10px,
    maxWidthPx: 1000,
  });
  assert.equal(r1.level, 'readable');
  assert.equal(r1.text, 'فصل ۱، درس ۱-۳ | فصل ۳، درس ۱ | فصل ۵، درس ۲ | فصل ۷، درس ۱');

  // Medium box -> short (`ف۱، د۱-۳ | ف۳، د۱ | ف۵، د۲ | ف۷، د۱` = 35 chars -> 350px)
  const r2 = summarizeReportCardTopics(input, {
    measureTextWidth: measure10px,
    maxWidthPx: 360,
  });
  assert.equal(r2.level, 'short');
  assert.equal(r2.text, 'ف۱، د۱-۳ | ف۳، د۱ | ف۵، د۲ | ف۷، د۱');

  // Narrower box -> chapter_range (`فصل ۱، ۳، ۵، ۷` = 14 chars -> 140px)
  const r3 = summarizeReportCardTopics(input, {
    measureTextWidth: measure10px,
    maxWidthPx: 150,
  });
  assert.equal(r3.level, 'chapter_range');
  assert.equal(r3.text, 'فصل ۱، ۳، ۵، ۷');

  // Very tiny box -> truncated on complete item boundary with `…`
  const r4 = summarizeReportCardTopics(input, {
    measureTextWidth: measure10px,
    maxWidthPx: 80,
  });
  assert.equal(r4.level, 'truncated');
  assert.ok(r4.text.endsWith('…'));
  assert.ok(!r4.text.includes('ف۱، د۱-…'));
});

test('RTL bidi marks and Persian digits preserve visual order safely', () => {
  const res = summarizeReportCardTopics(
    { chapterText: 'فصل 2 درس 1 تا 3 | فصل 3 درس 1' },
    { mode: 'readable', includeBidiMarks: true }
  );
  assert.ok(res.text.startsWith(RLM));
  assert.equal(res.text.replace(/\u200f/g, ''), 'فصل ۲، درس ۱-۳ | فصل ۳، درس ۱');
  assert.equal(formatCompactNumberRanges([1, 2, 3, 5, 7, 8, 9]), '۱-۳، ۵، ۷-۹');
});
