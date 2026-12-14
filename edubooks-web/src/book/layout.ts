// Turns the selected questions into an ordered list of blocks, then packs the blocks into pages.
import type { Question } from "../api";

export type Level = "subject" | "class" | "chapter" | "concept" | "difficulty";

export const LEVELS: [Level, string][] = [
  ["subject", "Subject"],
  ["class", "Class"],
  ["chapter", "Chapter"],
  ["concept", "Concept"],
  ["difficulty", "Difficulty"],
];

const SUBJECT_ORDER = ["Physics", "Chemistry", "Mathematics", "Biology"];
const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"];

const valueOf: Record<Level, (q: Question) => string> = {
  subject: (q) => q.subject,
  class: (q) => q.cls,
  chapter: (q) => q.chapter,
  concept: (q) => q.concept.trim() || "Other questions", // some questions have no concept recorded
  difficulty: (q) => q.difficulty,
};

const compare: Record<Level, (a: string, b: string) => number> = {
  subject: (a, b) => SUBJECT_ORDER.indexOf(a) - SUBJECT_ORDER.indexOf(b),
  class: (a, b) => a.localeCompare(b, undefined, { numeric: true }),
  chapter: (a, b) => a.localeCompare(b),
  concept: (a, b) => a.localeCompare(b),
  difficulty: (a, b) => DIFFICULTY_ORDER.indexOf(a) - DIFFICULTY_ORDER.indexOf(b),
};

export type Block =
  | { kind: "heading"; id: string; depth: number; title: string; part?: number }
  | { kind: "question"; id: string; number: number; q: Question };

export interface Entry {
  id: string; // heading block it points at
  depth: number;
  title: string;
  part?: number;
  from: number; // first and last question numbers under this heading
  to: number;
}

/** `levels` is the grouping order, outermost first. Empty means one running list. */
export function buildBlocks(items: Question[], levels: Level[]) {
  const sorted = [...items].sort((a, b) => {
    for (const level of levels) {
      const d = compare[level](valueOf[level](a), valueOf[level](b));
      if (d) return d;
    }
    return 0; // keep the incoming subject, class, chapter order
  });

  const blocks: Block[] = [];
  const entries: Entry[] = [];
  const open: (Entry | undefined)[] = [];
  let previous: string[] = [];
  let parts = 0;

  sorted.forEach((q, index) => {
    const number = index + 1;
    const path = levels.map((level) => valueOf[level](q));
    const changed = path.findIndex((value, depth) => value !== previous[depth]);
    if (changed >= 0) {
      for (let depth = changed; depth < path.length; depth++) {
        const id = `h${entries.length}`;
        // Concepts are often only a few questions long, so they never start a new Part on a new page.
        const part = depth === 0 && levels[0] !== "concept" ? ++parts : undefined;
        const entry = { id, depth, title: path[depth], part, from: number, to: number };
        entries.push(entry);
        open[depth] = entry;
        blocks.push({ kind: "heading", id, depth, title: path[depth], part });
      }
    }
    open.forEach((entry) => entry && (entry.to = number));
    previous = path;
    blocks.push({ kind: "question", id: `q${q.subject}|${q.cls}|${q.id}`, number, q });
  });

  if (!levels.length && sorted.length) entries.push({ id: blocks[0].id, depth: 0, title: "All questions", from: 1, to: sorted.length });
  return { blocks, entries };
}

/**
 * Packs blocks into pages of `available` pixels. Each part starts on a new page, and a heading
 * is never left at the foot of a page without the question that follows it.
 */
export function paginate(blocks: Block[], heights: number[], available: number) {
  const pages: number[][] = [];
  let page: number[] = [];
  let used = 0;
  const turn = () => {
    if (page.length) pages.push(page);
    page = [];
    used = 0;
  };

  for (let i = 0; i < blocks.length; ) {
    // A run of headings and the question after them move together.
    let end = i;
    while (end < blocks.length - 1 && blocks[end].kind === "heading") end++;
    const size = heights.slice(i, end + 1).reduce((sum, h) => sum + h, 0);
    const first = blocks[i];
    if ((first.kind === "heading" && first.part) || used + size > available) turn();
    for (; i <= end; i++) page.push(i);
    used += size;
  }
  turn();
  return pages;
}
