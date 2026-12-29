import React from "react";
import DOMPurify from "dompurify";
import katex from "katex";
import "katex/dist/contrib/mhchem.min.js";
import "katex/dist/katex.min.css";
import { prepareMathForKaTeX } from "../utils/tableUtils";

const KATEX_SANITIZE_CONFIG = {
  USE_PROFILES: { html: true, mathMl: true, svg: true },
  ADD_TAGS: [
    "semantics",
    "annotation",
    "mrow",
    "mi",
    "mn",
    "mo",
    "mfrac",
    "msup",
    "msub",
    "msubsup",
    "msqrt",
    "mroot",
    "mtable",
    "mtr",
    "mtd",
    "mtext",
    "mspace",
    "mpadded",
    "mstyle",
    "mover",
    "munder",
    "munderover",
    "mfenced",
    "menclose",
    "mphantom",
    "mlabeledtr",
  ],
  ADD_ATTR: [
    "encoding",
    "xmlns",
    "display",
    "mathvariant",
    "stretchy",
    "fence",
    "separator",
    "lspace",
    "rspace",
    "columnalign",
    "rowalign",
    "columnspacing",
    "rowspacing",
    "columnlines",
    "rowlines",
    "frame",
    "aria-hidden",
    "style",
    "viewBox",
    "preserveAspectRatio",
    "d",
    "fill",
    "stroke",
    "stroke-width",
    "width",
    "height",
    "x",
    "y",
    "x1",
    "y1",
    "x2",
    "y2",
    "r",
    "cx",
    "cy",
    "minsize",
    "maxsize",
    "accent",
    "accentunder",
    "scriptlevel",
    "displaystyle",
    "columnspan",
    "rowspan",
    "form",
    "symmetric",
    "movablelimits",
    "largeop",
  ],
};

export function renderKaTeXHtml(math: string, displayMode: boolean): string | null {
  const prepared = prepareMathForKaTeX(math);
  if (!prepared) return null;
  try {
    const rendered = katex.renderToString(prepared, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
    return DOMPurify.sanitize(rendered, KATEX_SANITIZE_CONFIG);
  } catch {
    return null;
  }
}

export interface KaTeXMathProps {
  math: string;
  displayMode: boolean;
}

const KaTeXMath: React.FC<KaTeXMathProps> = React.memo(({ math, displayMode }) => {
  const html = React.useMemo(() => renderKaTeXHtml(math, displayMode), [math, displayMode]);
  if (html === null) {
    return <span>{math}</span>;
  }
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
});

KaTeXMath.displayName = "KaTeXMath";

export default KaTeXMath;
