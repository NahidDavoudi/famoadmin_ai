import katex from 'katex';
import 'katex/contrib/mhchem';

const SKIP_MATH_TAGS = new Set([
  'script',
  'style',
  'code',
  'pre',
  'textarea',
  'math',
  'svg',
]);

const KNOWN_HTML_TAGS = new Set([
  'a', 'abbr', 'address', 'area', 'article', 'aside', 'audio',
  'b', 'bdi', 'bdo', 'blockquote', 'body', 'br', 'button',
  'canvas', 'caption', 'center', 'cite', 'code', 'col', 'colgroup',
  'data', 'datalist', 'dd', 'del', 'details', 'dfn', 'dialog', 'div', 'dl', 'dt',
  'em', 'embed',
  'fieldset', 'figcaption', 'figure', 'font', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hr', 'html',
  'i', 'iframe', 'img', 'input', 'ins',
  'kbd',
  'label', 'legend', 'li', 'link',
  'main', 'map', 'mark', 'math', 'meta', 'meter',
  'nav', 'noscript',
  'o:p', 'object', 'ol', 'optgroup', 'option', 'output',
  'p', 'param', 'picture', 'pre', 'progress',
  'q',
  'rp', 'rt', 'ruby',
  's', 'samp', 'script', 'section', 'select', 'small', 'source', 'span', 'strike', 'strong', 'style', 'sub', 'summary', 'sup', 'svg',
  'table', 'tbody', 'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'time', 'title', 'tr', 'track', 'tt',
  'u', 'ul',
  'var', 'video',
  'wbr',
]);

const HTML_ATTRS_PATTERN =
  `(?:\\s+[a-zA-Z_:][a-zA-Z0-9_.:-]*(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>\`]+))?)*`;

const HTML_ATTRS_NO_DOLLAR_PATTERN =
  `(?:\\s+[a-zA-Z_:][a-zA-Z0-9_.:-]*(?:\\s*=\\s*(?:"[^"$]*"|'[^'$]*'|[^\\s"'=<>\`$]+))?)*`;

const HTML_COMMENT_RE = /^<!--[\s\S]*?-->/;
const HTML_DOCTYPE_RE = /^<!DOCTYPE\b[^>]*>/i;
const HTML_CLOSE_TAG_RE = /^<\/([a-zA-Z][a-zA-Z0-9:-]*)\s*>/;
const HTML_OPEN_TAG_RE = new RegExp(
  `^<([a-zA-Z][a-zA-Z0-9:-]*)(?:${HTML_ATTRS_PATTERN})\\s*\\/?>`
);

const INLINE_TAG_IN_MATH_RE = new RegExp(
  `^<(?:\\/(?:span|font|b|strong|i|em|u|sub|sup|br|wbr|small|mark|o:p)\\s*>|(?:span|font|b|strong|i|em|u|sub|sup|br|wbr|small|mark|o:p)(?:${HTML_ATTRS_NO_DOLLAR_PATTERN})\\s*\\/?>)`,
  'i'
);

const BLOCK_BOUNDARY_TAG_RE = new RegExp(
  `^<\\/?(?:p|div|table|thead|tbody|tfoot|tr|td|th|ul|ol|li|hr|img|h[1-6]|blockquote|section|article|header|footer|pre|script|style)(?:${HTML_ATTRS_NO_DOLLAR_PATTERN})\\s*\\/?>`,
  'i'
);

const BARE_ENV_START_RE =
  /^\\begin\s*\{(equation\*?|align\*?|aligned|gather\*?|eqnarray\*?|multline\*?|flalign\*?)\}/;

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  thinsp: ' ',
  ensp: ' ',
  emsp: ' ',
  zwnj: '\u200c',
  zwj: '',
  lrm: '',
  rlm: '',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  minus: '-',
  ndash: '-',
  mdash: '-',
  times: '\\times ',
  divide: '\\div ',
  plusmn: '\\pm ',
  le: '\\le ',
  ge: '\\ge ',
  ne: '\\ne ',
  asymp: '\\approx ',
  equiv: '\\equiv ',
  infin: '\\infty ',
  middot: '\\cdot ',
  sdot: '\\cdot ',
  deg: '^{\\circ}',
  hellip: '\\ldots ',
  rarr: '\\rightarrow ',
  larr: '\\leftarrow ',
  harr: '\\leftrightarrow ',
  rArr: '\\Rightarrow ',
  lArr: '\\Leftarrow ',
  hArr: '\\Leftrightarrow ',
  laquo: '«',
  raquo: '»',
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
};

