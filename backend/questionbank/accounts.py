"""Shared account helpers: audit entries and the per-user device limit."""
from ipaddress import ip_address

from django.conf import settings
from django.contrib.sessions.models import Session
from django.utils import timezone

from .models import ActiveSession, AuditLog, UserProfile


def client_ip(request):
    """Behind Vercel and Render the visitor is the first X-Forwarded-For entry."""
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "") if settings.ON_RENDER else ""
    candidate = forwarded.split(",")[0].strip() or request.META.get("REMOTE_ADDR", "")
    try:
        return str(ip_address(candidate))
    except ValueError:
        return None


def audit(request, action, target="", detail="", actor=None):
    """Record who did what. `actor` defaults to the signed-in user."""
    actor = actor or (request.user if request.user.is_authenticated else None)
    AuditLog.objects.create(
        actor=actor,
        actor_name=actor.get_username() if actor else "",
        action=action,
        target=target[:150],
        detail=detail[:300],
        ip=client_ip(request),
    )


DEMO_QUESTIONS = 10  # per search, and per book


def demo_expires(user):
    """When a demo account stops working. None for a full account."""
    if user.is_staff:
        return None
    profile = getattr(user, "profile", None)  # None for accounts made outside the portal
    return profile.demo_expires if profile else None


def demo_ended(user):
    until = demo_expires(user)
    return until is not None and until <= timezone.now()


def login_limit(user):
    """How many devices may be signed in at once. 0 means no limit."""
    profile = getattr(user, "profile", None)
    return profile.login_limit if profile else 0


def enforce_limit(user):
    """Forget finished sessions, then sign out the oldest ones above the limit."""
    live = set(
        Session.objects.filter(
            session_key__in=ActiveSession.objects.filter(user=user).values("session_key"),
            expire_date__gt=timezone.now(),
        ).values_list("session_key", flat=True)
    )
    ActiveSession.objects.filter(user=user).exclude(session_key__in=live).delete()
    limit = login_limit(user)
    if not limit:
        return 0
    extra = list(ActiveSession.objects.filter(user=user).order_by("-created_at", "-id")[limit:])
    for row in extra:
        Session.objects.filter(session_key=row.session_key).delete()
        row.delete()
    return len(extra)


def track_session(request, user):
    if not request.session.session_key:
        request.session.save()
    ActiveSession.objects.update_or_create(session_key=request.session.session_key, defaults={"user": user})


def end_sessions(user):
    """Sign the user out everywhere."""
    rows = ActiveSession.objects.filter(user=user)
    Session.objects.filter(session_key__in=rows.values("session_key")).delete()
    rows.delete()
