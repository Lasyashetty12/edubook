import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import BookPreview from "../book/BookPreview";
import MathText from "../MathText";
import { useCountUp } from "../hooks";
import {
  AuthRequiredError,
  fetchMe,
  fetchMeta,
  fetchQuestions,
  logout,
  type Chapter,
  type Difficulty,
  type Question,
} from "../api";

const STORE_KEY = "mt-edubooks-selection-v2";
const PAGE_SIZE = 25;
const SUBJECTS = ["Physics", "Chemistry", "Mathematics", "Biology"];
const CLASSES = ["11", "12"];
const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];
const OPTION_KEYS = ["A", "B", "C", "D"] as const;

// Question ids repeat across the subject databases, so the key includes subject and class.
type Selection = Record<string, Question>;

const keyOf = (q: Question) => `${q.subject}|${q.cls}|${q.id}`;
const diffClass = (d: Difficulty) => `diff-${d.toLowerCase()}`;

const compareQuestions = (a: Question, b: Question) =>
  SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject) ||
  a.cls.localeCompare(b.cls) ||
  a.chapter.localeCompare(b.chapter) ||
  String(a.id).localeCompare(String(b.id), undefined, { numeric: true });

function loadSelection(): Selection {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Selection) : {};
  } catch {
    return {};
  }
}