const KATEX_MACROS: Record<string, string> = {
  '\\mbox': '\\text{#1}',
  '\\overarc': '\\overset{\\frown}{#1}',
  '\\wideparen': '\\overset{\\frown}{#1}',
  '\\arc': '\\overset{\\frown}{#1}',
};

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isEscapedAt(text: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _m;
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _m;
    })
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => {
      if (name === 'amp') return match;
      if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, name)) {
        return NAMED_HTML_ENTITIES[name];
      }
      const lower = name.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, lower)) {
        return NAMED_HTML_ENTITIES[lower];
      }
      return match;
    })
    .replace(/&amp;/gi, '&');
}

function expandArrayRepeatSpecs(tex: string): string {
  const beginRe = /\\begin\s*\{array\}\s*\{/g;
  let result = '';
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = beginRe.exec(tex)) !== null) {
    const specStart = match.index + match[0].length;
    let depth = 1;
    let i = specStart;
    while (i < tex.length && depth > 0) {
      if (tex[i] === '{' && !isEscapedAt(tex, i)) depth++;
      else if (tex[i] === '}' && !isEscapedAt(tex, i)) depth--;
      i++;
    }
    if (depth !== 0) break;

    const specEnd = i - 1;
    let colSpec = tex.slice(specStart, specEnd);
    for (let pass = 0; pass < 3 && colSpec.includes('*'); pass++) {
      colSpec = colSpec.replace(/\*\{\s*(\d+)\s*\}\{([^{}]*)\}/g, (_m, countStr, pattern) => {
        const count = Math.min(Math.max(parseInt(countStr, 10) || 1, 1), 30);
        return String(pattern).repeat(count);
      });
    }

    result += tex.slice(cursor, specStart) + colSpec + '}';
    cursor = i;
    beginRe.lastIndex = i;
  }

  return cursor === 0 ? tex : result + tex.slice(cursor);
}

