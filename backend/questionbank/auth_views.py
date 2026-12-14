"""Session login for the builder. Django checks the password; the browser keeps a session cookie."""
import json

from django.contrib.auth import authenticate, login, logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_POST

from .accounts import DEMO_QUESTIONS, audit, demo_ended, demo_expires, enforce_limit, track_session
from .models import ActiveSession


def _me(user):
    until = demo_expires(user)
    return {
        "demo": {"expires": until.isoformat(), "limit": DEMO_QUESTIONS} if until else None,
        "username": user.get_username(),
        "name": user.first_name,
        "email": user.email,
        "isAdmin": user.is_staff,
    }


@require_GET
def csrf_token(request):
    """The frontend is on another site, so it can't read the csrftoken cookie. It gets the token here."""
    return JsonResponse({"csrfToken": get_token(request)})


@csrf_protect
@require_POST
def login_view(request):
    try:
        data = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Invalid request."}, status=400)

    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    if not username or not password:
        return JsonResponse({"detail": "Enter your username and password."}, status=400)

    user = authenticate(request, username=username, password=password)
    if user is None or not user.is_active:
        audit(request, "login.failed", username)
        return JsonResponse({"detail": "Incorrect username or password."}, status=401)

    if demo_ended(user):
        audit(request, "login.failed", username, "demo ended")
        return JsonResponse({"detail": "Your demo access has ended. Please contact us to continue."}, status=401)

    login(request, user)  # rotates the session and CSRF token
    track_session(request, user)
    signed_out = enforce_limit(user)
    audit(request, "login", user.get_username(), "signed out the oldest device" if signed_out else "")
    return JsonResponse(_me(user))


@csrf_protect
@require_POST
def logout_view(request):
    if request.user.is_authenticated:
        audit(request, "logout", request.user.get_username())
        ActiveSession.objects.filter(session_key=request.session.session_key).delete()
    logout(request)
    return JsonResponse({"ok": True})


@require_GET
def me_view(request):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Not signed in."}, status=401)
    return JsonResponse(_me(request.user))
