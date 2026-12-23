import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FeatureApiProvider, type FeatureApiAdapter, type SubjectDraft } from '@famo/feature-core';
import { ExamEntryPage } from '../ExamEntryPage';
import { QuickMergePopover } from '../components/QuickMergePopover';
import {
  DEFAULT_QUICK_MERGE_INCLUDE_TOPICS,
  closeQuickMergeMenu,
  createInitialQuickMergeState,
  mergeSingleRowIntoTarget,
  openQuickMergeMenu,
  setQuickMergeIncludeTopicsState,
  toggleQuickMergeMenu,
} from './exam-entry-helpers';

function makeDraft(overrides: Partial<SubjectDraft> & { id: string }): SubjectDraft {
  return {
    id: overrides.id,
    subject_id: overrides.subject_id ?? null,
    topic_ids: overrides.topic_ids ?? [],
    topic_labels: overrides.topic_labels ?? [],
    exam_session_topic_id: overrides.exam_session_topic_id ?? null,
    auto_count: overrides.auto_count ?? null,
    is_manual: overrides.is_manual ?? false,
    origin: overrides.origin ?? 'shelf',
    subject: overrides.subject ?? '',
    chapter: overrides.chapter ?? '',
    total_q: overrides.total_q ?? '',
    correct: overrides.correct ?? '',
    wrong: overrides.wrong ?? '',
    merged_sources: overrides.merged_sources ?? [],
  };
}

test('quick-merge checkbox defaults to checked and resets to checked for every new merge', () => {
  assert.equal(DEFAULT_QUICK_MERGE_INCLUDE_TOPICS, true);

  let state = createInitialQuickMergeState();
  assert.deepEqual(state, { rowId: null, includeSecondaryTopics: true });

  state = openQuickMergeMenu('r2');
  assert.deepEqual(state, { rowId: 'r2', includeSecondaryTopics: true });

  // User unchecks the checkbox for this merge, then closes/cancels -> resets to checked.
  state = setQuickMergeIncludeTopicsState(state, false);
  assert.equal(state.includeSecondaryTopics, false);
  state = closeQuickMergeMenu();
  assert.deepEqual(state, { rowId: null, includeSecondaryTopics: true });

  // User opens r1, unchecks, and directly switches to r2 -> resets to checked.
  state = toggleQuickMergeMenu(state, 'r1');
  assert.deepEqual(state, { rowId: 'r1', includeSecondaryTopics: true });
  state = setQuickMergeIncludeTopicsState(state, false);
  state = toggleQuickMergeMenu(state, 'r2');
  assert.deepEqual(state, { rowId: 'r2', includeSecondaryTopics: true });

  // Closing an open menu via toggle also resets to checked.
  state = setQuickMergeIncludeTopicsState(state, false);
  state = toggleQuickMergeMenu(state, 'r2');
  assert.deepEqual(state, { rowId: null, includeSecondaryTopics: true });
});

test('QuickMergePopover renders the "add source row topics" checkbox checked by default', () => {
  const rows: SubjectDraft[] = [
    makeDraft({ id: 'r1', subject: 'مطالعات اجتماعی', topic_ids: [101], chapter: 'درس ۴', total_q: '7' }),
    makeDraft({ id: 'r2', subject: 'مطالعات اجتماعی', topic_ids: [102], chapter: 'درس ۶', total_q: '3' }),
  ];

  const defaultHtml = renderToStaticMarkup(
    React.createElement(QuickMergePopover, {
      sourceRow: rows[1],
      sourceIndex: 1,
      rows,
      onIncludeSecondaryTopicsChange: () => {},
      onSelectTarget: () => {},
      onClose: () => {},
    })
  );

  assert.match(defaultHtml, /مباحث این ردیف هم به درس مقصد اضافه شود/);
  assert.match(defaultHtml, /<input[^>]*type="checkbox"[^>]*checked=""/);

  const uncheckedHtml = renderToStaticMarkup(
    React.createElement(QuickMergePopover, {
      sourceRow: rows[1],
      sourceIndex: 1,
      rows,
      includeSecondaryTopics: false,
      onIncludeSecondaryTopicsChange: () => {},
      onSelectTarget: () => {},
      onClose: () => {},
    })
  );

  assert.doesNotMatch(uncheckedHtml, /<input[^>]*type="checkbox"[^>]*checked=/);

  const mergedWithDefault = mergeSingleRowIntoTarget(
    rows,
    rows[1].id,
    rows[0].id,
    createInitialQuickMergeState().includeSecondaryTopics
  );
  assert.deepEqual(mergedWithDefault.rows[0].topic_ids, [101, 102]);
});

test('ExamEntryPage renders cleanly via FeatureApiProvider in SSR test harness', () => {
  const stubAdapter = new Proxy(
    {},
    {
      get() {
        return async () => ({ success: true, data: [] });
      },
    }
  ) as unknown as FeatureApiAdapter;

  const html = renderToStaticMarkup(
    React.createElement(FeatureApiProvider, {
      adapter: stubAdapter,
      children: React.createElement(ExamEntryPage, { showToast: () => {} }),
    })
  );
  assert.match(html, /نتایج دروس/);
});
