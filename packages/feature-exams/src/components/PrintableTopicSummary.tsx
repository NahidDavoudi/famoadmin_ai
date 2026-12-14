import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PRINT_MAIN_TABLE_TOPIC_MAX_WIDTH_PX,
  summarizeReportCardTopics,
  type StructuredTopicEntry,
} from '../lib/report-topic-summary';
import type { CurriculumNode } from '@famo/feature-core';

let sharedMeasureCanvas: HTMLCanvasElement | null = null;

function createCanvasTextMeasurer(fontSpec: string): ((text: string) => number) | undefined {
  if (typeof document === 'undefined') return undefined;
  if (!sharedMeasureCanvas) {
    sharedMeasureCanvas = document.createElement('canvas');
  }
  const ctx = sharedMeasureCanvas.getContext('2d');
  if (!ctx) return undefined;
  return (text: string) => {
    ctx.font = fontSpec;
    // Add a small 2px safety cushion for print font hinting differences between screen & PDF
    return ctx.measureText(text).width + 2;
  };
}

export interface PrintableTopicSummaryProps {
  /** Raw chapter text from the exam record (never mutated). */
  chapterText?: string | null;
  /** Structured topic node IDs linked to this exam row, if present. */
  topicIds?: number[] | null;
  /** Resolved breadcrumb paths (`topicId -> CurriculumNode[]`) from `/curriculum/nodes/{id}/path`. */
  curriculumPathsById?: Record<number, CurriculumNode[]>;
  /** Optional DB map of `chapterNumber -> total sections` for Rule 4 full-chapter collapse. */
  chapterSectionTotals?: Record<number, number> | null;
  /** Optional explicit comprehensive exam flag. */
  isComprehensive?: boolean;
  /** Print font CSS spec used for accurate Canvas pixel-width measurement. */
  fontSpec?: string;
  /** Fallback pixel width budget when the print container is hidden on screen (`display: none`). */
  fallbackMaxWidthPx?: number;
  /** Horizontal cell padding to subtract when measuring live DOM container width. */
  horizontalPaddingPx?: number;
  /** Fallback text when the subject has no topic (e.g. `'-'` in table cells, `''` to render nothing). */
  emptyFallback?: string;
  /** Optional parentheses wrapper (e.g. for teacher feedback cell). */
  wrapInParens?: boolean;
  className?: string;
}

export const PrintableTopicSummary: React.FC<PrintableTopicSummaryProps> = ({
  chapterText,
  topicIds,
  curriculumPathsById,
  chapterSectionTotals,
  isComprehensive,
  fontSpec = '400 11px Vazirmatn, system-ui, sans-serif',
  fallbackMaxWidthPx = PRINT_MAIN_TABLE_TOPIC_MAX_WIDTH_PX,
  horizontalPaddingPx = 16,
  emptyFallback = '-',
  wrapInParens = false,
  className = '',
}) => {
  const spanRef = useRef<HTMLSpanElement>(null);
  const [measuredWidthPx, setMeasuredWidthPx] = useState<number>(fallbackMaxWidthPx);
  const [fontVersion, setFontVersion] = useState(0);

  useEffect(() => {
    const syncWidth = () => {
      const parent = spanRef.current?.parentElement;
      if (parent) {
        const rectWidth = parent.getBoundingClientRect().width;
        if (rectWidth > 40) {
          setMeasuredWidthPx(Math.max(48, Math.floor(rectWidth - horizontalPaddingPx)));
          return;
        }
      }
      setMeasuredWidthPx(fallbackMaxWidthPx);
    };

    syncWidth();

    let observer: ResizeObserver | null = null;
    const parent = spanRef.current?.parentElement;
    if (typeof ResizeObserver !== 'undefined' && parent) {
      observer = new ResizeObserver(syncWidth);
      observer.observe(parent);
    }

    const handleBeforePrint = () => {
      syncWidth();
      setFontVersion((v) => v + 1);
    };
    window.addEventListener('beforeprint', handleBeforePrint);

    let mql: MediaQueryList | null = null;
    const handleMediaChange = () => {
      syncWidth();
      setFontVersion((v) => v + 1);
    };
    if (typeof window.matchMedia === 'function') {
      mql = window.matchMedia('print');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleMediaChange);
      }
    }

    let fontsCancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!fontsCancelled) {
          setFontVersion((v) => v + 1);
        }
      });
    }

    return () => {
      fontsCancelled = true;
      if (observer) observer.disconnect();
      window.removeEventListener('beforeprint', handleBeforePrint);
      if (mql && typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', handleMediaChange);
      }
    };
  }, [fallbackMaxWidthPx, horizontalPaddingPx]);

  const structuredTopics = useMemo<StructuredTopicEntry[]>(() => {
    if (!Array.isArray(topicIds) || topicIds.length === 0 || !curriculumPathsById) {
      return [];
    }
    const entries: StructuredTopicEntry[] = [];
    for (const tid of topicIds) {
      const nodes = curriculumPathsById[tid];
      if (Array.isArray(nodes) && nodes.length > 0) {
        entries.push({ pathNodes: nodes });
      }
    }
    return entries;
  }, [topicIds, curriculumPathsById]);

  const summary = useMemo(() => {
    // Depend on `fontVersion` so measurements refresh once Vazirmatn finishes loading
    void fontVersion;
    const measureTextWidth = createCanvasTextMeasurer(fontSpec);
    const effectiveBudget = wrapInParens
      ? Math.max(40, measuredWidthPx - 10)
      : measuredWidthPx;

    return summarizeReportCardTopics(
      {
        structuredTopics: structuredTopics.length > 0 ? structuredTopics : undefined,
        chapterText,
        chapterSectionTotals,
        isComprehensive,
      },
      {
        measureTextWidth,
        maxWidthPx: effectiveBudget,
        includeBidiMarks: true,
      }
    );
  }, [
    structuredTopics,
    chapterText,
    chapterSectionTotals,
    isComprehensive,
    fontSpec,
    measuredWidthPx,
    wrapInParens,
    fontVersion,
  ]);

  if (!summary.text) {
    if (!emptyFallback) return null;
    return (
      <span ref={spanRef} className={className}>
        {emptyFallback}
      </span>
    );
  }

  const displayText =
    wrapInParens && !summary.text.includes('(') ? `(${summary.text})` : summary.text;

  return (
    <span
      ref={spanRef}
      dir="rtl"
      data-testid="printable-topic-summary"
      data-summary-level={summary.level}
      className={`print-topic-cell inline-block max-w-full align-middle whitespace-nowrap overflow-hidden text-ellipsis [unicode-bidi:isolate] ${className}`.trim()}
    >
      {displayText}
    </span>
  );
};
