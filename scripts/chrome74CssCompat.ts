/**
 * Post-processes compiled Tailwind CSS v4 output so stock Android 10 WebView (Chromium 74)
 * parses and applies all theme variables, reset rules, dark-mode variants, spacing, gradients,
 * and positioning utilities without dropping blocks due to newer CSS features (@layer, :where,
 * :is, logical shorthands, oklab gradient interpolation, individual transform properties).
 */

const GRADIENT_SPACE_RE =
  /\s+in\s+(?:(?:ok)?lab|(?:ok)?lch|srgb(?:-linear)?|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz(?:-d50|-d65)?|hsl|hwb)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/gi;

const UNSUPPORTED_PSEUDO_RE = /:(?:popover-open|open|-moz-focusring|-moz-ui-invalid)\b/;

interface CssChunk {
  kind: 'at-rule' | 'rule';
  prelude: string;
  body: string | null; // null for semicolon-terminated statements (e.g. `@layer components;`)
}

function skipString(css: string, start: number): number {
  const quote = css[start];
  let i = start + 1;
  while (i < css.length) {
    if (css[i] === '\\') {
      i += 2;
      continue;
    }
    if (css[i] === quote) return i + 1;
    i++;
  }
  return css.length;
}

function skipComment(css: string, start: number): number {
  const end = css.indexOf('*/', start + 2);
  return end === -1 ? css.length : end + 2;
}

function findMatching(css: string, openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  let i = openIdx;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      i = skipString(css, i);
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      i = skipComment(css, i);
      continue;
    }
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return css.length - 1;
}

function parseTopLevel(css: string): CssChunk[] {
  const chunks: CssChunk[] = [];
  let i = 0;
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i++;
    if (i >= css.length) break;

    if (css[i] === '/' && css[i + 1] === '*') {
      i = skipComment(css, i);
      continue;
    }

    const start = i;
    let bodyStart = -1;
    let semiEnd = -1;
    while (i < css.length) {
      const ch = css[i];
      if (ch === '"' || ch === "'") {
        i = skipString(css, i);
        continue;
      }
      if (ch === '/' && css[i + 1] === '*') {
        i = skipComment(css, i);
        continue;
      }
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '{') {
        bodyStart = i;
        break;
      }
      if (ch === ';') {
        semiEnd = i;
        break;
      }
      i++;
    }

    if (semiEnd !== -1) {
      const prelude = css.slice(start, semiEnd).trim();
      if (prelude) {
        chunks.push({
          kind: prelude.startsWith('@') ? 'at-rule' : 'rule',
          prelude,
          body: null,
        });
      }
      i = semiEnd + 1;
      continue;
    }

    if (bodyStart !== -1) {
      const bodyEnd = findMatching(css, bodyStart, '{', '}');
      const prelude = css.slice(start, bodyStart).trim();
      const body = css.slice(bodyStart + 1, bodyEnd);
      chunks.push({
        kind: prelude.startsWith('@') ? 'at-rule' : 'rule',
        prelude,
        body,
      });
      i = bodyEnd + 1;
      continue;
    }

    break;
  }
  return chunks;
}

function splitTopLevel(input: string, sep: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let paren = 0;
  let bracket = 0;
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '"' || ch === "'") {
      i = skipString(input, i);
      continue;
    }
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    else if (paren === 0 && bracket === 0 && ch === sep) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
    i++;
  }
  parts.push(input.slice(start));
  return parts;
}

function splitSpaceValues(val: string): string[] {
  const out: string[] = [];
  let start = -1;
  let paren = 0;
  let i = 0;
  while (i < val.length) {
    const ch = val[i];
    if (ch === '"' || ch === "'") {
      if (start === -1) start = i;
      i = skipString(val, i);
      continue;
    }
    if (ch === '(') {
      if (start === -1) start = i;
      paren++;
    } else if (ch === ')' && paren > 0) {
      paren--;
    } else if (paren === 0 && /\s/.test(ch)) {
      if (start !== -1) {
        out.push(val.slice(start, i));
        start = -1;
      }
    } else if (start === -1) {
      start = i;
    }
    i++;
  }
  if (start !== -1) out.push(val.slice(start));
  return out;
}

