"""Public enquiry form on the landing page. Saves to the app database; staff read them in /admin/."""
import json
import re

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_POST

from .models import Enquiry

LIMITS = {"name": 120, "phone": 20, "institution": 200, "message": 2000}
PHONE_PATTERN = re.compile(r"[0-9+()\- ]{6,20}")


@csrf_protect
@require_POST
def create_enquiry(request):
    try:
        data = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Invalid request."}, status=400)

    values = {field: str(data.get(field, "")).strip() for field in LIMITS}

    if not values["name"] or not values["phone"] or not values["institution"]:
        return JsonResponse({"detail": "Please fill in name, phone and institution."}, status=400)
    if not PHONE_PATTERN.fullmatch(values["phone"]):
        return JsonResponse({"detail": "Enter a valid phone number."}, status=400)
    for field, limit in LIMITS.items():
        if len(values[field]) > limit:
            return JsonResponse({"detail": f"{field.capitalize()} is too long."}, status=400)

    Enquiry.objects.create(**values)
    return JsonResponse({"ok": True}, status=201)
