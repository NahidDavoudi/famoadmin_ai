import React, { useMemo } from 'react';
import 'katex/dist/katex.min.css';
import { renderMathInHtml } from '../lib/math';

export interface MathHtmlProps {
  html: string;
  className?: string;
}

/**
 * Renders sanitized Lernito question/choice HTML with inline & display KaTeX math.
 */
export const MathHtml: React.FC<MathHtmlProps> = ({ html, className = '' }) => {
  const rendered = useMemo(() => renderMathInHtml(html), [html]);

  return (
    <div
      dir="rtl"
      className={`text-right leading-relaxed [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_img]:my-2 [&_p]:my-1 [&_table]:max-w-full [&_table]:overflow-x-auto [&_.katex-display]:overflow-x-auto [&_.katex-display]:my-2 [&_.katex]:text-[0.95em] ${className}`}
      dangerouslySetInnerHTML={{ __html: rendered }}
    />
  );
};