function expandDarkWhereSelector(selector: string): string[] | null {
  // Handle compound `:where(.dark,.dark *)` anywhere inside a single selector
  const token = ':where(.dark,.dark *)';
  const idx = selector.indexOf(token);
  if (idx === -1) return null;
  const before = selector.slice(0, idx);
  const after = selector.slice(idx + token.length);
  // Find the start of the compound selector to which `:where(.dark,.dark *)` is attached
  let compoundStart = before.length;
  while (compoundStart > 0 && !/[\s>+~]/.test(before[compoundStart - 1])) {
    // Handle escaped space? In CSS selectors spaces inside identifiers aren't used in class names
    if (compoundStart >= 2 && before[compoundStart - 2] === '\\') {
      compoundStart -= 2;
      continue;
    }
    compoundStart--;
  }
  const ancestorPart = before.slice(0, compoundStart);
  const compoundPart = before.slice(compoundStart);
  const selfVariant = `${ancestorPart}${compoundPart}.dark${after}`;
  const descVariant = ancestorPart
    ? `.dark ${ancestorPart}${compoundPart}${after}`
    : `.dark ${compoundPart}${after}`;
  return [selfVariant, descVariant];
}

function expandSingleSelector(sel: string): string[] {
  const darkExpanded = expandDarkWhereSelector(sel);
  if (darkExpanded) {
    return darkExpanded.flatMap(expandSingleSelector);
  }

  // Find innermost `:where(` or `:is(` first so nested selectors flatten cleanly inside-out
  let matchIdx = -1;
  let matchPrefixLen = 0;
  for (let i = 0; i < sel.length; i++) {
    if (sel[i] === '\\') {
      i++;
      continue;
    }
    if (sel.startsWith(':where(', i)) {
      matchIdx = i;
      matchPrefixLen = 7;
    } else if (sel.startsWith(':is(', i)) {
      matchIdx = i;
      matchPrefixLen = 4;
    }
  }

  if (matchIdx === -1) {
    return UNSUPPORTED_PSEUDO_RE.test(sel) ? [] : [sel];
  }

  const openParen = matchIdx + matchPrefixLen - 1;
  const closeParen = findMatching(sel, openParen, '(', ')');
  const inner = sel.slice(openParen + 1, closeParen);
  const before = sel.slice(0, matchIdx);
  const after = sel.slice(closeParen + 1);

  const alts = splitTopLevel(inner, ',')
    .map((a) => a.trim())
    .filter((a) => a && !UNSUPPORTED_PSEUDO_RE.test(a));

  if (alts.length === 0) return [];

  const results: string[] = [];
  for (const alt of alts) {
    const combined = `${before}${alt}${after}`;
    for (const expanded of expandSingleSelector(combined)) {
      results.push(expanded);
    }
  }
  return results;
}

export function expandModernSelectors(selectorList: string): string {
  if (!selectorList.includes(':where(') && !selectorList.includes(':is(')) {
    return selectorList;
  }
  const parts = splitTopLevel(selectorList, ',').map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    for (const exp of expandSingleSelector(part)) {
      if (exp && !seen.has(exp)) {
        seen.add(exp);
        out.push(exp);
      }
    }
  }
  return out.join(',');
}

function twoAxisFallback(prop1: string, prop2: string, value: string): string[] {
  const vals = splitSpaceValues(value);
  if (vals.length >= 2) {
    return [`${prop1}:${vals[0]}`, `${prop2}:${vals[1]}`];
  }
  return [`${prop1}:${value}`, `${prop2}:${value}`];
}

function insetFallback(value: string): string[] {
  const vals = splitSpaceValues(value);
  if (vals.length === 1) {
    return [`top:${vals[0]}`, `right:${vals[0]}`, `bottom:${vals[0]}`, `left:${vals[0]}`];
  }
  if (vals.length === 2) {
    return [`top:${vals[0]}`, `right:${vals[1]}`, `bottom:${vals[0]}`, `left:${vals[1]}`];
  }
  if (vals.length === 3) {
    return [`top:${vals[0]}`, `right:${vals[1]}`, `bottom:${vals[2]}`, `left:${vals[1]}`];
  }
  return [`top:${vals[0]}`, `right:${vals[1]}`, `bottom:${vals[2]}`, `left:${vals[3]}`];
}

interface DeclarationResult {
  body: string;
  gradientOverride?: string;
  transformFallback?: string;
}

