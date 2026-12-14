import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
// Same delimiter rules as the qbportal question view (public/content-renderer.js).
import "./vendor/content-renderer.js";

type Renderer = {
  ensureMathDelimiters: (text: string) => string;
  tokenizeMarkdown: (text: string) => { type: "text" | "strong"; value: string }[];
};

const renderer = (globalThis as unknown as { QbpContentRenderer: Renderer }).QbpContentRenderer;

type Piece = { kind: "text" | "math"; value: string; display: boolean };

// Split text into plain pieces and $...$ / $$...$$ math pieces.
function splitMath(source: string): Piece[] {
  const pieces: Piece[] = [];
  let i = 0;
  while (i < source.length) {
    if (source[i] === "$") {
      const display = source[i + 1] === "$";
      const delim = display ? "$$" : "$";
      const end = source.indexOf(delim, i + delim.length);
      if (end === -1) {
        pieces.push({ kind: "text", value: source.slice(i), display: false });
        break;
      }
      pieces.push({ kind: "math", value: source.slice(i + delim.length, end), display });
      i = end + delim.length;
    } else {
      const next = source.indexOf("$", i);
      const stop = next === -1 ? source.length : next;
      pieces.push({ kind: "text", value: source.slice(i, stop), display: false });
      i = stop;
    }
  }
  return pieces;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderKatex(expr: string, display: boolean): string {
  const cleaned = expr.replace(/×/g, "\\times ").replace(/÷/g, "\\div ").replace(/°/g, "^{\\circ}");
  try {
    return katex.renderToString(cleaned, { throwOnError: false, displayMode: display });
  } catch {
    return `<span class="katex-error">${escapeHtml(expr)}</span>`;
  }
}

// Text with $...$ maths, rendered the way the qbportal question view renders it.
function renderTextChunk(text: string, keyPrefix: string) {
  const normalized = renderer.ensureMathDelimiters(text);
  return renderer.tokenizeMarkdown(normalized).map((token, ti) => {
    const children = splitMath(token.value).map((piece, pi) =>
      piece.kind === "math" ? (
        <span key={pi} dangerouslySetInnerHTML={{ __html: renderKatex(piece.value, piece.display) }} />
      ) : (
        <span key={pi}>{piece.value}</span>
      )
    );
    const key = `${keyPrefix}-${ti}`;
    return token.type === "strong" ? <strong key={key}>{children}</strong> : <span key={key}>{children}</span>;
  });
}

// Question images are stored in the text as {{IMG::url}}.
const IMAGE_PLACEHOLDER = /\{\{IMG::([^}\s]+)\}\}/g;

/** Shows question text with LaTeX rendered as maths and {{IMG::url}} placeholders as pictures. */
export default function MathText({ text, eager }: { text: string; eager?: boolean }) {
  const nodes = useMemo(() => {
    const out: React.ReactNode[] = [];
    let cursor = 0;
    let index = 0;
    const source = text ?? "";
    for (const match of source.matchAll(IMAGE_PLACEHOLDER)) {
      const at = match.index ?? 0;
      if (at > cursor) out.push(...renderTextChunk(source.slice(cursor, at), `t${index}`));
      out.push(
        <img
          key={`img-${index}`}
          className="q-img"
          src={match[1]}
          alt="Question figure"
          loading={eager ? "eager" : "lazy"}
        />
      );
      cursor = at + match[0].length;
      index++;
    }
    if (cursor < source.length) out.push(...renderTextChunk(source.slice(cursor), `t${index}`));
    return out;
  }, [text, eager]);

  return <span className="math-text">{nodes}</span>;
}