function sanitizeLatexForKatex(raw: string, displayMode: boolean): string {
  let tex = decodeHtmlEntities(raw)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');

  tex = tex.replace(/\\unicode\s*\{\s*(?:x([0-9a-fA-F]+)|(\d+))\s*\}/g, (_m, hex, dec) => {
    const cp = hex ? parseInt(hex, 16) : parseInt(dec, 10);
    if (!Number.isFinite(cp)) return '';
    if (cp === 0x200d || cp === 0x200e || cp === 0x200f) return '';
    return String.fromCodePoint(cp);
  });

  tex = tex
    .replace(/\\require\s*\{[^}]*\}/g, '')
    .replace(/\\label\s*\{[^}]*\}/g, '');

  tex = tex
    .replace(/\\text\{\s*\}\\!\\!\\%\\!\\!\\text\{([^}]*)\}/g, '\\%$1')
    .replace(/(\\*)(%)/g, (m, slashes: string) =>
      slashes.length % 2 === 0 ? `${slashes}\\%` : m
    );

  if (tex.includes('\\begin') && tex.includes('{array}')) {
    tex = expandArrayRepeatSpecs(tex);
  }

  tex = tex
    .replace(/\\begin\s*\{eqnarray\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\s*\{eqnarray\*?\}/g, '\\end{aligned}')
    .replace(/\\begin\s*\{multline\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\s*\{multline\*?\}/g, '\\end{aligned}')
    .replace(/\\begin\s*\{flalign\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\s*\{flalign\*?\}/g, '\\end{aligned}');

  if (!displayMode) {
    tex = tex
      .replace(/\\begin\s*\{align\*?\}/g, '\\begin{aligned}')
      .replace(/\\end\s*\{align\*?\}/g, '\\end{aligned}')
      .replace(/\\begin\s*\{gather\*?\}/g, '\\begin{gathered}')
      .replace(/\\end\s*\{gather\*?\}/g, '\\end{gathered}')
      .replace(/\\begin\s*\{equation\*?\}/g, '\\begin{aligned}')
      .replace(/\\end\s*\{equation\*?\}/g, '\\end{aligned}')
      .replace(/\\begin\s*\{split\}/g, '\\begin{aligned}')
      .replace(/\\end\s*\{split\}/g, '\\end{aligned}')
      .replace(/\\nonumber\b/g, '');
  }

  if (/\\\\/.test(tex) && !/\\begin\s*\{/.test(tex)) {
    tex = `\\begin{aligned} ${tex} \\end{aligned}`;
  }

  return tex.trim();
}

function stripInlineTagsInsideMath(rawInner: string): { tex: string; trailingTags: string } {
  if (!rawInner.includes('<')) {
    return { tex: rawInner, trailingTags: '' };
  }

  const normalized = rawInner
    .replace(/<sup\b[^>]*>([^<>]*)<\/sup>/gi, '^{$1}')
    .replace(/<sub\b[^>]*>([^<>]*)<\/sub>/gi, '_{$1}');

  let tex = '';
  const openInside: Array<{ name: string; raw: string }> = [];
  const trailingClosing: string[] = [];

  let i = 0;
  while (i < normalized.length) {
    if (normalized[i] === '<') {
      const slice = normalized.slice(i);
      const tagMatch = INLINE_TAG_IN_MATH_RE.exec(slice);
      if (tagMatch) {
        const rawTag = tagMatch[0];
        i += rawTag.length;

        if (/^<br\b/i.test(rawTag)) {
          tex += ' \\\\ ';
          continue;
        }
        if (/^<wbr\b/i.test(rawTag) || rawTag.endsWith('/>')) {
          continue;
        }

        const closeMatch = /^<\/([a-zA-Z0-9:-]+)/.exec(rawTag);
        if (closeMatch) {
          const name = closeMatch[1].toLowerCase();
          let matchedIdx = -1;
          for (let k = openInside.length - 1; k >= 0; k--) {
            if (openInside[k].name === name) {
              matchedIdx = k;
              break;
            }
          }
          if (matchedIdx !== -1) {
            openInside.splice(matchedIdx, 1);
          } else {
            trailingClosing.push(rawTag);
          }
          continue;
        }

        const openMatch = /^<([a-zA-Z0-9:-]+)/.exec(rawTag);
        if (openMatch) {
          openInside.push({ name: openMatch[1].toLowerCase(), raw: rawTag });
          continue;
        }
      }
    }

    tex += normalized[i];
    i++;
  }

  const trailingTags =
    trailingClosing.join('') + openInside.map((t) => t.raw).join('');
  return { tex, trailingTags };
}

function renderLatexSnippet(rawTex: string, displayMode: boolean, rawMatch: string): string {
  const cleaned = sanitizeLatexForKatex(rawTex, displayMode);
  if (!cleaned) return rawMatch;

  const baseOptions = {
    strict: false as const,
    trust: false as const,
    macros: { ...KATEX_MACROS },
  };

  let rendered: string;
  try {
    rendered = katex.renderToString(cleaned, {
      ...baseOptions,
      displayMode,
      throwOnError: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (!displayMode && /display mode|display equations/i.test(msg)) {
      try {
        rendered = katex.renderToString(cleaned, {
          ...baseOptions,
          displayMode: true,
          throwOnError: true,
        });
      } catch {
        rendered = katex.renderToString(cleaned, {
          ...baseOptions,
          displayMode,
          throwOnError: false,
        });
      }
    } else {
      try {
        rendered = katex.renderToString(cleaned, {
          ...baseOptions,
          displayMode,
          throwOnError: false,
        });
      } catch {
        return `<span dir="ltr" class="katex-error">${escapeHtml(rawMatch)}</span>`;
      }
    }
  }

  return rendered.replace(/^<span class="/, '<span dir="ltr" class="');
}

function findClosingDelimiter(
  html: string,
  startIdx: number,
  closing: '$$' | '\\]' | '\\)' | '$',
  stopAtBlockBoundary: boolean
): number {
  const len = html.length;
  let i = startIdx;

  while (i < len) {
    if (html[i] === '<') {
      const slice = html.slice(i);
      const inlineMatch = INLINE_TAG_IN_MATH_RE.exec(slice);
      if (inlineMatch) {
        i += inlineMatch[0].length;
        continue;
      }
      if (stopAtBlockBoundary && BLOCK_BOUNDARY_TAG_RE.test(slice)) {
        return -1;
      }
    }

    if (closing === '$$') {
      if (html[i] === '$' && html[i + 1] === '$' && !isEscapedAt(html, i)) {
        return i;
      }
    } else if (closing === '\\]') {
      if (html[i] === '\\' && html[i + 1] === ']' && !isEscapedAt(html, i)) {
        return i;
      }
    } else if (closing === '\\)') {
      if (html[i] === '\\' && html[i + 1] === ')' && !isEscapedAt(html, i)) {
        return i;
      }
    } else if (closing === '$') {
      if (html[i] === '$' && !isEscapedAt(html, i)) {
        if (html[i + 1] === '$') {
          return -1;
        }
        return i;
      }
    }

    i++;
  }

  return -1;
}

/**
 * Renders LaTeX math delimiters ($$...$$, \[...\], \(...\), $...$, bare \begin{...}...\end{...},
 * and legacy <script type="math/tex">) inside sanitized question HTML using KaTeX.
 */
export function renderMathInHtml(html: string): string {
  if (
    !html ||
    (!html.includes('$') &&
      !html.includes('\\(') &&
      !html.includes('\\[') &&
      !html.includes('\\begin') &&
      !html.includes('math/tex'))
  ) {
    return html;
  }

  let result = '';
  let i = 0;
  const len = html.length;
  const skipStack: string[] = [];

  while (i < len) {
    if (html[i] === '<') {
      const slice = html.slice(i);

      const commentMatch = HTML_COMMENT_RE.exec(slice);
      if (commentMatch) {
        result += commentMatch[0];
        i += commentMatch[0].length;
        continue;
      }

      const doctypeMatch = HTML_DOCTYPE_RE.exec(slice);
      if (doctypeMatch) {
        result += doctypeMatch[0];
        i += doctypeMatch[0].length;
        continue;
      }

      const closeMatch = HTML_CLOSE_TAG_RE.exec(slice);
      if (closeMatch && KNOWN_HTML_TAGS.has(closeMatch[1].toLowerCase())) {
        const tag = closeMatch[0];
        const closingName = closeMatch[1].toLowerCase();
        result += tag;
        i += tag.length;
        if (skipStack.length > 0 && skipStack[skipStack.length - 1] === closingName) {
          skipStack.pop();
        }
        continue;
      }

      const openMatch = HTML_OPEN_TAG_RE.exec(slice);
      if (openMatch && KNOWN_HTML_TAGS.has(openMatch[1].toLowerCase())) {
        const tag = openMatch[0];
        const tagName = openMatch[1].toLowerCase();

        if (
          skipStack.length === 0 &&
          tagName === 'script' &&
          /\btype\s*=\s*["']math\/tex\b/i.test(tag)
        ) {
          const endScriptIdx = html.toLowerCase().indexOf('</script>', i + tag.length);
          if (endScriptIdx !== -1) {
            const innerTex = html.slice(i + tag.length, endScriptIdx);
            const isDisplay = /mode\s*=\s*display/i.test(tag);
            const rawMatch = html.slice(i, endScriptIdx + '</script>'.length);
            result += renderLatexSnippet(innerTex, isDisplay, rawMatch);
            i = endScriptIdx + '</script>'.length;
            continue;
          }
        }

        result += tag;
        i += tag.length;

        if (!tag.endsWith('/>')) {
          if (skipStack.length > 0) {
            if (tagName === skipStack[skipStack.length - 1]) {
              skipStack.push(tagName);
            }
          } else {
            const isKatexContainer = /\bclass\s*=\s*["'][^"']*\bkatex\b[^"']*["']/i.test(tag);
            if (SKIP_MATH_TAGS.has(tagName) || isKatexContainer) {
              skipStack.push(tagName);
            }
          }
        }
        continue;
      }
    }

    if (skipStack.length === 0) {
      if (html[i] === '$' && html[i + 1] === '$' && !isEscapedAt(html, i)) {
        const closeIdx = findClosingDelimiter(html, i + 2, '$$', false);
        if (closeIdx !== -1) {
          const rawInner = html.slice(i + 2, closeIdx);
          const rawMatch = html.slice(i, closeIdx + 2);
          const { tex, trailingTags } = stripInlineTagsInsideMath(rawInner);
          if (tex.trim()) {
            result += renderLatexSnippet(tex, true, rawMatch) + trailingTags;
            i = closeIdx + 2;
            continue;
          }
        }
      }

      if (html[i] === '\\' && html[i + 1] === '[' && !isEscapedAt(html, i)) {
        const closeIdx = findClosingDelimiter(html, i + 2, '\\]', false);
        if (closeIdx !== -1) {
          const rawInner = html.slice(i + 2, closeIdx);
          const rawMatch = html.slice(i, closeIdx + 2);
          const { tex, trailingTags } = stripInlineTagsInsideMath(rawInner);
          if (tex.trim()) {
            result += renderLatexSnippet(tex, true, rawMatch) + trailingTags;
            i = closeIdx + 2;
            continue;
          }
        }
      }

      if (html[i] === '\\' && html[i + 1] === '(' && !isEscapedAt(html, i)) {
        const closeIdx = findClosingDelimiter(html, i + 2, '\\)', true);
        if (closeIdx !== -1) {
          const rawInner = html.slice(i + 2, closeIdx);
          const rawMatch = html.slice(i, closeIdx + 2);
          const { tex, trailingTags } = stripInlineTagsInsideMath(rawInner);
          if (tex.trim()) {
            result += renderLatexSnippet(tex, false, rawMatch) + trailingTags;
            i = closeIdx + 2;
            continue;
          }
        }
      }

      if (html[i] === '$' && html[i + 1] !== '$' && !isEscapedAt(html, i)) {
        const closeIdx = findClosingDelimiter(html, i + 1, '$', true);
        if (closeIdx !== -1) {
          const rawInner = html.slice(i + 1, closeIdx);
          const rawMatch = html.slice(i, closeIdx + 1);
          const { tex, trailingTags } = stripInlineTagsInsideMath(rawInner);
          if (tex.trim()) {
            result += renderLatexSnippet(tex, false, rawMatch) + trailingTags;
            i = closeIdx + 1;
            continue;
          }
        }
      }

      if (html[i] === '\\' && !isEscapedAt(html, i)) {
        const envMatch = BARE_ENV_START_RE.exec(html.slice(i));
        if (envMatch) {
          const envName = envMatch[1];
          const escapedEnv = envName.replace(/\*/g, '\\*');
          const endRe = new RegExp(`\\\\end\\s*\\{${escapedEnv}\\}`);
          const afterOpen = html.slice(i + envMatch[0].length);
          const endMatch = endRe.exec(afterOpen);
          if (endMatch) {
            const totalLen = envMatch[0].length + endMatch.index + endMatch[0].length;
            const rawMatch = html.slice(i, i + totalLen);
            const { tex, trailingTags } = stripInlineTagsInsideMath(rawMatch);
            result += renderLatexSnippet(tex, true, rawMatch) + trailingTags;
            i += totalLen;
            continue;
          }
        }
      }
    }

    result += html[i];
    i++;
  }

  return result;
}