function parsePercentageScale(expr: string): string | null {
  const pct = expr.match(/^(\d+(?:\.\d+)?)%$/);
  if (!pct) return null;
  const num = Number(pct[1]) / 100;
  return Number.isFinite(num) ? String(num) : null;
}

function transformDeclarations(body: string): DeclarationResult {
  const decls = splitTopLevel(body, ';').map((d) => d.trim()).filter(Boolean);
  const out: string[] = [];
  const gradOverrides: string[] = [];
  let hasTranslateProp = false;
  let scaleValue: string | null = null;
  let rotateValue: string | null = null;

  for (const decl of decls) {
    const colon = decl.indexOf(':');
    if (colon === -1) {
      out.push(decl);
      continue;
    }
    const prop = decl.slice(0, colon).trim();
    const val = decl.slice(colon + 1).trim();

    if (prop === '--tw-gradient-position' && GRADIENT_SPACE_RE.test(val)) {
      GRADIENT_SPACE_RE.lastIndex = 0;
      const safeVal = val.replace(GRADIENT_SPACE_RE, '').trim();
      out.push(`${prop}:${safeVal}`);
      gradOverrides.push(`${prop}:${val}`);
      continue;
    }

    if (prop === 'inset') {
      out.push(...insetFallback(val), decl);
      continue;
    }
    if (prop === 'inset-inline') {
      out.push(...twoAxisFallback('left', 'right', val), decl);
      continue;
    }
    if (prop === 'inset-block') {
      out.push(...twoAxisFallback('top', 'bottom', val), decl);
      continue;
    }
    if (prop === 'padding-inline') {
      out.push(...twoAxisFallback('padding-left', 'padding-right', val), decl);
      continue;
    }
    if (prop === 'padding-block') {
      out.push(...twoAxisFallback('padding-top', 'padding-bottom', val), decl);
      continue;
    }
    if (prop === 'margin-inline') {
      out.push(...twoAxisFallback('margin-left', 'margin-right', val), decl);
      continue;
    }
    if (prop === 'margin-block') {
      out.push(...twoAxisFallback('margin-top', 'margin-bottom', val), decl);
      continue;
    }
    if (prop === 'padding-inline-start') {
      out.push(`padding-left:${val}`, decl);
      continue;
    }
    if (prop === 'padding-inline-end') {
      out.push(`padding-right:${val}`, decl);
      continue;
    }
    if (prop === 'margin-inline-start') {
      out.push(`margin-left:${val}`, decl);
      continue;
    }
    if (prop === 'margin-inline-end') {
      out.push(`margin-right:${val}`, decl);
      continue;
    }
    if (prop === 'padding-block-start') {
      out.push(`padding-top:${val}`, decl);
      continue;
    }
    if (prop === 'padding-block-end') {
      out.push(`padding-bottom:${val}`, decl);
      continue;
    }
    if (prop === 'margin-block-start') {
      out.push(`margin-top:${val}`, decl);
      continue;
    }
    if (prop === 'margin-block-end') {
      out.push(`margin-bottom:${val}`, decl);
      continue;
    }
    if (prop === 'border-block-start-width') {
      out.push(`border-top-width:${val}`, decl);
      continue;
    }
    if (prop === 'border-block-end-width') {
      out.push(`border-bottom-width:${val}`, decl);
      continue;
    }
    if (prop === 'border-inline-start-width') {
      out.push(`border-left-width:${val}`, decl);
      continue;
    }
    if (prop === 'border-inline-end-width') {
      out.push(`border-right-width:${val}`, decl);
      continue;
    }
    if (prop === 'border-block-style') {
      out.push(`border-top-style:${val}`, `border-bottom-style:${val}`, decl);
      continue;
    }
    if (prop === 'border-inline-style') {
      out.push(`border-left-style:${val}`, `border-right-style:${val}`, decl);
      continue;
    }

    // Android WebView < Chromium 108 drops dvh/svh/lvh declarations (causing h-dvh / h-[100dvh] to collapse to auto).
    if (/\d+(?:\.\d+)?[dsl]vh\b/i.test(val)) {
      const vhFallback = val.replace(/(\d+(?:\.\d+)?)[dsl]vh\b/gi, '$1vh');
      out.push(`${prop}:${vhFallback}`);
    }

    // Android WebView < Chromium 90 drops `overflow-x: clip` / `overflow-y: clip`.
    if ((prop === 'overflow-x' || prop === 'overflow-y' || prop === 'overflow') && val === 'clip') {
      out.push(`${prop}:hidden`);
    }

    // Android WebView < Chromium 79 drops `font-size: max(16px, 1em)`.
    if (prop === 'font-size' && /^max\(\s*16px\s*,\s*1em\s*\)$/i.test(val)) {
      out.push('font-size:16px');
    }

    if (prop === 'translate') {
      hasTranslateProp = true;
    } else if (prop === 'scale') {
      if (val.includes('--tw-scale-x')) {
        const sxDecl = out.find((d) => d.startsWith('--tw-scale-x:'));
        const num = sxDecl ? parsePercentageScale(sxDecl.split(':')[1]) : null;
        if (num) scaleValue = num;
      } else {
        scaleValue = parsePercentageScale(val) ?? val;
      }
    } else if (prop === 'rotate') {
      rotateValue = val;
    }

    out.push(decl);
  }

  let transformFallback: string | undefined;
  const transforms: string[] = [];
  if (hasTranslateProp) {
    transforms.push('translate3d(var(--tw-translate-x,0),var(--tw-translate-y,0),0)');
  }
  if (scaleValue) {
    transforms.push(`scale(${scaleValue})`);
  }
  if (rotateValue) {
    transforms.push(`rotate(${rotateValue})`);
  }
  if (transforms.length > 0) {
    transformFallback = `transform:${transforms.join(' ')}`;
  }

  return {
    body: out.join(';'),
    gradientOverride: gradOverrides.length > 0 ? gradOverrides.join(';') : undefined,
    transformFallback,
  };
}

