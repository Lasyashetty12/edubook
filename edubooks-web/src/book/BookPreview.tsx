import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Logo from "../components/Logo";
import MathText from "../MathText";
import type { Question } from "../api";
import CoverArt from "./CoverArt";
import { LEVELS, buildBlocks, paginate, type Block, type Entry, type Level } from "./layout";
import "./book.css";

const OPTION_KEYS = ["A", "B", "C", "D"] as const;
const MM = 96 / 25.4;
const BODY_HEIGHT = 253 * MM; // a little under the 255mm body, so rounding never clips a line
const INDEX_ROWS = 28;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];
const roman = (n: number) => ROMAN[n - 1] ?? String(n);

function BlockView({ block }: { block: Block }) {
  if (block.kind === "heading") {
    return block.part ? (
      <div className="bk-block">
        <div className="bk-part">
          <span>Part {roman(block.part)}</span>
          <h3>{block.title}</h3>
        </div>
      </div>
    ) : (
      <div className="bk-block">
        <h4 className={`bk-head depth-${Math.min(block.depth, 3)}`}>{block.title}</h4>
      </div>
    );
  }

  const { q, number } = block;
  const options = OPTION_KEYS.filter((k) => q.options?.[k]);
  // Short options sit two to a row, as in a printed question bank.
  const short = options.every((k) => (q.options[k] ?? "").length <= 34 && !(q.options[k] ?? "").includes("IMG::"));
  return (
    <div className="bk-block">
      <div className="bk-q">
        <span className="bk-num">{number}.</span>
        <div className="bk-body">
          <div className="bk-text">
            <MathText text={q.text} eager />
          </div>
          {options.length > 0 && (
            <ul className={`bk-opts ${short ? "two" : ""}`}>
              {options.map((k) => (
                <li key={k}>
                  <b>({k})</b>
                  <div>
                    <MathText text={q.options[k] ?? ""} eager />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="bk-meta">{[q.difficulty, ...q.exams].join(" · ")}</div>
        </div>
      </div>
    </div>
  );
}

function Sheet({ header, side, folio, className = "", children }: {
  header: string;
  side: string;
  folio: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`sheet ${className}`}>
      <div className="sheet-head">
        <span>{header}</span>
        <span>{side}</span>
      </div>
      <div className="sheet-body">{children}</div>
      <div className="sheet-foot">{folio}</div>
    </div>
  );
}

interface Props {
  items: Question[];
  title: string;
  inst: string;
  onClose: () => void;
  /** Watermarks every page and removes the download button. */
  demo?: boolean;
}

const BookPreview = forwardRef<HTMLElement, Props>(function BookPreview({ items, title, inst, onClose, demo }, ref) {
  const [levels, setLevels] = useState<Level[]>(["subject", "chapter"]);
  const [layout, setLayout] = useState<{ of: Block[]; pages: number[][]; scale: number[] } | null>(null);
  const [zoom, setZoom] = useState(1);
  const measure = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const { blocks, entries } = useMemo(() => buildBlocks(items, levels), [items, levels]);
  const subjects = useMemo(() => [...new Set(items.map((q) => q.subject))], [items]);
  const ready = layout?.of === blocks;

  // Measure every block once fonts and figures have arrived, then split into pages.
  useLayoutEffect(() => {
    let stale = false;
    const root = measure.current;
    if (!root) return;
    root.offsetHeight; // start any font downloads before waiting for them
    const pictures = [...root.querySelectorAll("img")].map(
      (img) =>
        new Promise<void>((done) => {
          if (img.complete) return done();
          img.onload = img.onerror = () => done();
        })
    );
    const patience = new Promise((done) => setTimeout(done, 8000));
    Promise.race([Promise.all([document.fonts.ready, ...pictures]), patience]).then(() => {
      if (stale) return;
      const heights = [...root.children].map((el) => (el as HTMLElement).offsetHeight);
      // A single question taller than a page is shrunk to fit it.
      const scale = heights.map((h) => Math.min(1, BODY_HEIGHT / h));
      setLayout({ of: blocks, pages: paginate(blocks, heights.map((h, i) => h * scale[i]), BODY_HEIGHT), scale });
    });
    return () => {
      stale = true;
    };
  }, [blocks]);

  // Shrink the A4 sheets to fit narrow screens. Printing ignores this.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setZoom(Math.min(0.8, entry.contentRect.width / (210 * MM))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toggle(level: Level) {
    setLevels((current) => (current.includes(level) ? current.filter((l) => l !== level) : [...current, level]));
  }

  const bookTitle = title.trim() || "Custom Study Material";
  const institution = inst.trim() || "Your Institution";
  const pages = ready ? layout.pages : [];
  const pageOf = new Map<string, number>();
  pages.forEach((page, n) => page.forEach((i) => pageOf.set(blocks[i].id, n + 1)));

  const indexPages: Entry[][] = [];
  for (let i = 0; i < entries.length; i += INDEX_ROWS) indexPages.push(entries.slice(i, i + INDEX_ROWS));

  // The running head on each page names the part that page belongs to.
  let part = "";
  const partOfPage = pages.map((page) => {
    for (const i of page) {
      const block = blocks[i];
      if (block.kind === "heading" && block.part) part = `Part ${roman(block.part)} · ${block.title}`;
    }
    return part;
  });

  return (
    <section className="preview-wrap" id="book-preview" ref={ref}>
      <div className="book-tools">
        <div>
          <strong>Group questions by</strong>
          <span className="muted small">Pick one or more. The order you pick them sets the order in the book.</span>
        </div>
        <div className="book-levels">
          {LEVELS.map(([level, label]) => {
            const at = levels.indexOf(level);
            return (
              <button key={level} type="button" aria-pressed={at >= 0} onClick={() => toggle(level)}>
                {at >= 0 && <i>{at + 1}</i>}
                {label}
              </button>
            );
          })}
          <button type="button" aria-pressed={levels.length === 0} onClick={() => setLevels([])}>
            No grouping
          </button>
        </div>
        <span className="muted small" role="status">
          {items.length === 0 ? "" : ready ? `${pages.length + indexPages.length + 1} pages` : "Laying out pages…"}
        </span>
      </div>

      <div className="book-stage-wrap" ref={stage}>
        <div className={`sheets ${demo ? "demo" : ""}`} style={{ "--zoom": zoom } as CSSProperties}>
          <div className="sheet cover-sheet">
            <div className="cover-frame">
              <Logo size={130} />
              <h2>{bookTitle}</h2>
              <div className="cover-inst">{institution}</div>
              {subjects.length > 0 && <div className="cover-subjects">{subjects.join("  ·  ")}</div>}
              <CoverArt subjects={subjects} />
              <div className="cover-motto">Learn · Practice · Excel</div>
            </div>
          </div>

          {items.length === 0 && <p className="empty">Select questions above to start building your book.</p>}

          {ready &&
            indexPages.map((rows, n) => (
              <Sheet key={`i${n}`} className="index-sheet" header={institution} side={bookTitle} folio={ROMAN[n]?.toLowerCase() ?? ""}>
                <h3 className="index-title">Index</h3>
                <table className="index-table">
                  <thead>
                    <tr>
                      <th>Contents</th>
                      <th>Questions</th>
                      <th>Page</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e) => (
                      <tr key={e.id} className={`depth-${Math.min(e.depth, 3)}`}>
                        <td>
                          <span>{e.part ? `Part ${roman(e.part)} · ${e.title}` : e.title}</span>
                        </td>
                        <td>{e.from === e.to ? e.from : `${e.from}–${e.to}`}</td>
                        <td>{pageOf.get(e.id)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Sheet>
            ))}

          {pages.map((page, n) => (
            <Sheet key={n} header={institution} side={partOfPage[n] || bookTitle} folio={String(n + 1)}>
              {page.map((i) => (
                <div key={blocks[i].id} style={layout!.scale[i] < 1 ? { zoom: layout!.scale[i] } : undefined}>
                  <BlockView block={blocks[i]} />
                </div>
              ))}
            </Sheet>
          ))}
        </div>
      </div>

      {/* Off screen copy at the printed width, used only for measuring. */}
      <div className="bk-measure" ref={measure} aria-hidden="true">
        {blocks.map((block) => (
          <BlockView key={block.id} block={block} />
        ))}
      </div>

      <div className="preview-actions">
        <button className="btn btn-ghost" onClick={onClose}>
          Close preview
        </button>
        {demo ? (
          <span className="muted small">Printing and PDF download are part of the full version.</span>
        ) : (
          <button className="btn btn-gold" onClick={() => window.print()} disabled={!ready || items.length === 0}>
            Print / Save as PDF
          </button>
        )}
      </div>
    </section>
  );
});

export default BookPreview;
