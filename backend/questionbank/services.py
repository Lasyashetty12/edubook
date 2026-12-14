"""Read questions from the subject databases the way qbportal does."""
import hashlib

from django.core.cache import cache

from .db import connect_question_db

# Only pending and approved questions. Rows with no status are not in the review flow.
ACCEPTED = "acceptance_status IN ('pending', 'approved')"
# Legacy / removed-syllabus chapters are hidden.
NOT_LEGACY = "POSITION('(Legacy' IN chapter) = 0"
BASE = f"{ACCEPTED} AND {NOT_LEGACY}"

# How long results are reused before the database is asked again.
META_TTL = 60 * 60  # chapters and exams change rarely
COUNT_TTL = 5 * 60  # totals for a filter

# qbportal keeps difficulty in solution_text as [QBP_DIFFICULTY:Easy]. No marker means Medium.
DIFFICULTY = (
    r"COALESCE(initcap((regexp_match(solution_text, "
    r"'\[QBP_DIFFICULTY:(Easy|Medium|Hard)\]', 'i'))[1]), 'Medium')"
)
# Internal marker lines are removed from the text shown to users.
CLEAN_SOLUTION = (
    r"regexp_replace(COALESCE(solution_text, ''), "
    r"'(^|\r?\n)\[QBP_(DIFFICULTY|TYPE|DATA):[^\]\r\n]*\]', '', 'gi')"
)

SELECT_COLUMNS = f"""
    id, subject, klass, chapter, topic, exams, q_type, question,
    opt_a, opt_b, opt_c, opt_d, num_answer, correct_option,
    {CLEAN_SOLUTION} AS solution_text,
    {DIFFICULTY} AS difficulty,
    acceptance_status
"""


def _key(*parts) -> str:
    return "qb:" + hashlib.sha1(repr(parts).encode()).hexdigest()


def _chapters_query(subject: str, cls: str) -> list[dict]:
    """Chapters with spelling variants merged (e.g. 'Ray Optics And' and 'Ray Optics and')."""
    sql = f"""
        SELECT lower(chapter) AS key,
               (array_agg(chapter ORDER BY n DESC))[1] AS name,
               sum(n)::int AS count
        FROM (
            SELECT chapter, count(*) AS n
            FROM public.questions
            WHERE {BASE} AND chapter IS NOT NULL
            GROUP BY chapter
        ) AS per_spelling
        GROUP BY lower(chapter)
        ORDER BY name
    """
    with connect_question_db(subject, cls) as conn, conn.cursor() as cur:
        cur.execute(sql)
        return [{"key": k, "name": n, "count": c} for k, n, c in cur.fetchall()]


def chapters_for(subject: str, cls: str) -> list[dict]:
    return cache.get_or_set(
        _key("chapters", subject, cls), lambda: _chapters_query(subject, cls), META_TTL
    )


def _exams_query(subject: str, cls: str) -> list[str]:
    """Individual exam names. 'NEET/JEE' is split into NEET and JEE."""
    sql = f"""
        SELECT DISTINCT btrim(p) AS exam
        FROM public.questions,
             unnest(exams) AS e,
             regexp_split_to_table(e, '/') AS p
        WHERE {BASE}
        ORDER BY exam
    """
    with connect_question_db(subject, cls) as conn, conn.cursor() as cur:
        cur.execute(sql)
        return [row[0] for row in cur.fetchall() if row[0]]


def exams_for(subject: str, cls: str) -> list[str]:
    return cache.get_or_set(
        _key("exams", subject, cls), lambda: _exams_query(subject, cls), META_TTL
    )


def _where(params: list, chapter, exam, q) -> str:
    clauses = [BASE]
    if chapter:
        clauses.append("lower(chapter) = lower(%s)")
        params.append(chapter)
    if exam:
        clauses.append(
            "EXISTS (SELECT 1 FROM unnest(exams) AS e, "
            "regexp_split_to_table(e, '/') AS p WHERE btrim(p) = %s)"
        )
        params.append(exam)
    if q:
        clauses.append("(question ILIKE %s OR topic ILIKE %s)")
        params += [f"%{q}%", f"%{q}%"]
    return " AND ".join(clauses)


def _shape(row) -> dict:
    (qid, subject, klass, chapter, topic, exams, q_type, question,
     opt_a, opt_b, opt_c, opt_d, num_answer, correct, solution,
     difficulty, status) = row
    options = {k: v for k, v in (("A", opt_a), ("B", opt_b), ("C", opt_c), ("D", opt_d)) if v}
    split_exams = sorted({
        p.strip()
        for e in (exams or [])
        for p in (e or "").split("/")
        if p.strip()
    })
    return {
        "id": str(qid),
        "subject": subject,
        "cls": f"Class {klass}",
        "chapter": chapter,
        "concept": topic or "",
        "exams": split_exams,
        "type": q_type,
        "text": question,
        "options": options,
        "numAnswer": num_answer,
        "answer": correct,
        "solution": solution,
        "difficulty": difficulty,
        "status": status,
    }


def _count(subject, cls, where, params) -> int:
    key = _key("count", subject, cls, where, tuple(params))

    def run():
        with connect_question_db(subject, cls) as conn, conn.cursor() as cur:
            cur.execute(f"SELECT count(*) FROM public.questions WHERE {where}", params)
            return cur.fetchone()[0]

    return cache.get_or_set(key, run, COUNT_TTL)


def list_questions(subject, cls, chapter=None, exam=None, q=None, page=1, page_size=25):
    params: list = []
    where = _where(params, chapter, exam, q)
    offset = (page - 1) * page_size
    total = _count(subject, cls, where, list(params))
    with connect_question_db(subject, cls) as conn, conn.cursor() as cur:
        cur.execute(
            f"SELECT {SELECT_COLUMNS} FROM public.questions "
            f"WHERE {where} ORDER BY chapter, id LIMIT %s OFFSET %s",
            params + [page_size, offset],
        )
        rows = [_shape(r) for r in cur.fetchall()]
    return total, rows