export default function Builder() {
  const [subject, setSubject] = useState("");
  const [cls, setCls] = useState("");
  const [chapter, setChapter] = useState(""); // chapter key from the API
  const [exam, setExam] = useState("");
  const [term, setTerm] = useState("");
  const [debouncedTerm, setDebouncedTerm] = useState("");
  const [diffs, setDiffs] = useState<Difficulty[]>(DIFFICULTIES);
  const [inst, setInst] = useState("");
  const [title, setTitle] = useState("");
  const [selection, setSelection] = useState<Selection>(loadSelection);
  const [showPreview, setShowPreview] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const previewRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<{ text: string; undo?: Selection } | null>(null);
  const [farDown, setFarDown] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onScroll = () => setFarDown(window.scrollY > 900);
    // "/" jumps to the keyword search.
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || searchRef.current?.disabled) return;
      e.preventDefault();
      setFiltersOpen(true);
      requestAnimationFrame(() => searchRef.current?.focus());
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [exams, setExams] = useState<string[]>([]);
  const [results, setResults] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authNeeded, setAuthNeeded] = useState(false);
  const requestId = useRef(0);

  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  // Set for demo accounts. The server enforces the limits; this keeps the screen in step.
  const [demo, setDemo] = useState<{ expires: string; limit: number } | null>(null);

  // The builder is for signed-in users only. Check the session before showing anything.
  useEffect(() => {
    let alive = true;
    fetchMe()
      .then((me) => {
        if (!alive) return;
        if (!me) return navigate("/login", { replace: true });
        setDemo(me.demo);
        if (me.demo) {
          // This browser may hold a bigger selection saved by a full account.
          const { limit } = me.demo;
          setSelection((prev) =>
            Object.fromEntries(Object.entries(prev).slice(0, limit).map(([k, q]) => [k, { ...q, answer: "", solution: "" }]))
          );
        }
        setChecking(false);
      })
      .catch(() => {
        if (alive) navigate("/login", { replace: true });
      });
    return () => {
      alive = false;
    };
  }, [navigate]);

  async function signOut() {
    await logout().catch(() => undefined);
    navigate("/", { replace: true });
  }

  const ready = Boolean(subject && cls);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(selection));
    } catch {
      /* storage may be blocked; the builder still works */
    }
  }, [selection]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedTerm(term.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [term]);

  function handleError(e: unknown) {
    if (e instanceof AuthRequiredError) {
      setAuthNeeded(true);
      setError(null);
    } else {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  // Chapters and exams for the chosen subject and class.
  useEffect(() => {
    if (!ready) {
      setChapters([]);
      setExams([]);
      return;
    }
    let cancelled = false;
    fetchMeta(subject, cls)
      .then((m) => {
        if (cancelled) return;
        setChapters(m.chapters);
        setExams(m.exams);
        setAuthNeeded(false);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) handleError(e);
      });
    return () => {
      cancelled = true;
    };
    // handleError is stable in behaviour; the effect only depends on the choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, cls]);

  async function loadPage(p: number, append: boolean, query: { subject: string; cls: string; chapter: string; exam: string; q: string }) {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const data = await fetchQuestions({ ...query, page: p, pageSize: PAGE_SIZE });
      if (id !== requestId.current) return;
      setResults((prev) => (append ? [...prev, ...data.results] : data.results));
      setTotal(data.count);
      setPage(p);
      setAuthNeeded(false);
      setError(null);
    } catch (e) {
      if (id === requestId.current) handleError(e);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  // Reload from page 1 whenever a filter changes.
  useEffect(() => {
    if (!ready) {
      setResults([]);
      setTotal(0);
      return;
    }
    loadPage(1, false, { subject, cls, chapter, exam, q: debouncedTerm });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, cls, chapter, exam, debouncedTerm]);

  // Difficulty is filtered on the client, because the API only returns difficulty per question.
  const visible = useMemo(
    () => results.filter((q) => diffs.length === 0 || diffs.includes(q.difficulty)),
    [results, diffs]
  );

  const items = useMemo(() => Object.values(selection).sort(compareQuestions), [selection]);

  const counts = useMemo(() => {
    const c: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
    let approved = 0;
    items.forEach((q) => {
      c[q.difficulty]++;
      if (q.status === "approved") approved++;
    });
    return { c, approved, pending: items.length - approved };
  }, [items]);

  // Chapter totals for the sidebar.
  const sections = useMemo(() => {
    const groups: { subject: string; cls: string; chapter: string; qs: Question[] }[] = [];
    items.forEach((q) => {
      let g = groups.find((x) => x.subject === q.subject && x.cls === q.cls && x.chapter === q.chapter);
      if (!g) {
        g = { subject: q.subject, cls: q.cls, chapter: q.chapter, qs: [] };
        groups.push(g);
      }
      g.qs.push(q);
    });
    return groups;
  }, [items]);

  const demoFull = () =>
    setToast({ text: `A demo book holds ${demo?.limit} questions` });

  function toggleQuestion(q: Question) {
    if (demo && !selection[keyOf(q)] && items.length >= demo.limit) return demoFull();
    setSelection((prev) => {
      const next = { ...prev };
      const k = keyOf(q);
      if (next[k]) delete next[k];
      else next[k] = q;
      return next;
    });
  }

  function addAllVisible() {
    let adding = visible.filter((q) => !selection[keyOf(q)]);
    if (demo) {
      adding = adding.slice(0, Math.max(0, demo.limit - items.length));
      if (!adding.length) return demoFull();
    }
    const added = adding.length;
    if (added) setToast({ text: `Added ${added} question${added === 1 ? "" : "s"}`, undo: selection });
    setSelection((prev) => {
      const next = { ...prev };
      adding.forEach((q) => {
        next[keyOf(q)] = q;
      });
      return next;
    });
  }

  function clearBook() {
    if (!items.length) return;
    setToast({ text: "Selection cleared", undo: selection });
    setSelection({});
  }

  function toggleDiff(d: Difficulty) {
    setDiffs((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  const hasMore = !demo && results.length < total;

  const chips = [
    chapter && { label: chapters.find((c) => c.key === chapter)?.name ?? chapter, clear: () => setChapter("") },
    exam && { label: exam, clear: () => setExam("") },
    term && { label: `“${term}”`, clear: () => setTerm("") },
  ].filter((c): c is { label: string; clear: () => void } => Boolean(c));
  const shownTotal = useCountUp(total);
  const shownSelected = useCountUp(items.length, 250);
  const activeFilters = [subject, cls, chapter, exam, term].filter(Boolean).length;

  // Demo visitors can see a finished book in one click, without picking questions first.
  const [sampleWanted, setSampleWanted] = useState(false);

  useEffect(() => {
    if (!sampleWanted) return;
    if (error) return setSampleWanted(false);
    if (loading || !visible.length) return;
    setSampleWanted(false);
    addAllVisible();
    openPreview();
    // addAllVisible and openPreview only use the current values read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleWanted, loading, visible, error]);

  function previewSample() {
    if (items.length) return openPreview();
    if (!ready) {
      setSubject("Physics");
      setCls("11");
      setChapter("");
    }
    setSampleWanted(true);
  }

  function openPreview() {
    setShowPreview(true);
    // Wait for the preview to render before scrolling to it.
    requestAnimationFrame(() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  if (checking) {
    return (
      <div className="route-loading" role="status">
        <span className="loader" />
        Checking your sign-in…
      </div>
    );
  }

  return (
    <>
      <Header
        right={
          <>
            <Link to="/admin" className="btn btn-ghost btn-small">My account</Link>
            <button className="btn btn-ghost btn-small" onClick={signOut}>Sign out</button>
          </>
        }
      />

      <main className="container builder-page">
        <div className="page-head">
          <h2 className="gold-text">Build Your Question Book</h2>
          <p className="muted">Filter the question bank, pick what your teachers want students to practise, then preview and print.</p>
        </div>

        {demo && (
          <div className="notice">
            Demo access until {new Date(demo.expires).toLocaleDateString(undefined, { dateStyle: "medium" })}. Each search shows{" "}
            {demo.limit} questions and a book holds {demo.limit}. Answers and downloading are part of the full version.
            <button type="button" className="btn btn-gold btn-small sample" onClick={previewSample} disabled={sampleWanted}>
              {sampleWanted ? "Preparing…" : "Preview a sample book"}
            </button>
          </div>
        )}

        <div className="builder">
          <aside className={`panel sidebar ${filtersOpen ? "filters-open" : ""}`}>
            <h3 className="filters-title">Filters</h3>
            <button
              type="button"
              className="filters-toggle"
              aria-expanded={filtersOpen || !ready}
              onClick={() => setFiltersOpen(!filtersOpen)}
              disabled={!ready}
            >
              <span>Filters{activeFilters > 0 && ` · ${activeFilters} set`}</span>
              <span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
            </button>
            <div className={`filters ${ready ? "" : "always"}`}>

            <div className="field">
              <label htmlFor="f-subject">Subject</label>
              <select
                id="f-subject"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setChapter("");
                }}
              >
                <option value="">Choose a subject</option>
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="f-class">Class</label>
              <select
                id="f-class"
                value={cls}
                onChange={(e) => {
                  setCls(e.target.value);
                  setChapter("");
                }}
              >
                <option value="">Choose a class</option>
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="f-chapter">Chapter</label>
              <select id="f-chapter" value={chapter} onChange={(e) => setChapter(e.target.value)} disabled={!ready}>
                <option value="">All chapters</option>
                {chapters.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name} ({c.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="f-exam">Exam / Board</label>
              <select id="f-exam" value={exam} onChange={(e) => setExam(e.target.value)} disabled={!ready}>
                <option value="">All exams</option>
                {exams.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="f-search">Concept / keyword</label>
              <input
                id="f-search"
                ref={searchRef}
                type="search"
                placeholder="e.g. projectile, pH ( / )"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                disabled={!ready}
              />
            </div>

            <div className="field">
              <label>Difficulty</label>
              <div className="checks">
                {DIFFICULTIES.map((d) => (
                  <label key={d} className="chip">
                    <input type="checkbox" checked={diffs.includes(d)} onChange={() => toggleDiff(d)} /> {d}
                  </label>
                ))}
              </div>
            </div>

            </div>

            <div className="book-box" id="your-book">
              <h3>Your Book</h3>
              <div className="field">
                <label htmlFor="inst-name">Institution name</label>
                <input id="inst-name" value={inst} onChange={(e) => setInst(e.target.value)} placeholder="Your institution" />
              </div>
              <div className="field">
                <label htmlFor="book-title">Book title</label>
                <input
                  id="book-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Custom Study Material"
                />
              </div>
              <div className="count">
                {shownSelected} <small>question{items.length === 1 ? "" : "s"}</small>
              </div>
              <div className="mix" aria-hidden="true">
                {DIFFICULTIES.map((d) => (
                  <span key={d} className={`mix-${d.toLowerCase()}`} style={{ flexGrow: counts.c[d] }} />
                ))}
              </div>
              <div className="muted small">
                Easy {counts.c.Easy} · Medium {counts.c.Medium} · Hard {counts.c.Hard}
              </div>
              <div className="muted book-stats">
                Pending review {counts.pending} · Approved {counts.approved}
              </div>
              {sections.length > 0 && (
                <ul className="outline" aria-label="Chapters in your book">
                  {sections.map((s) => (
                    <li key={`${s.subject}-${s.cls}-${s.chapter}`}>
                      <span>{s.chapter}</span>
                      <b>{s.qs.length}</b>
                    </li>
                  ))}
                </ul>
              )}
              <div className="stack-btns">
                <button className="btn btn-gold wide" onClick={openPreview}>
                  Generate book preview
                </button>
                <button className="btn btn-ghost btn-small wide" onClick={clearBook}>
                  Clear selection
                </button>
              </div>
            </div>
          </aside>

          <div className="results">
            {!ready && (
              <div className="starter">
                <h3>Start with a subject and a class</h3>
                <p className="muted">Questions load from the question bank once both are chosen.</p>
                <div className="starter-grid">
                  {SUBJECTS.map((s) => (
                    <div key={s} className={`starter-row ${subject === s ? "active" : ""}`}>
                      <span>{s}</span>
                      {CLASSES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className="btn btn-ghost btn-small"
                          aria-label={`${s}, Class ${c}`}
                          onClick={() => {
                            setSubject(s);
                            setCls(c);
                            setChapter("");
                          }}
                        >
                          Class {c}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {authNeeded && (
              <div className="notice notice-error">
                Your session has ended. <Link to="/login">Sign in again</Link> to load questions.
              </div>
            )}

            {error && <div className="notice notice-error" role="alert">{error}</div>}

            {ready && !authNeeded && (
              <>
                <div className="toolbar">
                  <div className="muted" aria-live="polite">
                    <strong className="total">{shownTotal.toLocaleString()}</strong> question{total === 1 ? "" : "s"} match your filters
                    {visible.length !== results.length && (
                      <span className="toolbar-note">· {visible.length} of {results.length} loaded shown by difficulty</span>
                    )}
                    {loading && <span className="toolbar-note">· loading…</span>}
                  </div>
                  <button className="btn btn-ghost btn-small" onClick={addAllVisible} disabled={visible.length === 0}>
                    + Add all shown
                  </button>
                </div>

                {chips.length > 0 && (
                  <div className="active-filters">
                    {chips.map((c) => (
                      <button key={c.label} type="button" onClick={c.clear} aria-label={`Remove filter ${c.label}`}>
                        {c.label} <span aria-hidden="true">×</span>
                      </button>
                    ))}
                    <button type="button" className="reset" onClick={() => chips.forEach((c) => c.clear())}>
                      Reset
                    </button>
                  </div>
                )}

                <div className="qlist">
                  {loading && results.length === 0 &&
                    [0, 1, 2].map((i) => (
                      <div className="qcard skeleton" key={i} aria-hidden="true">
                        <i /> <i /> <i /> <i />
                      </div>
                    ))}
                  {!loading && !error && visible.length === 0 && (
                    <div className="empty">
                      No questions match these filters.
                      <br />
                      Try another chapter or exam, or tick more difficulty levels.
                    </div>
                  )}
                  {visible.map((q, index) => {
                    const picked = Boolean(selection[keyOf(q)]);
                    return (
                      <article className={`qcard edge-${q.difficulty.toLowerCase()} ${picked ? "picked" : ""}`} key={keyOf(q)}>
                        <div className="qmeta">
                          <span className="qnum">{index + 1}</span>
                          <span className="tag">{q.subject}</span>
                          <span className="tag">{q.cls}</span>
                          <span className="tag">{q.chapter}</span>
                          <span className={`tag ${diffClass(q.difficulty)}`}>{q.difficulty}</span>
                          <span className={`tag ${q.status === "approved" ? "tag-approved" : "tag-pending"}`}>
                            {q.status === "approved" ? "Approved" : "Pending review"}
                          </span>
                        </div>
                        <p className="qtext">
                          <MathText text={q.text} />
                        </p>
                        <ul className="opt-list">
                          {OPTION_KEYS.filter((k) => q.options?.[k]).map((k) => (
                            <li key={k}>
                              <b>{k}.</b> <MathText text={q.options[k] ?? ""} />
                            </li>
                          ))}
                        </ul>
                        <div className="qfoot">
                          <small className="muted">
                            Concept: {q.concept} · {q.exams.join(", ")}
                          </small>
                          <button
                            className={`btn btn-small ${picked ? "btn-ghost" : "btn-gold"}`}
                            onClick={() => toggleQuestion(q)}
                          >
                            {picked ? "✓ Added · Remove" : "Add to book"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {hasMore && (
                  <div className="load-more">
                    <button
                      className="btn btn-ghost"
                      disabled={loading}
                      onClick={() => loadPage(page + 1, true, { subject, cls, chapter, exam, q: debouncedTerm })}
                    >
                      {loading ? "Loading…" : `Load more (${results.length} of ${total})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {showPreview && (
          <BookPreview
            demo={Boolean(demo)}
            ref={previewRef}
            items={items}
            title={title}
            inst={inst}
            onClose={() => {
              setShowPreview(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}
      </main>

      {toast && (
        <div className="toast" role="status">
          {toast.text}
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                setSelection(toast.undo!);
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

      {farDown && (
        <button type="button" className="to-top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          ↑
        </button>
      )}

      {items.length > 0 && (
        <div className="mobile-bar">
          <a href="#your-book">
            <strong>{items.length}</strong> in your book
          </a>
          <button className="btn btn-gold btn-small" onClick={openPreview}>
            Preview book
          </button>
        </div>
      )}
    </>
  );
}
