"""Admin portal API (staff only) and the signed-in user's own password change."""
import json
import re
import secrets
from datetime import timedelta
from functools import wraps

from django.contrib.auth import get_user_model, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.paginator import Paginator
from django.core.validators import validate_email
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from .accounts import audit, demo_expires, end_sessions, login_limit, track_session
from .models import ActiveSession, AuditLog, Enquiry, UserProfile

User = get_user_model()
PAGE_SIZE = 25
AUDIT_SHOWN = 50


def error(message, status=400):
    return JsonResponse({"detail": message}, status=status)


def signed_in(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return error("Not signed in.", 401)
        return view(request, *args, **kwargs)
    return wrapped


def staff_only(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if not request.user.is_staff:
            return error("Only administrators can do this.", 403)
        return view(request, *args, **kwargs)
    return signed_in(wrapped)


def body_of(request):
    try:
        data = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def page_of(request, queryset, serialise):
    page = Paginator(queryset, PAGE_SIZE).get_page(request.GET.get("page"))
    return JsonResponse({
        "count": page.paginator.count,
        "page": page.number,
        "pages": page.paginator.num_pages,
        "results": [serialise(item) for item in page],
    })


def user_json(user):
    return {
        "id": user.pk,
        "username": user.get_username(),
        "name": user.first_name,
        "email": user.email,
        "loginLimit": login_limit(user),
        "lastLogin": user.last_login.isoformat() if user.last_login else None,
        "active": user.is_active,
        "isAdmin": user.is_staff,
        "demoExpires": until.isoformat() if (until := demo_expires(user)) else None,
    }


def demo_end(days):
    """A demo lasting `days` from now (1 to 30, 7 if not given)."""
    try:
        days = int(days)
    except (TypeError, ValueError):
        days = 7
    return timezone.now() + timedelta(days=max(1, min(days, 30)))


def clean_details(data, current=None):
    """Validate name, email and login limit. Returns (values, error message)."""
    values = {}
    if current is None or "name" in data:
        values["name"] = str(data.get("name", "")).strip()
        if not values["name"] or len(values["name"]) > 150:
            return None, "Enter a name (up to 150 characters)."
    if current is None or "email" in data:
        values["email"] = str(data.get("email", "")).strip()
        # Demo logins made from an enquiry have no email address.
        if not values["email"] and current is not None and demo_expires(current):
            del values["email"]
    if "email" in values:
        try:
            validate_email(values["email"])
        except ValidationError:
            return None, "Enter a valid email address."
        others = User.objects.filter(email__iexact=values["email"])
        if current is not None:
            others = others.exclude(pk=current.pk)
        if others.exists():
            return None, "Another account already uses this email."
    if current is None or "loginLimit" in data:
        try:
            values["limit"] = int(data.get("loginLimit", 1))
        except (TypeError, ValueError):
            values["limit"] = -1
        if not 0 <= values["limit"] <= 100:
            return None, "Login limit must be between 0 (no limit) and 100."
    return values, None


def password_problem(password, user):
    try:
        validate_password(password, user)
    except ValidationError as exc:
        return " ".join(exc.messages)
    return None


@csrf_protect
@require_http_methods(["GET", "POST"])
@staff_only
def users(request):
    if request.method == "GET":
        queryset = User.objects.select_related("profile").order_by("username")
        if request.GET.get("demo") == "1":
            queryset = queryset.filter(is_staff=False, profile__demo_expires__isnull=False)
        term = request.GET.get("q", "").strip()
        if term:
            queryset = (
                queryset.filter(username__icontains=term)
                | queryset.filter(first_name__icontains=term)
                | queryset.filter(email__icontains=term)
            )
        return page_of(request, queryset, user_json)

    data = body_of(request)
    if data is None:
        return error("Invalid request.")
    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    make_admin = data.get("isAdmin") is True
    demo = data.get("isDemo") is True and not make_admin
    if make_admin and not request.user.is_superuser:
        return error("Only a superuser can create administrators.", 403)
    values, problem = clean_details(data)
    if problem:
        return error(problem)
    try:
        User._meta.get_field("username").run_validators(username)
    except ValidationError as exc:
        return error(" ".join(exc.messages))
    if not username or len(username) > 150:
        return error("Enter a username (up to 150 characters).")
    if User.objects.filter(username__iexact=username).exists():
        return error("That username is already taken.")
    candidate = User(username=username, email=values["email"], first_name=values["name"])
    problem = password_problem(password, candidate)
    if problem:
        return error(problem)

    with transaction.atomic():
        candidate.is_staff = make_admin
        candidate.set_password(password)
        candidate.save()
        UserProfile.objects.create(
            user=candidate, login_limit=values["limit"], demo_expires=demo_end(data.get("demoDays")) if demo else None
        )
        audit(request, "user.created", username, "administrator" if make_admin else "demo" if demo else "")
    return JsonResponse(user_json(candidate), status=201)


def managed_user(request, pk):
    """The account being changed, or an error response."""
    user = User.objects.filter(pk=pk).first()
    if user is None:
        return None, error("User not found.", 404)
    if (user.is_staff or user.is_superuser) and not request.user.is_superuser and user.pk != request.user.pk:
        return None, error("Only a superuser can change another administrator.", 403)
    return user, None


@csrf_protect
@require_http_methods(["PATCH", "DELETE"])
@staff_only
def user_detail(request, pk):
    user, bad = managed_user(request, pk)
    if bad:
        return bad
    if request.method == "DELETE":
        if user.pk == request.user.pk:
            return error("You can't delete your own account.")
        username = user.get_username()
        with transaction.atomic():
            end_sessions(user)
            user.delete()  # audit entries stay, with the name they were recorded under
            audit(request, "user.deleted", username)
        return JsonResponse({"ok": True})
    data = body_of(request)
    if data is None:
        return error("Invalid request.")
    values, problem = clean_details(data, current=user)
    if problem:
        return error(problem)
    active = data.get("active", user.is_active)
    if not isinstance(active, bool):
        return error("Invalid request.")
    if not active and user.pk == request.user.pk:
        return error("You can't disable your own account.")

    changed = []
    with transaction.atomic():
        if "name" in values and values["name"] != user.first_name:
            user.first_name = values["name"]
            changed.append("name")
        if "email" in values and values["email"] != user.email:
            user.email = values["email"]
            changed.append("email")
        was_active, user.is_active = user.is_active, active
        user.save(update_fields=["first_name", "email", "is_active"])
        if "limit" in values and values["limit"] != login_limit(user):
            UserProfile.objects.update_or_create(user=user, defaults={"login_limit": values["limit"]})
            changed.append(f"login limit {values['limit'] or 'none'}")
        if data.get("demo") is False and demo_expires(user):
            UserProfile.objects.filter(user=user).update(demo_expires=None)
            audit(request, "demo.upgraded", user.get_username(), "given full access")
        if changed:
            audit(request, "user.updated", user.get_username(), ", ".join(changed))
        if was_active != active:
            audit(request, "user.enabled" if active else "user.disabled", user.get_username())
            if not active:
                end_sessions(user)
    # Read again: the saved profile may differ from the one loaded with the request.
    return JsonResponse(user_json(User.objects.select_related("profile").get(pk=user.pk)))


@csrf_protect
@require_POST
@staff_only
def reset_password(request, pk):
    user, bad = managed_user(request, pk)
    if bad:
        return bad
    if user.pk == request.user.pk:
        return error("Change your own password from My profile.")
    data = body_of(request)
    if data is None:
        return error("Invalid request.")
    password = str(data.get("password", ""))
    problem = password_problem(password, user)
    if problem:
        return error(problem)
    with transaction.atomic():
        user.set_password(password)
        user.save(update_fields=["password"])
        end_sessions(user)
        audit(request, "password.reset", user.get_username())
    return JsonResponse({"ok": True})


@csrf_protect
@require_POST
@signed_in
def change_password(request):
    data = body_of(request)
    if data is None:
        return error("Invalid request.")
    user = request.user
    if demo_expires(user):
        return error("Demo accounts can't change the password.", 403)
    if not user.check_password(str(data.get("currentPassword", ""))):
        return error("Your current password is not correct.")
    new = str(data.get("newPassword", ""))
    problem = password_problem(new, user)
    if problem:
        return error(problem)
    old_key = request.session.session_key
    user.set_password(new)
    user.save(update_fields=["password"])
    update_session_auth_hash(request, user)  # keeps this device signed in under a new session key
    ActiveSession.objects.filter(session_key=old_key).delete()
    end_sessions(user)  # every other device
    track_session(request, user)
    audit(request, "password.changed", user.get_username())
    return JsonResponse({"ok": True})


def enquiry_json(item):
    return {
        "id": item.pk,
        "name": item.name,
        "phone": item.phone,
        "institution": item.institution,
        "message": item.message,
        "createdAt": item.created_at.isoformat(),
        "handled": item.handled,
        "demo": demo_summary(item.demo_user),
    }


def demo_summary(user):
    until = demo_expires(user) if user else None
    if not until:
        return None
    return {"username": user.get_username(), "expires": until.isoformat(), "ended": until <= timezone.now()}


@csrf_protect
@require_POST
@staff_only
def enquiry_demo(request, pk):
    """Create a demo login for an enquiry, or renew the one it already has with a new password."""
    item = Enquiry.objects.filter(pk=pk).first()
    if item is None:
        return error("Enquiry not found.", 404)
    data = body_of(request)
    if data is None:
        return error("Invalid request.")

    user = item.demo_user
    if user and not demo_expires(user):
        return error(f"{user.get_username()} already has full access.")
    password = secrets.token_urlsafe(12)
    until = demo_end(data.get("days"))
    with transaction.atomic():
        if user is None:
            slug = re.sub(r"[^a-z0-9]+", "", item.institution.lower())[:12] or "guest"
            user = User(username=f"demo-{slug}-{secrets.token_hex(2)}", first_name=item.name[:150])
        user.is_active = True
        user.set_password(password)
        user.save()
        UserProfile.objects.update_or_create(user=user, defaults={"demo_expires": until, "login_limit": 1})
        end_sessions(user)
        item.demo_user, item.handled = user, True
        item.save(update_fields=["demo_user", "handled"])
        audit(request, "demo.created", user.get_username(), item.institution)
    return JsonResponse({"username": user.get_username(), "password": password, "expires": until.isoformat()}, status=201)


@require_GET
@staff_only
def enquiries(request):
    return page_of(request, Enquiry.objects.select_related("demo_user__profile"), enquiry_json)


@csrf_protect
@require_http_methods(["PATCH"])
@staff_only
def enquiry_detail(request, pk):
    item = Enquiry.objects.filter(pk=pk).first()
    if item is None:
        return error("Enquiry not found.", 404)
    data = body_of(request)
    if data is None or not isinstance(data.get("handled"), bool):
        return error("Invalid request.")
    item.handled = data["handled"]
    item.save(update_fields=["handled"])
    audit(request, "enquiry.handled" if item.handled else "enquiry.reopened", item.institution)
    return JsonResponse(enquiry_json(item))


@require_GET
@staff_only
def audit_log(request):
    recent = AuditLog.objects.all()[:AUDIT_SHOWN]  # newest first; older rows stay in the database
    rows = [{
        "id": row.pk,
        "at": row.created_at.isoformat(),
        "actor": row.actor_name,
        "action": row.action,
        "target": row.target,
        "detail": row.detail,
        "ip": row.ip,
    } for row in recent]
    return JsonResponse({"count": len(rows), "page": 1, "pages": 1, "results": rows})