function processBlock(css: string): string {
  const chunks = parseTopLevel(css);
  const out: string[] = [];
  const gradientSupportRules: string[] = [];
  const transformFallbackRules: string[] = [];

  for (const chunk of chunks) {
    if (chunk.kind === 'at-rule') {
      if (chunk.prelude.startsWith('@layer')) {
        if (chunk.body !== null) {
          out.push(processBlock(chunk.body));
        }
        continue;
      }

      if (
        chunk.prelude.startsWith('@supports') &&
        chunk.prelude.includes('-webkit-hyphens:none') &&
        chunk.body !== null
      ) {
        out.push(processBlock(chunk.body));
        continue;
      }

      if (chunk.body === null) {
        out.push(`${chunk.prelude};`);
        continue;
      }

      if (chunk.prelude.startsWith('@media') || chunk.prelude.startsWith('@supports')) {
        out.push(`${chunk.prelude}{${processBlock(chunk.body)}}`);
      } else {
        out.push(`${chunk.prelude}{${chunk.body}}`);
      }
      continue;
    }

    if (chunk.body === null) {
      out.push(`${chunk.prelude};`);
      continue;
    }

    const selector = expandModernSelectors(chunk.prelude);
    if (!selector) continue;

    // Separate `::backdrop` out of universal reset list so older Chromium parsers never drop *, :before, :after
    const declRes = transformDeclarations(chunk.body);
    if (selector.includes(',::backdrop')) {
      const mainSel = selector.replace(/,::backdrop/g, '');
      out.push(`${mainSel}{${declRes.body}}::backdrop{${declRes.body}}`);
    } else {
      out.push(`${selector}{${declRes.body}}`);
    }

    if (declRes.gradientOverride) {
      gradientSupportRules.push(`${selector}{${declRes.gradientOverride}}`);
    }
    if (declRes.transformFallback) {
      transformFallbackRules.push(`${selector}{${declRes.transformFallback}}`);
    }
  }

  if (gradientSupportRules.length > 0) {
    out.push(`@supports (background-image:linear-gradient(in lab, red, red)){${gradientSupportRules.join('')}}`);
  }
  if (transformFallbackRules.length > 0) {
    out.push(`@supports not (translate:0){${transformFallbackRules.join('')}}`);
  }

  return out.join('');
}

/**
 * Transforms compiled CSS into a Chrome-74-compatible stylesheet while preserving
 * progressive enhancements inside standard `@supports` blocks for modern browsers.
 */
export function transformCssForChrome74(css: string): string {
  return processBlock(css);
}
