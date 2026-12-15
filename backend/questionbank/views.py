from django.conf import settings
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from psycopg import OperationalError
from psycopg_pool import PoolTimeout
import functools
import logging

logger = logging.getLogger(__name__)


def database_guard(view):
    """A paused, unreachable or busy question database gives 503, not a generic 500."""
    @functools.wraps(view)
    def wrapped(self, request, *args, **kwargs):
        try:
            return view(self, request, *args, **kwargs)
        except (OperationalError, PoolTimeout):
            logger.exception("Question database unavailable")
            return Response(
                {"detail": "The question database is temporarily unavailable. Please try again in a minute."},
                status=503,
            )
    return wrapped
from .accounts import DEMO_QUESTIONS, demo_expires


def _route(request):
    subject = request.query_params.get("subject", "").strip()
    cls = request.query_params.get("cls", "").strip()
    if (subject, cls) not in settings.QUESTION_BANK_DBS:
        return None, None, Response(
            {"detail": "Choose a valid subject and class."}, status=400
        )
    return subject, cls, None


def _int(value, default, low, high):
    try:
        n = int(value)
    except (TypeError, ValueError):
        return default
    return max(low, min(n, high))


class QuestionMetaView(APIView):
    """Chapters and exams for one subject and class, for the filter dropdowns."""
    permission_classes = [IsAuthenticated]

    @database_guard
    def get(self, request):
        subject, cls, bad = _route(request)
        if bad is not None:
            return bad
        return Response({
            "chapters": services.chapters_for(subject, cls),
            "exams": services.exams_for(subject, cls),
        })


class QuestionListView(APIView):
    """One page of questions for one subject and class."""
    permission_classes = [IsAuthenticated]

    @database_guard
    def get(self, request):
        subject, cls, bad = _route(request)
        if bad is not None:
            return bad
        page = _int(request.query_params.get("page"), 1, 1, 10_000)
        page_size = _int(request.query_params.get("page_size"), 25, 1, 100)
        demo = demo_expires(request.user) is not None
        if demo:  # a taste of each search: the first few, without answers
            page, page_size = 1, min(page_size, DEMO_QUESTIONS)
        total, rows = services.list_questions(
            subject,
            cls,
            chapter=request.query_params.get("chapter") or None,
            exam=request.query_params.get("exam") or None,
            q=(request.query_params.get("q") or "").strip() or None,
            page=page,
            page_size=page_size,
        )
        if demo:
            rows = [{**row, "answer": "", "solution": "", "numAnswer": None} for row in rows]
        return Response({
            "count": total,
            "page": page,
            "pageSize": page_size,
            "results": rows,
        })
